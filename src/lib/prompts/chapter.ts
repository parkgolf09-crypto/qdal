import type { Chapter } from "./types";

/** 챕터 정의 축약 팩토리 — 플랜 파일에서 보일러플레이트 제거용 */
export function ch(
  id: string,
  title: string,
  wordCount: string,
  instruction: string,
  requiredEvidence: string[] = [],
  outputFormat: string[] = [],
  forbidden: string[] = []
): Chapter {
  return { id, title, wordCount, instruction, requiredEvidence, outputFormat, forbidden };
}
