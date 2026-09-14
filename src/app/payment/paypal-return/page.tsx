"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function ReturnInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const order = sp.get("order") ?? "";
  const token = sp.get("token"); // PayPal Orders API: return_url 복귀 시 token=<paypal order id>
  const cancelled = sp.get("cancelled");
  const [state, setState] = useState<"checking" | "paid" | "failed">("checking");

  useEffect(() => {
    if (!order) { router.replace("/"); return; }
    if (cancelled) { setState("failed"); return; }
    if (!token) { setState("checking"); return; }
    // 서버가 PayPal 주문을 조회/캡처해 COMPLETED일 때만 paid 전환
    fetch("/api/checkout/paypal-verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: order, paypalOrderId: token }),
    })
      .then((r) => r.json())
      .then((d) => setState(d.paid ? "paid" : "failed"))
      .catch(() => setState("failed"));
  }, [order, token, cancelled, router]);

  return (
    <div className="wrap">
      <div className="box">
        {state === "checking" && <p>決済を確認しています...</p>}
        {state === "paid" && (
          <>
            <div className="icon">✓</div>
            <h1>お支払いが完了しました</h1>
            <p className="sub">注文番号: {order} · PayPal</p>
            <button className="go" onClick={() => router.push(`/payment/success?order=${order}${token ? `&session_id=${token}` : ""}`)}>
              鑑定レポートへ進む
            </button>
          </>
        )}
        {state === "failed" && (
          <>
            <h1>決済が完了していません</h1>
            <p className="sub">もう一度お試しください。</p>
            <button className="go" onClick={() => router.push("/")}>ホームへ戻る</button>
          </>
        )}
      </div>
      <style jsx global>{`
        .wrap { max-width: 480px; margin: 0 auto; padding: 60px 20px; min-height: 100dvh; display: flex; align-items: center; }
        .box { width: 100%; text-align: center; border: 1px solid #E1E1E1; border-radius: 16px; padding: 36px 24px; }
        .icon { width: 56px; height: 56px; margin: 0 auto 16px; background: #111; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 26px; }
        h1 { font-size: 19px; font-weight: 800; margin-bottom: 6px; }
        .sub { font-size: 12px; color: #888; margin-bottom: 20px; }
        p { color: #666; font-size: 14px; }
        .go { display: block; width: 100%; padding: 15px; background: #111; color: #fff; font-size: 15px; font-weight: 700; border-radius: 10px; }
      `}</style>
    </div>
  );
}

export default function PaypalReturnPage() {
  return (
    <Suspense fallback={null}>
      <ReturnInner />
    </Suspense>
  );
}
