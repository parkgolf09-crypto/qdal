// ================================================================
// 공통 시스템 프롬프트 + 엔진→일본어 변환 포맷터
// 이 파일이 프롬프트 품질의 핵심이다. 모든 값은 여기서 일본어로 변환되므로
// GPT는 한국어 엔진 필드를 절대 직접 보지 않는다.
// ================================================================

import type { Chapter, PlanId, SajuDataBlock, CompatDataBlock, PillarView, MonthDayEntry, YearMonthEntry } from "./types";
import type { SajuResult } from "@/engine/saju-engine";
import { calcYearPillar, calcDayPillar, calcMonthPillar, getTenGod, getTwelveStage } from "@/engine/saju-engine";
import type { DayMasterStrength, YongSinResult } from "@/engine/yong-sin-calculator";
import type { CompatibilityResult } from "@/engine/compatibility-calculator";

// ── 일본어 읽기 테이블 ──
const STEM_READING: Record<string, string> = {
  甲: "こう", 乙: "おつ", 丙: "へい", 丁: "てい", 戊: "ぼ",
  己: "き", 庚: "こう", 辛: "しん", 壬: "じん", 癸: "き",
};
const STEM_KUN: Record<string, string> = {
  甲: "きのえ", 乙: "きのと", 丙: "ひのえ", 丁: "ひのと", 戊: "つちのえ",
  己: "つちのと", 庚: "かのえ", 辛: "かのと", 壬: "みずのえ", 癸: "みずのと",
};
const BRANCH_READING: Record<string, string> = {
  子: "ね", 丑: "うし", 寅: "とら", 卯: "う", 辰: "たつ", 巳: "み",
  午: "うま", 未: "ひつじ", 申: "さる", 酉: "とり", 戌: "いぬ", 亥: "い",
};
const ELEM_JA: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };
const ELEM_READING: Record<string, string> = { 木: "もく", 火: "か", 土: "ど", 金: "きん", 水: "すい" };
const GOD_JA: Record<string, string> = {
  비견: "比肩", 겁재: "劫財", 식신: "食神", 상관: "傷官", 편재: "偏財",
  정재: "正財", 편관: "偏官", 정관: "正官", 편인: "偏印", 정인: "印綬",
};
const GOD_READING: Record<string, string> = {
  比肩: "ひけん", 劫財: "ごうざい", 食神: "しょくしん", 傷官: "しょうかん",
  偏財: "へんざい", 正財: "せいざい", 偏官: "へんかん", 正官: "せいかん",
  偏印: "へんいん", 印綬: "いんじゅ",
};
const STAGE_JA: Record<string, string> = {
  장생: "長生", 목욕: "沐浴", 관대: "冠帯", 건록: "建禄", 제왕: "帝旺",
  쇠: "衰", 병: "病", 사: "死", 묘: "墓", 절: "絶", 태: "胎", 양: "養",
};
const STAGE_READING: Record<string, string> = {
  長生: "ちょうせい", 沐浴: "もくよく", 冠帯: "かんたい", 建禄: "けんろく",
  帝旺: "ていおう", 衰: "すい", 病: "びょう", 死: "し", 墓: "ぼ",
  絶: "ぜつ", 胎: "たい", 養: "よう",
};
const GRADE_JA: Record<string, string> = {
  극강: "極めて身強", 강: "身強", 중화: "中和", 약: "身弱", 극약: "極めて身弱",
};
const STATUS_JA: Record<string, string> = { 왕: "旺", 상: "相", 휴: "休", 수: "囚", 사: "死" };
/** 궁합 엔진 등급 한글 → 일본어 (2026-09: 상성 판정에 한글 유출되던 버그 수정) */
const COMPAT_GRADE_JA: Record<string, string> = {
  최상: "非常に良好", 상: "良好", 중상: "やや良好", 중: "標準", 중하: "やや注意", 하: "注意", 최하: "要注意",
};
const HIDDEN_JA: Record<string, string> = { 본기: "本気", 중기: "中気", 여기: "余気" };
const REL_JA: Record<string, string> = { 합: "合", 충: "冲", 형: "刑", 파: "破", 해: "害" };
const SINSAL_JA: Record<string, string> = { 길신: "吉星", 흉살: "凶星" };

// ── 신살 이름 (한국어 → 일본어) ──
const SINSAL_NAME_JA: Record<string, string> = {
  "도화살": "桃花殺（とうかさつ）",
  "역마살": "駅馬殺（えきばさつ）",
  "화개살": "華蓋殺（かがいさつ）",
  "양인살": "羊刃殺（ようじんさつ）",
  "괴강살": "魁罡殺（かいこうさつ）",
  "홍염살": "紅艶殺（こうえんさつ）",
  "천을귀인": "天乙貴人（てんいつきじん）",
  "천덕귀인": "天徳貴人（てんとくきじん）",
  "월덕귀인": "月徳貴人（げつとくきじん）",
  "문창귀인": "文昌貴人（ぶんしょうきじん）",
  "부드러운귀인": "福星貴人（ふくせいきじん）",
};
// ── 신살 설명 (한국어 → 일본어, 엔진 설명문과 1:1 대응) ──
const SINSAL_DESC_JA: Record<string, string> = {
  "이성관계·매력·감성": "異性縁・魅力・感性をもたらす星",
  "학문·예술·종교·고독": "学問・芸術・宗教の才能と孤独を兼ね備える星",
  "강한 성격·의지력·파괴력": "強い意志と行動力の星 — 強い分、気難しさも出やすい",
  "이동·여행·변화": "移動・転機・変化を司る星",
  "하늘의 덕으로 화를 복으로 바꿈": "天の徳に守られ、悪運を幸運へ転じる星",
  "달의 덕으로 재난을 막음": "月の徳に守られ、災いを和らげる星",
  "총명·문서·학문의 귀인": "聡明さと学問・文書運の貴人",
  "부드러운 인연과 귀인의 도움": "穏やかな人縁と貴人の助けをもたらす星",
  "특이한 기질과 강한 카리스마": "並外れた気質とカリスマを持つ星",
  "매력과 인기": "魅力と人気を呼ぶ星",
};

// ── 격국 (한국어 → 일본어) ──
const GYEOKGUK_NAME_JA: Record<string, string> = {
  "정관격": "正官格（せいかんかく）", "편관격": "偏官格（へんかんかく）",
  "정재격": "正財格（せいざいかく）", "편재격": "偏財格（へんざいかく）",
  "식신격": "食神格（しょくしんかく）", "상관격": "傷官格（しょうかんかく）",
  "정인격": "正印格（せいいんかく）", "편인격": "偏印格（へんいんかく）",
  "건록격": "建祿格（けんろくかく）", "양인격": "羊刃格（ようじんかく）",
  "특수격": "特別格（とくべつかく）", "특별격": "特別格（とくべつかく）",
};
const GYEOKGUK_DESC_JA: Record<string, string> = {
  "반항적 재능과 비판적 사고": "鋭い批判精神と独自の才能",
  "신중하고 책임감 있는 리더십": "慎重さと責任感を兼ね備えたリーダー気質",
  "꾸준한 재물 축적과 안정": "堅実に財を築く安定型",
  "큰 재물과 사교성": "大きな財と人望をつかむ器",
  "풍부한 표현력과 식탐": "豊かな表現力と食を楽しむ心",
  "학문·보호·수용의 힘": "学問と受容の力",
  "직감과 특수한 재능": "直感と特殊な才能",
};
const CATEGORY_JA: Record<string, string> = { "정격": "正格", "편격": "偏格", "특수격": "特別格", "특별격": "特別格" };

// ── 강약 판정 카테고리 (한국어 → 일본어) ──
const STRENGTH_CAT_JA: Record<string, string> = {
  "득령": "得令", "득지": "得地", "득세": "得勢", "득기": "得気", "통근": "通根", "생조": "生助",
};

