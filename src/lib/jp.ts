/**
 * jp.ts — 結果画面の完全日本語化辞書
 * 엔진이 내보내는 한글 필드( kor, tenGod.name, sinsal.name/description, element )를
 * 모두 일본어(한자 + 히라가나 읽기 + 쉬운 설명)로 변환한다.
 * 이 파일에 한글 표기는 일절 노출하지 않는다.
 */

// ── 천간 ──
export const STEM_JA: Record<string, { kanji: string; kana: string; eto: string }> = {
  "갑": { kanji: "甲", kana: "こうのてんかん", eto: "きのえ（甲）" },
  "을": { kanji: "乙", kana: "おつのてんかん", eto: "きのと（乙）" },
  "병": { kanji: "丙", kana: "へいのてんかん", eto: "ひのえ（丙）" },
  "정": { kanji: "丁", kana: "ていのてんかん", eto: "ひのと（丁）" },
  "무": { kanji: "戊", kana: "ぼのてんかん", eto: "つちのえ（戊）" },
  "기": { kanji: "己", kana: "きのてんかん", eto: "つちのと（己）" },
  "경": { kanji: "庚", kana: "こうのてんかん", eto: "かのえ（庚）" },
  "신": { kanji: "辛", kana: "しんのてんかん", eto: "かのと（辛）" },
  "임": { kanji: "壬", kana: "じんのてんかん", eto: "みずのえ（壬）" },
  "계": { kanji: "癸", kana: "けいのてんかん", eto: "みずのと（癸）" },
};

// ── 지지 ──
export const BRANCH_JA: Record<string, { kanji: string; zodiac: string; kana: string }> = {
  "자": { kanji: "子", zodiac: "ね（鼠）", kana: "し" },
  "축": { kanji: "丑", zodiac: "うし（牛）", kana: "ちゅう" },
  "인": { kanji: "寅", zodiac: "とら（虎）", kana: "いん" },
  "묘": { kanji: "卯", zodiac: "う（兎）", kana: "ぼう" },
  "진": { kanji: "辰", zodiac: "たつ（辰）", kana: "しん" },
  "사": { kanji: "巳", zodiac: "み（蛇）", kana: "し" },
  "오": { kanji: "午", zodiac: "うま（馬）", kana: "ご" },
  "미": { kanji: "未", zodiac: "ひつじ（羊）", kana: "み" },
  "신": { kanji: "申", zodiac: "さる（猿）", kana: "しん" },
  "유": { kanji: "酉", zodiac: "とり（鳥）", kana: "ゆう" },
  "술": { kanji: "戌", zodiac: "いぬ（犬）", kana: "じゅつ" },
  "해": { kanji: "亥", zodiac: "い（猪）", kana: "がい" },
};

// ── 오행 ── 사주에서는 오행을「気」로 부르는 것이 일반적（「心/마음」이 아님）
export const ELEMENT_JA: Record<string, { kanji: string; kana: string; color: string; desc: string }> = {
  "목": { kanji: "木", kana: "もく", color: "#43A047", desc: "成長と創造のエネルギー" },
  "화": { kanji: "火", kana: "か", color: "#E53935", desc: "情熱と表現のエネルギー" },
  "토": { kanji: "土", kana: "ど", color: "#F9A825", desc: "安定と信頼のエネルギー" },
  "금": { kanji: "金", kana: "ごん", color: "#8D9AA5", desc: "決断と秩序のエネルギー" },
  "수": { kanji: "水", kana: "すい", color: "#1E88E5", desc: "知性と柔軟さのエネルギー" },
};

// ── 십성(十神) — 랜딩·결과 공통 일본어 명칭 ──
export const TEN_GOD_JA: Record<string, { ja: string; short: string; desc: string }> = {
  "비견": { ja: "比肩（ひけん）", short: "比肩", desc: "自立心と仲間運。自分の力で道を切り開く気質" },
  "겁재": { ja: "劫財（ごうざい）", short: "劫財", desc: "行動力と競争心。大胆に動ける反面、出費には注意が必要な気質" },
  "식신": { ja: "食神（しょくじん）", short: "食神", desc: "表現力と趣味の楽しみを生み出す才能のある気質" },
  "상관": { ja: "傷官（しょうかん）", short: "傷官", desc: "才能・個性・反骨心。人を魅了する表現力の気質" },
  "편재": { ja: "偏財（へんざい）", short: "偏財", desc: "つかみどころのない大きな金運。投資や事業に向く財運" },
  "정재": { ja: "正財（せいざい）", short: "正財", desc: "コツコツ積む安定した金運。堅実な財運" },
  "편관": { ja: "偏官（へんかん）", short: "偏官", desc: "押し寄せる試練と責任の中で鍛えられ、強くなる運" },
  "정관": { ja: "正官（せいかん）", short: "正官", desc: "名誉・地位・規律。信頼される立場を得る運" },
  "편인": { ja: "偏印（へんいん）", short: "偏印", desc: "直感力と特殊な才能・学問。独自の世界を持つ運" },
  "정인": { ja: "印綬（いんじゅ）", short: "印綬", desc: "学問・保護・名誉。支えられ育つ運" },
};

