/**
 * pdf-service/server.ts — 사주 리포트 PDF 생성 + 이메일 발송 전용 서비스 (Cloud Run)
 *
 * Cloudflare Workers 무료 플랜 CPU 10ms를 넘는 pdf-lib 폰트 서브세팅·전 페이지 조판과
 * 대용량 첨부 메일을 이 서비스가 대신 처리한다.
 *
 * POST /deliver
 *   body: {
 *     publish: PrepareChaptersInput,   // 원시 GPT 챕터 + 정제 컨텍스트
 *     generate: generateReportPdf opts, // userName/productName/templatePngPath/pillarsText/birthText/detailText/meishiki/orderId
 *     email:   { to, userName, productName, orderId },
 *     includePdfBase64?: boolean,
 *   }
 *   response 200: { ok:true, sent, reason?, via?, pdfPages, pdfBytes, pdfBase64? }
 *   response 500: { ok:false, stage:"clean"|"pdf"|"mail", error }
 *
 * GET /health → { ok:true }
 */
import http from "node:http";
import { PDFDocument } from "pdf-lib";
import { generateReportPdf } from "../src/lib/report-pdf";
import { sendReportEmail } from "../src/lib/mailer";
import { prepareChaptersForPublish, type PrepareChaptersInput } from "../src/lib/report-cleaning";

const PORT = Number(process.env.PORT || 8080);
const MAX_BODY = 32 * 1024 * 1024;

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function json(res: http.ServerResponse, code: number, obj: unknown) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}

interface DeliverBody {
  publish: PrepareChaptersInput;
  generate: {
    userName: string;
    productName: string;
    templatePngPath: string;
    pillarsText: string;
    birthText: string;
    detailText?: string;
    meishiki?: Parameters<typeof generateReportPdf>[0]["meishiki"];
    orderId?: string;
  };
  email: { to: string; userName: string; productName: string; orderId?: string };
  includePdfBase64?: boolean;
}

const server = http.createServer(async (req, res) => {
  try {
    // 공유 시크릿 인증 — 이 서비스는 임의 주소로 메일을 보낼 수 있으므로
    // PDF_SERVICE_TOKEN이 설정된 환경에서는 반드시 일치해야 한다.
    const requiredToken = process.env.PDF_SERVICE_TOKEN;
    if (requiredToken) {
      const got = req.headers["x-service-token"];
      if (got !== requiredToken) {
        return json(res, 401, { ok: false, error: "unauthorized" });
      }
    }

    const url = (req.url ?? "/").split("?")[0];
    if (req.method === "GET" && (url === "/health" || url === "/")) {
      return json(res, 200, { ok: true, service: "sajujp-pdf-service" });
    }
    if (req.method !== "POST" || url !== "/deliver") {
      return json(res, 404, { ok: false, error: "not found" });
    }

    let body: DeliverBody;
    try {
      body = JSON.parse(await readBody(req)) as DeliverBody;
    } catch {
      return json(res, 400, { ok: false, error: "invalid JSON body" });
    }
    if (!body?.publish?.chapters || !body?.generate || !body?.email?.to) {
      return json(res, 400, { ok: false, error: "missing publish/generate/email" });
    }

    let stage: "clean" | "pdf" | "mail" = "clean";
    try {
      // 1) 챕터 정제 — Workers 파이프라인과 동일한 공유 모듈
      const cleaned = prepareChaptersForPublish(body.publish);

      // 2) PDF 조판 — Workers에서는 물리적으로 불가능한 구간
      stage = "pdf";
      const pdf = await generateReportPdf({
        userName: body.generate.userName,
        productName: body.generate.productName,
        templatePngPath: body.generate.templatePngPath,
        chapters: cleaned.map((c) => ({
          id: c.chapterId,
          title: c.chapterTitle.replace(/[貴贵]人/g, "援助者"),
          content: c.content,
        })),
        pillarsText: body.generate.pillarsText,
        birthText: body.generate.birthText,
        detailText: body.generate.detailText,
        meishiki: body.generate.meishiki,
        orderId: body.generate.orderId,
      });

      // 3) 이메일 발송 — Resend/릴레이/SMTP 폴백 체인 (mailer.ts 공유)
      stage = "mail";
      const mail = await sendReportEmail({
        to: body.email.to,
        userName: body.email.userName,
        productName: body.email.productName,
        pdf,
        orderId: body.email.orderId,
        chapters: cleaned.map((c) => ({ chapterTitle: c.chapterTitle, content: c.content })),
      });

      let pdfPages = 0;
      try {
        pdfPages = (await PDFDocument.load(pdf)).getPageCount();
      } catch { /* 페이지 수 집계 실패는 발행을 막지 않음 */ }

      return json(res, 200, {
        ok: true,
        sent: mail.sent,
        reason: mail.reason,
        via: mail.via,
        pdfPages,
        pdfBytes: pdf.length,
        ...(body.includePdfBase64 ? { pdfBase64: Buffer.from(pdf).toString("base64") } : {}),
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      console.error(`[pdf-service] stage=${stage} error:`, message);
      return json(res, 500, { ok: false, stage, error: message });
    }
  } catch (e) {
    return json(res, 500, { ok: false, error: e instanceof Error ? e.message : "internal error" });
  }
});

server.listen(PORT, () => {
  console.log(`[pdf-service] listening on :${PORT} (asset origin: ${process.env.SITE_ASSET_ORIGIN ?? "default"})`);
});
