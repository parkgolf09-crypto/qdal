/**
 * CJ Affiliate 프로그램 상태 모니터링 스크립트
 *
 * 실행: npx tsx scripts/cj-monitor.ts
 * 스케줄: Windows Task Scheduler로 5회/일 실행 (08:00, 11:00, 14:00, 17:00, 20:00)
 *
 * 기능:
 * 1. CJ Advertiser Lookup API로 각 플랫폼의 프로그램 상태 조회
 * 2. cj-programs.json과 비교하여 상태 변경 감지
 * 3. 승인/거절 시 doberman02@naver.com으로 이메일 발송
 * 4. 거절된 프로그램은 자동 재신청 URL 생성
 */

import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";

// Load .env.local
config({ path: path.join(process.cwd(), ".env.local") });

const DATA_FILE = path.join(process.cwd(), "affiliate-data", "cj-programs.json");
const NOTIFY_EMAIL = "doberman02@naver.com";
const CJ_API_BASE = "https://advertiser-lookup.api.cj.com/v2/advertiser-lookup";
const CJ_PUBLISHER_ID = "7978692";

const CJ_AUTH_TOKEN = process.env.CJ_AUTH_TOKEN || "";

interface Program {
  id: string;
  region: string;
  countries: string[];
  status: string;
  links: Record<string, string>;
  note?: string;
}

interface Platform {
  name: string;
  cj_advertiser: string;
  commission: string;
  min_payout: string;
  programs: Program[];
}

interface CJData {
  meta: Record<string, unknown>;
  platforms: Record<string, Platform>;
  country_index: Record<string, string[]>;
  link_template: Record<string, string>;
  instructions: Record<string, string>;
}

const PLATFORM_KEYWORDS: Record<string, string> = {
  "booking.com": "Booking.com",
  expedia: "Expedia",
  "hotels.com": "Hotels.com",
  priceline: "Priceline",
  agoda: "Agoda",
  "trip.com": "Trip.com",
};

async function fetchCJStatus(keyword: string): Promise<Map<string, string>> {
  const url = `${CJ_API_BASE}?requestor-cid=${CJ_PUBLISHER_ID}&keywords=${encodeURIComponent(keyword)}&records-per-page=50`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${CJ_AUTH_TOKEN}` },
  });

  if (!res.ok) throw new Error(`CJ API error: ${res.status} ${res.statusText}`);

  const xml = await res.text();
  const statusMap = new Map<string, string>();
  const advertiserRegex = /<advertiser>([\s\S]*?)<\/advertiser>/g;
  let match;
  while ((match = advertiserRegex.exec(xml)) !== null) {
    const block = match[1];
    const idMatch = block.match(/<advertiser-id>(\d+)<\/advertiser-id>/);
    const statusMatch = block.match(/<relationship-status>(.*?)<\/relationship-status>/);
    if (idMatch && statusMatch) statusMap.set(idMatch[1], statusMatch[1]);
  }
  return statusMap;
}

function loadCJData(): CJData {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as CJData;
}

function saveCJData(data: CJData): void {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

function getJoinURL(advertiserId: string): string {
  return `https://members.cj.com/member/accounts/publisher/affiliations/joinprograms.do?onJoin=clickSearch&advertiserId=${advertiserId}&publisherId=${CJ_PUBLISHER_ID}`;
}

async function sendEmail(subject: string, body: string): Promise<void> {
  console.log(`[EMAIL] Sending to ${NOTIFY_EMAIL}: ${subject}`);
  try {
    const { sendPlainEmail } = await import("../src/lib/mailer");
    const result = await sendPlainEmail({
      to: NOTIFY_EMAIL,
      subject,
      text: body,
    });
    if (result.sent) {
      console.log(`[EMAIL] Sent successfully via ${result.via}`);
    } else {
      console.error(`[EMAIL] Failed: ${result.reason}`);
    }
  } catch (e) {
    console.error("[EMAIL] Error:", e);
  }
}

async function main() {
  console.log(`[${new Date().toISOString()}] CJ Monitor starting...`);

  if (!CJ_AUTH_TOKEN) {
    console.error("CJ_AUTH_TOKEN environment variable is required");
    process.exit(1);
  }

  const data = loadCJData();
  const changes: { platform: string; region: string; id: string; oldStatus: string; newStatus: string }[] = [];
  const rejected: { platform: string; region: string; id: string }[] = [];

  for (const [platformKey, platform] of Object.entries(data.platforms)) {
    const keyword = PLATFORM_KEYWORDS[platformKey];
    if (!keyword) continue;

    console.log(`Checking ${platform.name}...`);
    try {
      const statusMap = await fetchCJStatus(keyword);
      for (const prog of platform.programs) {
        const newStatus = statusMap.get(prog.id);
        if (newStatus && newStatus !== prog.status) {
          changes.push({ platform: platform.name, region: prog.region, id: prog.id, oldStatus: prog.status, newStatus });
          if (newStatus === "declined" || newStatus === "rejected") {
            rejected.push({ platform: platform.name, region: prog.region, id: prog.id });
          }
          prog.status = newStatus;
          if (newStatus === "joined" || newStatus === "active") {
            prog.note = "승인 완료 - affiliate 링크 생성 필요";
          } else if (newStatus === "declined" || newStatus === "rejected") {
            prog.note = "거절됨 - 재신청 필요";
          }
        }
      }
    } catch (e) {
      console.error(`Error checking ${platform.name}:`, e);
    }
  }

  saveCJData(data);

  if (changes.length > 0) {
    const approved = changes.filter((c) => ["joined", "active", "approved"].includes(c.newStatus));
    const declined = changes.filter((c) => ["declined", "rejected"].includes(c.newStatus));

    if (approved.length > 0) {
      const body = approved.map((c) => `✅ ${c.platform} - ${c.region} (ID: ${c.id}): ${c.oldStatus} → ${c.newStatus}`).join("\n");
      await sendEmail(
        `[CJ Affiliate] ${approved.length}개 프로그램 승인 완료`,
        `다음 CJ Affiliate 프로그램이 승인되었습니다:\n\n${body}\n\nCJ Deep Link Generator에서 affiliate 링크를 생성하세요.\n\n승인된 프로그램의 affiliate 링크를 생성한 후 cj-programs.json의 links 필드에 저장하세요.`
      );
    }

    if (declined.length > 0) {
      const body = declined.map((c) => `❌ ${c.platform} - ${c.region} (ID: ${c.id}): ${c.oldStatus} → ${c.newStatus}\n   재신청 URL: ${getJoinURL(c.id)}`).join("\n");
      await sendEmail(
        `[CJ Affiliate] ${declined.length}개 프로그램 거절됨 - 재신청 필요`,
        `다음 CJ Affiliate 프로그램이 거절되었습니다:\n\n${body}\n\n재신청이 필요합니다. 위 URL에서 다시 신청하세요.`
      );

      for (const r of rejected) {
        console.log(`[REAPPLY] ${r.platform} - ${r.region} (ID: ${r.id})`);
        console.log(`[REAPPLY] URL: ${getJoinURL(r.id)}`);
      }
    }
  } else {
    console.log("No status changes detected.");
  }

  console.log(`[${new Date().toISOString()}] CJ Monitor completed.`);
}

main().catch(console.error);