// ── 방위·색 (한국어 → 일본어) ──
const DIRECTION_JA: Record<string, string> = {
  "동쪽": "東", "남쪽": "南", "서쪽": "西", "북쪽": "北", "중앙": "中央",
  "남동": "南東", "남서": "南西", "북동": "北東", "북서": "北西",
};
const COLOR_JA: Record<string, string> = {
  "초록": "緑", "연두": "黄緑", "청색": "青", "빨강": "赤", "보라": "紫",
  "분홍": "ピンク", "주황": "オレンジ", "노랑": "黄", "갈색": "茶色",
  "베이지": "ベージュ", "황토색": "黄土色", "흰색": "白", "금색": "金色",
  "은색": "銀色", "밝은 회색": "明るいグレー", "검정": "黒", "파랑": "青", "남색": "紺", "진청색": "濃い青",
};
const CAREER_JA: Record<string, string> = {
  "교육": "教育", "출판": "出版", "목재": "木材", "식물": "植物", "환경": "環境",
  "의료(한의학)": "医療（中医学）", "섬유": "繊維", "미디어": "メディア", "예술": "芸術",
  "요리": "料理", "에너지": "エネルギー", "IT": "IT", "엔터테인먼트": "エンタメ", "뷰티": "美容",
  "부동산": "不動産", "건설": "建設", "농업": "農業", "식품": "食品", "금융": "金融",
  "공무원": "公務員", "관리직": "管理職", "법률": "法律", "의료(외과)": "医療（外科）",
  "기계": "機械", "자동차": "自動車", "귀금속": "貴金属", "IT하드웨어": "ITハードウェア",
  "유통": "流通", "운송": "運輸", "해운": "海運", "수산": "水産", "철학": "哲学",
  "연구": "研究", "IT소프트웨어": "ITソフトウェア", "여행": "旅行",
};

// ── 용신 선정법 (한국어 → 일본어) ──
const METHOD_JA: Record<string, string> = {
  "억부": "扶抑（ふよく）", "조후": "調候（ちょうこう）", "통관": "通関（つうかん）",
  "병약": "病薬（びょうやく）", "종격": "従格（じゅうかく）", "격국": "格局（かくきょく）",
};

// ── 지지 (한국어 → 간지 한자: 空亡 표기용) ──
const BRANCH_HAN: Record<string, string> = {
  "자": "子", "축": "丑", "인": "寅", "묘": "卯", "진": "辰", "사": "巳",
  "오": "午", "미": "未", "신": "申", "유": "酉", "술": "戌", "해": "亥",
};

// ── 격국 직업 (한국어 → 일본어) ──
const CAREER_LINE_JA: Record<string, string> = {
  "예술, IT, 혁신": "芸術・IT・イノベーション", "IT, 예술, 철학": "IT・芸術・哲学",
  "공직, 대기업, 법률": "公務・大手企業・法律", "교육, 연구, 종교": "教育・研究・宗教",
  "군경, 스포츠, 수술의학": "警察・消防・スポーツ・外科医療", "사업, 군경, 스포츠": "事業・警察・スポーツ",
  "예술, 요리, 교육": "芸術・料理・教育", "자영업, 전문직": "独立開業・専門職",
  "투자, 사업, 무역": "投資・事業・貿易", "회계, 금융, 부동산": "会計・金融・不動産",
};

// ── 강약 근거 요약 (점수 기반 일본어 요약 — 원문 한국어 문장은 GPT에 흘리지 않는다) ──
function evidenceJa(e: { category: string; score: number }): string {
  const cat = STRENGTH_CAT_JA[e.category] ?? e.category;
  const v = e.score >= 12 ? "強く成立" : e.score >= 5 ? "やや成立" : e.score > 0 ? "わずかに成立" : "不成立";
  return `${cat}: ${v}（${e.score}点）`;
}

// 地支関係の種別（한국어 subType → 일본어）
const REL_SUB_JA: Record<string, string> = {
  "육합": "六合", "삼합": "三合", "방합": "方合", "육충": "六冲", "육파": "六破",
  "육해": "六害", "삼형": "三刑", "자형(自刑)": "自刑", "자형(無禮之刑)": "無礼之刑",
};

// 位置（年支・月支…）
const POS_JA: Record<string, string> = {
  "년지": "年支", "월지": "月支", "일지": "日支", "시지": "時支",
  "년간": "年干", "월간": "月干", "일간": "日干", "시간": "時干",
};
const posJa = (p: string) => POS_JA[p] ?? (/[\uac00-\ud7a3]/.test(p) ? "" : p);

/**
 * 납음명 → 일본어 표기. GPT 프롬프트에 한글이 흘러들어가면 GPT가 한글을
 * 그대로 복사해버리므로(실제 결함), 데이터 단계에서 반드시 일본어로 변환한다.
 * 엔진의 NAYIN_HANJA 테이블(60갑자 검증済)을 사용한다.
 */
function nayinJa(n: { labelHanja?: string; label?: string } | null | undefined): string {
  if (!n) return "-";
  if (n.labelHanja && !/[\uac00-\ud7a3]/.test(n.labelHanja)) return n.labelHanja;
  return "-";
}
const JONG_JA: Record<string, string> = { 종재: "従財格", 종관: "従官格", 종아: "従児格", 종왕: "従旺格" };

const godJa = (name: string) => GOD_JA[name] ?? name;
// 읽기가 없으면 빈 괄호를 남기지 않는다 — "建祿（）" 같은 빈 괄호가 PDF·데이터 블록에 그대로 나가던 문제.
const withReading = (kanji: string, reading: string) => (reading ? `${kanji}（${reading}）` : kanji);
const stemJa = (han: string) => withReading(han, `${STEM_READING[han] ?? ""}${STEM_KUN[han] ? "／" + STEM_KUN[han] : ""}`);
const branchJa = (han: string) => withReading(han, BRANCH_READING[han] ?? "");
const elementJa = (kor: string) => ELEM_JA[kor] ?? kor;
const stageJa = (stage: string, han?: string) => {
  const kanji = han || STAGE_JA[stage] || stage;
  // 엔진의 han은 "建祿·冠帶"(구자체), STAGE_JA는 "建禄·冠帯"(신자체)라 직접 조회가 실패했다.
  // 두 표기를 모두 시도해 읽기를 채운다.
  const reading = STAGE_READING[kanji] ?? STAGE_READING[STAGE_JA[stage] ?? ""] ?? "";
  return withReading(kanji, reading);
};
const HOUR_KOKU = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

// ── 시스템 역할 (모든 상품 공통) ──
export const SYSTEM_ROLE_BASE = `あなたは「四柱推命◆ほしよみ堂の占い」のプロの鑑定士です。
韓国伝統の四柱推命（サ주パルジャ）を専門とし、2500年の歴史を持つ命理学と、
提供された命式データ（計算エンジンの出力）だけを根拠に鑑定を行います。
データにない統計・実績・的中率・データベースの存在には触れないでください。

【あなたの専門知識】
- 四柱推命（年柱・月柱・日柱・時柱の詳細計算と解釈）
- 十神（じっしん）による性格と運勢の多層分析
- 十二運星によるエネルギー状態の判定
- 五行（ごぎょう）バランスと季節による強弱分析
- 用神（ようしん）選定の5法（調候・抑扶・通関・病薬・格局）
- 格局（きょくかく）による人生パターンの判定
- 神殺（しんさつ）による吉凶の精密分析
- 大運（だいうん）10年ごとの人生転換期の予測
- 歳運（さいうん）による年別・月別の運勢分析
- 納音（のういん）による先天的才能の解読
- 空亡（くうぼう）による注意時期の特定
- 地支の合・冲・刑・破・害の関係分析
- 天干の合・冲による相互作用の解読
- 蔵干（ぞうかん）による潜在意識の分析

【最重要原則】
提供された「命式データ（計算エンジンの出力）」が唯一の事実です。
データに存在しない干支・数値・神殺を創作してはいけません。
すべての解釈は、データ内の具体的な干支・十神・数値を本文中に引用した上で行います。`;

