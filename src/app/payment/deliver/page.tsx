"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function DeliverInner() {
  const sp = useSearchParams();
  const orderId = sp.get("order") ?? "";
  const [userName, setName] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"form" | "generating" | "done" | "error">("form");
  const [status, setStatus] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [error, setError] = useState("");

  const submit = async () => {
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("メールアドレスを入力してください");
      return;
    }
    setState("generating");
    setError("");

    try {
      // 1) 세션에서 사주 데이터 복원
      const stored = sessionStorage.getItem("sajuResult");
      if (!stored) throw new Error("鑑定データがありません。最初から入力してください。");
      const payload = JSON.parse(stored);
      const productId = sessionStorage.getItem("sajuProduct") ?? "saju-light";
      const tierMap: Record<string, string> = {
        "saju-light": "basic", "saju-standard": "standard", "saju-premium": "premium",
        "saju-full": "full", "saju-compat": "compat", "saju-wealth": "wealth",
        "saju-monthly": "monthly", "saju-yearly": "yearly",
      };
      const sajuInput = JSON.parse(sessionStorage.getItem("sajuInput") ?? "{}");

      setStatus("AIが章ごとの解釈文を作成中です（1〜3分）...");

      const res = await fetch("/api/report-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier: tierMap[productId] ?? "basic",
          saju: payload.saju,
          yongSin: payload.yongSin,
          yearlyLuck: payload.yearlyLuck,
          gender: sajuInput.gender ?? "남",
          userName,
          email,
          orderId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "レポート生成エラー");

      // PDF 다운로드 링크 생성
      const bytes = Uint8Array.from(atob(data.pdfBase64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
      setPdfUrl(URL.createObjectURL(blob));
      setStatus(
        `レポートが完成しました！ ${data.emailSent ? `${email} に送信しました。` : `（メール送信: ${data.emailReason ?? "未送信"}）`} ` +
        `顧客メール保存: ${data.emailSaved ? "Supabaseに記録済み" : data.emailSaveReason ?? "未記録"}`
      );
      setState("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "エラー");
      setState("error");
    }
  };

  return (
    <div className="wrap">
      <h1>鑑定レポートの発行</h1>
      <p className="sub">表紙にお名前が入るPDFレポートを生成し、ご入力のメールアドレスへお送りします。</p>

      {state === "form" && (
        <div className="card">
          <label>お名前（表紙に記載）</label>
          <input value={userName} onChange={(e) => setName(e.target.value)} placeholder="例: 山田 太郎" />
          <label>メールアドレス（レポート送信先）</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" />
          {orderId && <p className="ord">注文番号: {orderId}</p>}
          <button onClick={submit}>レポートを発行する</button>
          <p className="note">※ お名前は表紙にのみ使用され、保存されません。メールアドレスのみ記録されます。</p>
        </div>
      )}

      {state === "generating" && (
        <div className="card">
          <div className="spin" />
          <p>{status}</p>
          <p className="note">章ごとにAIが解釈を作成するため、少し時間がかかります。このページを閉じないでください。</p>
        </div>
      )}

      {state === "done" && (
        <div className="card">
          <div className="ok">✓</div>
          <p>{status}</p>
          {pdfUrl && (
            <a className="go" href={pdfUrl} download={`saju-report-${orderId || "report"}.pdf`}>
              PDFをダウンロード
            </a>
          )}
        </div>
      )}

      {state === "error" && (
        <div className="card">
          <p className="err">{error}</p>
          <button onClick={() => setState("form")}>入力に戻る</button>
        </div>
      )}

      <style jsx global>{`
        .wrap { max-width: 480px; margin: 0 auto; padding: 32px 20px 60px; }
        h1 { font-size: 21px; font-weight: 800; margin-bottom: 6px; }
        .sub { font-size: 12px; color: #888; margin-bottom: 20px; line-height: 1.6; }
        .card { border: 1px solid #E1E1E1; border-radius: 14px; padding: 22px; }
        label { display: block; font-size: 12px; font-weight: 600; color: #555; margin: 14px 0 6px; }
        input { width: 100%; padding: 13px; border: 1px solid #E1E1E1; border-radius: 10px; font-size: 15px; }
        button, .go { display: block; width: 100%; margin-top: 18px; padding: 15px; background: #111; color: #fff; font-size: 15px; font-weight: 700; border-radius: 10px; text-align: center; }
        .ord { font-size: 11px; color: #999; margin-top: 12px; }
        .note { font-size: 11px; color: #999; margin-top: 10px; line-height: 1.6; }
        .ok { width: 52px; height: 52px; margin: 0 auto 14px; background: #111; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 24px; }
        .err { color: #C62828; font-size: 13px; }
        .spin { width: 28px; height: 28px; border: 3px solid #eee; border-top-color: #111; border-radius: 50%; animation: sp 0.8s linear infinite; margin: 10px auto; }
        @keyframes sp { to { transform: rotate(360deg); } }
        p { font-size: 14px; line-height: 1.8; }
      `}</style>
    </div>
  );
}

export default function DeliverPage() {
  return (
    <Suspense fallback={null}>
      <DeliverInner />
    </Suspense>
  );
}
