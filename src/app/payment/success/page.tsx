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
        .wrap { max-width: 480px; margin: 0 auto; padding: 60px 20px; min-height: 100dvh; display: flex; align-items: center; }
        .box { width: 100%; text-align: center; border: 1px solid #E1E1E1; border-radius: 16px; padding: 36px 24px; }
        .icon { width: 56px; height: 56px; margin: 0 auto 16px; background: #111; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 26px; }
        h1 { font-size: 19px; font-weight: 800; margin-bottom: 6px; }
        .sub { font-size: 12px; color: #888; margin-bottom: 20px; }
        .msg { color: #666; font-size: 14px; }
        .msg.err { color: #C62828; }
        .go { display: block; width: 100%; padding: 15px; background: #111; color: #fff; font-size: 15px; font-weight: 700; border-radius: 10px; }
        .link { display: block; width: 100%; margin-top: 10px; padding: 12px; color: #666; font-size: 13px; }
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
