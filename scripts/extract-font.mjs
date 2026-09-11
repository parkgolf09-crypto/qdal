/**
 * extract-font.mjs — Windows TTC 폰트에서 단일 TTF를 추출해 public/fonts에 저장
 * (pdf-lib + fontkit은 TTC 컬렉션을 직접 embed할 수 없어 단일 폰트가 필요)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT_DIR = join(ROOT, 'public', 'fonts');
mkdirSync(OUT_DIR, { recursive: true });

function extract(srcTtc, fontIdx, outPath) {
  const buf = readFileSync(srcTtc);
  const numFonts = buf.readUInt32BE(8);
  if (fontIdx >= numFonts) throw new Error(`font index ${fontIdx} >= numFonts ${numFonts}`);
  const off0 = buf.readUInt32BE(12 + fontIdx * 4);
  const numTables = buf.readUInt16BE(off0 + 4);

  const tables = [];
  for (let t = 0; t < numTables; t++) {
    const rec = off0 + 12 + t * 16;
    tables.push({
      tag: buf.toString('ascii', rec, rec + 4),
      checksum: buf.readUInt32BE(rec + 4),
      off: buf.readUInt32BE(rec + 8),
      len: buf.readUInt32BE(rec + 12),
    });
  }
  const headerSize = 12 + numTables * 16;
  let cursor = headerSize;
  const newTables = tables.map((t) => {
    const padded = (t.len + 3) & ~3;
    const nt = { ...t, newOff: cursor };
    cursor += padded;
    return nt;
  });
  const out = Buffer.alloc(cursor);
  buf.copy(out, 0, off0, off0 + 4); // sfnt version
  out.writeUInt16BE(numTables, 4);
  out.writeUInt16BE(16, 6);
  out.writeUInt16BE(4, 8);
  out.writeUInt16BE(0, 10);
  newTables.forEach((t, i) => {
    const rec = 12 + i * 16;
    out.write(t.tag, rec, 'ascii');
    out.writeUInt32BE(t.checksum, rec + 4);
    out.writeUInt32BE(t.newOff, rec + 8);
    out.writeUInt32BE(t.len, rec + 12);
    buf.copy(out, t.newOff, t.off, t.off + t.len);
  });
  writeFileSync(outPath, out);
  console.log(`${outPath}: ${(out.length / 1024 / 1024).toFixed(1)}MB, ${numTables} tables`);
}

const CANDIDATES = [
  { src: 'C:/Windows/Fonts/YuGothR.ttc', idx: 0, out: 'YuGothic-Regular.ttf' },
  { src: 'C:/Windows/Fonts/meiryo.ttc', idx: 0, out: 'meiryo-regular.ttf' },
  { src: 'C:/Windows/Fonts/msgothic.ttc', idx: 0, out: 'msgothic-regular.ttf' },
];

let done = false;
for (const c of CANDIDATES) {
  if (!existsSync(c.src)) continue;
  try {
    extract(c.src, c.idx, join(OUT_DIR, c.out));
    done = true;
    break; // 하나면 충분
  } catch (e) {
    console.log(`skip ${c.src}: ${e.message}`);
  }
}
if (!done) console.log('추출 가능한 일본어 TTC 폰트가 없습니다. NotoSansJP를 public/fonts에 수동 배치하세요.');
