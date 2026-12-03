"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function DemoInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const order = sp.get("order") ?? "";
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!order) router.replace("/");
  }, [order, router]);

  const pay = async () => {
    setPaying(true); setError("");
    try {
      const res = await fetch("/api/payment/demo-complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "決済処理エラー");
      router.push(`/payment/success?order=${order}&demo=1`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "エラー");
      setPaying(false);
    }
  };

  return (
    <div className="wrap">
      <div className="dlg">
        <div className="paddle-badge">Paddle · Sandbox (デモ)</div>
        <h1>お支払い</h1>
        <p className="ord">注文番号: {order}</p>
        <div className="field"><label>カード番号</label><input defaultValue="4242 4242 4242 4242" readOnly /></div>
        <div className="row">
          <div className="field"><label>有効期限</label><input defaultValue="12 / 34" readOnly /></div>
          <div className="field"><label>CVC</label><input defaultValue="123" readOnly /></div>
        </div>
        <p className="note">※ sandbox デモ決済です。実際の請求は発生しません。</p>
        {error && <p className="err">{error}</p>}
        <button className="pay" onClick={pay} disabled={paying}>
          {paying ? "処理中..." : "支払う"}
        </button>
      </div>
      <style jsx global>{`
.wrap { max-width: 520px; margin: 0 auto; padding: 40px 20px; min-height: 100dvh; display: flex; align-items: center; }
.dlg { width: 100%; border: 1px solid var(--line); border-radius: var(--r-l); background: var(--surface); padding: 24px; }
.paddle-badge { display: inline-block; font-size: 10px; font-weight: 500; letter-spacing: 0.04em; color: var(--ink-3); border: 1px solid var(--line); background: var(--paper-2); padding: 3px 8px; border-radius: 4px; margin-bottom: 14px; }
h1 { font-family: var(--serif); font-size: 21px; font-weight: 500; margin-bottom: 4px; }
.ord { font-size: 11.5px; color: var(--ink-3); margin-bottom: 18px; font-variant-numeric: tabular-nums; }
.field { margin-bottom: 12px; }
.field label { display: block; font-size: 11px; color: var(--ink-2); margin-bottom: 4px; }
.field input { width: 100%; padding: 12px; border: 1px solid var(--line-strong); border-radius: var(--r-s); font-size: 14px; background: var(--paper-2); color: var(--ink); font-variant-numeric: tabular-nums; }
.row { display: flex; gap: 10px; }
.row .field { flex: 1; }
.note { font-size: 11px; color: var(--ink-3); margin-top: 8px; line-height: 1.7; }
.err { color: var(--err); font-size: 12px; margin-top: 8px; }
.pay { display: block; width: 100%; min-height: 48px; margin-top: 18px; padding: 14px; background: var(--ink); color: var(--paper); font-size: 15px; font-weight: 500; border-radius: var(--r-m); }
.pay:disabled { opacity: 0.5; }
`}</style>
    </div>
  );
}

export default function DemoPaymentPage() {
  return (
    <Suspense fallback={null}>
      <DemoInner />
    </Suspense>
  );
}
