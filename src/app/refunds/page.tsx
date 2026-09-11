import LegalPage from "../legal/LegalPage";
import { REFUNDS } from "../../lib/legal";

export const metadata = {
  title: "返金ポリシー | 四柱推命◆ほしよみ堂の占い",
  description: "四柱推命◆ほしよみ堂の占いの返金ポリシー",
};

export default function RefundsPage() {
  return <LegalPage title="返金ポリシー" sections={REFUNDS} />;
}
