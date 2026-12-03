"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";

function SuccessInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const order = sp.get("order") ?? "";
  const demo = sp.get("demo");
  const sessionId = sp.get("session_id");
  const [status, setStatus] = useState<"checking" | "paid" | "pending" | "notfound">("checking");

  useEffect(() => {
    if (!order) { router.replace("/"); return; }
    let tries = 0;
    const tick = async () => {
      try {
        const res = await fetch(`/api/order/${order}`);
        const d = await res.json();
        if (res.ok && d.status === "paid") { setStatus("paid"); return; }
        if (res.status === 404) {
          // 인스턴스가 달라 주문이 보이지 않아도, KOMOJU 세션 검증으로 복원 시도 (셀프힐)
          if (sessionId) {
            const v = await fetch("/api/checkout/komoju-verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId: order, sessionId }),
            });
            const vd = await v.json();
            if (vd.paid) { setStatus("paid"); return; }
          }
          setStatus("notfound");
          return;
        }
        setStatus("pending");
      } catch { setStatus("pending"); }
      if (tries++ < 10) setTimeout(tick, 1500);
    };
    tick();
  }, [order, sessionId, router]);

  return (
    <div className="wrap">
      <div className="box">
        {status === "checking" && <p className="msg">決済確認中...</p>}
        {status === "paid" && (
          <>
            <div className="icon">✓</div>
            <h1>決済が完了しました</h1>
            <p className="sub">注文番号: {order}{demo ? " · デモ決済" : ""}</p>
            <button className="go" onClick={() => router.push(`/payment/deliver?order=${order}`)}>
              鑑定レポートを発行する
            </button>
            <button className="link" onClick={() => router.push(`/result?order=${order}`)}>
              先にウェブで結果を見る →
            </button>
          </>
        )}
        {status === "pending" && <p className="msg">決済の確定を待っています... (最大15秒)</p>}
        {status === "notfound" && <p className="msg err">注文が見つかりません。</p>}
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

export default function SuccessPage() {
  return (
    <Suspense fallback={null}>
      <SuccessInner />
    </Suspense>
  );
}
