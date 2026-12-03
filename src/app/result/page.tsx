"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { findProduct, TEMPLATE } from "../../lib/catalog";
import {
  STEM_JA, BRANCH_JA, ELEMENT_JA, TEN_GOD_JA, SINSAL_JA, VOID_JA,
  ELEMENT_SENTENCE_JA, containsHangul,
} from "../../lib/jp";
import PaymentTrust from "../../components/PaymentTrust";
import { PURCHASE_CONSENT_VERSION } from "../../lib/consent";

interface Stem { han: string; kor: string; element: string; }
interface Pillar { stem: Stem; branch: Stem; }
/** 만세력 상세 카드 블록 (API manseryeokBlocks) */
interface DetailBlock { kind: "data" | "guide" | "note" | "ziwei"; title: string; lines: string[]; }  /** 월간운세 무료 요약 (API monthlySummary) */
interface MonthlySummary {
  targetYear: number; targetMonth: number; monthPillar: string;
  reader: { name: string; age: number; ageGroup: string; isMinor: boolean; currentDaeyun: string };
  monthlyTheme: string; oneLineHooks: string[]; currentLuckSummary: string;
  studyOrWorkAdvice: string; relationshipAdvice: string; healthOrConditionAdvice: string; moneyAdvice: string;
  actionTip: string; reportPreview: string;
  basis: { monthTenGod: string; bestDays: string[]; carefulDays: string[]; restDays: string[] };
}
/** 결과 페이지 개인화 해석 (API personalSummary) */
interface PersonalSummary {
  hooks: string[];
  personalHook: string;
  topPoints: { label: string; basis: string; appear: string; use: string }[];
  coreNature: string; hiddenStrength: string; recurringWorry: string;
  careerWealth: string; relationshipNote: string; actionNow: string;
  gyeokGukGuide: { nameJa: string; tendency: string; strength: string; caution: string; action: string } | null;
  currentDaeyun: { ageRange: string; pillarHan: string; tenGodJa: string; meaning: string; advice: string } | null;
  element: {
    distribution: { kanji: string; kana: string; color: string; count: number; pct: number }[];
    strengths: { kanji: string; color: string; score: number; status: string }[];
    note: string;
  };
  sinsalGuides: { nameJa: string; typeJa: "吉星" | "凶星"; strength: string; caution: string; action: string }[];
  termGuides: { title: string; meaning: string; appear: string; use: string; caution: string }[];
  reader: { name: string; ageGroup: string; isMinor: boolean; daeyunClause: string };
}
interface SajuPayload {
  saju: {
    yearPillar: Pillar; monthPillar: Pillar; dayPillar: Pillar; hourPillar: Pillar | null;
    dayMaster: Stem; voidBranches: string[];
    elementCount: { 목: number; 화: number; 토: number; 금: number; 수: number };
    sinsal: { name: string; type: string; description: string }[];
    majorLuck: { order: number; startAge: number; endAge: number; pillar: Pillar; tenGod: { name: string } }[];
    lunarDate: { year: number; month: number; day: number; isLeapMonth?: boolean } | null;
    solarDate?: { year: number; month: number; day: number } | null;
  };
  yongSin: {
    /** /api/saju 실제 응답: 용신 오행 문자(예: "금") */
    yongSin?: string;
    method?: string;
    reason?: string;
    interpretation?: string;
    heeSin?: string[];
    giSin?: string[];
    summary?: string;
    finalSelection?: { element?: string; tenGod?: string };
  };
  yearlyLuck: { year: number; stem: Stem; branch: Stem; tenGod: { name: string } }[];
  advancedText: string;
  manseryeokText: string;
  manseryeokBlocks?: DetailBlock[];
  monthlySummary?: MonthlySummary;
  personalSummary?: PersonalSummary;
}

/** 지지 kor → 일본어 표기 ("병오" → "丙午（ひのえ・うま）") */
function pillarJa(p: Pillar): string {
  const st = STEM_JA[p.stem.kor];
  const br = BRANCH_JA[p.branch.kor];
  const stKanji = st?.kanji ?? p.stem.han;
  const brKanji = br?.kanji ?? p.branch.han;
  const stEto = st?.eto.split("（")[0] ?? "";
  const brZodiac = br?.zodiac.split("（")[0] ?? "";
  return `${stKanji}${brKanji}（${stEto}・${brZodiac}）`;
}

function PillarCard({ label, role, pillar, isDay }: { label: string; role: string; pillar: Pillar | null; isDay?: boolean }) {
  if (!pillar) {
    return (
      <div className="pcard dim">
        <div className="plabel">{label}</div>
        <div className="pnone">時間不明</div>
      </div>
    );
  }
  const stemEl = ELEMENT_JA[pillar.stem.element];
  const branchEl = ELEMENT_JA[pillar.branch.element];
  return (
    <div className="pcard" style={isDay ? { background: "var(--ink)", color: "var(--paper)" } : undefined}>
      <div className="plabel">{label}</div>
      <div className="phan">{pillar.stem.han}{pillar.branch.han}</div>
      <div className="pkana">{pillarJa(pillar)}</div>
      <div className="pelem">
        <span className="edot" style={{ background: stemEl?.color }} />
        <span className="edot" style={{ background: branchEl?.color }} />
      </div>
      <div className="prole">{role}</div>
    </div>
  );
}

/** 무료 등급용 표지 직후의 일본어 요약 (GPT 없이도 표시) */
function freeSummary(data: SajuPayload): string {
  const s = data.saju;
  const dm = s.dayMaster;
  const dmE = ELEMENT_JA[dm.element] ?? { kanji: dm.element, kana: "", desc: "" };
  const strongest = (["목", "화", "토", "금", "수"] as const).reduce(
    (a, b) => (s.elementCount[a] >= s.elementCount[b] ? a : b)
  );
  const weakest = (["목", "화", "토", "금", "수"] as const).reduce(
    (a, b) => (s.elementCount[a] <= s.elementCount[b] ? a : b)
  );
  const strongEl = ELEMENT_JA[strongest];
  const weakEl = ELEMENT_JA[weakest];
  const tg1 = s.majorLuck.find((d) => d.startAge <= 36 && d.endAge >= 27);
  const tg = tg1 ? TEN_GOD_JA[tg1.tenGod.name] : null;
  const kanaWrap = "";

  const lines = [
    `日干は${dm.han}（${dmE.kanji}${kanaWrap}）。${dmE.desc}`,
    "",
    `五行バランスでは「${strongEl?.kanji}」（${s.elementCount[strongest]}個）がいちばん強く、「${weakEl?.kanji}」（${s.elementCount[weakest]}個）がいちばん少ない構成です。多いエネルギーは得意分野、少ないエネルギーは意識して補うと運気が整いやすくなります。`,
  ];

  if (tg) {
    lines.push(
      "",
      tg1
        ? `現在の10年運（大きな流れ）は、${tg1.startAge}〜${tg1.endAge}歳の「${tg.ja ?? tg1.tenGod.name}」の時期です。${tg.desc.split("。")[0]}${tg.desc.split("。")[1] ? tg.desc.split("。")[1].trim() : ""}`
        : "",
    );
  }

  lines.push(
    "",
    `※ この要約は四柱計算による基本解説です。`
  );

  return lines.filter(Boolean).join("\n");
}

