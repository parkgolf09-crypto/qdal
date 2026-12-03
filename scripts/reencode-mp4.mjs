/**
 * reencode-mp4.mjs — 카드 동영상 경량화 (ffmpeg 필요)
 *
 * 문제: public/media 의 mp4 59개가 170MB. 랜딩은 preload="none" + lazy 라
 *       첫 화면 LCP 는 괜찮지만, 스크롤하면 총 전송량이 그대로 커진다.
 *
 * 해결: 높이 720 이하로 축소 + CRF 28 + 무음(-an) + faststart 로 재인코딩해
 *       같은 파일명을 덮어쓴다. 원본은 프로젝트 루트 `.media-backup/` 에 보관한다
 *       (public 밖이라 배포물에 포함되지 않는다).
 *
 *   · 카드가 음소거 재생이라 오디오는 버린다(용량 절감).
 *   · 720 이하 영상은 업스케일하지 않는다(scale=-2:min(720,ih)).
 *   · 결과가 원본의 95% 이상이면 교체하지 않고 원본을 유지한다(품질 대비 이득 없음).
 *
 * 실행: npm run media:reencode
 */
import { readdirSync, statSync, existsSync, mkdirSync, renameSync, unlinkSync } from "node:fs";
import { join, basename } from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const MEDIA = join(ROOT, "public", "media");
const BACKUP = join(ROOT, ".media-backup");
mkdirSync(BACKUP, { recursive: true });

const MB = (n) => (n / 1048576).toFixed(2);

function ffmpeg(args) {
  execFileSync("ffmpeg", args, { stdio: "ignore" });
}

let done = 0;
let skipped = 0;
let failed = 0;
let before = 0;
let after = 0;

for (const f of readdirSync(MEDIA)) {
  if (!f.toLowerCase().endsWith(".mp4")) continue;
  const src = join(MEDIA, f);
  const backup = join(BACKUP, f);
  if (existsSync(backup)) {
    skipped++;
    continue;
  }
  const srcSize = statSync(src).size;
  const tmp = join(MEDIA, `${basename(f, ".mp4")}.opt.mp4`);
  try {
    ffmpeg([
      "-y", "-v", "error", "-i", src,
      "-vf", "scale=-2:min(720\\,ih):flags=lanczos",
      "-c:v", "libx264", "-preset", "medium", "-crf", "28",
      "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart",
      tmp,
    ]);
    const outSize = statSync(tmp).size;
    if (outSize > 0 && outSize < srcSize * 0.95) {
      renameSync(src, backup);      // 원본 보관 (배포물 밖)
      renameSync(tmp, src);         // 같은 파일명 유지 → 맵/코드 수정 불필요
      before += srcSize;
      after += outSize;
      done++;
      console.log(`mp4 ${f}: ${MB(srcSize)}MB → ${MB(outSize)}MB`);
    } else {
      unlinkSync(tmp);
      skipped++;
    }
  } catch (e) {
    if (existsSync(tmp)) unlinkSync(tmp);
    failed++;
    console.warn(`mp4 실패 ${f}: ${e instanceof Error ? e.message : e}`);
  }
}

console.log(`mp4 재인코딩 ${done}개, 건너뜀 ${skipped}개, 실패 ${failed}개`);
if (before > 0) {
  console.log(`절감: ${MB(before)}MB → ${MB(after)}MB (${((1 - after / before) * 100).toFixed(0)}% 감소)`);
}
