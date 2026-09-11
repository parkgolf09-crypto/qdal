"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { findProduct, TEMPLATE } from "@/lib/catalog";

interface Stem { han: string; kor: string; element: string; }
interface Pillar { stem: Stem; branch: Stem; }
interface SajuPayload {
  saju: {
    yearPillar: Pillar; monthPillar: Pillar; dayPillar: Pillar; hourPillar: Pillar | null;
    dayMaster: Stem; voidBranches: string[];
    elementCount: { 목: number; 화: number; 토: number; 금: number; 수: number };
    sinsal: { name: string; type: string; description: string }[];
    majorLuck: { order: number; startAge: number; endAge: number; pillar: Pillar; tenGod: { name: string } }[];
    lunarDate: { year: number; month: number; day: number };
  };
  yongSin: { summary?: string; finalSelection?: { element?: string; tenGod?: string } };
  yearlyLuck: { year: number; stem: Stem; branch: Stem; tenGod: { name: string } }[];
  advancedText: string;
  manseryeokText: string;
}

const ELEMENT_COLOR: Record<string, string> = { 목: "#4CAF50", 화: "#F44336", 토: "#FFC107", 금: "#9E9E9E", 수: "#2196F3" };
const ELEMENT_JA: Record<string, string> = { 목: "木", 화: "火", 토: "土", 금: "金", 수: "水" };

