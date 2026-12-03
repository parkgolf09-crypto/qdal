/**
 * GET / — 랜딩 페이지 서빙
 *
 * public/landing.html은 완전한 독립 HTML 문서(인라인 CSS/JS)라 Next 페이지로
 * 감쌀 수 없다. 예전에는 next.config rewrites로 `/ → /landing.html`을 연결했지만,
 * Cloudflare Workers(OpenNext)에서는 public 파일이 워커 라우팅 밖의 정적 자산이라
 * rewrite destination이 404가 된다. 대신 자산을 읽어 그대로 응답한다 — URL `/` 유지.
 *
 * 자산 읽기 순서:
 *  1) Workers: env.ASSETS 바인딩 (네트워크 없이 바로 읽음 — workers.dev self-fetch는 차단될 수 있음)
 *  2) 그 외(Vercel/Node/dev): 같은 origin의 /landing.html self-fetch
 */
export const dynamic = "force-dynamic";

const CACHE_HEADERS = {
  // next.config headers()의 "/" 규칙과 동일한 캐시 정책
  "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
};

async function landingFromAssets(): Promise<Response | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = getCloudflareContext();
    const assets = (env as { ASSETS?: { fetch: (r: Request) => Promise<Response> } }).ASSETS;
    if (!assets) return null;
    // Workers 정적 자산은 /landing.html → /landing 으로 clean-URL 리다이렉트하므로 둘 다 시도
    for (const p of ["/landing", "/landing.html"]) {
      const res = await assets.fetch(new Request(`https://assets.local${p}`));
      if (res.ok) return res;
    }
    return null;
  } catch {
    return null; // Workers 컨텍스트가 아니면 self-fetch로 진행
  }
}

export async function GET(request: Request) {
  try {
    const assetRes = await landingFromAssets();
    if (assetRes) {
      return new Response(await assetRes.text(), {
        headers: { "content-type": "text/html; charset=utf-8", ...CACHE_HEADERS },
      });
    }

    const origin = (
      process.env.SITE_ASSET_ORIGIN ||
      new URL(request.url).origin ||
      process.env.NEXT_PUBLIC_BASE_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, "");
    const res = await fetch(`${origin}/landing.html`, {
      redirect: "follow",
      headers: { "user-agent": "sajujp-landing-proxy" },
    });
    if (!res.ok) throw new Error(`landing asset ${res.status}`);
    return new Response(await res.text(), {
      headers: { "content-type": "text/html; charset=utf-8", ...CACHE_HEADERS },
    });
  } catch (e) {
    console.error("[landing] asset fetch failed:", e);
    return new Response("Service Unavailable", { status: 503 });
  }
}