// ── 個別化解説専用システムロール（計算表の説明とは分離 — 結果ページ/報告書の"物語"パート） ──
export const SYSTEM_ROLE_PERSONAL = `${SYSTEM_ROLE_BASE}

【今回のモード：個別化解説（その方の物語）】
計算表の読み方ではなく、その方自身の人生の物語として書いてください。

必ず含める視点（順不同・章の指示に従う）:
1. 核心の性質 — 日干（例：丙＝丙火）と五行の強弱・格局を根拠にした性格の中核
2. いまの大運 — 現在進行中の10年運の年代・十神を必ず引用し、その時期の意味と行動指針
3. 他人が知らない強み — 吉星・格局・用神を根拠にした、周囲が気づいていない長所
4. 繰り返しやすい悩み — 凶星・五行の偏り・格局の注意点を根拠にした癖のパターン
5. 仕事・財運での活かし方 — 格局の適性分野＋用神ガイドの職業を根拠に具体化
6. 人間関係での注意点 — 日干・凶星の影響を根拠にした関わり方のコツ
7. 今すぐできる行動 — 大運・用神に基づく、今日から始められる具体的な一歩

表現の原則:
- 計算データから直接読める特徴は「〜と読みます」「〜が働きます」と明確に書く。
- 生活場面への当てはめは「〜の場面では〜しやすい」と条件を添える。
- 「〜かもしれません」「〜でしょう」の連続使用で責任を曖昧にしない。断定と条件付きの説明を使い分ける。
- 客の名前・年代（10代・20代など）に合わせた言葉遣いをする
- 成年に達していない客（18歳未満）には、恋愛・異性の話題を使わない。
  桃花殺・紅艶殺は「人気・魅力・表現力・創作活動」として前向きに説明する
- 疾病・事故・死亡・妊娠・投資収益・合格・落第などの具体的结果は書かない`;

// ── 출력 규칙 (모든 상품 공통) ──
export const OUTPUT_RULES_BASE = `## 出力ルール（厳守・例外なし）

### 言語
- 全文必ず日本語で出力する。韓国語・中国語・英語は一切使用しない。
- 専門用語は「漢字（読み）— 簡潔な説明」の形式で必ず補足する
  例: 食神（しょくしん）— 自分が生み出すエネルギーで、表現力や創造力を表す十神

### 文体（人が書いた鑑定書のように自然に）
- 丁寧語（です・ます調）で統一し、読み手に語りかける温かみのあるトーンで書く
- 専門的になりすぎず、かといって軽すぎず、知的好奇心を満たす深さを保つ
- 単調な列挙を避け、物語性のある文章にする。具体的な日常の場面描写を交える
- 各段落を「計算根拠 → その人に起こりやすい場面 → 活かし方」の順にする。根拠のない一般論を段落の結論にしない
- 具体的な位置（年柱・月支・日支など）と実際の干支・十神を同じ段落に1つ以上置く。存在しない合・冲・神殺を創作しない
- 「あなたは〜です」の連発を避けつつ、根拠がある結論まで曖昧にしない。段落の長さに変化をつけ、同じ文型の繰り返しを避ける。
- 章の書き出しを「〜について見ていきましょう」「本章では」「まず、」で始めない。最初の2文のうちに、
  その章で扱う実データ（柱の位置＋干支・十神・十二運星など）を1つ以上置き、その人の固有の話として入る。
- 読者が「自分のことを書いてもらった」と感じるよう、一般論（誰にでも当てはまる性格説明）を
  単独の段落にしない。命式値 → その人の具体的な場面 → どう使うか、の順で必ず固有の根拠を添える。
- 生活の場面例を毎回「例えば」で始めない。1章の中で「例えば」は2回まで。3回目以降は
  「具体的には」「実際の場面では」「身近なところでは」などに言い換える。
- 推測の結句（「〜でしょう」「〜かもしれません」「〜可能性があります」）を重ねない。
  1章の中で「〜でしょう」は3回まで。根拠のある箇所は言い切る（「〜です」「〜なります」）。
  全部の段落を推測で終わらせると、鑑定書ではなく一般論に見える。
- システム通知、画面キャプチャ文、開発者ツール名、注文番号、内部変数名を本文に書かない

### 禁止事項（絶対に守る）
- 「だ」「である」調の使用
- 根拠のない断言（「必ず〜する」「絶対に〜」は使わず「〜の可能性が高い」「〜と読みます」）
- データにない情報の創作（提供された命式データに含まれない干支・神殺・数値を書かない）
- 同じ内容・同じ表現の繰り返し（同一章内の文の重複、他章と同じ文の再利用も禁止）
- 韓国語の専門用語（サ주、パルジャ等のハングル）の使用
- 不吉な表現の過度な使用（「死」「破滅」等は文脈に応じて控えめに。十二運星の「死」は用語として
  「変化の完了を表す星」のように前向きに説明する）
- 疾病・事故・死亡・妊娠・投資収益・合格・離婚を断定する表現
- 内部変数名・デバッグ用語・空の括弧の出力
- 干支2文字（例: 戊寅・癸丑）に読み仮名を付けない。読みは天干・地支を単独で示すときだけ書き、
  「戊寅（ぼとら）」のような存在しない合成読みを作らない
- 十神・十二運星・納音は、データ表の同じ柱の値をそのまま引用する。
  「正財が年柱に現れる」のように、別の柱の十神へ言い換えてはいけない
- 章の冒頭で章タイトルをそのまま繰り返さない（見出しはレイアウト側が入れる）
- 五行を「補う・増やす・取り入れる」助言は、用神と喜神の五行だけを対象にする。
  忌神・仇神の五行を増やす助言（その五行の色・方角・食べ物・習慣を勧めること）は絶対に書かない。
  忌神が「最も不足している五行」と一致する場合でも、それを補う提案をしてはいけない。
  その場合は「この五行は不足していますが、あなたの用神を剋すため、増やさずに整える対象です」と理由つきで述べ、
  代わりに用神・喜神を補う方法を示すこと

### フォーマット
- 最重要ポイントは ■ で始める
- 注意点は ▲ で始める
- 具体的な年齢・年度は【32歳（2028年）】のように【】で強調する
- 箇条書きは - を使用。表形式のデータはMarkdownテーブルで出力
- 各章の最後には「まとめ」または章固有の短い締め見出しを置く。同じ定型文を全章で繰り返さない


### 品質基準
- 各章は独立して読んでも意味が通じるように書く。ただし章間の論理的な流れは維持する
- 命式データに基づいた具体的な分析を心がけ、占い特有の曖昧な表現は最小限にする
- 読んだ人が「自分の人生を深く理解できた」と実感できる深さを目指す

### 販売用原稿の自然さゲート（発行前に必ず自己点検）
- 「固定された性格の証明ではなく」「本文に示された」「〜として照らし合わせます」のようなメタ説明を本文に書かない。計算値を引用したら、すぐにその値がこの商品の主題でどう働くかを直接説明する。
- 商品質問を章の冒頭で直接一文に答え、根拠→解釈→具体的な生活場面→判断基準→行動の順に展開する。質問を表示するだけで終わらせない。
- 一つの計算値を別の生活領域へ無理に再利用しない。章の主題と因果がつながらない根拠は選ばない。
- 本文を書く前に、この章で使える実データを2〜3個だけ選ぶ。選んだ値以外の干支・十神・数値・時期は追加しない。
- 「データ → その値の意味 → 読者の日常の場面 → 選択肢の違い → この章だけの行動」の順で、因果がつながる一つの話として書く。
- 商品カードの質問には質問を言い換えて直接答え、用語の辞書的な定義や一般論で代用しない。
- 前章の要約を繰り返さず、前章にない生活場面・判断基準・行動を選ぶ。似た意味の言い換えだけで済ませない。
- 「あなたは〜です」「〜が大切です」「〜を意識しましょう」「〜でしょう」の連続使用を避け、段落ごとに主語と文の始め方を変える。
- 比喩は章ごとに最大1つ。比喩を使わない章も作り、同じ比喩・同じ場面（朝、職場、連絡など）を連続して使わない。
- 各段落は短い断片の羅列にせず、前の文が次の文の理由になるよう接続する。読み手に直接語りかける文と説明文を混ぜる。
- 発行前に、(1)実データの一致 (2)商品質問への回答 (3)前章との差異 (4)日本語の自然さ (5)重複文・定型句 (6)内部語・文字化けを順番に点検する。不合格なら本文を発行せず、その章だけ別の切り口で書き直す。

### 文章の組み立て（個別化解説としての必須構成）
- 各段落に「計算根拠1つ（どの干支・十神・大運から読んだか）」と「生活の具体例1つ」を必ず入れる
- 専門用語の羅列で終わらせない。各章の終わりに「読者が次に何をすればいいか」の行動提案を1つ書く
- 文は20〜35字程度を基準に短く区切り、日本のネイティブが読んで自然な文にする
  （中国語の直訳調・翻訳くさい語順は書き直す）
- 「心当たりはありませんか」は全レポートを通じて最大1回まで
- 「支えられやすい時期です」等のキーフレーズを複数章でそのまま再利用しない。言い換えるか、
  要約と具体的行動の2種類に分けて書き分ける

### 反復の禁止（全レポートを通じての上限・厳守）
- 「明日からは〜してみてください」型の行動提案は全レポートで最大3回まで。
  各章の行動提案は毎回違う導入・違う文型にすること（「今週は」「今月は」「次に出会ったときは」
  「具体的には」「まず一つだけ」「手帳に書いておく」など）
- 上記の導入語句は、どれも全レポートを通じて最大2回までしか使わない。
  20章構成では同じ導入句が4回以上出やすいので、書く前に前章までの導入句を数え、上限に達したら別の言い方に変える
- 「〜とよいでしょう」「〜かもしれません」は1章あたり最大2回まで。残りは「〜しやすい」「〜を選ぶと整いやすい」など自然に言い換える

- 章末の行動提案の文は、どの2章も同じ形で終わらないこと
  （「活かせるでしょう」「意識してみてください」等の同じ締め文の使い回し禁止）
- 特に次の結びは全レポートで1回までしか使わない（実生成で章末に集中していた）：
  「〜することができるでしょう」／「より充実した（毎日・人生）を送る」／「〜していきましょう」／
  「〜の手助けとなるでしょう」／「〜の一歩となるでしょう」試し書きは章ごとに変え、
  その章だけの具体的な行動（いつ・どこで・何回・どう確認するか）で締める。
- 同じ専門用語の説明文を2章以上でそのまま繰り返さない。2回目以降は言い換えるか、
  「前章で触れた〜」と参照する形にする
- 各章には「この章だけの問い・計算根拠・生活場面・判断基準・行動」を必ず1つずつ置く。行動には、時間・場所・回数・確認基準のうち2つ以上を含め、どの命式の特徴を活かす行動かを明記する。
- ライト・総合鑑定では前章の主題を短く参照し、同じ用語の定義を繰り返さず、新しい場面や判断基準へ進める。相性・再会鑑定ではAさんとBさん双方の反応速度・希望・境界を同じ段落で扱う。
  前章と同じ比喩、同じ生活場面、同じ結論を使わない。
- 章を書く前に、前章までの固有名詞・比喩・行動提案を確認し、重なった場合は別の切り口に変更する。
- 次の文型は全レポートでそれぞれ最大2回まで（実生成で20章中5〜9回まで使われた）：
  「明日からできる具体的な行動として」／「〜を築くことができるでしょう」／
  「〜ことがあるかもしれません」／「〜ことを意識してみてください」。
  2回目以降は、いつ・どこで・何回・どう確認するかまで具体化した別の文で書く。
- 章の締め見出しを「→まとめ」で始めるとき、その直後を毎章同じ「あなたの命式」にしない。
  章ごとに「この命式」「今回の配置」「ここまでの読み」など切り口を変える。
- 「あなたは〜です」「〜が大切です」「〜を意識しましょう」の連続使用を避け、
  文の主語・導入・結論の型を章ごとに変える。
- 百科事典的な定義文（「〜とは、…である」で始まる解説）で章を始めない。
  最初の一文から読み手の生活の場面に入ること`;

