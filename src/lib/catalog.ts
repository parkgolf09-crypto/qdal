import manifest from "./asset-manifest.json";

export type EngineMode = "basic" | "standard" | "premium" | "compat";
export type GptLevel = "free" | "standard" | "premium";

export interface MediaAsset {
  file: string;
  title: string;
  ext: string;
  size: number;
}

export interface Product {
  id: string;
  name: string;
  desc: string;
  hook: string;
  orig: number; // JPY
  price: number; // JPY
  usd: string;
  discount: number;
  badge?: string;
  features: string[];
  /** 랜딩 카드/상세페이지 배경 영상 (public/media 기준 상대경로) */
  video: string;
  /** 영상 위 대체 포스터 (public/media) */
  poster: string;
  /** 결과 리포트 표지 (public/templates) */
  template: string;
  mode: EngineMode;
  gptLevel: GptLevel;
}

const m = (name: string): string => {
  const hit = (manifest.media as MediaAsset[]).find(
    (a) => a.title === name || a.file === name
  );
  if (!hit) {
    // 빌드 오류 대신 안전 폴백: 첫 mp4
    const fb = (manifest.media as MediaAsset[]).find((a) => a.ext === "mp4");
    return fb ? fb.file : "";
  }
  return hit.file;
};
const mi = (name: string): string => {
  const hits = (manifest.media as MediaAsset[]).filter(
    (a) => a.title === name || a.file === name
  );
  const img = hits.find((a) => a.ext === "webp") ?? hits.find((a) => a.ext === "png" || a.ext === "jpg" || a.ext === "jpeg");
  return img ? img.file : m(name);
};
const mv = (name: string): string => {
  const hits = (manifest.media as MediaAsset[]).filter(
    (a) => a.title === name || a.file === name
  );
  const vid = hits.find((a) => a.ext === "mp4");
  return vid ? vid.file : m(name);
};

const t = (prefix: string): string => {
  const hit = (manifest.templates as { file: string; title: string }[]).find(
    (a) => a.file.startsWith(prefix)
  );
  return hit ? hit.file : (manifest.templates[0]?.file ?? "");
};

export const MEDIA = (file: string) => `/media/${file}`;
export const TEMPLATE = (file: string) => `/templates/${file}`;

// ── 히어로 슬라이드 (랜딩 상단 스와이프) ──
export const HERO_SLIDES = [
  { video: mv("전통사주월간"), gif: m("전통사주월간운지아이") },
  { video: mv("연애운사주"), gif: m("연애운없는사주지아이") },
  { video: mv("귀인사주"), gif: m("귀인사주지아이") },
  { video: mv("길흉화복"), gif: m("길흉화복지아이") },
  { video: mv("자미두수운세"), gif: m("자미두수지아이") },
  { video: mv("재물운사주"), gif: m("재물운사주지아이") },
  { video: mv("커플궁합2"), gif: m("커플궁합지아이2") },
  { video: mv("수능시험운"), gif: m("수능시험운 지아이") },
  { video: mv("사주종합최상위"), gif: m("사주종합지아이") },
  { video: mv("임신자녀운"), gif: m("자녀운세지아이") },
];

