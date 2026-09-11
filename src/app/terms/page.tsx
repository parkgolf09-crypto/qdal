import LegalPage from "../legal/LegalPage";
import { TERMS } from "../../lib/legal";

export const metadata = {
  title: "利用規約 | 四柱推命◆ほしよみ堂の占い",
  description: "四柱推命◆ほしよみ堂の占いの利用規約",
};

export default function TermsPage() {
  return <LegalPage title="利用規約" sections={TERMS} />;
}