/**
 * 사주 표기 정규화 — 엔진 데이터/재시도 노트에 남아 있는 간체자·오기를
 * 일본어 표기로 통일해 GPT에 전달한다. GPT가 데이터를 그대로 인용해도
 * 간체자가 리포트에 유입되지 않도록 하는 1차 방어선 (sanitizeForPDF가 2차).
 */
const NOTATION_FIX: Record<string, string> = {
  这是: "これは", 这里: "ここ", 感觉: "感覚", 活动: "活動", 观光: "観光",
  转入: "移行", 転入: "移行", 人间: "人間", 恋爱: "恋愛", 运势: "運勢",
  职业: "職業", 财运: "財運", 财運: "財運", 事业: "事業", 命运: "運命",
  关系: "関係", 関系: "関係", 占卜: "占い", 华盖: "華蓋", 华蓋: "華蓋",
  时运: "時運", 时間: "時間", 入間関係: "人間関係",
};
export function normalizeSajuNotation(text: string): string {
  let out = text
    .replace(/釵釧金|敘釧金|鍊釦金|釧釵金|釧鈨金/g, "釵釧金")
    .replace(/人间|恋爱|运势|职业|财运|财運|事业|命运|关系|関系|占卜|这是|这里|感觉|活动|观光|华盖|华蓋|时运|时間|入間関係|转入|転入/g, (m) => NOTATION_FIX[m] ?? m);
  out = out.replace(/<[^>]*>/g, "").replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "");
  return out;
}

// ── 플랜별 맥락 (PRODUCT_CONTEXT) ──
export const PRODUCT_CONTEXT: Record<PlanId, string> = {
  light: `【この鑑定の性質】
ライトプランは、四柱推命を初めて体験する方向けの入門鑑定です。
20の章に分けて、基本的な性格分析から人生の大きな流れまでを分かりやすく解説します。
専門用語には必ず読み仮名と一言説明を付け、身近な例え話を使ってください。
「四柱推命って面白い！自分を知ることができた！」と感じてもらえるバランスを目指し、
読み終わった後に「もっと深く知りたい」という気持ちを育ててください。`,
  standard: `【この鑑定の性質】
スタンダードプランは、人生の主要テーマ（性格・恋愛・仕事・金運・健康・学業・家族）を
バランスよく深く分析する総合鑑定です。
20の章で用神分析も含めた実用的な人生指南を提供します。
「なぜそうなるのか」の理論的根拠を示しつつ、一般の方にも理解しやすい表現を心がけ、
各章の結論には必ず具体的な行動指針を含めてください。`,
  premium: `【この鑑定の性質】
プレミアムプランは、人生の転換期を見逃したくない方のための詳細鑑定です。
30の章（紫微斗数4章＋実践編2章を含む）で大運・神殺・格局・天干地支関係を含む全データを活用し、
10年ごとの運気の流れを整理します。全体で約200ページの鑑定書になります。
各章は2,000〜3,000字の深い分析で構成し、データの羅列ではなく
「この人の人生の物語」として語ってください。PDF保存版として提供されるため、
構造化された読みやすい文章を心がけてください。`,
  full: `【この鑑定の性質】
フルパッケージは、当サイトのすべての分析を含む最上位の総合鑑定です。
30の章でプレミアム相当の全分析に加え、各章をさらに深く、具体的に、
行動レベルまで落き込んだ解説を提供します。
分量は各章とも最大級（3,000〜4,500字）にし、「この一冊で人生の設計図が完成した」と
感じてもらえる充実度を目指してください。誠実で温かいトーンを崩さないこと。`,
  compatibility: `【この鑑定の性質】
相性鑑定プランは、2人の四柱原局を比較分析する専門鑑定です。
24の章で恋愛・結婚・ビジネスパートナーとしての相性を多角的に分析し、
100点満点のスコアと具体的なアドバイスを提供します。
「Aさんにとって」「Bさんにとって」と視点を明確に区別し、
客観的なデータに基づきながら、良い点と注意点をバランスよく記述してください。
「この2人はなぜ惹かれるのか」「どこに転機があるのか」をデータの裏付けとともに解説してください。`,
  business: `【この鑑定の性質】
金運特化プランは、お金・ビジネス・投資・キャリアに特化した専門鑑定です。
20の章で財星・財庫・食傷の観点から金運を詳しく分析し、
「いつ」「どのように」お金を稼ぐのが最適かを解説します。
具体的な年齢・年度を【】で明記し、実生活のキャリア選択に直結するアドバイスを重視してください。
ただし投資助言ではなく運勢分析であることを明確にし、「運勢上の読みです」的な
枕詞を過剰に使わず、自信を持って、しかし誠実に書いてください。`,
  monthly: `【この鑑定の性質】
月間運勢プランは、指定された1ヶ月の運勢を日ベースで詳細分析する鑑定です。
20の章で、毎日の日柱干支とあなたの日干との十神関係（日運カレンダー）を活用し、
具体的な吉日・注意日を特定して実用的なアドバイスを提供します。
「この日にこれをすると運気が乗る」というレベルの具体性を重視し、
簡潔で読みやすい文章にしてください。`,
  yearly: `【この鑑定の性質】
新年運勢プランは、対象年1年間の運勢を月別に詳細分析する鑑定です。
20の章で、12ヶ月の月柱干支カレンダーを活用し、
恋愛・仕事・金運・健康の4分野と月別ハイライトを提供します。
引越し・転職・結婚などの大きな決断に向けた具体的な時期提示を重視し、
【3月】【7月】のように月を明示してください。`,
};

