"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * /admin — 운영자 전용 고객 이메일 추적 화면 (2026-11-30)
 *
 * - 비밀번호는 서버 /api/admin/login 으로만 전송되고, 성공 시 httpOnly 쿠키가 발급된다.
 * - 목록은 /api/admin/customers (세션 필요) 에서 가져온다 — 공개 API 가 아니다.
 * - 표시 항목: 시각 · 이메일 · 상품 · 주문번호 · 발송 결과 · 저장 결과 · 사유
 */

interface CustomerEntry {
  at: string;
  email: string;
  source: string;
  productId?: string;
  productName?: string;
  tier?: string;
  orderId?: string;
  emailSent?: boolean;
  emailPath?: string | null;
  emailSaved?: boolean;
  adminNotified?: boolean;
  reason?: string | null;
}

interface CustomersResponse {
  ok: boolean;
  count: number;
  uniqueEmails: number;
  entries: CustomerEntry[];
  storage?: { localLog?: string; localPersistent?: boolean; supabaseConfigured?: boolean };
  mail?: {
    configured?: boolean;
    resend?: boolean;
    smtp?: boolean;
    from?: string;
    notifyTo?: string[];
    replyTo?: string | null;
  };
}

function fmt(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return at;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CustomersResponse | null>(null);
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/customers", { cache: "no-store" });
    if (res.status === 401) {
      setAuthed(false);
      setData(null);
      return false;
    }
    if (!res.ok) {
      setError("목록을 불러오지 못했습니다.");
      setAuthed(true);
      return false;
    }
    const json = (await res.json()) as CustomersResponse;
    setData(json);
    setAuthed(true);
    return true;
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const login = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "로그인에 실패했습니다.");
        return;
      }
      setPassword("");
      await load();
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    setAuthed(false);
    setData(null);
  };

  const rows = (data?.entries ?? []).filter((e) =>
    !filter.trim() ? true : `${e.email} ${e.productName ?? ""} ${e.orderId ?? ""}`.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <div className="wrap">
      <h1>고객 이메일 추적</h1>
      <p className="sub">
        결제 후 해석지를 발행한 고객의 이메일 주소와 발송 결과입니다. 이 화면은 운영자 전용이며 검색엔진에 노출되지 않습니다.
      </p>

      {authed === null && <div className="card">확인 중…</div>}

      {authed === false && (
        <div className="card">
          <label htmlFor="pw">관리자 비밀번호</label>
          <input
            id="pw"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void login(); }}
            placeholder="ADMIN_PASSWORD"
            autoComplete="current-password"
          />
          {error && <p className="err">{error}</p>}
          <button onClick={() => void login()} disabled={loading || !password}>
            {loading ? "확인 중…" : "로그인"}
          </button>
        </div>
      )}

      {authed === true && (
        <>
          <div className="bar">
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="이메일·상품·주문번호 검색"
            />
            <button className="ghost" onClick={() => void load()}>새로고침</button>
            <button className="ghost" onClick={() => void logout()}>로그아웃</button>
          </div>

          <div className="stats">
            <div><span>발송 기록</span><strong>{data?.count ?? 0}</strong></div>
            <div><span>고유 이메일</span><strong>{data?.uniqueEmails ?? 0}</strong></div>
            <div><span>영구 저장(DB)</span><strong>{data?.storage?.supabaseConfigured ? "설정됨" : "미설정"}</strong></div>
          </div>

          {data?.storage && !data.storage.localPersistent && (
            <p className="note">
              로컬 로그 파일: <code>{data.storage.localLog}</code> — 서버 재배포 시 사라질 수 있습니다.
              영구 보관은 Supabase 설정 후 자동으로 함께 저장됩니다.
            </p>
          )}

          {data?.mail && (
            <p className="note">
              알림 수신: <code>{(data.mail.notifyTo ?? []).join(", ") || "-"}</code> · 발송 경로:{" "}
              {[data.mail.resend ? "Resend" : null, data.mail.smtp ? "SMTP" : null].filter(Boolean).join(" + ") || "미설정"} · 발신:{" "}
              <code>{data.mail.from}</code>
              {data.mail.replyTo ? <> · 답장 수신: <code>{data.mail.replyTo}</code></> : null}
            </p>
          )}

          {rows.length === 0 ? (
            <div className="card">아직 기록된 고객 이메일이 없습니다.</div>
          ) : (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>시각</th>
                    <th>이메일</th>
                    <th>상품</th>
                    <th>주문번호</th>
                    <th>메일</th>
                    <th>DB</th>
                    <th>알림</th>
                    <th>사유</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e, i) => (
                    <tr key={`${e.at}-${e.email}-${i}`}>
                      <td className="nowrap">{fmt(e.at)}</td>
                      <td className="email">{e.email}</td>
                      <td>{e.productName ?? e.productId ?? "-"}</td>
                      <td className="nowrap mono">{e.orderId ?? "-"}</td>
                      <td>
                        <span className={e.emailSent ? "badge ok" : "badge ng"}>
                          {e.emailSent ? `성공${e.emailPath ? ` (${e.emailPath})` : ""}` : "실패"}
                        </span>
                      </td>
                      <td>
                        <span className={e.emailSaved ? "badge ok" : "badge mid"}>
                          {e.emailSaved ? "저장" : "미저장"}
                        </span>
                      </td>
                      <td>{e.adminNotified ? <span className="badge ok">발송</span> : <span className="badge mid">-</span>}</td>
                      <td className="reason">{e.reason ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <style jsx global>{`
.wrap { max-width: 1080px; margin: 0 auto; padding: 32px 20px 72px; }
h1 { font-family: var(--serif); font-size: 22px; font-weight: 500; margin-bottom: 6px; }
.sub { font-size: 12px; color: var(--ink-3); margin-bottom: 20px; line-height: 1.8; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-l); padding: 22px; font-size: 13px; color: var(--ink-2); }
label { display: block; font-size: 12px; font-weight: 500; color: var(--ink-2); margin-bottom: 6px; }
input { width: 100%; padding: 12px; border: 1px solid var(--line-strong); border-radius: var(--r-m); font-size: 15px; background: var(--surface); color: var(--ink); }
input:focus { outline: none; border-color: var(--ink); }
button { margin-top: 14px; width: 100%; min-height: 46px; padding: 12px; background: var(--ink); color: var(--paper); border-radius: var(--r-m); font-size: 14px; font-weight: 500; }
button:disabled { opacity: 0.5; }
button.ghost { width: auto; margin: 0; min-height: 40px; padding: 8px 14px; background: transparent; color: var(--ink); border: 1px solid var(--line-strong); font-size: 12px; }
.bar { display: flex; gap: 8px; align-items: center; margin-bottom: 16px; }
.bar input { flex: 1; }
.stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
.stats div { border: 1px solid var(--line); border-radius: var(--r-m); background: var(--surface); padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
.stats span { font-size: 11px; color: var(--ink-3); }
.stats strong { font-size: 16px; font-weight: 500; color: var(--ink); }
.note { font-size: 11px; color: var(--ink-3); line-height: 1.7; margin-bottom: 14px; }
.note code { font-size: 10.5px; background: var(--surface-2, #f4f1ec); padding: 1px 4px; border-radius: 3px; }
.err { color: var(--err); font-size: 13px; margin-top: 8px; }
.tablewrap { overflow-x: auto; border: 1px solid var(--line); border-radius: var(--r-m); background: var(--surface); }
table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-size: 11px; font-weight: 500; color: var(--ink-3); background: var(--surface-2, #f8f6f2); white-space: nowrap; }
tr:last-child td { border-bottom: none; }
.nowrap { white-space: nowrap; }
.mono { font-variant-numeric: tabular-nums; }
.email { font-weight: 500; color: var(--ink); word-break: break-all; }
.reason { color: var(--ink-3); max-width: 260px; word-break: break-word; }
.badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; white-space: nowrap; }
.badge.ok { background: #e7f3ea; color: #276b3a; }
.badge.ng { background: #fbeceb; color: #98332c; }
.badge.mid { background: #f3efe6; color: #7a6531; }
@media (max-width: 640px) { .stats { grid-template-columns: 1fr; } .bar { flex-wrap: wrap; } }
`}</style>
    </div>
  );
}