// ── 유료 상품 (랜딩 PRICING 패널과 동일 가격/문구) ──
// template: 각 상품에 서로 다른 리포트 표지 (8종 전부 다름 — asset-manifest.json에서 자동 매칭)
export const PRODUCTS: Product[] = [
  {
    id: "saju-light",
    name: "ライト四柱鑑定",
    desc: "基本から始める、あなたの運勢診断",
    hook: "まずは気軽に試してみませんか？",
    orig: 4480, price: 4480, usd: "$22.99", discount: 0,
    features: [
      "四柱計算（年柱・月柱・日柱・時柱）",
      "十星分析で「あなたの本音」を解明",
      "十二運星で「今のエネルギー状態」を判定",
      "五行分布チャートで「足りない運気」を可視化",
      "基本性格分析レポート（20章・約72ページ・PDF保存版）",
    ],
    video: mv("사주종합최상위1"), poster: mi("사주종합최상위"),
    template: t("direct-truth-saju"),
    mode: "basic", gptLevel: "free",
  },
  {
    id: "saju-standard",
    name: "スタンダード四柱鑑定",
    desc: "総合解釈 + 用神分析",
    hook: "恋愛・仕事・金運の「流れが動きやすい時期」を読む",
    orig: 6800, price: 6800, usd: "$44.99", discount: 0, badge: "標準",
    features: [
      "ライト全内容を含む",
      "用神5法で「あなたの軸となる運気」を整理",
      "喜神・忌神から「取り入れたい方位・控えたい方位」を整理",
      "総合運勢レポート（20章・約75ページ・詳細分析・PDF保存版）",
      "納音五行で「隠れた才能」を分析",
      "蔵干で「内なる課題」を解明",
      "韓国伝統・四柱原局（サジュウォングク）詳細解析",
    ],
    video: mv("사주종합관계"), poster: mi("귀인사주"),
    template: t("life-path-imperial"),
    mode: "standard", gptLevel: "standard",
  },
  {
    id: "saju-premium",
    name: "プレミアム四柱鑑定",
    desc: "大運・神殺・格局＋紫微斗数の詳細分析",
    hook: "人生の転換期を読む。10年ごとの運気の流れを整理",
    orig: 13800, price: 13800, usd: "$89.99", discount: 0, badge: "詳細",
    features: [
      "スタンダード全内容を含む",
      "プレミアム鑑定レポート（30章・約251ページ・PDF保存版）",
      "大運10年ごとの流れ（転機の目安を年齢で整理）",
      "神殺10種の傾向を整理",
      "格局で「あなたの人生パターン」を読み解く",
      "天干・地支の関係（合・沖・刑・破・害）で「人間関係の相性」を分析",
      "用神活用ガイド（方位の目安・ラッキーカラー・天職の傾向）",
      "空亡から「整えたい時期」を提示",
      "大運・年運マップ（時期ごとの転機を整理）",
      "紫微斗数4章（命宮・主星・生年四化・統合運勢マップ）",
      "命式計算に基づく個別アドバイス",
    ],
    video: mv("길흉화복"), poster: mi("전통사주"),
    template: t("midnight-jade-archive"), // 보라빛 도크 아카이브 — 프리미엄용
    mode: "premium", gptLevel: "premium",
  },
  {
    id: "saju-full",
    name: "フルパッケージ四柱鑑定",
    desc: "全分析 + 5年歳運 + カスタム",
    hook: "5年分の歳運 + 大運マップ + あなただけのアドバイス",
    orig: 19800, price: 19800, usd: "$129.99", discount: 0, badge: "全部入り",
    features: [
      "プレミアム全内容を含む",
      "フルパッケージ鑑定レポート（36章・約276ページ・5年歳運＋生業＋カスタム総合）",
      "歳運分析5年分（対象年から5年分の詳細運勢）",
      "三大転機と分岐点の戦略（人生の節目の読み方）",
      "PDFダウンロード対応（保存版・いつでも見返せる）",
      "カスタム運勢アドバイス（命式計算に基づく個別解説）",
      "大運ごとの用神変化分析",
      "天干・地支の全関係詳細分析",
      "韓国伝統・万世暦（マンセリョク）基準の命式計算",
      "大運・年運マップ（時期ごとの転機を詳細分析）",
      "生業運勢レポート（PDF保存版・詳細分析）",
    ],
    video: mv("재물운사주1"), poster: mi("재물운사주"),
    template: t("starlit-hanji-destiny"),
    mode: "premium", gptLevel: "premium",
  },
  {
    id: "saju-compat",
    name: "四柱相性鑑定",
    desc: "恋人・配偶者との相性を読む",
    hook: "この人との相性は？結婚・別れ・復縁の縁と時期を読み解く",
    orig: 7800, price: 7800, usd: "$51.99", discount: 0, badge: "相性",
    features: [
      "二人の四柱を項目別に比較（天干・地支・十星・十二運星）",
      "相性スコア100点満点で表示",
      "復縁・再会の縁の流れを整理",
      "結婚・別れの節目の目安を提示",
      "相性レポート（24章・約63ページ・再会編付き・PDF保存版）",
      "相手の気持ち・連絡方法・結婚生活・衝突・復縁を質問別に分析",
      "総合スコア・強み・課題・助言の4点で二人を判定",
      "命式計算に基づく相性アドバイス",
    ],
    video: mv("커플궁합"), poster: mi("커플궁합"),
    template: t("compatibility-harmony"),
    mode: "compat", gptLevel: "premium",
  },
  {
    id: "saju-wealth",
    name: "金運特化鑑定",
    desc: "副業・転職・お金の見直しの時期",
    hook: "2026年の「金運の流れ」はいつ？お金の巡りを読む",
    orig: 5800, price: 5800, usd: "$38.99", discount: 0, badge: "金運",
    features: [
      "五行分布で「金運の強弱」を詳細分析",
      "用神から「相性のよい方位・業界・色」を整理",
      "副業・転職・お金の見直しの時期を3つ提示",
      "財庫分析で「蓄えの傾向」を整理",
      "金運レポート（20章・約62ページ・PDF保存版）",
      "財星・財庫と大運から読む金運サイクル分析",
      "命式計算に基づく金運アドバイス",
    ],
    video: mv("재테크"), poster: mi("재테크1"),
    template: t("royal-violet-commerce"),
    mode: "standard", gptLevel: "standard",
  },
  {
    id: "saju-monthly",
    name: "月間運勢鑑定",
    desc: "今月の吉日・凶日ガイド",
    hook: "今月いつがチャンス？恋愛・仕事・金運のバイオリズムを把握",
    orig: 2480, price: 2480, usd: "$15.99", discount: 0, badge: "単発",
    features: [
      "日運カレンダー（毎日の干支・十神）で月の運気を判定",
      "吉日・凶日カレンダー（恋愛・仕事・金運別）",
      "十神別に「動く日・整える日」を日付で表示",
      "月間レポート（20章・約62ページ・詳細分析）",
    ],
    video: mv("올해운세"), poster: mi("흉살막고복나올"),
    template: t("golden-dawn-calendar"),
    mode: "standard", gptLevel: "standard",
  },
  {
    id: "saju-yearly",
    name: "新年運勢鑑定",
    desc: "2027年の運勢を読む",
    hook: "2027年は「決断」の年。恋愛・仕事・金運の転機を読む",
    orig: 4800, price: 4800, usd: "$31.99", discount: 0, badge: "2027",
    features: [
      "歳運干支と12ヶ月の月柱で1年間の運勢を鑑定",
      "恋愛・仕事・金運・生活リズムの4分野を詳細分析",
      "引っ越し・転職・結婚の吉方・吉時期を提示",
      "新年レポート（20章・約40ページ・2027年の実データ・詳細分析）",
      "命式計算に基づく新年アドバイス",
    ],
    video: mv("악연피하는사주"), poster: mi("길흉화복"),
    template: t("new-year-fortune"),
    mode: "premium", gptLevel: "premium",
  },
];

export function findProduct(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

/**
 * 販売可能 상품 gate — 엔진이 실제 존재하는 상품만 판매한다.
 * 紫微斗数 전용 엔진(12宮·14主星·命宮·五行局)은 아직 미구현이므로,
 * 자미두수 전용 상품이 추가되면 그 id를 SUSPENDED_PRODUCT_IDS에 넣어
 * 랜딩 노출·결제·리포트를 한 번에 차단한다 (현재는 자미두수 카드 자체가 숨겨져 있다).
 * 현재 8개 상품은 전부 四柱推命 엔진 기반이므로 모두 판매 가능하다.
 */
export const SUSPENDED_PRODUCT_IDS = new Set<string>();

export function isSellableProduct(productId: string): boolean {
  return findProduct(productId) != null && !SUSPENDED_PRODUCT_IDS.has(productId);
}

/** 상품 ID → Paddle 가격 ID (env로 주입) */
export function paddlePriceId(productId: string): string | undefined {
  const key = `PADDLE_PRICE_${productId.replace("saju-", "")}`;
  return process.env[key];
}