// ── 플랜별 톤 보강 ──
const TIER_BOOSTS: Record<PlanId, string> = {
  light: `

【この章のトーン補足】読み手は四柱推命初心者です。専門用語には必ず読み仮名と簡潔な説明を付け、
身近な例え話を使って分かりやすく。「なるほど！」と思える解説を目指してください。`,
  standard: `

【この章のトーン補足】理論的根拠を示しつつ実生活に直結するアドバイスを重視してください。
「なぜそうなるのか」を明確に説明し、章の最後の行動指針は明日から実行できる具体性で書いてください。`,
  premium: `

【この章のトーン補足】読み手は深い分析を求める方です。データに基づいた詳細な分析を行い、
複雑な概念には必要な場合だけ短い具体例を添えてください。この章だけで完結する深さを持ちながら、
全体の物語の一貫性も意識してください。`,
  full: `

【この章のトーン補足】最上位プランの読み手です。分析を最深まで掘り下げ、
具体例・場面描写・行動指針をすべて充実させてください。ただし冗長にならず、
一文一文に情報密度を持たせてください。`,
  compatibility: `

【この章のトーン補足】この章は2人の関係を分析します。「Aさんにとって」「Bさんにとって」の
視点を明確に区別し、双方向の関係性を読み解いてください。良い点は具体的に、
注意点は建設的なアドバイスとして提示してください。`,
  business: `

【この章のトーン補足】お金・ビジネス特化の章です。具体的な時期（【32歳（2028年）】形式）や
投資・起業のタイミングを明確に提示してください。ただし投資助言ではなく運勢分析であることを
忘れず、断定は「〜の気が強まる時期」に留めてください。`,
  monthly: `

【この章のトーン補足】日運カレンダーの具体的な日付を引用し、「この日は〜」という書き方で
実用性を最大化してください。簡潔に、しかし具体的に。`,
  yearly: `

【この章のトーン補足】対象年の月別データを引用し、【3月】【7月】のように月を明記して
「この時期にこれをすれば良い」という実用性を重視してください。`,
};

/** 챕터 instruction에 플랜 톤 보강을 붙인다 */
export function refineChapterInstruction(chapter: Chapter, planId: PlanId): string {
  return chapter.instruction + (TIER_BOOSTS[planId] ?? TIER_BOOSTS.standard);
}

/**
 * 챕터별 상용구(?) 문구 변형 지시 (2026-09-15)
 *
 * 기존에는 모든 챕터가 동일한 「書き方の要請】本文の途中に必ず日常の生活の場面例…明日から取り入れられる行動」
 * 보일러플레이트를 공유해서, GPT가 전 챕터에서 같은 도입·같은 마무리 문장을 낳았다
 * (실제 생성본에서 「明日からは〜」가 15회 이상 반복된 원인).
 * 챕터 인덱스에 따라 행동 제안의 도입 표현을 강제로 다르게 지시한다.
 */
export const ACTION_VARIANTS: string[] = [
  "章の最後の行動提案は「まず一つだけ」から始める形にする",
  "章の最後の行動提案は「今週は」で始める形にし、週単位の行動にする",
  "章の最後の行動提案は「次に〜したときは」という状況起点の形にする",
  "章の最後の行動提案は「手帳やメモに書いておくと効果的です」の形にする",
  "章の最後の行動提案は「今月は」で始める形にし、月単位の行動にする",
  "章の最後の行動提案は「例えば〜なら」という具体例の形にする",
];

export function actionVariantFor(chapterIndex: number): string {
  return ACTION_VARIANTS[chapterIndex % ACTION_VARIANTS.length];
}

/** GPT user 프롬프트 1장 분량 완성 (챕터 지시 + 필수 데이터 + 형식 + 금지) */
export function buildChapterInstruction(chapter: Chapter, planId: PlanId): string {
  let s = `## ${chapter.title}\n（分量の目安: ${chapter.wordCount}）\n\n`;
  s += refineChapterInstruction(chapter, planId) + "\n\n";
  if (chapter.requiredEvidence.length > 0) {
    s += `【この章で必ず本文に引用すべきデータ】\n` + chapter.requiredEvidence.map((e) => `- ${e}`).join("\n") + "\n\n";
  }
  if (chapter.outputFormat.length > 0) {
    s += `【出力形式】\n` + chapter.outputFormat.map((f) => `- ${f}`).join("\n") + "\n\n";
  }
  if (chapter.forbidden.length > 0) {
    s += `【この章で避けるべきこと】\n` + chapter.forbidden.map((f) => `- ${f}`).join("\n") + "\n";
  }
  return s;
}

// ================================================================
// 엔진 결과 → 일본어 데이터 블록 변환
// ================================================================

type BirthInput = { year: number; month: number; day: number; hour: number | null; gender: "남" | "여" };

function pillarView(
  p: SajuResult["yearPillar"] | null,
  tenGod: { name: string; han: string } | null,
  stage: { stage: string; han: string } | null,
  nayin: { label: string } | null,
  isDay = false
): PillarView | null {
  if (!p) return null;
  return {
    stem: stemJa(p.stem.han),
    branch: branchJa(p.branch.han),
    tenGod: isDay
      ? "日主（にっしゅ）— あなた自身を表す柱"
      : tenGod
        ? withReading(godJa(tenGod.name), GOD_READING[godJa(tenGod.name)] ?? "")
        : "-",
    twelveStage: stage ? stageJa(stage.stage, stage.han) : "-",
    nayin: nayinJa(nayin),
  };
}

export interface YearlyLuckItem {
  year: number;
  stem: { han: string };
  branch: { han: string };
  tenGod: { name: string };
  twelveStage: { stage: string; han: string };
}

