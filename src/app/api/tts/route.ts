import { NextRequest, NextResponse } from "next/server";
import { getOrder } from "@/lib/orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/tts?text=...&product=saju-compat&orderId=SJ-...&speaker=42
 * VOICEVOX による日本語音声合成プロキシ。
 *
 * - ブラウザ → Workers: orderId が paid の注文のみ許可（なりすまし防止）
 * - Workers → Oracle /api/tts: key=TTS_TOKEN で内部呼び出しを識別
 * - Oracle 上では VOICEVOX_ENGINE_URL(既定 127.0.0.1:50021) のローカルエンジンを直接叩く
 * - Workers 上では VOICEVOX_PROXY_URL(Oracle 側 /api/tts) へ転送する
 */

const MAX_CHARS = 5000;

/** 商品ごとの VoiceVox スピーカーID — ずんだもん(1)と剣崎雌雄(21)の2声のみ使用 */
const SPEAKER_BY_PRODUCT: Record<string, number> = {
  "saju-light": 1,     // ずんだもん — 明るく親しみやすい
  "saju-standard": 1,
  "saju-premium": 1,
  "saju-full": 1,
  "saju-compat": 1,    // ずんだもん — 恋愛・人間関係系は柔らかい声
  "saju-monthly": 1,
  "saju-wealth": 21,   // 剣崎雌雄 — お金・キャリア系はハキハキした声
  "saju-yearly": 21,
};
const ALLOWED_SPEAKERS = new Set(Object.values(SPEAKER_BY_PRODUCT));
const DEFAULT_SPEAKER = 11;

/** 商品(=ナレーター)ごとの感情プロファイル — pitchScale/intonationScale/speedScale で「感情のある話し方」にする */
const EMOTION_BY_PRODUCT: Record<string, { pitch: number; intonation: number; speed: number }> = {
  "saju-light":   { pitch: 0.08,  intonation: 1.35, speed: 1.05 },  // 明るく弾む灯
  "saju-standard":{ pitch: 0.0,   intonation: 1.10, speed: 0.98 },  // 穏やかな先生
  "saju-premium": { pitch: -0.05, intonation: 0.90, speed: 0.95 },  // 深みの宗匠
  "saju-full":    { pitch: -0.03, intonation: 1.00, speed: 0.97 },  // 格調ある羅針盤
  "saju-compat":  { pitch: -0.08, intonation: 1.25, speed: 0.90 },  // 老練な月下老人
  "saju-wealth":  { pitch: -0.02, intonation: 0.90, speed: 1.00 },  // ぶっきらぼうな会計官
  "saju-monthly": { pitch: 0.05,  intonation: 1.40, speed: 1.05 },  // 軽やかな季節の案内人
  "saju-yearly":  { pitch: -0.06, intonation: 0.85, speed: 0.92 },  // 重厚な老臣
};
const DEFAULT_EMOTION = { pitch: 0, intonation: 1, speed: 1 };

async function synthesize(engine: string, text: string, speaker: number, emotion = DEFAULT_EMOTION): Promise<Response> {
  const q = await fetch(`${engine}/audio_query?${new URLSearchParams({ text, speaker: String(speaker) })}`, {
    method: "POST",
  });
  if (!q.ok) throw new Error(`audio_query ${q.status}`);
  const query = await q.json();
  // 感情パラメータを上書き（VOICEVOX audio_query JSON の調整項目）
  if (typeof query === "object" && query !== null) {
    query.pitchScale = emotion.pitch;
    query.intonationScale = emotion.intonation;
    query.speedScale = emotion.speed;
    query.pauseLengthScale = 1.1;
  }
  const s = await fetch(`${engine}/synthesis?speaker=${speaker}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(query),
  });
  if (!s.ok) throw new Error(`synthesis ${s.status}`);
  return s;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const text = (url.searchParams.get("text") ?? "").trim().slice(0, MAX_CHARS);
  const product = url.searchParams.get("product") ?? "";
  const orderId = url.searchParams.get("orderId") ?? url.searchParams.get("order") ?? "";
  const key = url.searchParams.get("key") ?? "";
  const ttsToken = process.env.TTS_TOKEN ?? "";

  if (!text) return NextResponse.json({ error: "text required" }, { status: 400 });

  const speakerParam = Number(url.searchParams.get("speaker") ?? 0);
  const speaker = ALLOWED_SPEAKERS.has(speakerParam)
    ? speakerParam
    : (SPEAKER_BY_PRODUCT[product] ?? DEFAULT_SPEAKER);
  const emotion = EMOTION_BY_PRODUCT[product] ?? DEFAULT_EMOTION;

  // 内部呼び出し(Workers→Oracle)は key で認証。公開呼び出しは paid 注文を要求。
  const isInternal = ttsToken && key === ttsToken;
  if (!isInternal) {
    if (ttsToken && key) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const order = orderId ? await getOrder(orderId) : null;
    if (!order || order.status !== "paid") {
      return NextResponse.json({ error: "購入済みのご注文が必要です" }, { status: 402 });
    }
  }

  const engine = process.env.VOICEVOX_ENGINE_URL ?? "";
  const proxy = process.env.VOICEVOX_PROXY_URL ?? "";

  try {
    if (engine) {
      const res = await synthesize(engine.replace(/\/$/, ""), text, speaker, emotion);
      return new NextResponse(res.body, {
        headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=3600" },
      });
    }
    if (proxy) {
      const target = new URL(proxy);
      target.searchParams.set("text", text);
      target.searchParams.set("speaker", String(speaker));
      // product를 반드시 전달 — Oracle 측에서 상품별 감정 프로파일(pitch/intonation/speed)을
      // 적용하므로, 누락 시 모든 상품이 기본 톤으로 재생된다(상품과 무관한 TTS).
      if (product) target.searchParams.set("product", product);
      if (ttsToken) target.searchParams.set("key", ttsToken);
      if (orderId) target.searchParams.set("orderId", orderId);
      const res = await fetch(target.toString());
      if (!res.ok) return NextResponse.json({ error: `tts upstream ${res.status}` }, { status: 502 });
      return new NextResponse(res.body, {
        headers: { "Content-Type": "audio/wav", "Cache-Control": "private, max-age=3600" },
      });
    }
    return NextResponse.json({ error: "tts not configured" }, { status: 503 });
  } catch (e) {
    return NextResponse.json({ error: String(e instanceof Error ? e.message : e) }, { status: 502 });
  }
}