/** GPT를 못 쓸 때(429/키 없음) 보여주는 로컬 기본 해석 — 전부 일본어 */
function localAnalysis(data: SajuPayload): string {
  const s = data.saju;
  const dm = s.dayMaster;
  const dmE = ELEMENT_JA[dm.element] ?? { kanji: dm.element, desc: "" };
  const strongest = (["목", "화", "토", "금", "수"] as const).reduce((a, b) => (s.elementCount[a] >= s.elementCount[b] ? a : b));
  const weakest = (["목", "화", "토", "금", "수"] as const).reduce((a, b) => (s.elementCount[a] <= s.elementCount[b] ? a : b));
  const dmLine: Record<string, string> = {
    "목": "木の性（きのせい）を持つ、まっすぐ成長しようとする向上心の持ち主です。",
    "화": "火の性（ひのせい）を持つ、情熱と表現力で周りを照らすタイプです。",
    "토": "土の性（つちのせい）を持つ、周りから信頼される安定した人格です。",
    "금": "金の性（かねのせい）を持つ、物事をはっきり決められる決断力の人です。",
    "수": "水の性（みずのせい）を持つ、知性と柔軟さで物事を流れるように進める人です。",
  };
  const tgt = TEN_GOD_JA;
  const tg1 = s.majorLuck.find((d) => d.startAge <= 36 && d.endAge >= 27);
  const lines = [
    `【あなたの基本性質】`,
    `日干（あなたの本質）は${dmE?.kanji}（${dmE?.kana}）の${STEM_JA[dm.kor]?.eto.split("（")[0] ?? ""}です。${dmLine[dm.element] ?? ""}`,
    ``,
    `【五行のバランス】`,
    `いちばん強いエネルギーは「${ELEMENT_JA[strongest]?.kanji}」（${s.elementCount[strongest]}個）— ${ELEMENT_JA[strongest]?.desc}。これがあなたの得意分野です。`,
    `いちばん少ないエネルギーは「${ELEMENT_JA[weakest]?.kanji}」（${s.elementCount[weakest]}個）— 意識して補うと運気が整います。`,
    ``,
    `【これからの10年】`,
    tg1 ? `現在の大運は${tgt[tg1.tenGod.name]?.ja ?? tg1.tenGod.name}の時期（${tg1.startAge}〜${tg1.endAge}歳）。${tgt[tg1.tenGod.name]?.desc ?? ""}` : "",
    ``,
    `※ これは計算エンジンによる自動概要です。`,
  ];
  return lines.filter(Boolean).join("\n");
}

function ResultInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const productId = sp.get("product") ?? "";
  const orderId = sp.get("order");
  const product = findProduct(productId);
  const isFree = !product || product.gptLevel === "free";

  const [data, setData] = useState<SajuPayload | null>(null);
  const [gpt, setGpt] = useState("");
  const [gptState, setGptState] = useState<"loading" | "done" | "locked" | "error">("loading");
  const [gptError, setGptError] = useState("");
  const [checkout, setCheckout] = useState<{ loading: boolean; url?: string; mode?: string; error?: string; step?: "idle" | "ready" }>({ loading: false, step: "idle" });
  // 特定商取引法の最終確認・未成年者契約リスク対策。両方にチェックしないと決済へ進めない。
  const [consentTerms, setConsentTerms] = useState(false);
  const [consentAge, setConsentAge] = useState(false);

  const [userName, setUserName] = useState("");
  // 결제 수단 선택: KOMOJU(컨비니·은행송금·Pay-easy·Paidy) 기본, PayPal은 설정 시에만 노출.

  useEffect(() => {
    const stored = sessionStorage.getItem("sajuResult");
    if (!stored) { router.replace("/"); return; }
    const payload = JSON.parse(stored) as SajuPayload;
    setData(payload);
    setUserName(sessionStorage.getItem("sajuUserName") ?? "");

    // 모든 상품 공통: 계산 결과만 무료 표시. 해석 본문은 결제 후 수령 화면(/payment/deliver)에서 제공.
    setGptState("locked");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const requestGpt = async (payload: SajuPayload, level: string) => {
    setGptState("loading"); setGptError("");
    try {
      const res = await fetch("/api/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sajuData: {
            manseryeokText: payload.manseryeokText,
            advancedText: payload.advancedText,
            yongSin: payload.yongSin,
          },
          level,
          product: product?.name ?? "",
        }),
      });
      const d = await res.json();
      if (!res.ok)      throw new Error(d.error ?? "解説の生成エラー");
      setGpt(d.interpretation);
      setGptState("done");
    } catch (e) {
      setGptError(e instanceof Error ? e.message : "解説の生成エラー");
      setGptState("error");
    }
  };
  void requestGpt; void gpt; void gptError;

  const [payMethod, setPayMethod] = useState<"komoju" | "paypal">("komoju");
  // PayPal: 서버에 PayPal 키가 설정돼 있으면 PayPal 버튼 표시 (없으면 숨김)
  const [paypalOn, setPaypalOn] = useState(false);
  // KOMOJU: sk_live 키가 있어야 실결제 가능 — 테스트 키면 버튼 자체를 숨긴다
  const [komojuOn, setKomojuOn] = useState(true);
  // 리포트 생성 가능 여부 — 서버에 생성 키가 없으면 결제 버튼을 잠근다.
  const [reportOn, setReportOn] = useState(true);
  useEffect(() => {
    fetch("/api/pay-methods")
      .then((r) => r.json())
      .then((d) => {
        const pp = Boolean(d?.paypal);
        const kj = d?.komoju !== false;
        setPaypalOn(pp);
        setKomojuOn(kj);
        setReportOn(d?.report !== false);
        if (!kj && pp) setPayMethod("paypal");
      })
      .catch(() => setPaypalOn(false));
  }, []);

  const startCheckout = async () => {
    if (!reportOn) {
      setCheckout({ loading: false, step: "idle", error: "現在、鑑定レポートの生成を一時停止しております。復旧まで今しばらくお待ちください。" });
      return;
    }
    if (!consentTerms || !consentAge) {
      setCheckout({ loading: false, step: "idle", error: "利用規約・個人情報処理方針・返金ポリシーへの同意と、年齢確認が必要です。" });
      return;
    }
    setCheckout((c) => ({ ...c, loading: true, step: "ready" }));
    try {
      const stored = sessionStorage.getItem("sajuInput");
      // PayPal을 선택한 경우에만 PayPal로 보낸다. 그 외에는 반드시 KOMOJU(컨비니·은행송금·Pay-easy·Paidy)로 보낸다.
      const endpoint = payMethod === "paypal" && paypalOn ? "/api/checkout/paypal" : "/api/checkout/komoju";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          sajuInput: stored ? JSON.parse(stored) : undefined,
          consent: { terms: true, age: true, version: PURCHASE_CONSENT_VERSION },
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "決済セッションの作成に失敗しました");
      if (d.error && typeof d.error === "string" && containsHangul(d.error)) {
        throw new Error("決済の準備に失敗しました。しばらくしてからもう一度お試しください。");
      }
      if (d.checkoutUrl?.startsWith("http")) window.location.href = d.checkoutUrl;
      else router.push(d.checkoutUrl);
    } catch (e) {
      setCheckout({ loading: false, step: "idle", error: e instanceof Error ? e.message : "エラー" });
    }
  };

  if (!data) return <div className="wrap"><p className="dimtxt">データを読み込み中...</p></div>;

  const s = data.saju;
  const ec = s.elementCount;
  const ecTotal = ec.목 + ec.화 + ec.토 + ec.금 + ec.수;
  const dmE = ELEMENT_JA[s.dayMaster.element];
  const strongest = (["목", "화", "토", "금", "수"] as const).reduce((a, b) => (ec[a] >= ec[b] ? a : b));
  const weakest = (["목", "화", "토", "금", "수"] as const).reduce((a, b) => (ec[a] <= ec[b] ? a : b));
  // /api/saju는 yongSin.yongSin(오행 문자)로 내려주고, 일부 경로는 finalSelection 형태를 쓴다.
  // 두 형태를 모두 받아 用神 섹션이 비어 보이지 않게 한다.
  const yongEl = data.yongSin?.finalSelection?.element ?? data.yongSin?.yongSin ?? "";
  const yongJa = ELEMENT_SENTENCE_JA[yongEl] ?? yongEl;
  const yongTenGod = data.yongSin?.finalSelection?.tenGod ?? "";
  const yongTenGodJa = TEN_GOD_JA[yongTenGod]?.ja ?? yongTenGod;

  // 만세력 상세 — 카드 블록(API가 구조 분해) 또는 텍스트 폴백
  const mText = data.manseryeokText ?? "";
  const mBlocks = (data.manseryeokBlocks ?? (mText && !containsHangul(mText) ? null : null)) as DetailBlock[] | null | undefined;
  const blocks: DetailBlock[] = mBlocks
    ?? (mText
      ? mText
          .replace(/[\uac00-\ud7a3]+/g, "")
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .length > 0
        ? [] // 폴백 블록이 없으면 텍스트 모드로 표시
        : []
      : []);
  const hasBlocks = blocks.length > 0;

  const isMonthly = productId === "saju-monthly";
  const ms = isMonthly ? data.monthlySummary : undefined;
  // 개인화 해석 (모든 상품 공통 — 계산 엔진 기반, GPT 불사용)
  const ps = data.personalSummary;
  // 상품별 CTA — 혜택 중심 문구 (계산값·가격은 그대로 반영)
  const ctaText = () => {
    const yen = product ? `¥${product.price.toLocaleString()}` : "";
    const suffix = `（${yen}）`;
    if (isMonthly) {
      return `あなた専用の月間運勢レポートを見る${suffix}`;
    }
    return `あなたの命式を深く読み解く${suffix}`;
  };

  const paymentLabel = payMethod === "paypal"
    ? "PayPal（クレジットカード）"
    : "コンビニ決済・銀行振込・Pay-easy・あと払い（Paidy）";

  // 特定商取引法の最終確認画面。商品・価格・支払方法・引渡し・返金条件を決済直前に再表示する。
  const purchaseConsent = product ? (
    <div className="purchase-consent">
      <p className="pc-title">最終確認</p>
      <dl className="pc-list">
        <div><dt>販売者</dt><dd>seoul star</dd></div>
        <div><dt>商品</dt><dd>{product.name}</dd></div>
        <div><dt>価格</dt><dd>¥{product.price.toLocaleString()}（税込）</dd></div>
        <div><dt>支払方法</dt><dd>{paymentLabel}</dd></div>
        <div><dt>引渡し時期</dt><dd>決済完了後5〜15分（混雑時は最大24時間）</dd></div>
        <div><dt>返金条件</dt><dd>デジタルコンテンツのため提供後返金不可。システム障害は14日以内に全額返金。</dd></div>
      </dl>
      <label className="pc-check">
        <input type="checkbox" checked={consentTerms} onChange={(e) => setConsentTerms(e.target.checked)} />
        <span><a href="/terms" target="_blank">利用規約</a>・<a href="/privacy" target="_blank">個人情報処理方針</a>・<a href="/tokushoho" target="_blank">特定商取引法に基づく表記</a>・<a href="/refunds" target="_blank">返金ポリシー</a>に同意します</span>
      </label>
      <label className="pc-check">
        <input type="checkbox" checked={consentAge} onChange={(e) => setConsentAge(e.target.checked)} />
        <span>私は18歳以上です。18歳未満は購入できません。</span>
      </label>
      <p className="pc-disclaimer">鑑定結果は参考情報であり、結果を保証するものではありません。医療・法律・投資の助言ではありません。</p>
      <p className="pc-contact">お問い合わせ：unmeisaju@gmail.com</p>
    </div>
  ) : null;

  return (
    <div className="wrap">
      <h1 className="ttl"><span className="seal" aria-hidden="true">命</span>四柱推命 鑑定結果</h1>
      {product && (
        <p className="sub">
          {userName ? `${userName} 様 · ` : ""}{product.name} · {s.solarDate ? `${s.solarDate.year}.${s.solarDate.month}.${s.solarDate.day}生まれ` : ""}{s.lunarDate ? `（旧暦 ${s.lunarDate.year}.${s.lunarDate.month}.${s.lunarDate.day}）` : ""}
        </p>
      )}

      {/* ── 해석 첫 장: 템플릿 배경 + 그 위에 바로 요약 (빈 표지 없음) ── */}
      {product && (
        <div
          className="cover-summary"
          style={{ backgroundImage: `linear-gradient(rgba(247,244,238,0.90), rgba(247,244,238,0.96)), url(${TEMPLATE(product.template)})` }}
        >
          <div className="cs-head">
            <span className="cs-product">{userName ? `${userName} 様` : product.name}</span>
            <span className="cs-date">{s.solarDate ? `${s.solarDate.year}.${s.solarDate.month}.${s.solarDate.day}生まれ` : ""}{s.lunarDate ? `（旧暦 ${s.lunarDate.year}.${s.lunarDate.month}.${s.lunarDate.day}）` : ""}</span>
          </div>
          <div className="cs-body">
            <h2 className="cs-title">{isMonthly && ms ? `${ms.targetYear}年${ms.targetMonth}月の鑑定レポート` : "鑑定レポート"}</h2>
            <p className="cs-note">
              {isMonthly && ms
                ? `${ms.targetYear}年${ms.targetMonth}月（月柱 ${ms.monthPillar}）のあなた専用レポートを、A4 PDF保存版で発行します。日ごとの干支・十星を全日分析し、仕事・人間関係・コンディション・お金の乗りやすい日をカレンダーにまとめます。`
                : "命式・用神・大運・神殺までを総合した詳細鑑定解説を、A4 PDF保存版レポートとして発行します。レポートはこのページ上とメール（PDF）でお受け取りいただけます。"}
            </p>
            {product && (
              <div className="pay-choice" role="radiogroup" aria-label="お支払い方法">
                {komojuOn && (
                  <button
                    type="button"
                    className={`pay-opt ${payMethod === "komoju" ? "on" : ""}`}
                    onClick={() => setPayMethod("komoju")}
                    aria-pressed={payMethod === "komoju"}
                  >
                    <span className="pay-opt-t">コンビニ・銀行振込</span>
                    <span className="pay-opt-d">Pay-easy・Paidyも選べます</span>
                  </button>
                )}
                {paypalOn && (
                  <button
                    type="button"
                    className={`pay-opt ${payMethod === "paypal" ? "on" : ""}`}
                    onClick={() => setPayMethod("paypal")}
                    aria-pressed={payMethod === "paypal"}
                  >
                    <span className="pay-opt-t">PayPal</span>
                    <span className="pay-opt-d">PayPal残高・カードでお支払い</span>
                  </button>
                )}
              </div>
            )}
            {purchaseConsent}
            {product && (
              <button className="unlock" onClick={startCheckout} disabled={checkout.loading || !consentTerms || !consentAge}>                  {checkout.loading
                    ? "決済ページへ..."
                    : ctaText()}
              </button>
            )}
            {product && (
              <p className="delivery-note">
                A4 PDF｜日本語レポート｜メール送付（通常5〜15分／混雑時は最大24時間）｜追加料金なし<br />{komojuOn ? "決済方法はコンビニ決済・銀行振込・Pay-easy・あと払い（Paidy）・PayPalです" : "決済方法はPayPalです"}
              </p>
            )}
            {product && <PaymentTrust />}
            {product && (
              <p className="legal-link">
                お支払い前に
                <a href="/tokushoho">特定商取引法に基づく表記</a>・
                <a href="/refunds">返金ポリシー</a>
                をご確認ください。
              </p>
            )}
            {checkout.step === "ready" && product && (
              <p className="lockprice">¥{product.price.toLocaleString()}（税込）</p>
            )}
            {checkout.error && <p className="cs-err">{checkout.error}</p>}
          </div>
        </div>
      )}

      {/* ── 무료 등급 요약은 위 표지에 통합됨 (중복 방지) ── */}

      {/* ── ① 개인화 후킹 + 상단 요약 (일간·격국·대운·강위 — 계산 근거 표시) ── */}
      {ps && (ps.hooks.length > 0 || ps.topPoints.length > 0) && (
        <section className="hookbox">
          <div className="hookbox-label">まず、あなたへ（計算結果から読み取ったポイント）</div>
          {userName && <p className="hookname">{userName} 様</p>}
          {ps.personalHook && <p className="hookstory">{ps.personalHook}</p>}
          {ps.topPoints.map((pt, i) => (
            <div key={i} className="toppoint">
              <div className="tp-label">{pt.label}</div>
              <div className="tp-row"><span className="tp-tag tp-tag-b">計算根拠</span><p>{pt.basis}</p></div>
              <div className="tp-row"><span className="tp-tag tp-tag-a">あなたへの現れ方</span><p>{pt.appear}</p></div>
              <div className="tp-row"><span className="tp-tag tp-tag-u">活かし方</span><p>{pt.use}</p></div>
            </div>
          ))}
        </section>
      )}

      {/* ── ② 본질 카드 ── */}
      <section className="me">
        <div className="me-head">あなたの生まれ持った本質は…</div>
        <div className="me-body">
          <span className="me-badge" style={{ borderColor: dmE?.color }}>{dmE?.kanji}（{dmE?.kana}）の日干</span>
          <span className="me-han">{s.dayMaster.han}</span>
        </div>
        <p className="me-desc">{dmE?.desc}を持つ日干です。四柱推命では、この日干が「生まれたときのあなた自身」を表します。</p>
        {ps && <p className="me-core">{ps.coreNature}</p>}
      </section>

      {/* ── ③ 현재 대운 하이라이트 ── */}
      {ps?.currentDaeyun && (
        <section className="sec">
          <h2>いまの大運（10年運）— {ps.currentDaeyun.ageRange}・{ps.currentDaeyun.pillarHan}</h2>
          <div className="dynow">
            <div className="dynow-head">
              <span className="dynow-han">{ps.currentDaeyun.pillarHan}</span>
              <span className="dynow-tg">{ps.currentDaeyun.tenGodJa}</span>
              <span className="dynow-age">{ps.currentDaeyun.ageRange}</span>
            </div>
            <p className="dynow-mean">{ps.currentDaeyun.meaning}</p>
            <p className="dynow-adv">→ {ps.currentDaeyun.advice}</p>
          </div>
        </section>
      )}

      {/* ── ④ 강점 / ⑤ 주의 패턴 / ⑥ 활용·관계·행동 ── */}
      {ps && (
        <section className="sec">
          <div className="psgrid">
            <div className="pscard ps-strength">
              <div className="ps-t">あなただけの強み</div>
              <p>{ps.hiddenStrength}</p>
            </div>
            <div className="pscard ps-worry">
              <div className="ps-t">繰り返しやすい考え・行動のクセ</div>
              <p>{ps.recurringWorry}</p>
            </div>
            <div className="pscard ps-career">
              <div className="ps-t">仕事・お金で活かすには</div>
              <p>{ps.careerWealth}</p>
            </div>
            <div className="pscard ps-rel">
              <div className="ps-t">人間関係で意識したいこと</div>
              <p>{ps.relationshipNote}</p>
            </div>
          </div>
          <div className="psaction">{ps.actionNow}</div>
        </section>
      )}

      {/* ── 월간운세 블록 (월간 상품 전용) ── */}
      {isMonthly && ms && (
        <section className="msec">
          <div className="mtheme">
            <div className="mtheme-label">今月のテーマ（{ms.targetYear}年{ms.targetMonth}月・月柱 {ms.monthPillar}）</div>
            <p className="mtheme-text">{ms.monthlyTheme}</p>
            {ms.oneLineHooks.map((h, i) => <p key={i} className="mhook">{h}</p>)}
          </div>
          <div className="mflow">
            <h3>今月の流れ</h3>
            <p>{ms.currentLuckSummary}</p>
          </div>
          <div className="mfields">
            <div className="mfield"><span className="mfield-t">学び・仕事</span><p>{ms.studyOrWorkAdvice}</p></div>
            <div className="mfield"><span className="mfield-t">人間関係</span><p>{ms.relationshipAdvice}</p></div>
            <div className="mfield"><span className="mfield-t">コンディション</span><p>{ms.healthOrConditionAdvice}</p></div>
            <div className="mfield"><span className="mfield-t">お金・活動</span><p>{ms.moneyAdvice}</p></div>
          </div>
          <div className="maction">{ms.actionTip}</div>
          <div className="mpreview">
            <div className="mpreview-t">有料レポートでわかること</div>
            <p>{ms.reportPreview}</p>
          </div>
        </section>
      )}

      {/* ── 四柱 ── */}
      <div className="pillars">
        <PillarCard label="年柱" role="祖父・幼少期の運" pillar={s.yearPillar} />
        <PillarCard label="月柱" role="親・仕事の運" pillar={s.monthPillar} />
        <PillarCard label="日柱" role="あなた自身・配偶者" pillar={s.dayPillar} isDay />
        <PillarCard label="時柱" role="子供・晩年の運" pillar={s.hourPillar} />
      </div>
      {s.voidBranches.length > 0 && (
        <p className="void">空亡（うんそう）: {s.voidBranches.map((b) => VOID_JA[b] ?? b).join("・")}</p>
      )}

      {/* ── 오행: 분포(개수)와 강위(참고 점수)를 분리해 표시 ── */}
      <section className="sec">
        <h2>五行のバランス — 分布と強弱は別ものです</h2>
        <div className="elem">
          {(["목", "화", "토", "금", "수"] as const).map((k) => {
            const el = ELEMENT_JA[k];
            const pct = Math.round((ec[k] / ecTotal) * 100);
            const isMe = k === s.dayMaster.element;
            return (
              <div key={k} className="elem-col">
                <div className="elem-pct">{pct}%</div>
                <div className="elem-bar" style={{ height: `${(ec[k] / ecTotal) * 90 + 8}px`, background: el.color, opacity: isMe ? 1 : 0.75 }} />
                <div className="elem-l" style={{ color: el.color, fontWeight: isMe ? 800 : 500 }}>
                  {el.kanji}（{ec[k]}個）{isMe && <div className="elem-me">あなた</div>}
                </div>
              </div>
            );
          })}
        </div>
        <p className="elem-cap">↑ 五行の分布 — 天干・地支に含まれる数（個数）</p>
        {ps && (
          <div className="elem-strength">
            <div className="elem-cap2">↓ 五行の強弱 — 月令・季節・通根を反映した参考スコア</div>
            <div className="erow">
              {ps.element.strengths.map((e, i) => (
                <div key={i} className="ecell">
                  <span className="ecell-k" style={{ color: e.color }}>{e.kanji}</span>
                  <span className="ecell-s">{e.status}（{e.score}点）</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <p className="elem-note">
          {ps
            ? ps.element.note
            : <>最も強いエネルギー: <strong style={{ color: ELEMENT_JA[strongest]?.color }}>{ELEMENT_JA[strongest]?.kanji}</strong> — {ELEMENT_JA[strongest]?.desc}<br /></>
          }
          ※「足りない五行をそのまま補えばよい」とは限りません。用神・喜神と合わせて総合的に読みます。<br />
          ※ 季節（月令）・地支の支持（通根）・合沖の影響を反映した総合判定です。
        </p>
      </section>

      {/* ── 用神 ── */}
      {yongEl && (
        <section className="sec">
          <h2>用神（あなたを支える最強のエネルギー）</h2>
          <p className="yg">
            <span className="yg-badge">{yongJa}</span>
            {yongTenGodJa && <span className="yg-tg">{yongTenGodJa}</span>}
          </p>
          {data.yongSin.summary && !containsHangul(data.yongSin.summary) && (
            <p className="ygdesc">{data.yongSin.summary}</p>
          )}
          {(!data.yongSin.summary || containsHangul(data.yongSin.summary)) && (
            <p className="ygdesc">
              あなたの命式を整える鍵は「{yongJa}」です。このエネルギーを日常（色・方角・趣味・職業）に取り入れると運気が流れに乗ります。
            </p>
          )}
        </section>
      )}

      {/* ── 大運 ── */}
      <section className="sec">
        <h2>大運（じょううん）— 10年ごとの人生の流れ</h2>
        <div className="scroll">
          {s.majorLuck.map((d) => {
            const tg = TEN_GOD_JA[d.tenGod.name];
            return (
              <div key={d.order} className="luck">
                <span className="lnum">{d.startAge}〜{d.endAge}歳</span>
                <span className="lhan">{d.pillar.stem.han}{d.pillar.branch.han}</span>
                <span className="ltg">{tg?.short ?? d.tenGod.name}</span>
                <span className="ldesc">{tg?.desc.split("。")[0] ?? ""}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 歳運 ── */}
      <section className="sec">
        <h2>歳運（さいうん）— これから5年の流れ</h2>
        <div className="scroll">
          {data.yearlyLuck.map((y) => {
            const tg = TEN_GOD_JA[y.tenGod.name];
            return (
              <div key={y.year} className="luck">
                <span className="lnum">{y.year}年</span>
                <span className="lhan">{y.stem.han}{y.branch.han}</span>
                <span className="ltg">{tg?.short ?? y.tenGod.name}</span>
                <span className="ldesc">{tg?.desc.split("。")[0] ?? ""}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 神殺 — 吉星/凶星 구분 없이 강점·주의·행동을 함께 제시 ── */}
      {s.sinsal.length > 0 && (
        <section className="sec">
          <h2>神殺（しんさつ）— 生まれ持った特別な星</h2>
          <ul className="sinsal">
            {s.sinsal.map((x, i) => {
              const ja = SINSAL_JA[x.name];
              const baseName = (ja?.ja ?? x.name).replace(/[（].*/, "");
              const guide = ps?.sinsalGuides.find((g) => g.nameJa.replace(/[（].*/, "") === baseName);
              const good = (ja?.typeJa ?? (x.type === "길신" ? "吉星" : "凶星")) === "吉星";
              return (
                <li key={i} className={good ? "ss-good" : "ss-bad"}>
                  <strong>{ja?.ja ?? x.name}</strong>
                  <span className="ss-type">{good ? "吉星" : "凶星"}</span>
                  <div className="ss-desc">{ja?.descJa ?? x.description}</div>
                  {guide && (
                    <div className="ss-guide">
                      <div className="ss-row"><span className="ss-tag ss-tag-s">強み</span>{guide.strength}</div>
                      <div className="ss-row"><span className="ss-tag ss-tag-c">注意</span>{guide.caution}</div>
                      <div className="ss-row"><span className="ss-tag ss-tag-a">行動</span>{guide.action}</div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="ss-note">※ 神殺は補助指標です。命式全体（四柱・十神・大運）より優先されるものではありません。</p>
        </section>
      )}

      {/* ── 詳細解説の案内 (解説本文は決済後の受け取りページで提供) ── */}
      <section className="sec">
        <h2>詳細解説レポートについて</h2>
        <div className="gpt locked">
          <p className="locktitle">このページでは計算結果と無料の解説までをご確認いただけます</p>
          <p className="lockdesc">
            有料レポートでは、無料解説にはない「全大運の時期別解説」「職業・財運・人間関係の詳細」
            「期間別アドバイス」を一冊にまとめ、A4 PDF保存版で発行します。
            プレミアムでは「紫微斗数12宮」「14主星」「生年四化」も収録します。
            ご購入後すぐこのページに表示され、お客様のメールアドレスにもお送りします。
          </p>
                    {purchaseConsent}
          {product && (
            <button className="unlock" onClick={startCheckout} disabled={checkout.loading || !consentTerms || !consentAge}>                  {checkout.loading
              ? "決済ページへ..."
              : ctaText()}
            </button>
          )}
          {product && (
            <p className="delivery-note">
              A4 PDF｜日本語レポート｜メール送付（通常5〜15分／混雑時は最大24時間）｜追加料金なし<br />{komojuOn ? "決済方法はコンビニ決済・銀行振込・Pay-easy・あと払い（Paidy）・PayPalです" : "決済方法はPayPalです"}
            </p>
          )}
            {product && <PaymentTrust />}
            {product && (
              <p className="legal-link">
                お支払い前に
                <a href="/tokushoho">特定商取引法に基づく表記</a>・
                <a href="/refunds">返金ポリシー</a>
                をご確認ください。
              </p>
            )}
            {checkout.step === "ready" && product && (
              <p className="lockprice">¥{product.price.toLocaleString()}（税込）</p>
            )}
            {checkout.error && <p className="err">{checkout.error}</p>}
          {orderId && <p className="ordnote">注文番号: {orderId}</p>}
        </div>
      </section>

      <details className="manseryeok">
        <summary>万歳力 計算詳細を見る（命式データ・読み方・注意事項）</summary>
        {hasBlocks ? (
          <div className="mdetail">
            {blocks.map((b, i) => {
              if (b.kind === "guide") {
                const meaning = b.lines.filter((l) => l.startsWith("意味：")).map((l) => l.replace(/^意味：/, ""));
                const basis = b.lines.filter((l) => l.startsWith("判定根拠：")).map((l) => l.replace(/^判定根拠：/, ""));
                const caution = b.lines.filter((l) => l.startsWith("注意：")).map((l) => l.replace(/^注意：/, ""));
                const intro = b.lines.filter((l) => !/^(意味|判定根拠|注意)：/.test(l));
                return (
                  <div key={i} className="mcard mcard-guide">
                    <div className="mcard-title">{b.title}</div>
                    {intro.map((l, j) => <p key={`i${j}`} className="mcard-intro">{l}</p>)}
                    {meaning.length > 0 && (
                      <div className="mrow mrow-meaning">
                        <span className="mtag">意味</span>
                        <div>{meaning.map((l, j) => <p key={j}>{l}</p>)}</div>
                      </div>
                    )}
                    {basis.length > 0 && (
                      <div className="mrow mrow-basis">
                        <span className="mtag">判定根拠</span>
                        <div>{basis.map((l, j) => <p key={j}>{l}</p>)}</div>
                      </div>
                    )}
                    {caution.length > 0 && (
                      <div className="mrow mrow-note">
                        <span className="mtag">注意</span>
                        <div>{caution.map((l, j) => <p key={j}>{l}</p>)}</div>
                      </div>
                    )}
                  </div>
                );
              }
              if (b.kind === "note") {
                return (
                  <div key={i} className="mcard mcard-note">
                    <div className="mcard-title">{b.title}</div>
                    <ul>{b.lines.map((l, j) => <li key={j}>{l.replace(/^[・]/, "")}</li>)}</ul>
                  </div>
                );
              }
              // data / ziwei — 등폭 텍스트 유지가 자연스러운 블록
              return (
                <div key={i} className={`mcard ${b.kind === "ziwei" ? "mcard-ziwei" : "mcard-data"}`}>
                  <div className="mcard-title">{b.title}</div>
                  <pre>{b.lines.join("\n")}</pre>
                </div>
              );
            })}
          </div>
        ) : (
          <pre>{mText ? (containsHangul(mText) ? mText.replace(/[\uac00-\ud7a3]+/g, "") : mText) : ""}</pre>
        )}
      </details>

      <button className="home" onClick={() => router.push("/")}>← ホームへ戻る</button>

      <style jsx global>{`
.wrap { max-width: 520px; margin: 0 auto; padding: 28px 20px 64px; }
.ttl { display: flex; align-items: center; gap: 10px; font-family: var(--serif); font-size: 24px; font-weight: 500; line-height: 1.4; letter-spacing: 0.01em; }
.ttl .seal { width: 24px; height: 24px; font-size: 13px; }
.sub { font-size: 12px; color: var(--ink-3); margin: 6px 0 18px; line-height: 1.8; }
.dimtxt { color: var(--ink-3); padding: 48px 0; text-align: center; }
.cover-summary { position: relative; border-radius: var(--r-l); overflow: hidden; margin-bottom: 20px; border: 1px solid var(--line); background-size: cover; background-position: center; }
.cs-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--line); }
.cs-product { font-size: 12px; font-weight: 500; color: var(--ink-2); }
.cs-date { font-size: 11px; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.cs-body { padding: 16px; }
.cs-title { font-family: var(--serif); font-size: 18px; font-weight: 500; margin-bottom: 10px; line-height: 1.55; }
.cs-note { font-size: 12.5px; color: var(--ink-2); line-height: 1.9; background: var(--paper-2); border: 1px solid var(--line); border-radius: var(--r-m); padding: 12px 14px; }
.cs-err { color: var(--err); font-size: 12px; margin-top: 8px; }
.delivery-note { font-size: 11px; color: var(--ink-3); background: var(--paper-2); border: 1px solid var(--line); border-radius: var(--r-s); padding: 8px 10px; margin-top: 10px; line-height: 1.75; }
.legal-link { font-size: 11px; color: var(--ink-3); margin-top: 10px; text-align: center; line-height: 1.75; }
.legal-link a { text-decoration: underline; }
.purchase-consent { margin-top: 12px; border: 1px solid var(--line); border-radius: var(--r-m); background: var(--paper-2); padding: 12px 14px; text-align: left; }
.pc-title { font-size: 12px; font-weight: 600; margin-bottom: 8px; color: var(--ink); }
.pc-list { margin: 0 0 10px; font-size: 11px; line-height: 1.75; }
.pc-list > div { display: grid; grid-template-columns: 76px 1fr; gap: 6px; }
.pc-list dt { color: var(--ink-3); }
.pc-list dd { margin: 0; color: var(--ink-2); }
.pc-check { display: flex; gap: 8px; align-items: flex-start; font-size: 11px; line-height: 1.7; color: var(--ink-2); margin-top: 7px; cursor: pointer; }
.pc-check input { margin-top: 2px; accent-color: var(--ink); flex-shrink: 0; }
.pc-check a { text-decoration: underline; }
.pc-disclaimer { margin: 8px 0 0; font-size: 10.5px; line-height: 1.7; color: var(--ink-3); }
.pc-contact { margin: 4px 0 0; font-size: 10.5px; line-height: 1.7; color: var(--ink-3); }
.pay-choice { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
.pay-opt { padding: 10px 8px; border: 1px solid var(--line-strong); border-radius: var(--r-m); background: var(--surface); display: flex; flex-direction: column; gap: 2px; align-items: center; transition: background 0.16s var(--ease), border-color 0.16s var(--ease); }
.pay-opt.on { border-color: var(--ink); background: var(--ink); }
.pay-opt-t { font-size: 12.5px; font-weight: 500; color: var(--ink); }
.pay-opt-d { font-size: 10px; color: var(--ink-3); }
.pay-opt.on .pay-opt-t { color: var(--paper); }
.pay-opt.on .pay-opt-d { color: rgba(247, 244, 238, 0.7); }
.cover-summary .ptrust { background: var(--surface); }
.cover-summary .unlock { margin-top: 12px; }
.unlock { display: block; width: 100%; min-height: 48px; padding: 14px; background: var(--ink); color: var(--paper); font-weight: 500; font-size: 14px; border-radius: var(--r-m); transition: background 0.16s var(--ease); }
.unlock:hover { background: #2e2922; }
.unlock:disabled { opacity: 0.55; }
.lockprice { font-size: 12px; color: var(--ink-3); margin-top: 8px; font-variant-numeric: tabular-nums; }
.me { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-l); padding: 16px; margin-bottom: 16px; }
.me-head { font-size: 12px; color: var(--ink-3); margin-bottom: 10px; }
.me-body { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.me-badge { color: var(--ink-2); font-weight: 500; font-size: 13px; padding: 4px 11px; border: 1px solid var(--line-strong); border-radius: 4px; background: var(--surface); }
.me-han { font-family: var(--serif); font-size: 26px; letter-spacing: 0.08em; }
.me-desc { font-size: 12.5px; color: var(--ink-2); margin-top: 10px; line-height: 1.9; }
.pillars { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.pcard { background: var(--paper-2); border: 1px solid var(--line); border-radius: var(--r-s); padding: 12px 4px; text-align: center; }
.pcard.dim { opacity: 0.55; }
.plabel { font-size: 10px; color: var(--ink-3); }
.phan { font-family: var(--serif); font-size: 20px; letter-spacing: 0.1em; margin: 4px 0 2px; }
.pkana { font-size: 9.5px; color: var(--ink-3); line-height: 1.5; }
.pelem { display: flex; justify-content: center; gap: 3px; margin-top: 4px; }
.edot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.prole { font-size: 9px; color: var(--ink-3); margin-top: 4px; }
.pnone { font-size: 12px; color: var(--ink-3); padding: 18px 0; }
.void { font-size: 11px; color: var(--ink-3); margin-top: 8px; }
.sec { margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--line); }
.sec h2 { font-family: var(--serif); font-size: 15px; font-weight: 500; margin-bottom: 10px; line-height: 1.6; }
.elem { display: flex; gap: 10px; align-items: flex-end; }
.elem-col { flex: 1; text-align: center; }
.elem-pct { font-size: 10px; color: var(--ink-3); margin-bottom: 3px; font-variant-numeric: tabular-nums; }
.elem-bar { width: 100%; border-radius: 3px 3px 0 0; margin: 0 auto 4px; }
.elem-l { font-size: 11px; }
.elem-me { font-size: 9px; background: var(--ink); color: var(--paper); border-radius: 3px; padding: 1px 6px; margin-top: 3px; display: inline-block; }
.elem-note { font-size: 12px; color: var(--ink-2); background: var(--paper-2); border: 1px solid var(--line); border-radius: var(--r-s); padding: 10px 12px; margin-top: 12px; line-height: 1.9; }
.yg { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.yg-badge { background: var(--ink); color: var(--paper); font-family: var(--serif); font-size: 16px; padding: 7px 14px; border-radius: 6px; }
.yg-tg { font-size: 13.5px; color: var(--ink-2); font-weight: 500; }
.ygdesc { font-size: 12px; color: var(--ink-2); margin-top: 8px; line-height: 1.9; }
.scroll { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; }
.scroll::-webkit-scrollbar { display: none; }
.luck { flex-shrink: 0; background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-s); padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 118px; max-width: 118px; }
.lnum { font-size: 10px; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.lhan { font-family: var(--serif); font-size: 16px; }
.ltg { font-size: 11px; color: var(--ink-2); font-weight: 500; }
.ldesc { font-size: 9.5px; color: var(--ink-3); line-height: 1.55; }
.sinsal { list-style: none; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sinsal li { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-s); padding: 10px 12px; font-size: 12.5px; }
.ss-good { border-left: 2px solid var(--ok); }
.ss-bad { border-left: 2px solid var(--seal); }
.ss-type { font-size: 10px; padding: 1px 6px; border-radius: 3px; margin-left: 8px; background: var(--paper-2); border: 1px solid var(--line); color: var(--ink-2); }
.ss-desc { font-size: 11.5px; color: var(--ink-2); margin-top: 4px; line-height: 1.75; }
.gpt { padding: 16px; border-radius: var(--r-m); font-size: 13.5px; line-height: 1.95; }
.gpt.done { background: var(--surface); border: 1px solid var(--line); white-space: pre-wrap; }
.gpt.loading { color: var(--ink-3); text-align: center; }
.gpt.locked { background: var(--ink); color: var(--paper); }
.locktitle { font-family: var(--serif); font-size: 16px; margin-bottom: 6px; }
.lockdesc { font-size: 12px; color: rgba(247, 244, 238, 0.72); margin-bottom: 14px; line-height: 1.8; }
.msec { margin-top: 24px; display: flex; flex-direction: column; gap: 12px; }
.mtheme { background: var(--ink); color: var(--paper); border-radius: var(--r-l); padding: 18px 16px; }
.mtheme-label { font-size: 11px; color: rgba(247, 244, 238, 0.64); margin-bottom: 8px; }
.mtheme-text { font-family: var(--serif); font-size: 16px; font-weight: 500; line-height: 1.8; margin: 0 0 10px; }
.mhook { font-size: 12.5px; line-height: 1.95; margin: 6px 0 0; padding-left: 12px; border-left: 2px solid rgba(247, 244, 238, 0.4); color: rgba(247, 244, 238, 0.9); }
.hookbox { background: var(--ink); color: var(--paper); border-radius: var(--r-l); padding: 18px 16px; margin-bottom: 16px; }
.hookbox-label { font-size: 11px; color: rgba(247, 244, 238, 0.64); margin-bottom: 10px; }
.hookline { font-size: 12.5px; line-height: 1.95; margin: 0 0 8px; padding-left: 12px; border-left: 2px solid rgba(247, 244, 238, 0.4); }
.hookname { font-family: var(--serif); font-size: 15px; color: rgba(247, 244, 238, 0.92); margin-bottom: 8px; }
.hookstory { font-size: 13px; line-height: 2; margin: 0 0 14px; padding: 12px 14px; background: rgba(247, 244, 238, 0.06); border: 1px solid rgba(247, 244, 238, 0.16); border-radius: var(--r-s); }
.toppoint { background: rgba(247, 244, 238, 0.05); border: 1px solid rgba(247, 244, 238, 0.14); border-radius: var(--r-s); padding: 12px 14px; margin-bottom: 8px; }
.tp-label { font-size: 13px; font-weight: 500; color: rgba(247, 244, 238, 0.95); margin-bottom: 8px; }
.tp-row { display: flex; gap: 8px; align-items: flex-start; margin-bottom: 6px; }
.tp-row:last-child { margin-bottom: 0; }
.tp-row p { font-size: 12px; line-height: 1.85; color: rgba(247, 244, 238, 0.78); margin: 0; }
.tp-tag { flex-shrink: 0; font-size: 10px; font-weight: 500; padding: 3px 7px; border-radius: 3px; white-space: nowrap; background: rgba(247, 244, 238, 0.12); color: rgba(247, 244, 238, 0.82); }
.tp-tag-b, .tp-tag-a, .tp-tag-u { background: rgba(247, 244, 238, 0.12); color: rgba(247, 244, 238, 0.82); }
.hookline:last-child { margin-bottom: 0; }
.me-core { font-size: 12.5px; color: var(--ink-2); margin-top: 10px; line-height: 1.9; background: var(--paper-2); border: 1px solid var(--line); border-radius: var(--r-s); padding: 10px 12px; }
.dynow { background: var(--surface); border: 1px solid var(--line); border-left: 2px solid var(--seal); border-radius: var(--r-m); padding: 14px 16px; }
.dynow-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
.dynow-han { font-family: var(--serif); font-size: 22px; }
.dynow-tg { font-size: 13.5px; font-weight: 500; color: var(--seal); }
.dynow-age { font-size: 11px; color: var(--ink-3); margin-left: auto; font-variant-numeric: tabular-nums; }
.dynow-mean { font-size: 12.5px; color: var(--ink-2); line-height: 1.9; margin: 0; }
.dynow-adv { font-size: 12.5px; color: var(--ok); line-height: 1.9; margin: 8px 0 0; font-weight: 500; }
.psgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pscard { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); padding: 12px; }
.pscard .ps-t { display: inline-block; font-size: 10.5px; font-weight: 500; border-radius: 3px; padding: 2px 8px; margin-bottom: 6px; background: var(--paper-2); border: 1px solid var(--line); color: var(--ink-2); }
.pscard p { font-size: 11.5px; color: var(--ink-2); line-height: 1.85; margin: 0; }
.ps-strength { border-left: 2px solid var(--ok); }
.ps-worry { border-left: 2px solid var(--seal); }
.ps-career, .ps-rel { border-left: 2px solid var(--line-strong); }
.psaction { background: var(--surface); border: 1px solid var(--line); border-left: 2px solid var(--ok); border-radius: var(--r-m); padding: 12px 14px; font-size: 12.5px; color: var(--ink-2); line-height: 1.9; margin-top: 8px; }
.elem-cap, .elem-cap2 { font-size: 10.5px; color: var(--ink-3); margin-top: 6px; }
.elem-strength { margin-top: 4px; }
.erow { display: flex; gap: 6px; margin-top: 6px; }
.ecell { flex: 1; background: var(--paper-2); border: 1px solid var(--line); border-radius: 6px; padding: 6px 4px; text-align: center; }
.ecell-k { font-family: var(--serif); font-size: 14px; display: block; }
.ecell-s { font-size: 9.5px; color: var(--ink-3); }
.ss-guide { margin-top: 8px; border-top: 1px solid var(--line); padding-top: 8px; }
.ss-row { display: flex; gap: 6px; align-items: flex-start; font-size: 11.5px; color: var(--ink-2); line-height: 1.75; margin-bottom: 4px; }
.ss-tag { flex-shrink: 0; font-size: 9.5px; font-weight: 500; padding: 1px 6px; border-radius: 3px; margin-top: 1px; border: 1px solid var(--line); color: var(--ink-2); background: var(--paper-2); }
.ss-tag-s, .ss-tag-c, .ss-tag-a { background: var(--paper-2); color: var(--ink-2); }
.ss-note { font-size: 10.5px; color: var(--ink-3); margin-top: 10px; line-height: 1.75; }
.mflow { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); padding: 14px 16px; }
.mflow h3 { font-family: var(--serif); font-size: 14px; font-weight: 500; margin: 0 0 6px; }
.mflow p { font-size: 12.5px; color: var(--ink-2); line-height: 1.95; margin: 0; }
.mfields { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.mfield { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); padding: 12px; }
.mfield-t { display: inline-block; font-size: 10.5px; font-weight: 500; color: var(--ink-2); background: var(--paper-2); border: 1px solid var(--line); border-radius: 3px; padding: 2px 8px; margin-bottom: 6px; }
.mfield p { font-size: 11.5px; color: var(--ink-2); line-height: 1.85; margin: 0; }
.maction { background: var(--surface); border: 1px solid var(--line); border-left: 2px solid var(--ok); border-radius: var(--r-m); padding: 12px 14px; font-size: 12.5px; color: var(--ink-2); line-height: 1.9; }
.mpreview { background: var(--paper-2); border: 1px dashed var(--line-strong); border-radius: var(--r-m); padding: 14px 16px; }
.mpreview-t { font-size: 12px; font-weight: 500; color: var(--seal); margin-bottom: 6px; }
.mpreview p { font-size: 12px; color: var(--ink-2); line-height: 1.95; margin: 0; }
.mbasis { font-size: 10.5px; color: var(--ink-3); line-height: 1.75; }
.ordnote { font-size: 11px; color: rgba(247, 244, 238, 0.6); margin-top: 10px; }
.fallback-note { margin-top: 14px; font-size: 11.5px; color: var(--ink-3); }
.retry { margin-top: 8px; min-height: 36px; padding: 8px 18px; border: 1px solid var(--line-strong); color: var(--ink); background: var(--surface); border-radius: var(--r-s); font-size: 12.5px; font-weight: 500; }
.spin { display: inline-block; width: 14px; height: 14px; border: 2px solid var(--line-strong); border-top-color: var(--ink); border-radius: 50%; animation: sp 0.8s linear infinite; margin-right: 8px; vertical-align: middle; }
@keyframes sp { to { transform: rotate(360deg); } }
.manseryeok { margin-top: 26px; }
.manseryeok summary { font-size: 12.5px; color: var(--ink-3); cursor: pointer; }
.manseryeok pre { margin-top: 10px; background: var(--surface); border: 1px solid var(--line); padding: 14px; border-radius: var(--r-s); font-size: 11px; line-height: 1.75; overflow-x: auto; white-space: pre-wrap; font-family: ui-monospace, "SF Mono", Menlo, monospace; }
.mdetail { margin-top: 12px; display: flex; flex-direction: column; gap: 10px; }
.mcard { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-m); padding: 14px; }
.mcard-title { font-family: var(--serif); font-size: 14px; font-weight: 500; color: var(--ink); margin-bottom: 8px; line-height: 1.6; }
.mcard-data { background: var(--paper-2); }
.mcard-data .mcard-title { color: var(--ink-2); }
.mcard-data pre { margin: 0; background: transparent; padding: 0; font-size: 11.5px; line-height: 1.85; white-space: pre-wrap; }
.mcard-guide { border-left: 2px solid var(--line-strong); }
.mcard-intro { font-size: 12.5px; color: var(--ink-2); line-height: 1.95; margin-bottom: 8px; }
.mrow { display: flex; gap: 8px; margin-top: 8px; align-items: flex-start; }
.mrow > div { flex: 1; }
.mrow p { font-size: 12px; line-height: 1.85; margin: 0; color: var(--ink-2); }
.mtag { flex-shrink: 0; font-size: 10px; font-weight: 500; padding: 2px 7px; border-radius: 3px; margin-top: 1px; background: var(--paper-2); border: 1px solid var(--line); color: var(--ink-2); }
.mrow-meaning .mtag, .mrow-basis .mtag, .mrow-note .mtag { background: var(--paper-2); color: var(--ink-2); }
.mrow-meaning p { color: var(--ink-2); }
.mrow-basis p { color: var(--ink-2); }
.mrow-note p { color: var(--ink-3); }
.mcard-note { background: var(--paper-2); }
.mcard-note ul { margin: 0; padding-left: 16px; }
.mcard-note li { font-size: 11.5px; color: var(--ink-2); line-height: 1.85; }
.mcard-ziwei { background: var(--surface); border-color: var(--line); }
.mcard-ziwei .mcard-title { color: var(--ink); }
.mcard-ziwei pre { margin: 0; background: transparent; padding: 0; font-size: 11.5px; line-height: 1.85; white-space: pre-wrap; }
.home { display: block; width: 100%; margin-top: 24px; padding: 14px; border: 1px solid var(--line-strong); border-radius: var(--r-m); font-size: 13.5px; font-weight: 500; color: var(--ink-2); text-align: center; background: var(--surface); }
.err { color: var(--err); font-size: 12px; margin-top: 8px; }
`}</style>
    </div>
  );
}

export default function ResultPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: "#999" }}>読み込み中...</div>}>
      <ResultInner />
    </Suspense>
  );
}
