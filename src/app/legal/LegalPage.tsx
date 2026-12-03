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
    <main className="page legal">
      <div className="legal-head">
        <span className="seal" aria-hidden="true">
          命
        </span>
        <h1 className="page-h">{title}</h1>
      </div>

      {sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.ps?.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {s.ul && (
            <ul>
              {s.ul.map((li, i) => (
                <li key={i}>{li}</li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <p className="meta" style={{ marginTop: 40 }}>
        {LAST_UPDATED}
      </p>
      <p className="meta" style={{ marginTop: 4 }}>
        {COMPANY.serviceName}（運営: {COMPANY.operator}／{COMPANY.email}／{COMPANY.tel}）
      </p>
      <nav className="foot-links" style={{ marginTop: 10 }}>
        <Link href="/tokushoho">特定商取引法表記</Link>
        <Link href="/terms">利用規約</Link>
        <Link href="/privacy">個人情報処理方針</Link>
        <Link href="/refunds">返金ポリシー</Link>
        <Link href="/support">カスタマーセンター</Link>
        <Link href="/">トップページ</Link>
      </nav>
    </main>
  );
}
