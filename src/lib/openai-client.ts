import OpenAI from "openai";

/**
 * Workers(workerd)에서는 openai SDK가 node 런타임 shim(node-fetch)을 선택해
 * "Connection error"가 발생한다. 전역 fetch를 명시 주입해 web 런타임 경로로 강제한다.
 * Node/Vercel에서는 이 옵션이 무시돼도 동작은 동일하다.
 */
export function createOpenAI(apiKey: string): OpenAI {
  return new OpenAI({
    apiKey,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    fetch: ((input: RequestInfo | URL, init?: RequestInit) =>
      fetch(input, init)) as typeof fetch,
  });
}