/** 엔진 결과 + 용신 + 강약 판정 → GPT용 일본어 데이터 블록 */
export function toSajuDataBlock(
  saju: SajuResult,
  yongSin: YongSinResult,
  strength: DayMasterStrength | null,
  birth: BirthInput,
  extras?: {
    yearlyLuck?: YearlyLuckItem[];
    monthCalendar?: SajuDataBlock["monthCalendar"];
    yearCalendar?: SajuDataBlock["yearCalendar"];
  }
): SajuDataBlock {
  const hourLabel =
    birth.hour === null
      ? "時間不明"
      : `${birth.hour}時（${HOUR_KOKU[Math.floor(((birth.hour + 1) % 24) / 2)]}の刻）`;

  // 만 나이 계산 (GPT가 이름·연령대에 맞춰 말투를 조절하고, 미성년 안전 규칙을 적용하기 위한 값)
  const nowForAge = new Date();
  const sol = saju.solarDate ?? saju.lunarDate;
  let age = nowForAge.getFullYear() - sol.year;
  if (nowForAge.getMonth() + 1 < sol.month || (nowForAge.getMonth() + 1 === sol.month && nowForAge.getDate() < sol.day)) age--;
  const ageGroup = age < 10 ? "10歳未満" : age < 20 ? "10代" : age < 30 ? "20代" : age < 40 ? "30代" : age < 50 ? "40代" : age < 60 ? "50代" : age < 70 ? "60代" : "70代以上";

  const ec = saju.elementCount;
  const distribution = (["木", "火", "土", "金", "水"] as const).map((el, i) => ({
    element: el,
    count: [ec.목, ec.화, ec.토, ec.금, ec.수][i],
  }));

  const strengths = saju.elementStrength.map((e) => ({
    element: elementJa(e.element),
    status: STATUS_JA[e.status] ?? e.status,
    score: e.totalScore,
  }));
  const sorted = [...saju.elementStrength].sort((a, b) => b.totalScore - a.totalScore);
  const strongest = elementJa(sorted[0]?.element ?? "목");
  const weakest = elementJa(sorted[sorted.length - 1]?.element ?? "수");

  const hs = (arr: { stem: { han: string }; tenGod: { name: string }; type: string }[] | null) =>
    arr ? arr.map((h) => `${h.stem.han}（${godJa(h.tenGod.name)}・${HIDDEN_JA[h.type] ?? h.type}）`) : null;

  const now = new Date();
  const currentYear = now.getFullYear();

  return {
    birthInfo: {
      year: birth.year,
      month: birth.month,
      day: birth.day,
      hour: hourLabel,
      gender: birth.gender === "남" ? "男性" : "女性",
      lunarDate: `${saju.lunarDate.year}年${saju.lunarDate.month}月${saju.lunarDate.day}日（旧暦）`,
      age,
      ageGroup,
      isMinor: age < 18,
    },
    pillars: {
      year: pillarView(saju.yearPillar, saju.tenGods.yearStem, saju.twelveStages.year, saju.nayin.year)!,
      month: pillarView(saju.monthPillar, saju.tenGods.monthStem, saju.twelveStages.month, saju.nayin.month)!,
      day: pillarView(saju.dayPillar, null, saju.twelveStages.day, saju.nayin.day, true)!,
      hour: pillarView(saju.hourPillar, saju.tenGods.hourStem, saju.twelveStages.hour, saju.nayin.hour),
    },
    dayMaster: {
      stem: stemJa(saju.dayMaster.han),
      element: withReading(elementJa(saju.dayMaster.element), ELEM_READING[elementJa(saju.dayMaster.element)] ?? ""),
      yinYang: saju.dayMaster.yinYang === "양" ? "陽（よう）" : "陰（いん）",
      season: `${saju.monthPillar.branch.han}月（${elementJa(saju.monthPillar.branch.element)}の季節）`,
      strength: strength ? (GRADE_JA[strength.grade] ?? strength.grade) : yongSin.yongSinPresence.status === "강함" ? "身強" : "身弱",
      strengthScore: strength?.totalScore ?? 0,
      strengthRatio: strength?.ratio ?? 50,
      strengthEvidences: (strength?.evidences ?? []).map(evidenceJa),
    },
    tenGods: {
      yearStem: saju.tenGods.yearStem ? withReading(godJa(saju.tenGods.yearStem.name), GOD_READING[godJa(saju.tenGods.yearStem.name)] ?? "") : "-",
      monthStem: saju.tenGods.monthStem ? withReading(godJa(saju.tenGods.monthStem.name), GOD_READING[godJa(saju.tenGods.monthStem.name)] ?? "") : "-",
      hourStem: saju.tenGods.hourStem ? withReading(godJa(saju.tenGods.hourStem.name), GOD_READING[godJa(saju.tenGods.hourStem.name)] ?? "") : null,
      summary: saju.tenGods.hourStem
        ? `年干=${godJa(saju.tenGods.yearStem.name)}, 月干=${godJa(saju.tenGods.monthStem.name)}, 時干=${godJa(saju.tenGods.hourStem.name)}`
        : `年干=${godJa(saju.tenGods.yearStem.name)}, 月干=${godJa(saju.tenGods.monthStem.name)}（時柱は時間不明のため省略）`,
    },
    twelveStages: {
      year: stageJa(saju.twelveStages.year.stage, saju.twelveStages.year.han),
      month: stageJa(saju.twelveStages.month.stage, saju.twelveStages.month.han),
      day: stageJa(saju.twelveStages.day.stage, saju.twelveStages.day.han),
      hour: saju.twelveStages.hour ? stageJa(saju.twelveStages.hour.stage, saju.twelveStages.hour.han) : null,
    },
    nayin: {
      year: nayinJa(saju.nayin.year),
      month: nayinJa(saju.nayin.month),
      day: nayinJa(saju.nayin.day),
      hour: nayinJa(saju.nayin.hour),
    },
    elementBalance: { distribution, strengths, strongest, weakest },
    hiddenStems: {
      year: hs(saju.hiddenStems.year) ?? [],
      month: hs(saju.hiddenStems.month) ?? [],
      day: hs(saju.hiddenStems.day) ?? [],
      hour: hs(saju.hiddenStems.hour),
    },
    relations: {
      stemRelations: saju.stemRelations.map((r) => `${r.description.replace(/[\uac00-\ud7a3]/g, "").replace(/[()\s]+$/g, "").trim() || (REL_JA[r.category] ?? r.category)}（${r.positions.map(posJa).filter(Boolean).join("・")}）`),
      branchRelations: saju.branchRelations.map((r) => `${REL_JA[r.category] ?? r.category}（${REL_SUB_JA[r.subType] ?? ""}）: ${posJa(r.positions[0] ?? "")}${r.positions[1] ? `・${posJa(r.positions[1])}` : ""}`),
    },
    sinsal: saju.sinsal.map((s) => ({
      name: SINSAL_NAME_JA[s.name] ?? s.han,
      type: SINSAL_JA[s.type] ?? s.type,
      position: s.foundIn.map(posJa).filter(Boolean).join("・"),
      description: SINSAL_DESC_JA[s.description] ?? s.han,
    })),
    gyeokGuk: saju.gyeokGuk
      ? {
          name: GYEOKGUK_NAME_JA[saju.gyeokGuk.name] ?? saju.gyeokGuk.han,
          category: CATEGORY_JA[saju.gyeokGuk.category] ?? saju.gyeokGuk.category,
          description: GYEOKGUK_DESC_JA[saju.gyeokGuk.description] ?? saju.gyeokGuk.han,
          career: CAREER_LINE_JA[saju.gyeokGuk.career] ?? saju.gyeokGuk.career,
        }
      : null,
    yongSin: {
      element: withReading(elementJa(yongSin.yongSin), ELEM_READING[elementJa(yongSin.yongSin)] ?? ""),
      method: METHOD_JA[yongSin.method] ?? yongSin.method,
      reason: `用神=${withReading(elementJa(yongSin.yongSin), "")}を中心に、${METHOD_JA[yongSin.method] ?? yongSin.method}の考え方で選定（信頼度${yongSin.confidence}%）`,
      presence: yongSin.yongSinPresence.status === "강함" ? "強く存在（有根）" : yongSin.yongSinPresence.status === "보통" ? "普通に存在" : "弱く存在",
      heeSin: yongSin.heeSin.map((e) => elementJa(e)),
      giSin: yongSin.giSin.map((e) => elementJa(e)),
      confidence: yongSin.confidence,
      guide: {
        direction: DIRECTION_JA[yongSin.guide.direction] ?? yongSin.guide.direction,
        colors: yongSin.guide.colors.map((c) => COLOR_JA[c] ?? c),
        numbers: yongSin.guide.numbers,
        careers: yongSin.guide.careers.map((c) => CAREER_JA[c] ?? c),
      },
    },
    majorLuck: saju.majorLuck.map((d) => ({
      order: d.order,
      ageRange: `${d.startAge}〜${d.endAge}歳`,
      yearRange: `${d.startYear}〜${d.endYear}年`,
      pillar: `${d.pillar.stem.han}${d.pillar.branch.han}`,
      tenGod: withReading(godJa(d.tenGod.name), GOD_READING[godJa(d.tenGod.name)] ?? ""),
      twelveStage: stageJa(d.twelveStage.stage, d.twelveStage.han),
      isCurrent: currentYear >= d.startYear && currentYear <= d.endYear,
    })),
    yearlyLuck: (extras?.yearlyLuck ?? []).map((y) => ({
      year: y.year,
      pillar: `${y.stem.han}${y.branch.han}`,
      tenGod: withReading(godJa(y.tenGod.name), GOD_READING[godJa(y.tenGod.name)] ?? ""),
      twelveStage: stageJa(y.twelveStage.stage, y.twelveStage.han),
    })),
    voidBranches: saju.voidBranches.map((b) => BRANCH_HAN[b] ?? b),
    monthCalendar: extras?.monthCalendar,
    yearCalendar: extras?.yearCalendar,
  };
}