// ── 십이운성 ──
export const TWELVE_STAGE_JA: Record<string, string> = {
  "장생": "長生（誕生・はじまり）", "목욕": "沐浴（洗練・魔除け）", "관대": "冠帯（社会への一歩）",
  "건록": "建禄（自立・力の充実）", "제왕": "帝旺（絶頂・最盛期）", "쇠": "衰（穏やかな下降）",
  "병": "病（休養・見直し）", "사": "死（転換・リセット）", "묘": "墓（貯蔵・完成）",
  "절": "絶（空っぽ・新しい種）", "태": "胎（宿り・準備）", "양": "養（育ち・回復）",
};

// ── 신살 ──
export const SINSAL_JA: Record<string, { ja: string; typeJa: "吉星" | "凶星"; descJa: string }> = {
  "천을귀인": { ja: "天乙貴人（てんおつきじん）", typeJa: "吉星", descJa: "大きな助けになりやすい貴人の星。ピンチのときに助けてくれる人が現れやすいといわれる" },
  "천덕귀인": { ja: "天徳貴人（てんとくきじん）", typeJa: "吉星", descJa: "天の徳に守られる星。悪運を穏やかに流してくれる" },
  "월덕귀인": { ja: "月徳貴人（げっとくきじん）", typeJa: "吉星", descJa: "月の徳の守護星。優しさと慈しみに包まれる穏やかな貴人運" },
  "문창귀인": { ja: "文昌貴人（ぶんしょうきじん）", typeJa: "吉星", descJa: "学問・文章・試験に強い聡明の星。文筆や資格試験で力を発揮" },
  "금여록": { ja: "金輿禄（きんよろく）", typeJa: "吉星", descJa: "快適な移動と財に恵まれる星。車・乗り物との縁が良い" },
  "홍염살": { ja: "紅艶殺（こうえんさつ）", typeJa: "吉星", descJa: "異性から強く愛される華やかな魅力の星。恋愛運・芸能性" },
  "도화살": { ja: "桃花殺（とうかさつ）", typeJa: "凶星", descJa: "魅力的で異性縁が多い星。魅力が強い分、恋の悩みも増える" },
  "역마살": { ja: "驛馬殺（えきばさつ）", typeJa: "凶星", descJa: "移動・旅行・海外の縁が多い星。じっとしていられない活発さ" },
  "화개살": { ja: "華蓋殺（かがいさつ）", typeJa: "吉星", descJa: "学問・芸術・宗教の才能と孤独を併せ持つ星。独自の世界観" },
  "양인살": { ja: "羊刃殺（ようじんさつ）", typeJa: "凶星", descJa: "鋭い決断力と闘争心の星。強い代わりに癖が出やすい" },
  "괴강살": { ja: "魁罡殺（かいごうさつ）", typeJa: "凶星", descJa: "極めて強い性格と指導力の星。リーダー気質、頑固さに注意" },
};

// ── 공망 (지지 kor → 일본어) ──
export const VOID_JA: Record<string, string> = {
  "자": "子（ね）", "축": "丑（うし）", "인": "寅（とら）", "묘": "卯（う）",
  "진": "辰（たつ）", "사": "巳（み）", "오": "午（うま）", "미": "未（ひつじ）",
  "신": "申（さる）", "유": "酉（とり）", "술": "戌（いぬ）", "해": "亥（い）",
};

// ── 용신 요약 문장 (한글 포함 시 치환용) ──
export const ELEMENT_SENTENCE_JA: Record<string, string> = {
  "목": "木（成長と創造のエネルギー）",
  "화": "火（情熱と表現のエネルギー）",
  "토": "土（安定と信頼のエネルギー）",
  "금": "金（決断と秩序のエネルギー）",
  "수": "水（知性と柔軟さのエネルギー）",
};

/** 한글이 섞인 임의 문자열에서 한글(가-힣)이 하나라도 있으면 true */
export function containsHangul(text: string): boolean {
  return /[\uac00-\ud7a3]/.test(text);
}

/** 일본어 기본 통화 표기 */
export const yen = (n: number) => "¥" + n.toLocaleString("en-US");
