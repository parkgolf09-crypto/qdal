"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * 결제 후 리포트 수령 페이지 (2026-12-01 v4 — 분할 생성)
 *
 * /api/report-step을 슬라이스(4장) 단위로 done까지 반복해 챕터를 모은 뒤,
 * /api/report-finish에서 PDF 생성 + 이메일 발송 + 발행 claim을 한 번에 처리한다.
 * 각 요청이 작아 Cloudflare Workers 무료 플랜의 CPU 제한 안에서 안정 동작한다.
 * 진행 상태는 localStorage(draftKey)에 저장 — 실패/새로고침 후 재시도해도
 * 완료된 챕터를 다시 생성하지 않고 이어서 진행한다.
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
  // 세션이 끊긴 결제 건(다른 기기·시크릿 창·만료)은 이 화면에서 직접 생년월일을 받아 발행한다.
  const [productId, setProductId] = useState("");
  const [needsBirth, setNeedsBirth] = useState(false);
  const [manual, setManual] = useState({ year: "", month: "", day: "", hour: "", gender: "남" as "남" | "여" });
  const [partner, setPartner] = useState({ userName: "", year: "", month: "", day: "", hour: "", gender: "남" as "남" | "여" });
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  // TTS 합성(fetch) 진행 중 여부 — 진행 중에는 「停止」가 아니라 「読み込み中」을 표시하고
  // 재클릭이 중복 요청을 만들지 않게 한다(이전에는 audioRef가 아직 없어 재클릭 시 재fetch됐다).
  const [ttsBusy, setTtsBusy] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // TTS 가능 여부 — /api/pay-methods의 tts 플래그. VOICEVOX 미설정 환경에서는 버튼을 숨긴다.
  const [ttsOn, setTtsOn] = useState<boolean | null>(null);
  // 상품 ID는 세션·주문 조회·생성 요청 세 경로로 들어온다 — TTS 보이스/감정 매핑에 쓰이므로
  // playChapter 시점에 반드시 하나로 확정되도록 ref로 최신값을 유지한다.
  const productIdRef = useRef("");
  const lastProductRef = useRef("");
  const orderProductRef = useRef<Promise<string> | null>(null);

  useEffect(() => { productIdRef.current = productId; }, [productId]);

  useEffect(() => {
    fetch("/api/pay-methods")
      .then((r) => r.json())
      .then((d) => setTtsOn(d?.tts !== false))
      .catch(() => setTtsOn(true)); // 조회 실패 시 기존 동작 유지
  }, []);

  useEffect(() => {
    const pid = sessionStorage.getItem("sajuProduct") ?? "";
    setProductId(pid);
    const hasBirth = Boolean(sessionStorage.getItem("sajuResult") || sessionStorage.getItem("sajuInput"));
    setNeedsBirth(!hasBirth);
    const savedName = sessionStorage.getItem("sajuUserName") ?? "";
    if (savedName) setName((n) => n || savedName);
    // 상품 정보는 주문에서 복원한다(세션이 없어도 상품별 챕터 구성은 유지).
    if (!pid && orderId) {
      orderProductRef.current = fetch(`/api/order/${encodeURIComponent(orderId)}`)
        .then((r) => r.json())
        .then((d) => {
          const p = typeof d?.productId === "string" ? d.productId : "";
          if (p) { setProductId(p); productIdRef.current = p; }
          return p;
        })
        .catch(() => "");
    }
  }, [orderId]);

  const submit = async () => {
    if (!orderId) {
      setError("注文番号が確認できません。お支払い完了メール、または決済完了画面のリンクからアクセスしてください。");
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("メールアドレスを入力してください");
      return;
    }
    setState("generating");
    setError("");

    try {
      // 1) 사주 데이터 복원 (전송 전용 — 서버 저장 없음)
      //    저장된 입력이 없으면(다른 기기·시크릿 창·세션 만료) 이 화면에서 직접 입력받아 발행한다.
      const stored = sessionStorage.getItem("sajuResult");
      const payload = stored ? (JSON.parse(stored) as { saju?: unknown }) : null;
      const sajuInput = JSON.parse(sessionStorage.getItem("sajuInput") ?? "{}") as {
        userName?: string;
        year?: number; month?: number; day?: number; hour?: number | null; gender?: "남" | "여";
        personB?: { userName?: string; year: number; month: number; day: number; hour: number | null; gender: "남" | "여" };
      };
      const pid = productId || (sessionStorage.getItem("sajuProduct") ?? "saju-light");
      lastProductRef.current = pid;
      productIdRef.current = pid;
      const compatProduct = pid === "saju-compat";

      // 생년월일은 항상 숫자 그대로 서버로 보낸다 — 서버가 최신 엔진으로 다시 계산하므로
      // 클라이언트 계산값에 해석이 좌우되지 않고, 다른 사람 명식이 섞일 여지도 없다.
      const y = Number(sajuInput.year ?? manual.year);
      const mo = Number(sajuInput.month ?? manual.month);
      const dy = Number(sajuInput.day ?? manual.day);
      const hour = sajuInput.year
        ? (sajuInput.hour ?? null)
        : manual.hour === "" ? null : Number(manual.hour);
      const gender: "남" | "여" = sajuInput.year ? (sajuInput.gender ?? "남") : manual.gender;
      if (!Number.isInteger(y) || !Number.isInteger(mo) || !Number.isInteger(dy) ||
          y < 1926 || y > 2026 || mo < 1 || mo > 12 || dy < 1 || dy > 31) {
        throw new Error("生年月日を入力してください。");
      }

      const personB = compatProduct
        ? (sajuInput.personB ?? (partner.year && partner.month && partner.day
          ? {
              userName: partner.userName.trim() || undefined,
              year: Number(partner.year), month: Number(partner.month), day: Number(partner.day),
              hour: partner.hour === "" ? null : Number(partner.hour),
              gender: partner.gender,
            }
          : undefined))
        : undefined;
      if (compatProduct && !personB) throw new Error("相手のお名前と生年月日を入力してください。");

      // 발행 요청 본문 — 동기/백그라운드 폴백 양쪽에서 동일하게 사용
      const requestPayload = {
        productId: pid,
        email,
        orderId,
        userName: (userName || sajuInput.userName || "").trim(),
        year: y, month: mo, day: dy, hour, gender,
        // 레거시 호환: 구버전 클라이언트가 보낸 계산값. 서버는 위 숫자를 우선 사용한다.
        saju: payload?.saju,
        personB,
      };
      // ── 분할 생성 플로우 (Workers CPU 제한 대응) ──
      // /api/report-step을 done까지 반복해 챕터를 모으고(각 요청 소량 → CPU 여유),
      // /api/report-finish에서 PDF+이메일을 한 번에 처리한다.
      // 진행 상태는 localStorage에 저장 — 실패/새로고침 후 재시도해도 완료된 챕터를 다시 생성하지 않는다.
      interface SliceState { startIndex: number; priorSummary: string; ashitaKaraUsed: number; done?: boolean }
      interface Draft {
        slice: SliceState;
        chapters: { chapterId: string; chapterTitle: string; content: string }[];
        tokenTotals: { input: number; output: number; total: number };
      }
      const draftKey = `sajuReportDraft:${orderId}`;
      let draft: Draft | null = null;
      try { draft = JSON.parse(localStorage.getItem(draftKey) ?? "null") as Draft | null; } catch { draft = null; }
      if (!draft || !draft.slice || !Array.isArray(draft.chapters)) {
        draft = { slice: { startIndex: 0, priorSummary: "", ashitaKaraUsed: 0 }, chapters: [], tokenTotals: { input: 0, output: 0, total: 0 } };
      }
      const persistDraft = () => { try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* 저장 실패해도 진행은 계속 */ } };

      setStatus("章ごとの鑑定文を作成しています（商品により5〜15分ほどかかります）...");
      setProgress(`${draft.chapters.length} 章完成...`);

      try {
        // 1) 챕터 슬라이스 반복 생성
        let guard = 0;
        while (!draft!.slice.done && guard++ < 20) {
          // 슬라이스 1회 실패 시 최대 2회 자동 재시도 — 일시적 네트워크/OpenAI 오류 흡수.
          // draft가 localStorage에 저장되므로 재시도해도 완료된 챕터는 다시 생성하지 않는다.
          interface StepData {
            chapters?: { chapterId: string; chapterTitle: string; content: string }[];
            sliceResult?: SliceState | null;
            sliceTokens?: { input: number; output: number; total: number } | null;
          }
          let sd: StepData | null = null;
          let lastErr = "";
          for (let attempt = 0; attempt < 3; attempt++) {
            if (attempt > 0) {
              setStatus(`生成を再試行しています...（${attempt + 1}/3）`);
              await new Promise((r) => setTimeout(r, 5000 * attempt));
            }
            try {
              const stepRes = await fetch("/api/report-step", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...requestPayload,
                  slice: {
                    startIndex: draft!.slice.startIndex,
                    priorSummary: draft!.slice.priorSummary,
                    ashitaKaraUsed: draft!.slice.ashitaKaraUsed,
                  },
                }),
                signal: AbortSignal.timeout(180_000),
              });
              if (!stepRes.ok) {
                const ed = await stepRes.json().catch(() => ({}));
                lastErr = sanitizeJaError(String(ed.error ?? "レポート生成エラー"));
                // 402(결제 필요)·404(주문 없음)·409(발행됨)는 재시도해도 소용없음 → 즉시 중단
                if (stepRes.status === 402 || stepRes.status === 404 || stepRes.status === 409) break;
                continue;
              }
              sd = (await stepRes.json()) as StepData;
              break;
            } catch (e) {
              lastErr = e instanceof Error ? e.message : "ネットワークエラー";
            }
          }
          if (!sd) throw new Error(lastErr || "レポート生成エラー");
          if (Array.isArray(sd.chapters)) draft!.chapters.push(...sd.chapters);
          if (sd.sliceTokens) {
            draft!.tokenTotals.input += sd.sliceTokens.input;
            draft!.tokenTotals.output += sd.sliceTokens.output;
            draft!.tokenTotals.total += sd.sliceTokens.total;
          }
          if (sd.sliceResult) draft!.slice = sd.sliceResult;
          persistDraft();
          // 생성된 챕터를 즉시 화면에 반영 — 완료까지 기다리지 않고 읽을 수 있게 한다.
          setChapters(draft!.chapters.map((c) => ({ ...c })));
          setProgress(`${draft!.chapters.length} 章完成...`);
        }
        if (!draft!.slice.done) throw new Error("生成がタイムアウトしました。もう一度お試しください。");

        // 2) 마무리: PDF 생성 + 이메일 발송 (claim·스키마 게이트는 서버에서 재검증)
        setStatus("PDFを作成してメールを送信しています...");
        const res = await fetch("/api/report-finish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...requestPayload, chapters: draft!.chapters, tokenTotals: draft!.tokenTotals }),
          signal: AbortSignal.timeout(180_000),
        });
        if (res.status === 409) {
          // 이미 발행됨 = 이미 메일 발송됨 — 실패가 아니라 성공으로 안내
          try { localStorage.removeItem(draftKey); } catch { /* 무시 */ }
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
        try { localStorage.removeItem(draftKey); } catch { /* 무시 */ }
        setStatus(
          `鑑定レポートが完成しました。${data.emailSent ? `${email} 宛にPDFを送信しました。` : `（メール送信: ${data.emailReason ?? "未送信"}）`}`
        );
        setState("done");
      } catch (syncErr) {
        // 진행 상태는 localStorage에 남아 있어 재시도 시 완료된 챕터부터 이어서 생성한다.
        console.error("[deliver] generation failed:", syncErr instanceof Error ? syncErr.message : syncErr);
        setError(
          "作成に時間がかかったか、通信が途切れました。ページを閉じずにもう一度「鑑定レポートを受け取る」を押してください（途中まで作成済みの分は引き継がれます）。繰り返し失敗する場合は運営までお問い合わせください。"
        );
        setState("error");
        void syncErr;
      }

    } catch (e) {
      setError(sanitizeJaError(e instanceof Error ? e.message : "エラー"));
      setState("error");
    }
  };

  const playChapter = async (idx: number, content: string) => {
    if (ttsBusy) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setPlayingIdx(null);
      if (playingIdx === idx) return;
    }
    setPlayingIdx(idx);
    setTtsBusy(true);
    try {
      // 상품 ID 확정: 세션/주문 복원값 → 생성에 사용한 값 → 주문 재조회 순.
      // 이전에는 조회 완료 전 클릭 시 "saju-standard" 폴백으로 잘못된 목소리·감정이 나갔다.
      let pid = productIdRef.current || lastProductRef.current;
      if (!pid && orderProductRef.current) pid = await orderProductRef.current;
      const params = new URLSearchParams({
        text: content.slice(0, 5000),
        product: pid || "saju-standard",
        orderId: orderId || "",
      });
      const res = await fetch(`/api/tts?${params.toString()}`);
      if (!res.ok) throw new Error(`tts ${res.status}`);
      const blob = await res.blob();
      const audio = new Audio(URL.createObjectURL(blob));
      audioRef.current = audio;
      audio.onended = () => { audioRef.current = null; setPlayingIdx(null); };
      audio.onerror = () => { audioRef.current = null; setPlayingIdx(null); };
      await audio.play();
    } catch {
      audioRef.current = null;
      setPlayingIdx(null);
      setError("音声の再生に失敗しました。もう一度お試しください。");
    } finally {
      setTtsBusy(false);
    }
  };

  return (
    <div className="wrap">
      <h1>鑑定レポートの受け取り</h1>
      <p className="sub">
        表紙にお名前が入る鑑定レポート（PDF保存版）を発行し、このページ上で表示、ならびにご入力のメールアドレスへお送りします。作成には商品により5〜15分ほどかかるため、完了までページを開いたままお待ちください。
      </p>

      {state === "form" && (
        <div className="card">
          <label>お名前（表紙に記載）</label>
          <input value={userName} onChange={(e) => setName(e.target.value)} placeholder="例: 山田 太郎" />
          <label>メールアドレス（レポート送信先）</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" type="email" />

          {needsBirth && (
            <>
              <label>生年月日（鑑定に使用します）</label>
              <div className="row3">
                <input inputMode="numeric" placeholder="1990" value={manual.year} onChange={(e) => setManual({ ...manual, year: e.target.value })} />
                <input inputMode="numeric" placeholder="6" value={manual.month} onChange={(e) => setManual({ ...manual, month: e.target.value })} />
                <input inputMode="numeric" placeholder="15" value={manual.day} onChange={(e) => setManual({ ...manual, day: e.target.value })} />
              </div>
              <label>出生時刻</label>
              <select value={manual.hour} onChange={(e) => setManual({ ...manual, hour: e.target.value })}>
                <option value="">時間不明（鑑定可能）</option>
                {[23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].map((h) => (
                  <option key={h} value={h}>{h}時台</option>
                ))}
              </select>
              <label>性別</label>
              <select value={manual.gender} onChange={(e) => setManual({ ...manual, gender: e.target.value === "여" ? "여" : "남" })}>
                <option value="남">男性</option>
                <option value="여">女性</option>
              </select>

              {productId === "saju-compat" && (
                <>
                  <label>相手のお名前</label>
                  <input value={partner.userName} onChange={(e) => setPartner({ ...partner, userName: e.target.value })} placeholder="例: 佐藤 花子" />
                  <label>相手の生年月日</label>
                  <div className="row3">
                    <input inputMode="numeric" placeholder="1992" value={partner.year} onChange={(e) => setPartner({ ...partner, year: e.target.value })} />
                    <input inputMode="numeric" placeholder="3" value={partner.month} onChange={(e) => setPartner({ ...partner, month: e.target.value })} />
                    <input inputMode="numeric" placeholder="8" value={partner.day} onChange={(e) => setPartner({ ...partner, day: e.target.value })} />
                  </div>
                  <label>相手の出生時刻</label>
                  <select value={partner.hour} onChange={(e) => setPartner({ ...partner, hour: e.target.value })}>
                    <option value="">時間不明（鑑定可能）</option>
                    {[23, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].map((h) => (
                      <option key={h} value={h}>{h}時台</option>
                    ))}
                  </select>
                  <label>相手の性別</label>
                  <select value={partner.gender} onChange={(e) => setPartner({ ...partner, gender: e.target.value === "여" ? "여" : "남" })}>
                    <option value="남">男性</option>
                    <option value="여">女性</option>
                  </select>
                </>
              )}

              <p className="note">
                お支払い後の入力情報がこの端末に残っていなかったため、生年月日を改めてご入力いただいています。入力内容は鑑定書の作成にのみ使用し、保存しません。
              </p>
            </>
          )}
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
            作成には商品により5〜15分ほどかかります。完了までこのページを開いたままお待ちください。
          </p>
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

      {/* 해석 본문 — 생성 중에는 완성된 챕터부터 즉시 표시(부분 열람 가능), 완료 후 전체 표시 */}
      {(state === "done" || (state === "generating" && chapters.length > 0)) && chapters.length > 0 && (
        <div className="chapters">
          <h2>鑑定レポート本文（{chapters.length}章{state === "generating" ? "・作成中" : ""}）</h2>
          {chapters.map((c, i) => (
            <div key={c.chapterId} className={`chap ${i === openIdx ? "open" : ""}`}>
              <button className="chap-head" onClick={() => setOpenIdx(i === openIdx ? -1 : i)}>
                <span className="chap-title">{c.chapterTitle}</span>
                <span className="chap-arrow">{i === openIdx ? "ー" : "＋"}</span>
              </button>
              {i === openIdx && (
                <div className="chap-body">
                  {ttsOn !== false && (
                    <button
                      className="tts-btn"
                      onClick={() => playChapter(i, c.content)}
                      disabled={ttsBusy || (playingIdx === i && audioRef.current !== null)}
                    >
                      {ttsBusy && playingIdx === i ? "読み込み中…" : playingIdx === i ? "⏸ 停止" : "🔊 音声で聞く"}
                    </button>
                  )}
                  {c.content}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {state === "error" && (
        <div className="card">
          <p className="err">{error}</p>
          <button onClick={() => setState("form")}>入力に戻る</button>
        </div>
      )}

      <style jsx global>{`
.wrap { max-width: 520px; margin: 0 auto; padding: 32px 20px 64px; }
h1 { font-family: var(--serif); font-size: 22px; font-weight: 500; margin-bottom: 6px; line-height: 1.5; }
.sub { font-size: 12px; color: var(--ink-3); margin-bottom: 20px; line-height: 1.8; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-l); padding: 26px; }
label { display: block; font-size: 12px; font-weight: 500; color: var(--ink-2); margin: 14px 0 6px; }
input { width: 100%; padding: 12px; border: 1px solid var(--line-strong); border-radius: var(--r-m); font-size: 15px; background: var(--surface); color: var(--ink); }
input:focus { outline: none; border-color: var(--ink); }
select { width: 100%; padding: 12px; border: 1px solid var(--line-strong); border-radius: var(--r-m); font-size: 15px; background: var(--surface); color: var(--ink); }
.row3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.row3 input { padding: 12px 6px; text-align: center; }
button, .go { display: block; width: 100%; min-height: 48px; margin-top: 18px; padding: 14px; background: var(--ink); color: var(--paper); font-size: 15px; font-weight: 500; border-radius: var(--r-m); text-align: center; transition: background 0.16s var(--ease); }
button:hover, .go:hover { background: #2e2922; }
.ord { font-size: 11px; color: var(--ink-3); margin-top: 12px; font-variant-numeric: tabular-nums; }
.note { font-size: 11px; color: var(--ink-3); margin-top: 12px; line-height: 1.75; }
.ok { width: 44px; height: 44px; margin: 0 auto 14px; border: 1px solid var(--seal); color: var(--seal); border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: 20px; font-family: var(--serif); }
.err { color: var(--err); font-size: 13px; }
.prog { font-size: 12px; color: var(--ink-2); margin-top: 6px; font-variant-numeric: tabular-nums; }
.chapters { margin-top: 24px; }
.chapters h2 { font-family: var(--serif); font-size: 17px; font-weight: 500; margin-bottom: 10px; }
.chap { border: 1px solid var(--line); border-radius: var(--r-m); margin-bottom: 14px; overflow: hidden; background: var(--surface); }
.chap.open { border-color: var(--line-strong); }
.chap-head { display: flex; justify-content: space-between; align-items: center; width: 100%; padding: 16px 20px; min-height: 52px; margin: 0; background: none; font-family: var(--serif); font-size: 15.5px; font-weight: 600; letter-spacing: 0.08em; text-align: left; color: var(--ink); border-radius: 0; }
.chap-arrow { font-size: 14px; color: var(--ink-3); }
.chap-body { padding: 8px 20px 22px; font-family: var(--serif); font-size: 15.5px; line-height: 1.95; letter-spacing: 0.5px; white-space: pre-wrap; color: var(--ink-2); border-top: 1px solid var(--line); }
.tts-btn { display: inline-block; margin: 6px 0 12px; padding: 8px 14px; min-height: 36px; font-size: 12.5px; font-weight: 500; color: var(--paper); background: var(--ink); border: none; border-radius: var(--r-m, 8px); cursor: pointer; }
.tts-btn:disabled { opacity: 0.6; cursor: default; }
.spin { width: 24px; height: 24px; border: 2px solid var(--line-strong); border-top-color: var(--ink); border-radius: 50%; animation: sp 0.8s linear infinite; margin: 10px auto; }
@keyframes sp { to { transform: rotate(360deg); } }
p { font-size: 13.5px; line-height: 1.9; color: var(--ink-2); }
@media (prefers-reduced-motion: reduce) { .spin { animation-duration: 2.4s; } }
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
