/**
 * dedupe-landing.mjs
 * 랜딩페이지의 눈에 보이는 슬롯(히어로 10 + 요금제 8 + 매거진 썸네일 5)에서
 * 제목 중복을 제거하고 주제에 맞는 고유 타이틀로 리맵한다.
 * 카드 배열 내부의 중복(m:"이별사주" x2 등)은 항상 제목→첫 mp4 조회라
 * 화면상 중복이 아니므로 유지한다. (사용자 혼동 방지용 검증 리포트 출력)
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../public/landing.html', import.meta.url);
let s = readFileSync(FILE, 'utf8');

// ── 리맵 계획: [찾을 원문, 바꿀 문장] ─────────────────────────────
const REPLACEMENTS = [
  // hero 슬라이드 (v=비디오 타이틀, g=gif 타이틀)
  ['{v:"길흉화복",g:"길흉화복지아이",cap:"吉凶禍福', '{v:"전통사주 월간",g:"길흉화복지아이",cap:"吉凶禍福'],
  ['{v:"사주종합",g:"사주종합지아이",cap:"一生四柱', '{v:"사주종합최상위",g:"사주종합지아이",cap:"一生四柱'],
  ['{v:"임신자녀운",g:"임신자녀운지아이",cap:"子宝運', '{v:"임신자녀운",g:"자녀운세지아이",cap:"子宝運'],
  // 요금제 카드 (m=미디어 타이틀)
  ["id:'saju-light'", null, "m:'사주종합'", "m:'사주종합최상위1'"],
  ["id:'saju-full'", null, "m:'재물운사주'", "m:'재물운사주1'"],
  ["id:'saju-monthly'", null, "m:'흉살막고 복마놀'", "m:'전통사주 월간'"],
  ["id:'saju-yearly'", null, "m:'길흉화복'", "m:'악연피하는사주'"],
  // 2차 정리: 요금제 ↔ 히어로 교차 중복 제거 (mp4 우선)
  ["id:'saju-standard'", null, "m:'귀인사주'", "m:'사주종합관계'"],
  ["id:'saju-premium'", null, "m:'전통사주월간'", "m:'길흉화복'"],
  ["id:'saju-compat'", null, "m:'커플궁합2'", "m:'커플궁합'"],
  ["id:'saju-monthly'", null, "m:'전통사주 월간'", "m:'올해운세'"],
  // 매거진 썸네일
  ['var MG_THUMBS=["재테크","자미두수운세","도화살","전통사주월간","커리어이직사주"];',
   'var MG_THUMBS=["재테크카리나","자미두수운","도화살","전통사주","커리어사주"];'],
];

let applied = 0;
for (const rep of REPLACEMENTS) {
  if (rep.length === 2) {
    const [from, to] = rep;
    if (s.includes(from)) { s = s.replace(from, to); applied++; }
    else console.error('MISS(pair):', from.slice(0, 60));
  } else {
    const [anchor, , from, to] = rep;
    const ai = s.indexOf(anchor);
    if (ai === -1) { console.error('MISS(anchor):', anchor); continue; }
    const end = s.indexOf('},', ai);
    const seg = s.slice(ai, end);
    if (!seg.includes(from)) { console.error('MISS(in-seg):', anchor, from); continue; }
    s = s.slice(0, ai) + seg.replace(from, to) + s.slice(end);
    applied++;
  }
}
writeFileSync(FILE, s);
console.log('applied:', applied, '/', REPLACEMENTS.length);

// ── 검증: 히어로/요금제/매거진 슬롯 추출 후 전역 중복 검사 ──────────
global.window = {};
const mapMod = await import('../public/media-map.js').catch(() => null);
// media-map.js는 window 전역에 ASSETS를 심는 IIFE 형식 → 재평가 필요
const code = readFileSync(new URL('../public/media-map.js', import.meta.url), 'utf8');
(new Function('window', code))(global.window);
const M = global.window.ASSETS.media;

function extractHero(src) {
  const start = src.indexOf('var HERO=[');
  const end = src.indexOf('];', start);
  const seg = src.slice(start, end);
  return [...seg.matchAll(/v:"([^"]+)",g:"([^"]+)"/g)].map(m => ({ v: m[1], g: m[2] }));
}
function extractPricing(src) {
  const start = src.indexOf('var PRICING=[');
  const end = src.indexOf('\n];', start);
  const seg = src.slice(start, end);
  return [...seg.matchAll(/id:'([^']+)'[\s\S]*?m:'([^']+)'/g)].map(m => ({ id: m[1], m: m[2] }));
}
function extractMG(src) {
  const m = src.match(/var MG_THUMBS=\[([^\]]+)\]/);
  return m ? m[1].split(',').map(x => x.replace(/"/g, '')) : [];
}

const hero = extractHero(s), pricing = extractPricing(s), mg = extractMG(s);
const slots = [];
for (const h of hero) { slots.push(['hero.v', h.v]); slots.push(['hero.g', h.g]); }
for (const p of pricing) slots.push(['pricing:' + p.id, p.m]);
mg.forEach((t, i) => slots.push(['mg#' + i, t]));

let fail = 0;
const seen = new Map();
for (const [slot, title] of slots) {
  if (seen.has(title)) { console.error('DUP!', title, slot, 'also', seen.get(title)); fail++; }
  seen.set(title, slot);
  const hit = M[title];
  if (!hit) { console.error('MISSING asset:', title, slot); fail++; continue; }
  if (!hit.mp4) console.warn('no-mp4 (falls back to gif/img):', title, slot);
}
console.log('---');
console.log('visible slots:', slots.length, '| unique titles:', seen.size, '| failures:', fail);
if (fail === 0) console.log('✅ ALL VISIBLE SLOTS UNIQUE AND RESOLVED');
