"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

interface ChapterView {
  chapterId: string;
  chapterTitle: string;
  content: string;
}

/** 서버 에러 메시지에 한글이 섞이면 일본어 공통 안내로 대체 (일본 고객 서비스) */
function sanitizeJaError(raw: string): string {
  if (!raw) return "エラーが発生しました。もう一度お試しください。";
  return /[\uac00-\ud7a3]/.test(raw)
    ? "大変申し訳ございません。処理中に問題が発生しました。しばらくしてからもう一度お試しください。"
    : raw;
}

function DeliverInner() {
  const sp = useSearchParams();
  const orderId = sp.get("order") ?? "";
  const [userName, setName] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"form" | "generating" | "done" | "error">("form");
  const [status, setStatus] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [error, setError] = useState("");
  const [chapters, setChapters] = useState<ChapterView[]>([]);
  const [openIdx, setOpenIdx] = useState(0);
  const [progress, setProgress] = useState("");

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
      // productId를 그대로 보내면 서버가 상품별 플랜(챕터/프롬프트)을 자동 매칭
      const productId = sessionStorage.getItem("sajuProduct") ?? "saju-light";
      const sajuInput = JSON.parse(sessionStorage.getItem("sajuInput") ?? "{}");
      const name = (sessionStorage.getItem("sajuUserName") ?? userName).trim();
      if (name && !userName) setName(name);

      setStatus("章ごとの鑑定文を作成しています（全体で1〜3分ほどかかります）...");
      // 진행 상황 표시 (챕터 수는 상품별 20~24)
      const planSizes: Record<string, number> = {
        "saju-light": 20, "saju-standard": 20, "saju-wealth": 20, "saju-monthly": 20,
        "saju-yearly": 20, "saju-compat": 20, "saju-premium": 24, "saju-full": 24,
      };
      const total = planSizes[productId] ?? 20;
      let done = 0;
      const timer = setInterval(() => {
        done = Math.min(done + 1, total - 1);
        setProgress(`${done} / ${total} 章が完成...`);
      }, 6000);

      try {
        const res = await fetch("/api/report-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId,
            saju: payload.saju,
            yongSin: payload.yongSin,
            yearlyLuck: payload.yearlyLuck,
            gender: sajuInput.gender ?? "남",
            userName: name || userName,
            email,
            orderId,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(sanitizeJaError(String(data.error ?? "レポート生成エラー")));

        // 챕터 해석 본문을 화면에 표시 (결제 후 즉시 열람)
        setChapters((data.chaptersFull ?? []) as ChapterView[]);

        // PDF 다운로드 링크 생성
        const bytes = Uint8Array.from(atob(data.pdfBase64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
        setPdfUrl(URL.createObjectURL(blob));
        setStatus(
          `鑑定レポートが完成しました。${data.emailSent ? `${email} 宛にPDFを送信しました。` : `（メール送信: ${data.emailReason ?? "未送信"}）`}`
        );
        setState("done");
      } finally {
        clearInterval(timer);
      }
    } catch (e) {
      setError(sanitizeJaError(e instanceof Error ? e.message : "エラー"));
      setState("error");
    }
  };

  return (
    <div className="wrap">        <h1>鑑定レポートの受け取り</h1>
      <p className="sub">表紙にお名前が入る鑑定レポート（PDF保存版）を発行し、このページ上で表示、ならびにご入力のメールアドレスへお送りします。</p>

      {state === "form" && (
        <div className="card">
          <label>お名前（表紙に記載）</label>
          <input value={userName} onChange={(e) => setName(e.target.value)} placeholder="例: 山田 太郎" />
          <label>メールアドレス（レポート送信先）</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" />
          {orderId && <p className="ord">注文番号: {orderId}</p>}
          <button onClick={submit}>鑑定レポートを受け取る</button>
          <p className="note">※ お名前は表紙にのみ使用され、保存されません。メールアドレスのみ記録されます。</p>
        </div>
      )}

      {state === "generating" && (
        <div className="card">
          <div className="spin" />
          <p>{status}</p>
          <p className="prog">{progress}</p>
          <p className="note">章ごとに鑑定文を作成するため、少し時間がかかります。このページを閉じないでください。</p>
        </div>
      )}

      {state === "done" && (
        <>
          <div className="card">
            <div className="ok">✓</div>
            <p>{status}</p>
            {pdfUrl && (
              <a className="go" href={pdfUrl} download={`saju-report-${orderId || "report"}.pdf`}>
                PDFをダウンロード
              </a>
            )}
          </div>

          {/* 결제 후 해석 본문 — 챕터별 아코디언으로 즉시 열람 */}
          {chapters.length > 0 && (
            <div className="chapters">
              <h2>鑑定レポート本文（{chapters.length}章）</h2>
              {chapters.map((c, i) => (
                <div key={c.chapterId} className={`chap ${i === openIdx ? "open" : ""}`}>
                  <button className="chap-head" onClick={() => setOpenIdx(i === openIdx ? -1 : i)}>
                    <span className="chap-title">{c.chapterTitle}</span>
                    <span className="chap-arrow">{i === openIdx ? "ー" : "＋"}</span>
                  </button>
                  {i === openIdx && <div className="chap-body">{c.content}</div>}
                </div>
              ))}
            </div>
          )}
        </>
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
        .prog { font-size: 12px; color: #666; margin-top: 6px; }
        .chapters { margin-top: 20px; }
        .chapters h2 { font-size: 16px; font-weight: 800; margin-bottom: 10px; }
        .chap { border: 1px solid #E1E1E1; border-radius: 12px; margin-bottom: 8px; overflow: hidden; background: #fff; }
        .chap.open { border-color: #111; }
        .chap-head { display: flex; justify-content: space-between; align-items: center; width: 100%; padding: 14px 16px; background: none; font-size: 14px; font-weight: 700; text-align: left; }
        .chap-arrow { font-size: 16px; color: #888; }
        .chap-body { padding: 4px 16px 18px; font-size: 14px; line-height: 2; white-space: pre-wrap; color: #333; border-top: 1px solid #F0F0F0; }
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
