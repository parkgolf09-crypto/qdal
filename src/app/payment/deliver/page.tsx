"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * 결제 후 리포트 수령 페이지 (2026-09-15 리팩터링)
 *
 * 이전: /api/report-pdf 동기 호출 — 1~3분간 로딩 유지, 탭을 닫으면 발행도 유실.
 * 이후: POST /api/report-issuance 즉시 시작 → 백그라운드에서 GPT 생성·PDF·이메일 진행
 *      → GET /api/report-issuance?order=... 폴링으로 완료(issuedAt) 확인
 *      → 완료 후 /api/report-pdf를 1회 호출해 화면 열람용 PDF/본문 수신
 *        (발행 claim은 이미 백그라운드가 가져갔으므로 이 호출은 PDF 없이 본문만 돌려준다)
 *
 * 고객이 탭을 닫아도: 백그라운드 생성은 계속되고 PDF는 이메일로 발송된다.
 */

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
      // 1) 세션에서 사주 데이터 복원 (전송 전용 — 서버 저장 없음)
      const stored = sessionStorage.getItem("sajuResult");
      if (!stored) throw new Error("鑑定データがありません。最初から入力してください。");
      const payload = JSON.parse(stored);
      const productId = sessionStorage.getItem("sajuProduct") ?? "saju-light";
      const sajuInput = JSON.parse(sessionStorage.getItem("sajuInput") ?? "{}");
      const name = (sessionStorage.getItem("sajuUserName") ?? userName).trim();
      if (name && !userName) setName(name);

      // 2) 백그라운드 발행 시작 — 응답은 즉시 온다 (생성은 서버 백그라운드)
      setStatus("鑑定レポートの作成を開始しました...");
      const startRes = await fetch("/api/report-issuance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          email,
          orderId,
          userName: name || userName,
          saju: payload.saju,
          gender: sajuInput.gender ?? "남",
        }),
      });
      const startData = await startRes.json().catch(() => ({}));
      if (!startRes.ok) throw new Error(sanitizeJaError(String(startData.error ?? "レポート生成の開始に失敗しました")));

      // 3) 폴링 — issuedAt이 설정될 때까지 (백그라운드 생성 완료 신호)
      setStatus("章ごとの鑑定文を作成しています（全体で1〜3分ほどかかります）...");
      const total = 20;
      let done = 0;
      const timer = setInterval(() => {
        done = Math.min(done + 1, total - 1);
        setProgress(`${done} / ${total} 章が完成...`);
      }, 6000);
      const pollStart = Date.now();
      let issued = false;
      try {
        while (Date.now() - pollStart < 6 * 60 * 1000) {
          await new Promise((r) => setTimeout(r, 6000));
          const pr = await fetch(`/api/report-issuance?order=${encodeURIComponent(orderId)}`, { cache: "no-store" });
          if (pr.ok) {
            const pj = await pr.json();
            if (pj.issuedAt) {
              issued = true;
              break;
            }
          }
        }
      } finally {
        clearInterval(timer);
      }

      // 4) 완료 — 화면 열람용 본문·PDF 수신 (claim은 백그라운드가 이미 가져감 → 재발행 아님)
      if (!issued) {
        // 6분 초과: 백그라운드는 계속 진행 중일 수 있다 — 이메일 안내로 전환
        setStatus(
          `レポート作成に時間がかかっています。完成次第、${email} 宛にPDFをお送りします。このページは閉じていただいて構いません。`
        );
        setState("done");
        return;
      }
      const res = await fetch("/api/report-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          saju: payload.saju,
          gender: sajuInput.gender ?? "남",
          userName: name || userName,
          email,
          orderId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(sanitizeJaError(String(data.error ?? "レポートの取得に失敗しました")));

      setChapters((data.chaptersFull ?? []) as ChapterView[]);

      // 백그라운드가 PDF를 이미 이메일로 보냈으므로 화면용 재생성 PDF가 오면 표시
      if (data.pdfBase64) {
        const bytes = Uint8Array.from(atob(data.pdfBase64), (c) => c.charCodeAt(0));
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
        setPdfUrl(URL.createObjectURL(blob));
      }
      setStatus(
        `鑑定レポートが完成しました。${data.emailSent !== false ? `${email} 宛にPDFを送信しました。` : `（メール送信: ${data.emailReason ?? "未送信"}）`}`
      );
      setState("done");
    } catch (e) {
      setError(sanitizeJaError(e instanceof Error ? e.message : "エラー"));
      setState("error");
    }
  };

  return (
    <div className="wrap">
      <h1>鑑定レポートの受け取り</h1>
      <p className="sub">
        表紙にお名前が入る鑑定レポート（PDF保存版）を発行し、このページ上で表示、ならびにご入力のメールアドレスへお送りします。作成はサーバー側で行われるため、このページを閉じても送信は続行されます。
      </p>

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
          <p className="note">
            作成はサーバー側で進行しています。仮にこのページを閉じても、完成次第メールでお送りします。
          </p>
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
