"use client";

import { useState } from "react";
import Link from "next/link";
import { COMPANY } from "../../lib/legal";

const CATEGORIES = [
  { value: "refund", label: "返金申請" },
  { value: "delivery", label: "レポート未着・再送" },
  { value: "account", label: "注文内容の確認" },
  { value: "other", label: "その他のお問い合わせ" },
];

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 12px",
  border: "1px solid var(--line-strong, #d8d2c4)",
  borderRadius: "8px",
  background: "#fff",
  fontSize: "14px",
  color: "var(--ink, #2b2620)",
  boxSizing: "border-box",
};

export default function SupportPage() {
  const [form, setForm] = useState({ name: "", email: "", orderId: "", category: "other", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState("");

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "送信に失敗しました。時間をおいて再度お試しください。");
        setState("error");
        return;
      }
      setState("done");
    } catch {
      setError("通信エラーが発生しました。時間をおいて再度お試しください。");
      setState("error");
    }
  }

  return (
    <main className="page legal">
      <div className="legal-head">
        <span className="seal" aria-hidden="true">命</span>
        <h1 className="page-h">カスタマーセンター</h1>
      </div>
      <p className="page-lead">
        ご注文・レポート・返金に関するお問い合わせはこちらから。フォーム送信後、営業日5日以内を目安にメールでご返信いたします。
      </p>

      <section>
        <h2>お問い合わせ窓口</h2>
        <ul>
          <li>メール: <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></li>
          <li>カカオトーク: {COMPANY.kakao}</li>
          <li>電話: {COMPANY.tel}（韓国）※メール・カカオトークを優先してください</li>
        </ul>
        <p className="meta">鑑定はシステムが自動で作成するため、対面・電話での個別鑑定は行っていません。</p>
      </section>

      <section>
        <h2>返金・キャンセルについて</h2>
        <p>
          デジタルコンテンツのため、発行後の返金・キャンセルは原則お受けできません。
          システム障害・二重決済・重大な生成エラー・誤発送の場合は、購入日から14日以内にご連絡ください。
          詳しくは <Link href="/refunds">返金ポリシー</Link> をご確認ください。
          返金の可否はお問い合わせ内容を確認のうえ個別にご案内します（自動返金は行いません）。
        </p>
      </section>

      <section>
        <h2>お問い合わせフォーム</h2>
        {state === "done" ? (
          <p style={{ fontSize: 14, lineHeight: 2, color: "var(--ink-2)" }}>
            お問い合わせを受け付けました。ご入力のメールアドレスに受付確認メールをお送りしています。
            返信まで今しばらくお待ちください。
          </p>
        ) : (
          <form onSubmit={submit} style={{ display: "grid", gap: 12, marginTop: 8 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              お名前（必須）
              <input required maxLength={80} value={form.name} onChange={set("name")} style={inputStyle} autoComplete="name" />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              メールアドレス（必須）
              <input required type="email" maxLength={200} value={form.email} onChange={set("email")} style={inputStyle} autoComplete="email" />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              ご注文番号（お持ちの場合）
              <input maxLength={60} value={form.orderId} onChange={set("orderId")} style={inputStyle} placeholder="SJ-XXXXXXXX-XXXX" />
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              お問い合わせ種別（必須）
              <select required value={form.category} onChange={set("category")} style={inputStyle}>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              お問い合わせ内容（必須・10文字以上）
              <textarea
                required
                minLength={10}
                maxLength={4000}
                rows={6}
                value={form.message}
                onChange={set("message")}
                style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
              />
            </label>
            {/* honeypot — 人間には見えない */}
            <input type="text" name="website" value={form.website} onChange={set("website")} tabIndex={-1} autoComplete="off" style={{ display: "none" }} aria-hidden="true" />
            {error && <p style={{ fontSize: 12.5, color: "#a33", margin: 0 }}>{error}</p>}
            <button type="submit" className="btn" disabled={state === "sending"}>
              {state === "sending" ? "送信中…" : "送信する"}
            </button>
          </form>
        )}
      </section>

      <nav className="foot-links">
        <Link href="/tokushoho">特定商取引法表記</Link>
        <Link href="/terms">利用規約</Link>
        <Link href="/privacy">個人情報処理方針</Link>
        <Link href="/refunds">返金ポリシー</Link>
        <Link href="/">トップページ</Link>
      </nav>
    </main>
  );
}
