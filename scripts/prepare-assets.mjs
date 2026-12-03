/**
 * prepare-assets.mjs
 * 1) 일본사주사이트만들기/ 의 mp4/gif/png/jpeg 를 public/media 로 복사 (ASCII 안전 파일명)
 * 2) template/ 의 리포트 표지 webp 를 public/templates 로 복사
 * 3) src/lib/asset-manifest.json 생성 → catalog.ts 가 import 해서 매핑
 */
import { readdirSync, mkdirSync, copyFileSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');            // sajujp-site
const PARENT = join(ROOT, '..');               // Downloads/sajujp
const MEDIA_SRC = join(PARENT, '일본사주사이트만들기');
const TPL_SRC = join(PARENT, 'template');
const MEDIA_DST = join(ROOT, 'public', 'media');
const TPL_DST = join(ROOT, 'public', 'templates');

const MEDIA_EXT = new Set(['.mp4', '.gif', '.png', '.jpeg', '.jpg', '.webp']);
const TPL_EXT = new Set(['.webp', '.png', '.jpg', '.jpeg']);
const slugMap = { mp4: 'v', gif: 'g', png: 'i', jpeg: 'i', jpg: 'i', webp: 'i' };

mkdirSync(MEDIA_DST, { recursive: true });
mkdirSync(TPL_DST, { recursive: true });

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) { h = (h << 5) - h + s.charCodeAt(i); h |= 0; }
  return h;
}

function slugify(name) {
  const ext = extname(name).toLowerCase();
  const base = name.slice(0, name.length - ext.length);
  let s = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const kind = slugMap[ext.replace('.', '')] || 'f';
  if (!s) s = `m${kind}${Math.abs(hashStr(name)) % 100000}`;
  return { base: s, ext };
}

// ── 1. 미디어 복사 ──
const media = [];
const seen = new Set();
for (const f of readdirSync(MEDIA_SRC)) {
  const ext = extname(f).toLowerCase();
  if (!MEDIA_EXT.has(ext)) continue;
  const { base, ext: e } = slugify(f);
  let fname = `${base}${e}`;
  let n = 2;
  while (seen.has(fname)) fname = `${base}-${n++}${e}`;
  seen.add(fname);
  copyFileSync(join(MEDIA_SRC, f), join(MEDIA_DST, fname));
  let size = 0;
  try { size = statSync(join(MEDIA_SRC, f)).size; } catch { /* ignore */ }
  media.push({ file: fname, title: f.replace(extname(f), ''), ext: e.replace('.', ''), size });
}

// ── 2. 템플릿 표지 복사 ──
const templates = [];
for (const f of readdirSync(TPL_SRC)) {
  const ext = extname(f).toLowerCase();
  if (!TPL_EXT.has(ext)) continue;
  const { base, ext: e } = slugify(f);
  let fname = `${base}${e}`;
  let n = 2;
  while (seen.has(fname)) fname = `${base}-${n++}${e}`;
  seen.add(fname);
  copyFileSync(join(TPL_SRC, f), join(TPL_DST, fname));
  templates.push({ file: fname, title: f.replace(extname(f), '') });
}

// ── 3. 브라우저용 매핑 (landing.html 이 로드) ──
// title → { mp4?, gif?, png?, jpeg?, webp? } (같은 제목의 여러 확장자 공존 허용)
const mapObj = {};
for (const a of media) {
  (mapObj[a.title] ??= {})[a.ext] = `/media/${a.file}`;
  // 경량화 산출물(scripts/optimize-media.mjs)이 이미 있으면 함께 노출한다.
  // prepare-assets 재실행만으로 webp/mp4 참조가 사라지지 않게 한다.
  const base = a.file.slice(0, a.file.length - extname(a.file).length);
  for (const derived of ['webp', 'mp4']) {
    const derivedFile = `${base}.${derived}`;
    if (existsSync(join(MEDIA_DST, derivedFile)) && !mapObj[a.title][derived]) {
      mapObj[a.title][derived] = `/media/${derivedFile}`;
    }
  }
}
const tplObj = {};
for (const a of templates) tplObj[a.title] = `/templates/${a.file}`;
writeFileSync(
  join(ROOT, 'public', 'media-map.js'),
  `window.ASSETS={media:${JSON.stringify(mapObj)},templates:${JSON.stringify(tplObj)}};\n`
);

// ── 4. 매니페스트 기록 ──
const manifest = { generatedAt: new Date().toISOString(), media, templates };
writeFileSync(join(ROOT, 'src', 'lib', 'asset-manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`media: ${media.length} files → public/media`);
console.log(`templates: ${templates.length} files → public/templates`);
