import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const envText = existsSync(join(root, ".env.local")) ? readFileSync(join(root, ".env.local"), "utf8") : "";
const env = (name: string) => {
  const match = envText.match(new RegExp(`^${name}=(.*)$`, "m"));
  return Boolean(match?.[1]?.trim() && !/^YOUR_|^test_$/.test(match[1].trim()));
};
const file = (path: string) => existsSync(join(root, path));
const checks: { name: string; ok: boolean; detail: string }[] = [
  { name: "Next.js build entry", ok: file("package.json"), detail: "package.json" },
  { name: "Toss checkout route", ok: file("src/app/api/checkout/toss/route.ts"), detail: "/api/checkout/toss" },
  { name: "Toss confirmation route", ok: file("src/app/api/payment/toss-confirm/route.ts"), detail: "/api/payment/toss-confirm" },
  { name: "Toss return page", ok: file("src/app/payment/toss-return/page.tsx"), detail: "/payment/toss-return" },
  { name: "Report pipeline", ok: file("src/lib/report-pipeline.ts"), detail: "payment gate + PDF + mail" },
  { name: "Resend configuration", ok: env("RESEND_API_KEY") && env("MAIL_FROM"), detail: "RESEND_API_KEY + MAIL_FROM" },
  { name: "Supabase configuration", ok: env("NEXT_PUBLIC_SUPABASE_URL") && env("SUPABASE_SERVICE_ROLE_KEY"), detail: "URL + service key" },
  { name: "Production URL", ok: env("NEXT_PUBLIC_BASE_URL") && !/localhost|127\.0\.0\.1/.test((envText.match(/^NEXT_PUBLIC_BASE_URL=(.*)$/m)?.[1] ?? "")), detail: "replace localhost before launch" },
  { name: "Toss configuration", ok: env("NEXT_PUBLIC_TOSS_CLIENT_KEY") && env("TOSS_SECRET_KEY"), detail: "test/live keys are not in this local env" },
  { name: "Payment order migration", ok: file("supabase-migration-payment-orders.sql"), detail: "run in Supabase SQL Editor" },
  { name: "Issuance claim migration", ok: file("supabase-migration-issued-at.sql"), detail: "run in Supabase SQL Editor" },
  { name: "Report status migration", ok: file("supabase-migration-report-pipeline.sql"), detail: "run in Supabase SQL Editor" },
];

let failed = 0;
for (const check of checks) {
  console.log(`${check.ok ? "PASS" : "TODO"}  ${check.name} — ${check.detail}`);
  if (!check.ok) failed++;
}
console.log(`\nPre-payment readiness: ${checks.length - failed}/${checks.length} code/config checks ready`);
console.log("This audit does not call Toss, OpenAI, Resend, Supabase, or any live payment service.");
process.exitCode = failed ? 1 : 0;
