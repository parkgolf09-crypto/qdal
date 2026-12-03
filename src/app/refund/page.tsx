import LegalPage from "../legal/LegalPage";
import { REFUNDS } from "../../lib/legal";

/**
 * Paddle/KOMOJU 신청서의 "Refund policy URL" 필드용 경로.
 * 이전에는 permanentRedirect("/refunds")를 썼지만, 정적 prerender에서 Location 헤더가 없는
 * 308 응답이 나와 일부 크롤러/결제사 심사 도구에서 페이지가 열리지 않았다.
 * → 리다이렉트 대신 동일한 내용을 직접 렌더해 어떤 클라이언트에서도 200으로 열리게 한다.
 */
export const metadata = {
  title: "返金ポリシー | 四柱推命◆ほしよみ堂の占い",
  description: "四柱推命◆ほしよみ堂の占いの返金ポリシー",
  alternates: { canonical: "/refunds" },
};

export default function RefundPage() {
  return <LegalPage title="返金ポリシー" sections={REFUNDS} />;
}
