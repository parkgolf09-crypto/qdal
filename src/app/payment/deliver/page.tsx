"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * 결제 후 리포트 수령 페이지 (2026-09-15 v3)
 *
 * 경로 A(기본): /api/report-pdf 동기 생성 — 서버 maxDuration=300과 같은 데드라인.
 *   성공 시 화면 열람 + PDF 다운로드 + 이메일 발송이 한 번에 끝난다.
 * 경로 B(폴백): 동기 요청이 끊기면(타임아웃/네트워크/탭 닫힘 직전)
 *   sendBeacon/keepalive로 /api/report-issuance에 백그라운드 재시작을 지시 —
 *   페이지가 닫혀도 서버가 생성을 계속해 이메일로 PDF를 발송한다.
 * 409(이미 발행됨)는 실패가 아니라 "이미 메일 발송됨" 안내로 성공 처리한다.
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

      // 발행 요청 본문 — 동기/백그라운드 폴백 양쪽에서 동일하게 사용
      const requestPayload = {
        productId,
        email,
        orderId,
        userName: name || userName,
        saju: payload.saju,
        gender: sajuInput.gender ?? "남",
        personB: sajuInput.personB ?? undefined,
      };
      const bodyText = JSON.stringify(requestPayload);

      // 진행 표시 (챕터 수는 상품별 20~24 — 표시는 20 기준)
      setStatus("章ごとの鑑定文を作成しています（全体で1〜3分ほどかかります）...");
      const total = 20;
      let done = 0;
      const timer = setInterval(() => {
        done = Math.min(done + 1, total - 1);
        setProgress(`${done} / ${total} 章が完成...`);
      }, 6000);

      try {
        // ── 경로 A(기본): 동기 생성 — 서버 maxDuration=300과 동일 데드라인 ──
        const res = await fetch("/api/report-pdf", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: bodyText,
          signal: AbortSignal.timeout(300_000),
        });
        if (res.status === 409) {
          // 이미 발행됨 = 이미 메일 발송됨 — 실패가 아니라 성공으로 안내
          setStatus(`${email} 宛に鑑定レポートをお送り済みです。メールボックスをご確認ください。`);
          setState("done");
          return;
        }
        if (!res.ok) {
          const ed = await res.json().catch(() => ({}));
          throw new Error(sanitizeJaError(String(ed.error ?? "レポート生成エラー")));
        }
        const data = await res.json();

        setChapters((data.chaptersFull ?? []) as ChapterView[]);
        if (data.pdfBase64) {
          const bytes = Uint8Array.from(atob(data.pdfBase64), (c) => c.charCodeAt(0));
          const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
          setPdfUrl(URL.createObjectURL(blob));
        }
        setStatus(
          `鑑定レポートが完成しました。${data.emailSent ? `${email} 宛にPDFを送信しました。` : `（メール送信: ${data.emailReason ?? "未送信"}）`}`
        );
        setState("done");
      } catch (syncErr) {
        // ── 경로 B(폴백): 동기 실패(타임아웃/네트워크 끊김/탭 전환) → 백그라운드 재시작 ──
        // sendBeacon/keepalive는 페이지가 닫혀도 전송이 보장되므로 탭을 닫아도 이메일은 발송된다.
        const bgPayload = { ...requestPayload };
        try {
          if (!navigator.sendBeacon("/api/report-issuance", new Blob([JSON.stringify(bgPayload)], { type: "application/json" }))) {
            void fetch("/api/report-issuance", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(bgPayload),
              keepalive: true,
            });
          }
        } catch { /* beacon 실패 시에도 사용자가 다시 시도할 수 있다 */ }

        setStatus(
          "作成に時間がかかっているか、通信が途切れました。バックグラウンドで作成を続けます。完成次第、メールでPDFをお送りします。このページを閉じても構いません。"
        );
        setState("done");
        void syncErr; // 기술 상세는 서버 로그와 폴링으로 추적 — 화면에는 안내만
      }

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