function PillarCard({ label, pillar, isDay }: { label: string; pillar: Pillar | null; isDay?: boolean }) {
  if (!pillar) {
    return (
      <div className="pcard dim">
        <div className="plabel">{label}</div>
        <div className="pnone">時間未詳</div>
      </div>
    );
  }
  return (
    <div className="pcard" style={isDay ? { background: "#111", color: "#fff" } : undefined}>
      <div className="plabel">{label}</div>
      <div className="phan">{pillar.stem.han}{pillar.branch.han}</div>
      <div className="pkor">{pillar.stem.kor}{pillar.branch.kor}</div>
      <div className="pelem">{ELEMENT_JA[pillar.stem.element]}·{ELEMENT_JA[pillar.branch.element]}</div>
    </div>
  );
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
  const [checkout, setCheckout] = useState<{ loading: boolean; url?: string; mode?: string; error?: string }>({ loading: false });

  useEffect(() => {
    const stored = sessionStorage.getItem("sajuResult");
    if (!stored) { router.replace("/"); return; }
    const payload = JSON.parse(stored) as SajuPayload;
    setData(payload);

    if (!isFree) { setGptState("locked"); return; }
    requestGpt(payload, product?.gptLevel ?? "free");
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
      if (!res.ok) throw new Error(d.error ?? "GPT 오류");
      setGpt(d.interpretation);
      setGptState("done");
    } catch (e) {
      setGptError(e instanceof Error ? e.message : "GPT 해석 오류");
      setGptState("error");
    }
  };

  const startCheckout = async () => {
    setCheckout({ loading: true });
    try {
      const stored = sessionStorage.getItem("sajuInput");
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, sajuInput: stored ? JSON.parse(stored) : undefined }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "결제 세션 생성 실패");
      if (d.checkoutUrl?.startsWith("http")) {
        window.location.href = d.checkoutUrl; // Paddle overlay/hosted
      } else {
        router.push(d.checkoutUrl); // demo flow
      }
    } catch (e) {
      setCheckout({ loading: false, error: e instanceof Error ? e.message : "오류" });
    }
  };

  if (!data) return <div className="wrap"><p className="dimtxt">データを読み込み中...</p></div>;

  const s = data.saju;
  const ec = s.elementCount;
  const ecMax = Math.max(ec.목, ec.화, ec.토, ec.금, ec.수, 1);

  return (
    <div className="wrap">
      <h1 className="ttl">四柱推命 鑑定結果</h1>
      {product && <p className="sub">{product.name} · {s.lunarDate.year}.{s.lunarDate.month}.{s.lunarDate.day} (旧暦)</p>}

      {product && (
        <div className="cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={TEMPLATE(product.template)} alt={product.name} />
        </div>
      )}

      <div className="pillars">
        <PillarCard label="年柱" pillar={s.yearPillar} />
        <PillarCard label="月柱" pillar={s.monthPillar} />
        <PillarCard label="日柱" pillar={s.dayPillar} isDay />
        <PillarCard label="時柱" pillar={s.hourPillar} />
      </div>
      <p className="void">空亡: {s.voidBranches.join("・")}</p>

      <section className="sec">
        <h2>五行分布</h2>
        <div className="elem">
          {(["목", "화", "토", "금", "수"] as const).map((k) => (
            <div key={k} className="elem-col">
              <div className="elem-bar" style={{ height: `${(ec[k] / ecMax) * 80 + 8}px`, background: ELEMENT_COLOR[k] }} />
              <div className="elem-l">{ELEMENT_JA[k]} ({ec[k]})</div>
            </div>
          ))}
        </div>
      </section>

      {data.yongSin?.finalSelection && (
        <section className="sec">
          <h2>用神（あなたの最強運気）</h2>
          <p className="yg">
            {data.yongSin.finalSelection.element ?? ""} {data.yongSin.finalSelection.tenGod ?? ""}
          </p>
          {data.yongSin.summary && <p className="ygdesc">{data.yongSin.summary}</p>}
        </section>
      )}

      <section className="sec">
        <h2>大運（10年ごとの流れ）</h2>
        <div className="scroll">
          {s.majorLuck.map((d) => (
            <div key={d.order} className="luck">
              <span className="lnum">{d.startAge}〜{d.endAge}歳</span>
              <span className="lhan">{d.pillar.stem.han}{d.pillar.branch.han}</span>
              <span className="ltg">{d.tenGod.name}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="sec">
        <h2>歳運（2026〜2030）</h2>
        <div className="scroll">
          {data.yearlyLuck.map((y) => (
            <div key={y.year} className="luck">
              <span className="lnum">{y.year}</span>
              <span className="lhan">{y.stem.han}{y.branch.han}</span>
              <span className="ltg">{y.tenGod.name}</span>
            </div>
          ))}
        </div>
      </section>

      {s.sinsal.length > 0 && (
        <section className="sec">
          <h2>神殺</h2>
          <ul className="sinsal">
            {s.sinsal.map((x, i) => (
              <li key={i}><strong>{x.name}</strong>（{x.type === "길신" ? "吉星" : "凶星"}）— {x.description}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="sec">
        <h2>AI 総合解説</h2>
        {gptState === "loading" && <div className="gpt loading"><span className="spin" />鑑定文を作成中...</div>}

        {gptState === "locked" && (
          <div className="gpt locked">
            <p className="locktitle">🔒 プレミアム解説は決済後に表示されます</p>
            <p className="lockdesc">
              万歳力・用神・大運・神殺をすべて含む完全鑑定文をAIが生成します。
            </p>
            {product && (
              <button className="unlock" onClick={startCheckout} disabled={checkout.loading}>
                {checkout.loading ? "決済ページへ..." : `¥${product.price.toLocaleString()}で解説を解錠（${product.discount}% OFF）`}
              </button>
            )}
            {checkout.error && <p className="err">{checkout.error}</p>}
            {orderId && <p className="ordnote">注文番号: {orderId}</p>}
          </div>
        )}

        {gptState === "error" && (
          <div className="gpt error">
            <p>解説の生成に失敗しました: {gptError}</p>
            <button className="retry" onClick={() => requestGpt(data, product?.gptLevel ?? "free")}>再試行</button>
          </div>
        )}

        {gptState === "done" && <div className="gpt done">{gpt}</div>}
      </section>

      <details className="manseryeok">
        <summary>万歳力 計算詳細を見る</summary>
        <pre>{data.manseryeokText}</pre>
      </details>

      <button className="home" onClick={() => router.push("/")}>← ホームへ戻る</button>

      <style jsx global>{`
        .wrap { max-width: 480px; margin: 0 auto; padding: 24px 20px 60px; }
        .ttl { font-size: 22px; font-weight: 800; margin-bottom: 6px; }
        .sub { font-size: 12px; color: #888; margin-bottom: 16px; }
        .dimtxt { color: #999; padding: 40px 0; text-align: center; }
        .cover { border-radius: 14px; overflow: hidden; margin-bottom: 18px; box-shadow: 0 6px 18px rgba(0,0,0,0.12); }
        .cover img { width: 100%; display: block; }
        .pillars { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
        .pcard { background: #F7F7F7; border-radius: 10px; padding: 12px 4px; text-align: center; }
        .pcard.dim { opacity: 0.6; }
        .plabel { font-size: 10px; color: #888; }
        .phan { font-size: 20px; font-weight: 700; letter-spacing: 2px; margin: 4px 0 2px; }
        .pkor { font-size: 10px; color: #888; }
        .pelem { font-size: 10px; color: #aaa; margin-top: 2px; }
        .pnone { font-size: 12px; color: #aaa; padding: 18px 0; }
        .void { font-size: 11px; color: #999; margin-top: 8px; }
        .sec { margin-top: 26px; }
        .sec h2 { font-size: 15px; font-weight: 700; margin-bottom: 10px; }
        .elem { display: flex; gap: 10px; align-items: flex-end; }
        .elem-col { flex: 1; text-align: center; }
        .elem-bar { width: 100%; border-radius: 6px 6px 0 0; margin: 0 auto 4px; }
        .elem-l { font-size: 11px; color: #666; }
        .yg { font-size: 22px; font-weight: 800; color: #111; }
        .ygdesc { font-size: 12px; color: #666; margin-top: 6px; line-height: 1.7; }
        .scroll { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; }
        .luck { flex-shrink: 0; background: #FAFAFA; border: 1px solid #F0F0F0; border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 88px; }
        .lnum { font-size: 10px; color: #888; }
        .lhan { font-size: 16px; font-weight: 700; }
        .ltg { font-size: 11px; color: #666; }
        .sinsal { padding-left: 18px; font-size: 13px; color: #444; line-height: 2; }
        .gpt { padding: 16px; border-radius: 12px; font-size: 14px; line-height: 1.9; }
        .gpt.done { background: #FAFAFA; white-space: pre-wrap; }
        .gpt.loading { color: #888; text-align: center; }
        .gpt.locked { background: linear-gradient(135deg, #1a1a2e, #16213e); color: #fff; }
        .locktitle { font-weight: 700; margin-bottom: 6px; }
        .lockdesc { font-size: 12px; opacity: 0.75; margin-bottom: 14px; }
        .unlock { display: block; width: 100%; padding: 14px; background: #FFD700; color: #111; font-weight: 700; font-size: 14px; border-radius: 10px; }
        .ordnote { font-size: 11px; opacity: 0.6; margin-top: 10px; }
        .gpt.error { background: #FFF3F3; color: #C62828; }
        .retry { margin-top: 10px; padding: 8px 18px; border: 1px solid #C62828; color: #C62828; border-radius: 8px; font-size: 13px; font-weight: 600; }
        .spin { display: inline-block; width: 14px; height: 14px; border: 2px solid #ccc; border-top-color: #111; border-radius: 50%; animation: sp 0.8s linear infinite; margin-right: 8px; vertical-align: middle; }
        @keyframes sp { to { transform: rotate(360deg); } }
        .manseryeok { margin-top: 26px; }
        .manseryeok summary { font-size: 13px; color: #888; cursor: pointer; }
        .manseryeok pre { margin-top: 10px; background: #F7F7F7; padding: 14px; border-radius: 10px; font-size: 11px; line-height: 1.7; overflow-x: auto; white-space: pre-wrap; }
        .home { display: block; width: 100%; margin-top: 24px; padding: 14px; border: 1px solid #E1E1E1; border-radius: 10px; font-size: 14px; font-weight: 600; color: #555; }
        .err { color: #FFB0B0; font-size: 12px; margin-top: 8px; }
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
