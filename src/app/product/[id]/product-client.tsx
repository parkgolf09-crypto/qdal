"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MEDIA, findProduct } from "../../../lib/catalog";
import Link from "next/link";

type Gender = "남" | "여";

/** 十二時辰（2時間ごと）— 絵文字なし・読み方つき */
const HOUR_OPTIONS: { value: string; label: string; sub: string }[] = [
  { value: "", label: "時間不明", sub: "OK・鑑定可能" },
  { value: "23", label: "子の刻", sub: "23:00〜0:59" },
  { value: "1", label: "丑の刻", sub: "1:00〜2:59" },
  { value: "3", label: "寅の刻", sub: "3:00〜4:59" },
  { value: "5", label: "卯の刻", sub: "5:00〜6:59" },
  { value: "7", label: "辰の刻", sub: "7:00〜8:59" },
  { value: "9", label: "巳の刻", sub: "9:00〜10:59" },
  { value: "11", label: "午の刻", sub: "11:00〜12:59" },
  { value: "13", label: "未の刻", sub: "13:00〜14:59" },
  { value: "15", label: "申の刻", sub: "15:00〜16:59" },
  { value: "17", label: "酉の刻", sub: "17:00〜18:59" },
  { value: "19", label: "戌の刻", sub: "19:00〜20:59" },
  { value: "21", label: "亥の刻", sub: "21:00〜22:59" },
];

/** 和暦ヒント (昭和・平成・令和) */
function eraHint(y: number): string {
  if (!y) return "";
  if (y >= 2019) return `令和${y - 2018}年生まれ`;
  if (y >= 1989) return `平成${y - 1988}年生まれ`;
  if (y >= 1926) return `昭和${y - 1925}年生まれ`;
  return "";
}

const YEAR_MIN = 1926;
const YEAR_MAX = new Date().getFullYear();

