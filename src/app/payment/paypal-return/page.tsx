"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function ReturnInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const order = sp.get("order") ?? "";
  const product = sp.get("product") ?? "";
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
            <p className="sub">もう一度お試しください。入力内容は保存されています。</p>
            {product && (
              <button className="go" onClick={() => router.push(`/result?product=${product}`)}>
                鑑定ページへ戻る
              </button>
            )}
            <button className="link" onClick={() => router.push("/")}>ホームへ戻る</button>
          </>
        )}
      </div>
      <style jsx global>{`
.wrap { max-width: 520px; margin: 0 auto; padding: 56px 20px; min-height: 100dvh; display: flex; align-items: center; }
.box { width: 100%; text-align: center; border: 1px solid var(--line); border-radius: var(--r-l); background: var(--surface); padding: 36px 24px; }
.icon { width: 44px; height: 44px; margin: 0 auto 18px; border: 1px solid var(--seal); color: var(--seal); border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 20px; font-family: var(--serif); }
h1 { font-family: var(--serif); font-size: 20px; font-weight: 500; margin-bottom: 6px; line-height: 1.5; }
.sub { font-size: 12px; color: var(--ink-3); margin-bottom: 20px; line-height: 1.8; }
.msg { color: var(--ink-2); font-size: 13.5px; }
.msg.err { color: var(--err); }
.go { display: block; width: 100%; min-height: 48px; padding: 14px; background: var(--ink); color: var(--paper); font-size: 14.5px; font-weight: 500; border-radius: var(--r-m); transition: background 0.16s var(--ease); }
.go:hover { background: #2e2922; }
.link { display: block; width: 100%; margin-top: 10px; padding: 12px; color: var(--ink-2); font-size: 12.5px; }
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
