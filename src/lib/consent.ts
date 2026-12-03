/**
 * 결제 전 최종 확인·동의 버전.
 *
 * 일본 통신판매(특정상거래법)의 최종 확인 화면 요구와
 * 미성년자 계약 취소 리스크를 줄이기 위해, 서버에서도 동의 여부를 검증한다.
 * 문구나 법무 내용을 바꾸면 버전을 올린다.
 */
export const PURCHASE_CONSENT_VERSION = "2026-11-30";

export interface PurchaseConsent {
  terms: boolean;
  age: boolean;
  version: string;
}

/** 결제 API 요청 본문에 실린 동의가 현재 버전과 일치하는지 확인한다. */
export function hasPurchaseConsent(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const consent = (body as { consent?: Partial<PurchaseConsent> }).consent;
  return consent?.terms === true
    && consent?.age === true
    && consent?.version === PURCHASE_CONSENT_VERSION;
}
