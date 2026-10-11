"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function ReturnInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const paymentKey = sp.get("paymentKey") ?? "";
  const orderId = sp.get("orderId") ?? "";
  const amount = sp.get("amount") ?? "";
  const code = sp.get("code");
  const [state, setState] = useState<"checking" | "paid" | "failed">(code ? "failed" : "checking");
  const [message, setMessage] = useState(code ? (sp.get("message") ?? "決済が完了していません") : "");

  useEffect(() => {
    if (code || !paymentKey || !orderId || !amount) return;
    let active = true;
    fetch("/api/payment/toss-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentKey, orderId, amount: Number(amount) }),
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "決済の確認に失敗しました");
        if (active) setState("paid");
      })
      .catch((error) => {
        if (active) {
          setMessage(error instanceof Error ? error.message : "決済の確認に失敗しました");
          setState("failed");
        }
      });
    return () => { active = false; };
  }, [amount, code, orderId, paymentKey]);

  return (
    <div className="wrap"><div className="box">
      {state === "checking" && <p>決済を確認しています...</p>}
      {state === "paid" && <>
        <div className="icon">✓</div><h1>お支払いが完了しました</h1>
        <p className="sub">注文番号: {orderId}</p>
        <button className="go" onClick={() => router.push(`/payment/success?order=${encodeURIComponent(orderId)}`)}>鑑定レポートへ進む</button>
      </>}
      {state === "failed" && <>
        <h1>決済が完了していません</h1><p className="sub">{message || "もう一度お試しください。"}</p>
        <button className="go" onClick={() => router.push("/")}>ホームへ戻る</button>
      </>}
    </div><style jsx global>{`
      .wrap{max-width:480px;margin:0 auto;padding:60px 20px;min-height:100dvh;display:flex;align-items:center}.box{width:100%;text-align:center;border:1px solid #e1e1e1;border-radius:16px;padding:36px 24px}.icon{width:56px;height:56px;margin:0 auto 16px;background:#111;color:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px}h1{font-size:19px;font-weight:800;margin-bottom:6px}.sub{font-size:12px;color:#888;margin-bottom:20px}p{color:#666;font-size:14px}.go{display:block;width:100%;padding:15px;background:#111;color:#fff;font-size:15px;font-weight:700;border-radius:10px}
    `}</style></div>
  );
}

export default function TossReturnPage() {
  return <Suspense fallback={null}><ReturnInner /></Suspense>;
}
