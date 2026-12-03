/**
 * measure-lcp.mjs — 실브라우저(Chromium)에서 LCP/TTFB/전송량을 측정한다.
 *
 * curl 로는 LCP 를 알 수 없어서, 헤드리스 Chrome 을 CDP 로 붙여
 *   · TTFB / FCP / LCP(요소 URL·크기 포함)
 *   · 초기 전송량(리소스 transferSize 합)
 *   · 비디오/이미지 개수
 * 를 실제 렌더 기준으로 읽는다.
 *
 * 실행:
 *   node scripts/measure-lcp.mjs                 # 기본 http://127.0.0.1:3200/
 *   node scripts/measure-lcp.mjs http://127.0.0.1:3200/pricing mobile
 *   CHROME_PATH="C:/.../chrome.exe" node scripts/measure-lcp.mjs <url> desktop
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL_ARG = process.argv[2] ?? "http://127.0.0.1:3200/";
const MODE = process.argv[3] === "desktop" ? "desktop" : "mobile";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean);
const chromePath = CANDIDATES.find((p) => existsSync(p));
if (!chromePath) {
  console.error("Chrome/Edge 실행 파일을 찾지 못했습니다. CHROME_PATH 로 지정하세요.");
  process.exit(1);
}

const profile = mkdtempSync(join(tmpdir(), "lcp-"));
const PORT = Number(process.env.CDP_PORT ?? 9444);
// CDP_REUSE=1 이면 이미 떠 있는 Chrome(원격 디버깅 포트)에 그대로 붙는다.
const REUSE = process.env.CDP_REUSE === "1";
const chrome = REUSE ? null : spawn(
  chromePath,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--window-size=390,844",
    "about:blank",
  ],
  { stdio: "ignore" }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDevtools() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (res.ok) return;
    } catch {
      /* 아직 기동 전 */
    }
    await sleep(250);
  }
  throw new Error("devtools endpoint timeout");
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map();
    const subscribers = [];
    let id = 0;
    // 응답 처리기는 연결 시점에 한 번만 등록한다.
    // (onEvent 호출 뒤에야 등록하면 그 전에 보낸 send() 가 영원히 대기한다)
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
        return;
      }
      if (msg.method) for (const fn of subscribers) fn(msg);
    });
    ws.addEventListener("open", () =>
      resolve({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const mid = ++id;
            pending.set(mid, { res, rej });
            ws.send(JSON.stringify({ id: mid, method, params }));
            setTimeout(() => {
              if (pending.has(mid)) {
                pending.delete(mid);
                rej(new Error(`CDP timeout: ${method}`));
              }
            }, 15000).unref?.();
          });
        },
        onEvent(fn) {
          subscribers.push(fn);
        },
        close() {
          ws.close();
        },
      })
    );
    ws.addEventListener("error", reject);
  });
}

const MEASURE = `(() => new Promise((resolve) => {
  const nav = performance.getEntriesByType("navigation")[0] || {};
  const fcp = performance.getEntriesByName("first-contentful-paint")[0];
  let lcp = null;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) lcp = e;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  } catch (e) { /* 미지원 */ }
  setTimeout(() => {
    const res = performance.getEntriesByType("resource");
    resolve({
      ttfb: nav.responseStart ? Math.round(nav.responseStart) : null,
      fcp: fcp ? Math.round(fcp.startTime) : null,
      lcp: lcp ? Math.round(lcp.startTime) : null,
      lcpEl: lcp ? (lcp.element ? lcp.element.tagName.toLowerCase() : null) : null,
      lcpUrl: lcp && lcp.url ? lcp.url : null,
      lcpSize: lcp ? lcp.size : null,
      domReady: nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd) : null,
      loadEnd: nav.loadEventEnd ? Math.round(nav.loadEventEnd) : null,
      transferKB: Math.round(res.reduce((s, e) => s + (e.transferSize || 0), 0) / 1024),
      requests: res.length,
      videos: document.querySelectorAll("video").length,
      images: document.querySelectorAll("img").length
    });
  }, 2500);
}))()`;

try {
  await waitForDevtools();
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const cdp = await connect(target.webSocketDebuggerUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  if (MODE === "mobile") {
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    await cdp.send("Emulation.setUserAgentOverride", {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });
  } else {
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }
  // 캐시를 비운 상태(=첫 방문)를 측정한다.
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });

  const loaded = new Promise((resolve) => {
    cdp.onEvent((msg) => {
      if (msg.method === "Page.loadEventFired") resolve();
    });
  });
  await cdp.send("Page.navigate", { url: URL_ARG });
  await Promise.race([loaded, sleep(20000)]);
  const out = await cdp.send("Runtime.evaluate", { expression: MEASURE, awaitPromise: true, returnByValue: true });
  console.log(`${URL_ARG} [${MODE}]`);
  console.log(JSON.stringify(out.result.value, null, 2));
  cdp.close();
} catch (e) {
  console.error("LCP 측정 실패:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  chrome?.kill();
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}
