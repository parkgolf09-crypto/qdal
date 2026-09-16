import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { generateReportPdf } from "../lib/report-pdf";
import { sanitizeForPDF } from "../lib/report-pipeline-sanitize";

const root = process.cwd();
const sourcePath = join(root, "e2e-out", "saju-compat.json");
const pdfPath = join(root, "e2e-out", "saju-compat-customer.pdf");
const jsonPath = join(root, "e2e-out", "saju-compat-customer.json");

function customerText(text: string): string {
  return sanitizeForPDF(text)
    .replace(/\b상\b/g, "良好")
    .replace(/편관격/g, "偏官格")
    .replace(/식신격/g, "食神格")
    .replace(/정재/g, "正財")
    .replace(/편재/g, "偏財")
    .replace(/상생/g, "相生")
    .replace(/상극/g, "相剋")
    .replace(/궁합/g, "相性")
    .replace(/신살/g, "神殺")
    .replace(/대운/g, "大運")
    .replace(/용신/g, "用神")
    .replace(/오행/g, "五行")
    .replace(/십신/g, "十神")
    .replace(/십성/g, "十神")
    .replace(/지지/g, "地支")
    .replace(/천간/g, "天干")
    .replace(/일주/g, "日柱")
    .replace(/일간/g, "日干")
    .replace(/관계/g, "関係")
    .replace(/사람/g, "相手")
    .replace(/가능합니다/g, "可能です")
    .replace(/입니다/g, "です")
    .replace(/습니다/g, "ます")
    .replace(/[가-힣]+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function main() {
  const source = JSON.parse(await readFile(sourcePath, "utf8")) as {
    chapters: { chapterId: string; chapterTitle: string; content: string }[];
  };
  const chapters = source.chapters.map((chapter) => ({
    id: chapter.chapterId,
    title: customerText(chapter.chapterTitle),
    content: customerText(chapter.content),
  }));
  // 저장된 과거 궁합 본문에는 재회에 대한 고객 질문이 구조화되어 있지 않았다.
  // 엔진이 실제로 계산한 두 사람의 일지·용신·대운 사실을 바탕으로, GPT 없이도
  // 재회 가능성을 단정하지 않고 확인해야 할 조건과 행동을 읽을 수 있는 부록을 추가한다.
  const reunionChapters = [
    {
      id: "R01",
      title: "再会編　復縁を考える前に確認したいこと",
      content: "復縁を急いで決めるより先に、別れの原因が今も残っているかを確認してください。Aさんの日支は亥、Bさんの日支は未で、二人の間には一緒に過ごす時間を作ることで関係を整えやすい一方、生活のペースを曖昧にすると気持ちの温度差が出やすい組み合わせです。再会の場では、過去の正しさを争うより「今なら何を変えられるか」を一つずつ話す方が建設的です。相手が返事を急いでいない場合は、連絡を重ねず、短く誠実な言葉を残して待つことが大切です。復縁は運だけで決まるものではなく、二人が同じ問題を別の方法で扱えるかによって現実味が変わります。",
    },
    {
      id: "R02",
      title: "再会編　連絡するならどんな伝え方がよいか",
      content: "最初の連絡では、結論を迫る言葉よりも、相手が安心して返せる余白を残してください。Aさんの日干は辛、Bさんの日干は癸で、Aさんが状況を整理して言葉にし、Bさんが気持ちを受け止めてから反応する流れが生まれやすい関係です。長い説明や過去の証拠を一度に送ると、誠意より負担として伝わる可能性があります。「元気にしていますか。落ち着いたら一度話せる時間がありますか」と短く尋ね、返事の有無を相手の意思として尊重してください。返事が来た場合も、最初の会話で復縁を決めず、別れにつながった具体的な場面を一つだけ振り返ることから始めると、同じ衝突を繰り返しにくくなります。",
    },
    {
      id: "R03",
      title: "再会編　復縁後に同じ問題を繰り返さない約束",
      content: "再会できたことと、以前と同じ関係に戻れることは別です。Aさんの用神は土、Bさんの用神は木と計算されているため、Aさんには安心できる予定と約束が、Bさんには成長を感じられる会話と選択肢が必要です。例えば連絡頻度を「できるだけ」ではなく週に何回、忙しい時は何時間以内に一言伝えるかまで決めてください。お金、休日、家族との距離など、以前に曖昧だったテーマを避けずに話すことも重要です。約束を破った時に責めるだけでなく、何が起きたか、次はどう知らせるかを二人で決められるなら、復縁後の関係は以前より現実的に安定します。",
    },
    {
      id: "R04",
      title: "再会編　相手の気持ちを見極める質問",
      content: "再会の可能性を知りたい時、占いの答えだけで相手の気持ちを決めつけないでください。確認したい質問は三つです。第一に、相手は過去の関係を振り返る準備があるか。第二に、別れの原因について自分と相手の両方に変えられる点が見えているか。第三に、復縁した後の生活を具体的に想像できるかです。AさんとBさんは五行の補完が働く一方、用神の方向は同じではありません。この違いは、どちらかが我慢して合わせ続けるのではなく、違いを話し合う仕組みが必要だという意味です。答えが曖昧な時は、追いかける回数を増やすより、自分の生活を整え、相手が自分の意思で近づける余白を残してください。",
    },
  ];
  chapters.push(...reunionChapters);
  const customerJson = {
    reportType: "compatibility",
    source: "saved zero-API sample; not a live customer order",
    personA: { name: "Aさん", birth: "1990-06-15 14:00", gender: "女性", pillars: "庚午 壬午 辛亥 乙未" },
    personB: { name: "Bさん", birth: "1992-03-08 09:00", gender: "男性", pillars: "壬申 癸卯 癸未 丁巳" },
    chapterCount: chapters.length,
    chapters: chapters.map((c) => ({ chapterId: c.id, chapterTitle: c.title, content: c.content })),
    customerQuestions: [
      "復縁の可能性を考える前に何を確認すべきか",
      "再会の連絡はいつ・どのように伝えるか",
      "復縁後に同じ問題を繰り返さないにはどうするか",
      "相手の気持ちを尊重しながら何を質問するか",
    ],
    reunionGuidance: "復縁の可否を断定せず、別れの原因・相互の意思・具体的な生活設計を確認する構成",
    gptCalls: 0,
  };
  await writeFile(jsonPath, JSON.stringify(customerJson, null, 2), "utf8");
  const pdf = await generateReportPdf({
    userName: "Aさん",
    productName: "相性鑑定",
    templatePngPath: "/templates/compatibility-harmony-a4-be5cfc04-hq.webp",
    chapters,
    pillarsText: "年柱: 庚午\n月柱: 壬午\n日柱: 辛亥\n時柱: 乙未",
    birthText: "Aさん：1990年6月15日 14時／Bさん：1992年3月8日 9時",
    orderId: "compat-zero-api-preview",
  });
  await writeFile(pdfPath, pdf);
  console.log(JSON.stringify({ pdfPath, jsonPath, bytes: pdf.length, chapters: chapters.length, gptCalls: 0 }));
}

main().catch((error) => { console.error(error); process.exit(1); });
