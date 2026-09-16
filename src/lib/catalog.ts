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
  { video: m("전통사주월간"), gif: m("전통사주월간운지아이") },
  { video: m("연애운사주"), gif: m("연애운없는사주지아이") },
  { video: m("귀인사주"), gif: m("귀인사주지아이") },
  { video: m("길흉화복"), gif: m("길흉화복지아이") },
  { video: m("자미두수운세"), gif: m("자미두수지아이") },
  { video: m("재물운사주"), gif: m("재물운사주지아이") },
  { video: m("커플궁합2"), gif: m("커플궁합지아이2") },
  { video: m("수능시험운"), gif: m("수능시험운 지아이") },
  { video: m("사주종합최상위"), gif: m("사주종합지아이") },
  { video: m("임신자녀운"), gif: m("자녀운세지아이") },
];

// ── 유료 상품 (랜딩 PRICING 패널과 동일 가격/문구) ──
// template: 각 상품에 서로 다른 리포트 표지 (8종 전부 다름 — asset-manifest.json에서 자동 매칭)
export const PRODUCTS: Product[] = [
  {
    id: "saju-light",
    name: "ライト四柱鑑定",
    desc: "基本から始める、あなたの運勢診断",
    hook: "まずは気軽に試してみませんか？",
    orig: 9800, price: 4480, usd: "$22.99", discount: 54,
    features: [
      "四柱計算（年柱・月柱・日柱・時柱）",
      "十星分析で「あなたの本音」を解明",
      "十二運星で「今のエネルギー状態」を判定",
      "五行分布チャートで「足りない運気」を可視化",
      "基本性格分析レポート（A4 10枚・PDF保存版）",
    ],
    video: m("사주종합최상위1"), poster: m("사주종합최상위"),
    template: t("direct-truth-saju"),
    mode: "basic", gptLevel: "free",
  },
  {
    id: "saju-standard",
    name: "スタンダード四柱鑑定",
    desc: "総合解釈 + 用神分析",
    hook: "一番人気！恋愛・仕事・金運の「最大のチャンス時期」がわかる",
    orig: 9800, price: 6800, usd: "$44.99", discount: 31, badge: "人気No.1",
    features: [
      "ライト全内容を含む",
      "用神5法で「あなたの最強の運気」を選定",
      "喜神・忌神・救神・寒神で「吉方・凶方」を完全判定",
      "生業運勢レポート（A4 30枚超・完全分析・生涯保存版）",
      "納音五行で「隠れた才能」を分析",
      "地蔵干で「前世からの課題」を解明",
      "韓国伝統・四柱原局（サジュウォングク）完全解析",
    ],
    video: m("사주종합관계"), poster: m("귀인사주"),
    template: t("life-path-imperial"),
    mode: "standard", gptLevel: "standard",
  },
  {
    id: "saju-premium",
    name: "プレミアム四柱鑑定",
    desc: "大運・神殺・格局＋紫微斗数の完全分析",
    hook: "人生の転換期を見逃すな！10年ごとの運気変動を完全予測",
    orig: 19800, price: 13800, usd: "$89.99", discount: 30, badge: "高評価",
    features: [
      "スタンダード全内容を含む",
      "大運10年ごと詳細分析（次の転機は〇〇年！）",
      "神殺10種で「吉星・凶星」を精密判定",
      "格局で「あなたの人生パターン」を完全解釈",
      "天干・地支の関係（合・沖・刑・破・害）で「人間関係の相性」を分析",
      "用神活用ガイド（吉方位・ラッキーカラー・天職）",
      "空亡で「注意すべき時期」を警告",
      "一生運勢マップ（生涯の転機を完全可視化・詳細分析）",
      "紫微斗数4章（命宮・主星・生年四化・統合運勢マップ）",
      "あなただけの運勢アドバイス（専門家による個別解説）",
    ],
    video: m("길흉화복"), poster: m("전통사주"),
    template: t("midnight-jade-archive"), // 보라빛 도크 아카이브 — 프리미엄용
    mode: "premium", gptLevel: "premium",
  },
  {
    id: "saju-full",
    name: "フルパッケージ四柱鑑定",
    desc: "全分析 + 歳運 + 相性 + カスタム",
    hook: "最高峰の鑑定体験。5年分の歳運 + 恋人・配偶者との相性 + あなただけのアドバイス",
    orig: 29800, price: 19800, usd: "$129.99", discount: 34, badge: "最上位",
    features: [
      "プレミアム全内容を含む",
      "歳運分析5年分（2026〜2030年の詳細運勢）",
      "相手の四柱との相性比較（恋愛・結婚・ビジネスパートナー）",
      "PDFダウンロード対応（永久保存・いつでも見返せる）",
      "あなただけのカスタム運勢アドバイス（専門家による個別解説・完全解釈）",
      "大運ごとの用神変化分析",
      "天干・地支の全関係詳細分析",
      "韓国伝統・万世暦（マンセリョク）統計データ照合",
      "21万通りの命式パターンから最適解を導出",
      "生涯運勢完全マップ（誕生から最期までの全転機・完全分析）",
      "生業運勢レポート（永久保存版・詳細分析・精密集約）",
    ],
    video: m("재물운사주1"), poster: m("재물운사주"),
    template: t("starlit-hanji-destiny"),
    mode: "premium", gptLevel: "premium",
  },
  {
    id: "saju-compat",
    name: "四柱相性鑑定",
    desc: "恋人・配偶者との運命の絆",
    hook: "この人との相性は？結婚・別れ・復縁の運命を完全解明",
    orig: 12800, price: 7800, usd: "$51.99", discount: 39, badge: "相性",
    features: [
      "二人の四柱を完全比較（天干・地支・十星・十二運星）",
      "相性スコア100点満点で表示",
      "復縁運・再会運の時期を特定",
      "結婚適齢期・別れ注意期を警告",
      "相性レポート（24章・再会編付き・永久保存版）",
      "相手の気持ち・連絡方法・結婚生活・衝突・復縁を質問別に分析",
      "韓国伝統・相性統計データベース照合（10万組の夫婦データ・精密分析）",
      "あなただけの相性アドバイス（専門家による個別解説）",
    ],
    video: m("커플궁합"), poster: m("커플궁합"),
    template: t("compatibility-harmony"),
    mode: "compat", gptLevel: "premium",
  },
  {
    id: "saju-wealth",
    name: "金運特化鑑定",
    desc: "副業・投資・転職の最佳期",
    hook: "2026年の「金運ピーク」はいつ？お金の流れを完全予測",
    orig: 9800, price: 5800, usd: "$38.99", discount: 41, badge: "金運",
    features: [
      "五行分布で「金運の強弱」を詳細分析",
      "用神で「儲かる方位・業界・色」を特定",
      "副業・投資・転職の最佳期を3つ提示",
      "財庫分析で「貯まる体質」を判定",
      "金運レポート（A4 12枚・生涯活用版・完全分析）",
      "韓国伝統・金運統計（5000人の成功者データ・精密分析）",
      "あなただけの金運アドバイス（専門家による個別解説）",
    ],
    video: m("재테크"), poster: m("재테크1"),
    template: t("royal-violet-commerce"),
    mode: "standard", gptLevel: "standard",
  },
  {
    id: "saju-monthly",
    name: "月間運勢鑑定",
    desc: "今月の吉日・凶日を完全ガイド",
    hook: "今月いつがチャンス？恋愛・仕事・金運のバイオリズムを完全把握",
    orig: 3800, price: 2480, usd: "$15.99", discount: 35, badge: "月額",
    features: [
      "旧暦月の代表宿と本命宿で「月の運気」を判定",
      "吉日・凶日カレンダー（恋愛・仕事・金運別）",
      "甘露日・金剛峯日・羅刹日を自動表示",
      "月間レポート（A4 8枚・詳細分析）",
    ],
    video: m("올해운세"), poster: m("흉살막고복나올"),
    template: t("golden-dawn-calendar"),
    mode: "standard", gptLevel: "standard",
  },
  {
    id: "saju-yearly",
    name: "新年運勢鑑定",
    desc: "2027年の運命を先取り",
    hook: "2027年は「決断」の年！恋愛・仕事・金運の転機を完全予測",
    orig: 8800, price: 4800, usd: "$31.99", discount: 45, badge: "2027",
    features: [
      "九星流年法で1年間の運勢を鑑定",
      "恋愛・仕事・金運・健康の4分野を詳細分析",
      "引っ越し・転職・結婚の吉方・吉時期を提示",
      "新年レポート（A4 20枚・完全分析・生涯保存版）",
      "あなただけの新年アドバイス（専門家による個別解説）",
    ],
    video: m("악연피하는사주"), poster: m("길흉화복"),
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