export default function ProductClient({ id }: { id: string }) {
  const product = findProduct(id);
  const router = useRouter();
  const [form, setForm] = useState({
    userName: "", year: "", month: "", day: "", hour: "", gender: "남" as Gender,
  });
  const [partner, setPartner] = useState({
    userName: "", year: "", month: "", day: "", hour: "", gender: "남" as Gender,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const hookAudioRef = useRef<HTMLAudioElement | null>(null);
  const hookPlayedRef = useRef(false);

  // 랜딩 카드 후킹 음성: 브라우저 자동재생 정책상 첫 사용자 제스처 후 1회만 자동 재생
  useEffect(() => {
    const el = hookAudioRef.current;
    if (!el || hookPlayedRef.current) return;
    const tryPlay = () => {
      if (hookPlayedRef.current) return;
      hookPlayedRef.current = true;
      el.play().catch(() => {});
    };
    const onFirstGesture = () => {
      tryPlay();
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
    };
    window.addEventListener("pointerdown", onFirstGesture, { once: true });
    window.addEventListener("keydown", onFirstGesture, { once: true });
    el.play().then(() => { hookPlayedRef.current = true; }).catch(() => {});
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
    };
  }, [product?.id]);

  if (!product) {
    return (
      <div className="wrap">
        <h1 className="ttl">商品が見つかりません</h1>
        <Link className="back" href="/">← ホームへ戻る</Link>
      </div>
    );
  }

  const years = Array.from({ length: YEAR_MAX - YEAR_MIN + 1 }, (_, i) => YEAR_MAX - i); // 새로운 순
  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const days = (() => {
    const y = Number(form.year), m = Number(form.month);
    if (!y || !m) return Array.from({ length: 31 }, (_, i) => i + 1);
    return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => i + 1);
  })();
  const dayValid = form.day !== "" && Number(form.day) <= days.length;
  const isCompatibility = product.id === "saju-compat";
  const partnerDays = (() => {
    const y = Number(partner.year), m = Number(partner.month);
    if (!y || !m) return Array.from({ length: 31 }, (_, i) => i + 1);
    return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => i + 1);
  })();
  const partnerDayValid = partner.day !== "" && Number(partner.day) <= partnerDays.length;

  const submit = async () => {
    setError("");
    const name = form.userName.trim();
    if (!name) {
      setError("お名前を入力してください（鑑定書の表紙に記載されます）"); return;
    }
    const y = Number(form.year), mo = Number(form.month), d = Number(form.day);
    if (!y || !mo || !d) {
      setError("生年月日を選択してください"); return;
    }
    if (!dayValid) {
      setError("存在しない日付です。正しい日を選んでください"); return;
    }
    const now = new Date();
    if (y > now.getFullYear() || (y === now.getFullYear() && (mo > now.getMonth() + 1 || (mo === now.getMonth() + 1 && d > now.getDate())))) {
      setError("未来の生年月日は入力できません"); return;
    }
    if (isCompatibility) {
      const py = Number(partner.year), pm = Number(partner.month), pd = Number(partner.day);
      if (!partner.userName.trim() || !py || !pm || !pd) {
        setError("相手のお名前と生年月日を入力してください"); return;
      }
      if (!partnerDayValid) {
        setError("相手の生年月日が正しくありません"); return;
      }
      if (py > now.getFullYear() || (py === now.getFullYear() && (pm > now.getMonth() + 1 || (pm === now.getMonth() + 1 && pd > now.getDate())))) {
        setError("相手の生年月日に未来の日付は入力できません"); return;
      }
    }
    setLoading(true);
    try {
      const res = await fetch("/api/saju", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: y, month: mo, day: d,
          hour: form.hour === "" ? null : Number(form.hour),
          gender: form.gender,
          userName: name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "計算エラー");
      sessionStorage.setItem("sajuResult", JSON.stringify(data));
      sessionStorage.setItem("sajuProduct", product.id);
      sessionStorage.setItem("sajuUserName", name);
      sessionStorage.setItem("sajuInput", JSON.stringify({
        userName: name, year: y, month: mo, day: d,
        hour: form.hour === "" ? null : Number(form.hour), gender: form.gender,
        ...(isCompatibility ? { personB: {
          userName: partner.userName.trim(), year: Number(partner.year), month: Number(partner.month), day: Number(partner.day),
          hour: partner.hour === "" ? null : Number(partner.hour), gender: partner.gender,
        } } : {}),
      }));
      sessionStorage.setItem("sajuOrderReady", "1");
      router.push(`/result?product=${product.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "エラーが発生しました");
      setLoading(false);
    }
  };

  const selectCls = "input-select";

  return (
    <div className="wrap">
      {/* 히어로: 상품 매핑 영상 (레이어 카드와 동일 소스) */}
      <div className="hero">
        {/* 모바일 LCP 를 위해 상품 상세 상단은 정지 포스터를 사용한다. */}
        <img
          className="hero-video"
          src={MEDIA(product.poster.replace(/\.(png|jpe?g)$/i, ".webp"))}
          alt=""
          decoding="async"
        />
        <div className="hero-grad" />
        <div className="hero-txt">
          {product.badge && <span className="hero-badge">{product.badge}</span>}
          <h1>{product.name}</h1>
          <p>{product.hook}</p>
        </div>
      </div>

      <div className="price-line">
        <span className="new">¥{product.price.toLocaleString()}</span>
        <span className="tax">（税込）</span>
      </div>
      {/* 特定商取引法の「引渡し時期」— 非実物商品は提供時期の明示が必要 */}
      <p className="deliver">
        決済完了後、鑑定レポート（PDF）をメールでお届けします（通常5〜15分／混雑時は最大24時間）。表示価格は税込・追加料金なし。
      </p>

      {/* 商品別ボイスフック — 固定音声ファイル（サーバー負荷ゼロ） */}
      <div className="voice-hook">
        <span className="voice-hook-label">🔊 音声でこの商品を聞く</span>
        <audio ref={hookAudioRef} controls preload="none" src={`/audio/hooks/${product.id}.wav`} />
      </div>

      <ul className="feat">
        {product.features.map((f, i) => <li key={i}>{f}</li>)}
      </ul>

      <div className="card">
        <h2>お名前と生年月日を入力してください</h2>

        <label className="lbl" htmlFor="user-name">お名前</label>
        <input
          id="user-name"
          className="name-input"
          value={form.userName}
          onChange={(e) => setForm({ ...form, userName: e.target.value })}
          placeholder="例: 山田 太郎"
          maxLength={40}
          autoComplete="name"
        />
        <p className="era">鑑定書の表紙と解説レポートにお名前が入ります。</p>

        <label className="lbl" htmlFor="birth-year" style={{ marginTop: 14 }}>生年月日（西暦）</label>
        <div className="date-row">
          <select id="birth-year" className={selectCls} value={form.year}
            onChange={(e) => setForm({ ...form, year: e.target.value })}>
            <option value="">年</option>
            {years.map((y) => <option key={y} value={y}>{y}年</option>)}
          </select>
          <select className={selectCls} value={form.month} aria-label="月"
            onChange={(e) => setForm({ ...form, month: e.target.value })}>
            <option value="">月</option>
            {months.map((m) => <option key={m} value={m}>{m}月</option>)}
          </select>
          <select className={selectCls} value={form.day} aria-label="日"
            onChange={(e) => setForm({ ...form, day: e.target.value })}>
            <option value="">日</option>
            {days.map((d) => <option key={d} value={d}>{d}日</option>)}
          </select>
        </div>
        <p className="era">{form.year && eraHint(Number(form.year))}</p>

        <div className="lbl" style={{ marginTop: 14 }}>
          生まれた時間
          <span className="lbl-sub">（わからなければ「時間不明」を選んでください。鑑定は可能です）</span>
        </div>
        <select
          className={`${selectCls} hour-select`}
          value={form.hour}
          aria-label="生まれた時間"
          onChange={(e) => setForm({ ...form, hour: e.target.value })}
        >
          {HOUR_OPTIONS.map((h) => (
            <option key={h.value} value={h.value}>
              {h.label}（{h.sub}）
            </option>
          ))}
        </select>
        <p className="hour-note">
          {form.hour === ""
            ? "時間不明でも鑑定は可能です。年柱・月柱・日柱の3柱で鑑定します。"
            : `選択中: ${HOUR_OPTIONS.find((h) => h.value === form.hour)?.label ?? ""} ${HOUR_OPTIONS.find((h) => h.value === form.hour)?.sub ?? ""}`}
        </p>

        <div className="lbl" style={{ marginTop: 14 }}>性別</div>
        <div className="gender">
          {(["남", "여"] as Gender[]).map((g) => (
            <button key={g} type="button"
              className={`gbtn ${form.gender === g ? "on" : ""}`}
              onClick={() => setForm({ ...form, gender: g })}>
              {g === "남" ? "男性" : "女性"}
            </button>
          ))}
        </div>

        {isCompatibility && (
          <div className="partner-card">
            <h3>お相手の情報</h3>
            <p className="era">お二人の生年月日・生まれた時間を計算し、名前を入れて個別に比較します。</p>
            <label className="lbl" htmlFor="partner-name">お相手のお名前</label>
            <input id="partner-name" className="name-input" value={partner.userName}
              onChange={(e) => setPartner({ ...partner, userName: e.target.value })} placeholder="例: 佐藤 花子" maxLength={40} />
            <label className="lbl" htmlFor="partner-year" style={{ marginTop: 12 }}>お相手の生年月日</label>
            <div className="date-row">
              <select id="partner-year" className={selectCls} value={partner.year} onChange={(e) => setPartner({ ...partner, year: e.target.value })}>
                <option value="">年</option>{years.map((y) => <option key={y} value={y}>{y}年</option>)}
              </select>
              <select className={selectCls} value={partner.month} aria-label="お相手の月" onChange={(e) => setPartner({ ...partner, month: e.target.value })}>
                <option value="">月</option>{months.map((m) => <option key={m} value={m}>{m}月</option>)}
              </select>
              <select className={selectCls} value={partner.day} aria-label="お相手の日" onChange={(e) => setPartner({ ...partner, day: e.target.value })}>
                <option value="">日</option>{partnerDays.map((d) => <option key={d} value={d}>{d}日</option>)}
              </select>
            </div>
            <label className="lbl" htmlFor="partner-hour" style={{ marginTop: 12 }}>お相手の生まれた時間</label>
            <select id="partner-hour" className={`${selectCls} hour-select`} value={partner.hour} onChange={(e) => setPartner({ ...partner, hour: e.target.value })}>
              {HOUR_OPTIONS.map((h) => <option key={h.value} value={h.value}>{h.label}（{h.sub}）</option>)}
            </select>
            <div className="lbl" style={{ marginTop: 12 }}>お相手の性別</div>
            <div className="gender">
              {(["남", "여"] as Gender[]).map((g) => <button key={g} type="button" className={`gbtn ${partner.gender === g ? "on" : ""}`} onClick={() => setPartner({ ...partner, gender: g })}>{g === "남" ? "男性" : "女性"}</button>)}
            </div>
          </div>
        )}

        {error && <p className="error">{error}</p>}

        <button className="submit" onClick={submit} disabled={loading}>
          {loading ? "計算中..." : "鑑定に進む"}
        </button>
        <p className="note">入力データは鑑定結果の生成のみに使用され、保存されません。</p>
        <p className="note2">
          計算結果の確認後、詳細解説レポートはご購入いただけます。
          レポートはこのページ上とメール（PDF）でお受け取りいただけます。
          提供時期・返金条件は
          <Link href="/tokushoho" style={{ textDecoration: "underline" }}>特定商取引法に基づく表記</Link>
          をご確認ください。
        </p>
      </div>

      <Link className="back" href="/">← ホームへ戻る</Link>

      <style jsx>{`
.wrap { max-width: 520px; margin: 0 auto; padding: 16px 20px 64px; }
.ttl { font-family: var(--serif); font-size: 22px; font-weight: 500; margin: 24px 0 8px; }
.hero { position: relative; border-radius: var(--r-l); overflow: hidden; height: 300px; margin-bottom: 20px; background: var(--raise); border: 1px solid var(--line); }
.hero-video { width: 100%; height: 100%; object-fit: cover; }
.hero-grad { position: absolute; inset: 0; background: linear-gradient(to top, rgba(23,19,15,0.72), rgba(23,19,15,0) 58%); }
.hero-txt { position: absolute; left: 16px; right: 16px; bottom: 14px; color: #fffdf7; }
.hero-txt h1 { font-family: var(--serif); font-size: 23px; font-weight: 500; line-height: 1.4; letter-spacing: 0.01em; }
.hero-txt p { font-size: 12px; color: rgba(255,253,247,0.82); margin-top: 4px; }
.hero-badge { display: inline-block; font-size: 10px; font-weight: 500; letter-spacing: 0.04em; background: rgba(247,244,238,0.92); color: var(--ink); border: 1px solid var(--line); padding: 3px 8px; border-radius: 4px; margin-bottom: 8px; }
.price-line { display: flex; align-items: baseline; gap: 10px; margin-bottom: 6px; }
.deliver { font-size: 12px; line-height: 1.75; color: var(--ink-3); margin-bottom: 14px; }
.voice-hook { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; padding: 10px 14px; background: var(--card, #fff); border: 1px solid var(--line, #e5ddd0); border-radius: 10px; }
.voice-hook-label { font-size: 12px; font-weight: 600; color: var(--ink-2); white-space: nowrap; }
.voice-hook audio { flex: 1; height: 32px; }
.tax { color: var(--ink-3); font-size: 12px; }
.new { font-family: var(--serif); font-size: 28px; font-variant-numeric: tabular-nums; }
.disc { color: var(--seal); font-weight: 500; font-size: 12px; }
.feat { padding-left: 16px; color: var(--ink-2); font-size: 13px; line-height: 1.9; margin-bottom: 20px; }
.feat li { margin-bottom: 2px; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-l); padding: 20px; }
.card h2 { font-family: var(--serif); font-size: 17px; font-weight: 500; margin-bottom: 16px; line-height: 1.6; }
.partner-card { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--line); }
.partner-card h3 { font-family: var(--serif); font-size: 16px; font-weight: 500; margin-bottom: 4px; }
.lbl { display: block; font-size: 13px; font-weight: 500; color: var(--ink); margin-bottom: 8px; }
.lbl-sub { font-size: 12px; font-weight: 400; color: var(--ink-3); }
.date-row { display: flex; gap: 8px; }
.date-row select { flex: 1; min-width: 0; }
.input-select { width: 100%; padding: 13px 12px; font-size: 16px; font-weight: 500; border: 1px solid var(--line-strong); border-radius: var(--r-m); background: var(--surface); outline: none; color: var(--ink); text-align: center; text-align-last: center; height: auto; transition: border-color 0.16s var(--ease); }
.input-select:focus { border-color: var(--ink); }
.name-input { width: 100%; padding: 13px 14px; font-size: 16px; font-weight: 500; border: 1px solid var(--line-strong); border-radius: var(--r-m); background: var(--surface); outline: none; color: var(--ink); transition: border-color 0.16s var(--ease); }
.name-input:focus { border-color: var(--ink); }
.era { font-size: 12px; color: var(--ink-3); margin-top: 8px; min-height: 18px; }
.hour-select { max-width: 100%; }
.hour-note { font-size: 12px; color: var(--ink-2); margin-top: 8px; line-height: 1.7; min-height: 18px; }
.gender { display: flex; gap: 8px; margin-top: 4px; }
.gbtn { flex: 1; min-height: 44px; padding: 11px; font-size: 14px; font-weight: 500; border: 1px solid var(--line-strong); border-radius: var(--r-m); background: var(--surface); color: var(--ink); transition: background 0.16s var(--ease), border-color 0.16s var(--ease), color 0.16s var(--ease); }
.gbtn.on { background: var(--ink); border-color: var(--ink); color: var(--paper); }
.submit { display: block; width: 100%; min-height: 48px; margin-top: 18px; padding: 14px; background: var(--ink); color: var(--paper); font-size: 15px; font-weight: 500; border-radius: var(--r-m); transition: background 0.16s var(--ease); }
.submit:hover { background: #2e2922; }
.submit:disabled { opacity: 0.5; }
.error { color: var(--err); font-size: 12.5px; margin-top: 10px; }
.note { font-size: 11px; color: var(--ink-3); margin-top: 14px; text-align: center; line-height: 1.7; }
.note2 { font-size: 11px; color: var(--ink-3); margin-top: 8px; text-align: center; line-height: 1.75; }
.back { display: inline-block; margin-top: 24px; color: var(--ink-2); font-size: 13px; }
`}</style>
    </div>
  );
}
