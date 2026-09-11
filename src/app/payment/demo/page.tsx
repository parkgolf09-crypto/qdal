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
        .wrap { max-width: 480px; margin: 0 auto; padding: 40px 20px; min-height: 100dvh; display: flex; align-items: center; }
        .dlg { width: 100%; border: 1px solid #E1E1E1; border-radius: 16px; padding: 24px; box-shadow: 0 10px 40px rgba(0,0,0,0.08); }
        .paddle-badge { display: inline-block; font-size: 10px; font-weight: 700; color: #9E25C7; background: #F6E8FB; padding: 3px 10px; border-radius: 8px; margin-bottom: 12px; }
        h1 { font-size: 20px; font-weight: 800; margin-bottom: 4px; }
        .ord { font-size: 12px; color: #888; margin-bottom: 18px; }
        .field { margin-bottom: 12px; }
        .field label { display: block; font-size: 11px; color: #666; margin-bottom: 4px; }
        .field input { width: 100%; padding: 12px; border: 1px solid #E1E1E1; border-radius: 8px; font-size: 14px; background: #FAFAFA; }
        .row { display: flex; gap: 10px; }
        .row .field { flex: 1; }
        .note { font-size: 11px; color: #999; margin-top: 8px; }
        .err { color: #C62828; font-size: 12px; margin-top: 8px; }
        .pay { display: block; width: 100%; margin-top: 16px; padding: 15px; background: #111; color: #fff; font-size: 15px; font-weight: 700; border-radius: 10px; }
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
