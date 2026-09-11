import Link from "next/link";
import { COMPANY, LAST_UPDATED } from "../../lib/legal";

interface Section {
  h: string;
  ps?: string[];
  ul?: string[];
}

/** Paddle 심사용 정적 법무 페이지 공통 레이아웃 (모바일 480px 최적화) */
export default function LegalPage({
  title,
  sections,
}: {
  title: string;
  sections: Section[];
}) {
  return (
    <main
      style={{
        maxWidth: 480,
        margin: "0 auto",
        padding: "28px 20px 60px",
        fontFamily:
          '"Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic", Meiryo, sans-serif',
        background: "#fff",
        minHeight: "100vh",
      }}
    >
      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 28 }}>{title}</h1>
      {sections.map((s) => (
        <section key={s.h}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: "28px 0 8px" }}>{s.h}</h2>
          {s.ps?.map((p, i) => (
            <p key={i} style={{ fontSize: 14, color: "#333", lineHeight: 1.8, margin: "6px 0" }}>
              {p}
            </p>
          ))}
          {s.ul && (
            <ul style={{ paddingLeft: 18, margin: "8px 0" }}>
              {s.ul.map((li, i) => (
                <li key={i} style={{ fontSize: 14, color: "#333", lineHeight: 1.8 }}>
                  {li}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p style={{ marginTop: 40, color: "#888", fontSize: 13 }}>{LAST_UPDATED}</p>
      <p style={{ marginTop: 4, color: "#888", fontSize: 13 }}>
        {COMPANY.serviceName}（運営: {COMPANY.operator}）　
        <Link href="/" style={{ color: "#555", textDecoration: "underline" }}>
          トップページへ
        </Link>
      </p>
    </main>
  );
}
