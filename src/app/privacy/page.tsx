import LegalPage from "../legal/LegalPage";
import { PRIVACY } from "../../lib/legal";

export const metadata = {
  title: "個人情報処理方針 | 四柱推命◆ほしよみ堂の占い",
  description: "四柱推命◆ほしよみ堂の占いの個人情報処理方針（プライバシーポリシー）",
};

export default function PrivacyPage() {
  return <LegalPage title="個人情報処理方針" sections={PRIVACY} />;
}
