/**
 * build-media-map.mjs — public/media-map.js 재생성 (변환 없이 매핑만)
 *
 * optimize-media.mjs 의 마지막 단계와 같은 규칙:
 *   - asset-manifest.json 의 원본 확장자를 기본으로 두고
 *   - 같은 베이스 이름의 .webp / .mp4 가 있으면 함께 노출한다.
 *     (랜딩 JS 는 webp → gif → png 순으로 고른다)
 *
 * 실행: node scripts/build-media-map.mjs
 */
import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, extname, basename } from "node:path";

const ROOT = process.cwd();
const MEDIA = join(ROOT, "public", "media");
const manifest = JSON.parse(
  readFileSync(join(ROOT, "src", "lib", "asset-manifest.json"), "utf8")
);

const titleOfBase = new Map();
for (const a of manifest.media) {
  titleOfBase.set(basename(a.file, extname(a.file)), a.title);
}

const mapObj = {};
const add = (title, key, value) => {
  (mapObj[title] ??= {})[key] = value;
};
for (const a of manifest.media) add(a.title, a.ext, `/media/${a.file}`);

const files = readdirSync(MEDIA);
for (const f of files) {
  const ext = extname(f).slice(1).toLowerCase();
  // 카드용 축소 포스터(*.sm.webp)는 webpsm 키로 따로 노출한다.
  if (ext === "webp" && f.endsWith(".sm.webp")) {
    const title = titleOfBase.get(basename(f, ".sm.webp"));
    if (title) add(title, "webpsm", `/media/${f}`);
    continue;
  }
  if (ext !== "webp" && ext !== "mp4") continue;
  const title = titleOfBase.get(basename(f, `.${ext}`));
  if (!title) continue;
  if (!mapObj[title][ext]) add(title, ext, `/media/${f}`);
}

// 원본 키를 지우기 전에, 각 타이틀이 자기 파일 베이스의 webp 를 갖도록 보정한다.
// (파일명이 겹치는 타이틀은 titleOfBase 가 한쪽만 잡아 다른 쪽이 비는 문제가 있었다 — 실측 5건)
for (const entry of Object.values(mapObj)) {
  if (entry.webp) continue;
  for (const ext of ["gif", "png", "jpeg", "jpg"]) {
    const p = entry[ext];
    if (!p) continue;
    const base = basename(p, `.${ext}`);
    if (files.includes(`${base}.webp`)) {
      entry.webp = `/media/${base}.webp`;
      break;
    }
  }
}

// 원본 확장자 커버리지가 100%면 맵에서 그 키를 삭제한다.
// 런타임이 배포에서 뺀 GIF/PNG/JPEG를 요청해 404가 나는 일을 막는다.
const webpOf = (f) => `${basename(f, extname(f))}.webp`;
const stats = [];
for (const ext of [".gif", ".png", ".jpeg", ".jpg"]) {
  const list = files.filter((f) => f.endsWith(ext));
  const covered = list.filter((f) => files.includes(webpOf(f))).length;
  stats.push(`${ext.slice(1)}=${covered}/${list.length}`);
  if (list.length > 0 && covered === list.length) {
    for (const entry of Object.values(mapObj)) delete entry[ext.slice(1)];
  }
}

writeFileSync(
  join(ROOT, "public", "media-map.js"),
  `window.ASSETS={media:${JSON.stringify(mapObj)},templates:${JSON.stringify(
    manifest.templates.reduce((o, t) => ((o[t.title] = `/templates/${t.file}`), o), {})
  )}};\n`
);

console.log(`media-map: ${Object.keys(mapObj).length} titles, ${stats.join(" ")}`);
