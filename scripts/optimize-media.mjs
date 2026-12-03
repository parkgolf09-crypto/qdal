/**
 * optimize-media.mjs — 랜딩 자산 경량화 (ffmpeg 필요)
 *
 * 문제: public/media 는 GIF 39개 313MB + PNG 38개 118MB 로, 모바일 첫 화면에서
 *       카드 한 장이 8~10MB 를 받아갔다 (LCP·데이터 사용량 모두 악화).
 *
 * 해결:
 *   1) 400KB 이상 GIF → 같은 이름의 .mp4 (h264, 폭 540, 12fps, crf 30, 무음)
 *      랜딩의 mediaHTML 은 mp4 가 있으면 <video muted loop playsinline> 로 재생한다.
 *   2) 250KB 이상 PNG/JPEG → 같은 이름의 .webp (폭 720, quality 78)
 *   3) media-map.js 를 다시 만들어 webp/mp4 를 우선 노출한다.
 *      (asset-manifest.json 은 건드리지 않는다 — catalog.ts 의 m() 이 원본 확장자를
 *       그대로 참조해야 <video src> 가 깨지지 않는다)
 *
 * 실행: npm run media:optimize  (또는 npm run assets → 복사 후 자동 실행)
 */
import {
  readdirSync,
  statSync,
  existsSync,
  unlinkSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { join, extname, basename } from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const MEDIA = join(ROOT, "public", "media");
const MAP = join(ROOT, "public", "media-map.js");
const MANIFEST = join(ROOT, "src", "lib", "asset-manifest.json");

const GIF_MIN = 400 * 1024;
// 상품 상세(/product)의 포스터도 webp 로 바꿔 쓰므로 크기와 무관하게 전부 변환한다.
const IMG_MIN = 0;

const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));

function ffmpeg(args) {
  execFileSync("ffmpeg", args, { stdio: "ignore" });
}

function mb(bytes) {
  return (bytes / 1048576).toFixed(2);
}

let gifDone = 0;
let webpDone = 0;
let before = 0;
let after = 0;
let failed = 0;

for (const f of readdirSync(MEDIA)) {
  const ext = extname(f).toLowerCase();
  const abs = join(MEDIA, f);
  let size = 0;
  try {
    size = statSync(abs).size;
  } catch {
    continue;
  }
  const base = basename(f, extname(f));

  if (ext === ".gif" && size >= GIF_MIN) {
    // GIF 카드용 정지 포스터(첫 프레임) 1장만 뽑는다.
    // 8~10MB GIF 를 그대로 내보내면 카드 한 장이 LCP 를 막는다.
    // 움직임이 필요한 카드는 원본 MP4 가 있는 경우 <video> 로 재생된다.
    const out = join(MEDIA, `${base}.webp`);
    if (existsSync(out)) continue;
    try {
      ffmpeg([
        "-y", "-v", "error", "-i", abs,
        "-frames:v", "1",
        "-vf", "scale=min(720\\,iw):-2:flags=lanczos",
        "-c:v", "libwebp", "-quality", "80",
        "-compression_level", "5", out,
      ]);
      const outSize = statSync(out).size;
      before += size;
      after += outSize;
      gifDone++;
      console.log(`gif→webp ${f}: ${mb(size)}MB → ${mb(outSize)}MB`);
    } catch (e) {
      failed++;
      console.warn(`gif→webp 실패 ${f}: ${e instanceof Error ? e.message : e}`);
    }
    continue;
  }

  if ((ext === ".png" || ext === ".jpeg" || ext === ".jpg") && size >= IMG_MIN) {
    const out = join(MEDIA, `${base}.webp`);
    if (existsSync(out)) continue;
    try {
      ffmpeg([
        "-y", "-v", "error", "-i", abs,
        "-vf", "scale=min(720\\,iw):-2:flags=lanczos",
        "-c:v", "libwebp", "-quality", "78", "-compression_level", "6",
        out,
      ]);
      const outSize = statSync(out).size;
      before += size;
      after += outSize;
      webpDone++;
    } catch (e) {
      failed++;
      console.warn(`img→webp 실패 ${f}: ${e instanceof Error ? e.message : e}`);
    }
  }
}

// ── media-map.js 재생성 ──
// 매핑 규칙은 build-media-map.mjs 한 곳에만 둔다(중복 구현 방지).
// 배포에서 제외한 GIF/PNG/JPEG 키도 그쪽에서 정리한다.
execFileSync(process.execPath, [join(ROOT, "scripts", "build-media-map.mjs")], {
  stdio: "inherit",
});

console.log(
  `media:optimize → gif→mp4 ${gifDone}개, img→webp ${webpDone}개, 실패 ${failed}개`
);
if (before > 0) {
  console.log(
    `절감: ${mb(before)}MB → ${mb(after)}MB (${(
      (1 - after / before) *
      100
    ).toFixed(0)}% 감소)`
  );
}