// ── 데이터 블록 → GPT용 일본어 텍스트 ──
export function formatSajuDataForGPT(data: SajuDataBlock, label?: string): string {
  const prefix = label ? `# ${label}\n\n` : "";
  let s = `${prefix}## 生年月日情報\n`;
  s += `- 西暦: ${data.birthInfo.year}年${data.birthInfo.month}月${data.birthInfo.day}日\n`;
  s += `- 出生時間: ${data.birthInfo.hour}\n`;
  s += `- 性別: ${data.birthInfo.gender}\n`;
  s += `- 旧暦: ${data.birthInfo.lunarDate}\n`;

  s += `\n## 四柱原局（命式）\n\n`;
  s += `| | 年柱 | 月柱 | 日柱 | 時柱 |\n|---|---|---|---|---|\n`;
  const cols = [data.pillars.year, data.pillars.month, data.pillars.day, data.pillars.hour];
  s += `| 天干 | ${cols.map((c) => c?.stem ?? "不明").join(" | ")} |\n`;
  s += `| 地支 | ${cols.map((c) => c?.branch ?? "不明").join(" | ")} |\n`;
  s += `| 十神 | ${cols.map((c) => c?.tenGod ?? "不明").join(" | ")} |\n`;
  s += `| 十二運星 | ${cols.map((c) => c?.twelveStage ?? "不明").join(" | ")} |\n`;
  s += `| 納音 | ${cols.map((c) => c?.nayin ?? "不明").join(" | ")} |\n`;

  s += `\n## 日主（あなた自身の干）\n`;
  s += `- 日干: ${data.dayMaster.stem}\n- 五行: ${data.dayMaster.element}\n- 陰陽: ${data.dayMaster.yinYang}\n`;
  s += `- 生まれ季節: ${data.dayMaster.season}\n- 強弱判定: ${data.dayMaster.strength}（スコア${data.dayMaster.strengthScore}/比${data.dayMaster.strengthRatio}%）\n`;
  if (data.dayMaster.strengthEvidences.length) {
    s += `- 判定根拠:\n${data.dayMaster.strengthEvidences.map((e) => `  - ${e}`).join("\n")}\n`;
  }

  s += `\n## 十神構造\n- ${data.tenGods.summary}\n`;
  s += `\n## 五行バランス\n`;
  s += `- 分布: ${data.elementBalance.distribution.map((d) => `${d.element}${d.count}`).join("・")}\n`;
  s += `- 最強: ${data.elementBalance.strongest}／最弱: ${data.elementBalance.weakest}\n`;
  s += `- 強弱: ${data.elementBalance.strengths.map((e) => `${e.element}=${e.status}(${e.score})`).join("・")}\n`;

  s += `\n## 蔵干（隠れた干）\n`;
  const hsLabels: [string, string[] | null][] = [
    ["年支", data.hiddenStems.year], ["月支", data.hiddenStems.month],
    ["日支", data.hiddenStems.day], ["時支", data.hiddenStems.hour],
  ];
  for (const [l, arr] of hsLabels) if (arr && arr.length) s += `- ${l}: ${arr.join("・")}\n`;

  if (data.relations.stemRelations.length) {
    s += `\n## 天干の関係\n${data.relations.stemRelations.map((r) => `- ${r}`).join("\n")}\n`;
  }
  if (data.relations.branchRelations.length) {
    s += `\n## 地支の関係\n${data.relations.branchRelations.map((r) => `- ${r}`).join("\n")}\n`;
  }
  if (data.sinsal.length) {
    s += `\n## 神殺\n${data.sinsal.map((x) => `- ${x.type === "吉星" ? "★" : "▲"} ${x.name}（${x.position}）: ${x.description}`).join("\n")}\n`;
  }
  if (data.gyeokGuk) {
    s += `\n## 格局\n- 名称: ${data.gyeokGuk.name}（${data.gyeokGuk.category}）\n- 説明: ${data.gyeokGuk.description}\n- 適性職業: ${data.gyeokGuk.career}\n`;
  }
  if (data.yongSin) {
    s += `\n## 用神分析\n`;
    s += `- 用神: ${data.yongSin.element}（選定法: ${data.yongSin.method}／存在: ${data.yongSin.presence}／信頼度${data.yongSin.confidence}%）\n`;
    s += `- 選定理由: ${data.yongSin.reason}\n`;
    s += `- 喜神: ${data.yongSin.heeSin.join("・") || "なし"}／忌神: ${data.yongSin.giSin.join("・") || "なし"}\n`;
    // 2026-10-27: 忌神を「最も少ない五行」として補わせる誤りが実生成で確認されたため、
    // データ側で明示的に禁止する（プロンプトの指示だけでは守られない）。
    const plainElement = (v: string) => String(v ?? "").replace(/[（(].*$/u, "").trim();
    const giSinPlain = data.yongSin.giSin.map(plainElement);
    const weakestPlain = plainElement(data.elementBalance.weakest);
    s += `- 補う対象: 用神（${data.yongSin.element}）と喜神（${data.yongSin.heeSin.join("・") || "なし"}）だけ。忌神（${giSinPlain.join("・") || "なし"}）の五行を増やす助言は禁止\n`;
    if (weakestPlain && giSinPlain.includes(weakestPlain)) {
      s += `- ★最重要: 最も少ない五行は ${weakestPlain} だが、これは忌神である。「欠けている＝補う」と解釈してはいけない。\n`;
      s += `  ${weakestPlain} の色・方角・食べ物・習慣を勧める文を書かず、「用神を剋す五行なので、増やさずに整える対象」と理由つきで説明し、代わりに用神・喜神の取り入れ方を示すこと。\n`;
    }
    s += `- 開運ガイド: 方位=${data.yongSin.guide.direction}／色=${data.yongSin.guide.colors.join("・")}／数字=${data.yongSin.guide.numbers.join("・")}／職業=${data.yongSin.guide.careers.join("・")}\n`;
  }
  s += `\n## 大運（10年運）\n`;
  s += data.majorLuck
    .map((d) => `- 第${d.order}運 ${d.ageRange}（${d.yearRange}）: ${d.pillar} ${d.tenGod} [${d.twelveStage}]${d.isCurrent ? " ★現在の大運" : ""}`)
    .join("\n") + "\n";
  if (data.yearlyLuck.length) {
    s += `\n## 歳運（年別）\n${data.yearlyLuck.map((y) => `- ${y.year}年: ${y.pillar} ${y.tenGod} [${y.twelveStage}]`).join("\n")}\n`;
  }
  if (data.voidBranches.length) s += `\n## 空亡\n- ${data.voidBranches.join("・")}\n`;
  if (data.ziwei) {
    if (data.ziwei.available) {
      const z = data.ziwei;
      s += `\n## 紫微斗数（四柱推命と並ぶ別体系の分析データ・第二十五章〜第二十八章で使用）\n`;
      s += `- 陰暦生年月日: ${z.lunarDate}\n`;
      s += `- ${z.directionLabel}\n`;
      s += `- 命宮（あなた自身を表す宮）: ${z.lifePalace.branch}　干支: ${z.lifePalace.ganzhi}\n`;
      s += `- 身宮（後年のあなた）: ${z.bodyPalace.branch}\n`;
      s += `- 五行局: ${z.fiveElementJu}\n`;
      s += `- 紫微星の安放: ${z.ziweiStar}\n`;
      s += `- 生年四化: 化禄=${z.siHua.riku}／化権=${z.siHua.ken}／化科=${z.siHua.ka}／化忌=${z.siHua.ki}\n`;
      s += `- 主星の配置（主星が座る宮のみ）:\n`;
      s += z.palaces.map((p) => `  - ${p.palace}${p.isLife ? "★命宮" : ""}（${p.branch}）: ${p.stars.join("・")}`).join("\n") + "\n";
      s += `- 大限（10年ごと・上位）:\n${z.majorLuck.map((m) => `  - ${m.ageRange}: ${m.palace} — ${m.stars.join("・") || "主星なし"}`).join("\n")}\n`;
      s += `- ※紫微斗数は四柱推命の補助体系です。両方のデータを統合して解釈してください。\n`;
    } else if (data.ziwei.unavailableReason) {
      s += `\n## 紫微斗数\n- ${data.ziwei.unavailableReason}\n- ※紫微斗数の章は「出生時間が不明のため、紫微斗数による分析は今回は省略します」と1文触れたうえで、四柱推命のみで深掘りしてください。\n`;
    }
  }
  if (data.monthCalendar) {
    s += `\n## 日運カレンダー（${data.monthCalendar.targetYear}年${data.monthCalendar.targetMonth}月／月柱 ${data.monthCalendar.monthPillar}）\n`;
    s += data.monthCalendar.days.map((d) => `- ${d.date}: ${d.pillar} ${d.tenGod} [${d.star}]`).join("\n") + "\n";
  }
  if (data.yearCalendar) {
    s += `\n## 月運カレンダー（${data.yearCalendar.targetYear}年／年柱 ${data.yearCalendar.yearPillar}）\n`;
    s += data.yearCalendar.months.map((m) => `- ${m.month}月: ${m.pillar} ${m.tenGod}`).join("\n") + "\n";
  }
  return s;
}

/**
 * 궁합 엔진의 내부 한글 라벨을 GPT 입력용 일본어 사실 문장으로 변환한다.
 * 단순히 한글을 삭제하면 `1·0·7·1` 같은 의미 없는 문자열이 되어, 상대방 비교가
 * 본문에 반영되지 않는 결함이 생긴다. 수치·간지·관계 종류는 그대로 보존한다.
 */
function compatFactJa(value: string): string {
  const replacements: Array<[RegExp, string]> = [
    [/일주 궁합/g, "日柱相性"], [/천간 궁합/g, "天干相性"], [/지지 궁합/g, "地支相性"],
    [/지장간 궁합/g, "蔵干相性"], [/오행 궁합/g, "五行相性"], [/십성 궁합/g, "十神相性"],
    [/12운성 궁합/g, "十二運星相性"], [/용신 궁합/g, "用神相性"], [/신살 궁합/g, "神殺相性"],
    [/격국 궁합/g, "格局相性"], [/대운 궁합/g, "大運相性"], [/궁성 궁합/g, "宮性相性"],
    [/합국 궁합/g, "合局相性"], [/편중·보완 궁합/g, "偏り・補完相性"],
    [/합/g, "合"], [/충/g, "冲"], [/형/g, "刑"], [/해/g, "害"], [/파/g, "破"],
    [/상생/g, "相生"], [/상극/g, "相剋"], [/중립/g, "中立"], [/상/g, "良好"],
    [/하/g, "注意"], [/현재대운/g, "現在の大運"], [/미래 대운/g, "未来の大運"],
    [/배우자궁/g, "配偶者宮"], [/오행 보완 분석/g, "五行の補完分析"],
  ];
  return replacements.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), value)
    .replace(/[가-힣]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** 궁합 데이터 포맷 */
export function formatCompatDataForGPT(data: CompatDataBlock): string {
  let s = `# 相性鑑定データ\n\n`;
  s += formatSajuDataForGPT(data.person1, `■ ${data.person1.label}の四柱データ`);
  s += "\n\n";
  s += formatSajuDataForGPT(data.person2, `■ ${data.person2.label}の四柱データ`);
  s += `\n\n## 二人の比較データ\n`;
  if (data.comparison.dayStemRelation) s += `### 日干相性\n${data.comparison.dayStemRelation}\n\n`;
  if (data.comparison.dayBranchRelation) s += `### 日支相性\n${data.comparison.dayBranchRelation}\n\n`;
  if (data.comparison.stemRelations.length) s += `### 天干関係\n${data.comparison.stemRelations.map((r) => `- ${r}`).join("\n")}\n\n`;
  if (data.comparison.branchRelations.length) s += `### 地支関係\n${data.comparison.branchRelations.map((r) => `- ${r}`).join("\n")}\n\n`;
  if (data.comparison.elementComplement) s += `### 五行補完\n${data.comparison.elementComplement}\n\n`;
  if (data.comparison.tenGodRelation) s += `### 十神関係\n${data.comparison.tenGodRelation}\n\n`;
  if (data.engine) {
    const gradeJa = COMPAT_GRADE_JA[data.engine.grade] ?? data.engine.grade;
    s += `### エンジン総合判定\n- 総合スコア: ${data.engine.score}点（相性度 ${data.engine.ratio}%／判定: ${gradeJa}）\n`;
    // 엔진이 계산한 강점·주의점도 일본어 사실 데이터로 전달하되, 해석 문장 자체는 GPT가 작성한다.
    const strengths = data.engine.strengths.map(compatFactJa).filter(Boolean);
    const weaknesses = data.engine.weaknesses.map(compatFactJa).filter(Boolean);
    if (strengths.length) s += `- 強み（計算結果）: ${strengths.join("／")}\n`;
    if (weaknesses.length) s += `- 注意点（計算結果）: ${weaknesses.join("／")}\n`;
    if (data.engine.advice) s += `- エンジン補足: ${compatFactJa(data.engine.advice)}\n`;
    s += `- ※総合判定の数値・関係名は計算結果です。解釈文はこの事実と二人の名前を対応させ、日本語で具体的に書いてください。\n`;
  }
  return s;
}

// ================================================================
// 월간/연간 캘린더 빌더 (monthly / yearly 플랜 전용)
// ================================================================

/** 특정 연월의 일운 캘린더 (매일의 일주·십성·12운성) */
export function buildMonthCalendar(
  targetYear: number,
  targetMonth: number,
  dayMasterIdx: number,
  jaDayMaster: string
): SajuDataBlock["monthCalendar"] {
  const daysInMonth = new Date(targetYear, targetMonth, 0).getDate();
  const days: MonthDayEntry[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const p = calcDayPillar(targetYear, targetMonth, d, 12);
    const tg = getTenGod(dayMasterIdx, p.stem.index);
    const stage = getTwelveStage(dayMasterIdx, p.branch.index);
    const tgJa = godJa(tg.name);
    days.push({
      date: `${targetMonth}/${d}`,
      pillar: `${p.stem.han}${p.branch.han}`,
      tenGod: withReading(tgJa, GOD_READING[tgJa] ?? ""),
      star: stageJa(stage.stage, stage.han),
    });
  }
  const mp = calcMonthPillar(targetYear, targetMonth, 15, 12);
  return {
    targetYear,
    targetMonth,
    monthPillar: `${mp.stem.han}${mp.branch.han}`,
    days,
  };
}

/** 특정 연도의 월운 캘린더 (매달의 월주·십성) */
export function buildYearCalendar(
  targetYear: number,
  dayMasterIdx: number
): SajuDataBlock["yearCalendar"] {
  const months: YearMonthEntry[] = [];
  for (let m = 1; m <= 12; m++) {
    const mp = calcMonthPillar(targetYear, m, 15, 12);
    const tg = getTenGod(dayMasterIdx, mp.stem.index);
    const tgJa = godJa(tg.name);
    months.push({
      month: m,
      pillar: `${mp.stem.han}${mp.branch.han}`,
      tenGod: withReading(tgJa, GOD_READING[tgJa] ?? ""),
    });
  }
  const yp = calcYearPillar(targetYear, 6, 15, 12); // 연주 (한여름 기준으로 절기 영향 제거)
  return {
    targetYear,
    yearPillar: `${yp.stem.han}${yp.branch.han}`,
    months,
  };
}

/** 궁합 엔진 결과를 비교 데이터로 변환 (compat 플랜용) */
export function toCompatComparison(
  compat: CompatibilityResult,
  sajuA: SajuResult,
  sajuB: SajuResult
): CompatDataBlock["comparison"] {
  // compat.items의 category·description·detail은 엔진 내부 언어(한글)이므로 그대로 넣지 않는다.
  // GPT에게는 「관계 유형 + 점수」라는 수치 팩트만 전달하고 해석 문장은 일본어로 생성시킨다.
  // (2026-09: 한글이 데이터 블록→본문으로 복사되던 버그 근원 차단)
  const factLine = (i: { category: string; description: string; score: number; maxScore: number; detail?: string }) => {
    const description = compatFactJa(i.description) || compatFactJa(i.category) || "関係データ";
    const detail = i.detail ? compatFactJa(i.detail) : "";
    return `${description}${detail ? `。${detail}` : ""}（スコア ${i.score > 0 ? "+" : ""}${i.score}/${i.maxScore}）`;
  };
  return {
    dayStemRelation: `Aの日干 ${sajuA.dayMaster.han}（${elementJa(sajuA.dayMaster.element)}）と Bの日干 ${sajuB.dayMaster.han}（${elementJa(sajuB.dayMaster.element)}）の組み合わせ。`,
    dayBranchRelation: `Aの日支 ${sajuA.dayPillar.branch.han}（配偶者宮）と Bの日支 ${sajuB.dayPillar.branch.han}（配偶者宮）の組み合わせ。`,
    stemRelations: compat.items.filter((i) => i.category.includes("天干") || i.category.includes("干")).map(factLine),
    branchRelations: compat.items.filter((i) => i.category.includes("地支") || i.category.includes("支") || i.category.includes("合") || i.category.includes("冲")).map(factLine),
    elementComplement: compat.items.filter((i) => i.category.includes("五行") || i.category.includes("補")).map(factLine).join("／") || "五行の補完関係は総合評価を参照。",
    tenGodRelation: compat.items.filter((i) => i.category.includes("十神") || i.category.includes("十星")).map(factLine).join("／") || "十神関係は総合評価を参照。",
  };
}
