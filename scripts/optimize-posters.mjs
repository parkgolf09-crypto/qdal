/**
 * optimize-posters.mjs — 카드 포스터 축소본(*.sm.webp) 생성
 *
 * 배경: 랜딩은 카드 126개에 <video poster> 를 붙인다. 720px/q78 포스터는 장당
 *       100KB 안팎이라 첫 화면 전송량이 3.8~5.5MB 까지 올라갔다(실측).
 *       카드 썸네일은 480px/q70 이면 충분해서 같은 그림을 1/3 크기로 쓴다.
 *       (히어로·상품 상세는 원본 720px webp 유지)
 *
 * 실행: node scripts/optimize-posters.mjs
 */
import { readdirSync, statSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
import { execFileSync } from "node:child_process";

const MEDIA = join(process.cwd(), "public", "media");
const MIN_BYTES = 60 * 1024; // 60KB 미만은 줄일 이유가 없다

let done = 0;
let before = 0;
let after = 0;

for (const f of readdirSync(MEDIA)) {
  if (!f.endsWith(".webp") || f.endsWith(".sm.webp")) continue;
  const src = join(MEDIA, f);
  const out = join(MEDIA, `${basename(f, ".webp")}.sm.webp`);
  if (existsSync(out)) continue;
  const size = statSync(src).size;
  if (size < MIN_BYTES) continue;
  try {
    execFileSync(
      "ffmpeg",
      ["-y", "-v", "error", "-i", src, "-vf", "scale=480:-2:flags=lanczos", "-c:v", "libwebp", "-quality", "70", out],
      { stdio: "ignore" }
    );
    const small = statSync(out).size;
    if (small > 0 && small < size) {
      done++;
      before += size;
      after += small;
    }
  } catch (e) {
    console.warn(`poster 실패 ${f}: ${e instanceof Error ? e.message : e}`);
  }
}

console.log(`poster 축소 ${done}개, ${(before / 1048576).toFixed(2)}MB → ${(after / 1048576).toFixed(2)}MB`);
