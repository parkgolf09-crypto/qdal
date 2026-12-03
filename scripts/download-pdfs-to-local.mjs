/**
 * 발행된 해석지 PDF를 로컬 Downloads 폴더로 내려받는다 (API 호출 없음).
 *
 * 사용:
 *   npm run pdf:local                 // e2e-out 아래 모든 PDF 중 최신본을 복사
 *   npm run pdf:local -- path/a.pdf   // 지정한 PDF만 복사
 *
 * 저장 위치: %USERPROFILE%\Downloads\saju-report (macOS/리눅스는 ~/Downloads/saju-report)
 * 같은 이름이 이미 있으면 덮어쓴다. 원본 파일은 그대로 둔다.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve, sep } from "node:path";

const root = process.cwd();
const destDir = join(homedir(), "Downloads", "saju-report");

function walkPdfs(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name.startsWith(".")) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walkPdfs(full));
    else if (entry.name.toLowerCase().endsWith(".pdf")) {
      found.push({ path: full, mtime: statSync(full).mtimeMs, size: statSync(full).size });
    }
  }
  return found;
}

const args = process.argv.slice(2);
const targets = args.length > 0
  ? args.map((p) => resolve(root, p)).filter((p) => existsSync(p))
  : walkPdfs(join(root, "e2e-out")).sort((a, b) => b.mtime - a.mtime).map((f) => f.path);

if (targets.length === 0) {
  console.error("복사할 PDF가 없습니다. 먼저 리포트를 발행하거나 e2e-out에 PDF를 생성하세요.");
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });

const copied = [];
for (const file of targets) {
  const name = basename(file);
  // 같은 이름의 PDF가 여러 폴더에 있을 수 있으므로 상위 폴더명을 붙여 구분한다.
  const parent = basename(join(file, ".."));
  const outName = copied.some((c) => c.name === name) ? `${parent}-${name}` : name;
  const dest = join(destDir, outName);
  if (resolve(dest) === resolve(file)) continue;
  copyFileSync(file, dest);
  copied.push({
    name: outName,
    from: file.replace(root + sep, ""),
    bytes: statSync(dest).size,
    date: statSync(file).mtime.toISOString().slice(0, 10),
  });
}

for (const c of copied) console.log(`${c.name}  ${(c.bytes / 1024).toFixed(0)}KB  ${c.date}  ← ${c.from}`);
console.log(`\n${copied.length}개 PDF를 저장했습니다: ${destDir}`);

if (process.platform === "win32") {
  // 탐색기에서 바로 열 수 있도록 안내 파일 대신 경로만 남긴다.
  writeFileSync(join(destDir, "README.txt"), `발행된 해석지 PDF 모음\n생성: ${new Date().toLocaleString("ko-KR")}\n${copied.map((c) => `- ${c.name} (${(c.bytes / 1024).toFixed(0)}KB, ${c.date})`).join("\n")}\n`, "utf8");
}
