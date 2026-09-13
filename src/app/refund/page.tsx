import { permanentRedirect } from "next/navigation";

/** Paddle 온보딩 양식의 "Refund policy URL" 필드용 — 실제 내용은 /refunds에 있음 */
export const metadata = {
  title: "返金ポリシー | 四柱推命◆ほしよみ堂の占い",
};

export default function RefundRedirectPage() {
  permanentRedirect("/refunds");
}
