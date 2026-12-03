import LegalPage from "../legal/LegalPage";
import { TOKUSHOHO } from "../../lib/legal";

export const metadata = {
  title: "特定商取引法に基づく表記 | 四柱推命◆ほしよみ堂の占い",
  description: "特定商取引法に基づく表記",
};

export const dynamic = "force-dynamic";

export default function TokushohoPage() {
  return <LegalPage title="特定商取引法に基づく表記" sections={TOKUSHOHO} />;
}
