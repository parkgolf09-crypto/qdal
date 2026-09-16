/**
 * personal-summary.ts — 結果ページの個別化解説ジェネレーター（計算エンジンのみ・GPT不使用）
 *
 * 計算値は一切変更せず、エンジン出力（日干・格局・五行強弱・大運・神殺・用神）を
 * 「お客様ご自身の物語」として自然な日本語に組み立てる。
 *
 * 設計原則:
 *  - すべて可能性・傾向表現（「〜しやすい」「〜かもしれません」「〜を意識するとよいでしょう」）
 *  - 断定禁止（疾病・事故・死亡・結婚・妊娠・投資収益・合格などは書かない）
 *  - 未成年（18歳未満）は恋愛・異性表現を友情・表現力・人気に置き換える
 *  - 出力は日本語のみ（韓国語文字は構造的に含まれない）
 */
import type { SajuResult } from "@/engine/saju-engine";
import type { DayMasterStrength, YongSinResult } from "@/engine/yong-sin-calculator";
import { ELEMENT_JA, TEN_GOD_JA, containsHangul } from "./jp";

// ── 격국 일본어명 (한국어 키) ──
const GYEOKGUK_JA: Record<string, string> = {
  "정관격": "正官格（せいかんかく）", "편관격": "偏官格（へんかんかく）",
  "정재격": "正財格（せいざいかく）", "편재격": "偏財格（へんざいかく）",
  "식신격": "食神格（しょくしんかく）", "상관격": "傷官格（しょうかんかく）",
  "정인격": "正印格（せいいんかく）", "편인격": "偏印格（へんいんかく）",
  "건록격": "建祿格（けんろくかく）", "양인격": "羊刃格（ようじんかく）",
  "특수격": "特別格（とくべつかく）",
};

// ── 격국 4단 해설 【傾向】【強み】【注意】【行動】 ──
const GYEOKGUK_GUIDE: Record<string, { tendency: string; strength: string; caution: string; action: string }> = {
  "정관격": {
    tendency: "規律と名誉を重んじ、周囲から「しっかりしているね」と信頼されやすい傾向があります。",
    strength: "責任感と公正さ。組織や家族の中で「頼れる存在」になれる力が、あなたの軸になりやすいです。",
    caution: "まじめな分、悩みを一人で抱え込みすぎやすいかもしれません。",
    action: "役割を明確にして任される仕事・役割から手がけると、信頼が形になりやすいです。",
  },
  "편관격": {
    tendency: "試練を力に変える推進力と気迫を持つ傾向があります。",
    strength: "厳しい局面ほど力を発揮する決断力。ピンチのときこそ本領を発揮しやすいタイプかもしれません。",
    caution: "緊張が続くと、せっかくの熱量が周囲との衝突に変わることがあります。",
    action: "目標を一つに絞り、「休息の計画」もセットで組むと力が続きやすいです。",
  },
  "정재격": {
    tendency: "堅実に積み上げていく安定志向の傾向があります。",
    strength: "継続と計画性。コツコツが得意なあなたは、信頼できる成果を積み上げやすいでしょう。",
    caution: "変化を避けすぎて、せっかくの機会を遠ざけてしまうこともあるかもしれません。",
    action: "お金や予定の「見える化」（家計簿・リスト）から始めると、安定がさらに固まります。",
  },
  "편재격": {
    tendency: "動きの中で財と縁をつかんでいく社交性の傾向があります。",
    strength: "チャンスを敏感に感じ取る嗅覚。人とのつながりが運を運びやすいタイプのようです。",
    caution: "手を広げすぎて、管理が追いつかなくなる場面もあるかもしれません。",
    action: "優先順位をつけ、大事な縁・案件に集中すると流れに乗りやすいです。",
  },
  "식신격": {
    tendency: "好きなことから力を生み出す表現型の傾向があります。",
    strength: "楽しみを続けられる創造力。趣味や得意分野が、そのまま強みになりやすいです。",
    caution: "好きなことに深入りして、生活のリズムを崩しやすい一面もあります。",
    action: "趣味や作品を「続ける仕組み」（毎週の時間割・習慣）にすると伸びやすいです。",
  },
  "상관격": {
    tendency: "鋭い批判眼と独自の才能で、存在感を出しやすい傾向があります。",
    strength: "常識を問い直す発想と表現力。独創的なアイデアがあなたの武器です。",
    caution: "正論ほど言葉選びが大切。物言いが人とぶつかる場面もあるかもしれません。",
    action: "アイデアを発信する場所を一つ決めて、定期的にアウトプットしてみてください。",
  },
  "정인격": {
    tendency: "学びと庇護の流れに乗りやすい傾向があります。",
    strength: "吸収力と慈しみ。学んだことを人に伝えると、さらに運が回りやすいタイプといわれています。",
    caution: "受け身になりすぎて、決断が遅れることもあるかもしれません。",
    action: "学んだことを「誰かに教える形」でアウトプットすると理解も信頼も深まります。",
  },
  "편인격": {
    tendency: "独特の直感と、専門分野の深さを持つ傾向があります。",
    strength: "一般とは違う視点。それを武器にできるのは、あなただけの強みになりやすいです。",
    caution: "一人で考え込む時間が長くなり、孤独に偏りやすい面もあります。",
    action: "その分野のコミュニティに一つ参加すると、直感が現実の力に変わりやすいです。",
  },
  "건록격": {
    tendency: "自分の力で道を切り開いていく自立型の傾向があります。",
    strength: "困難を耐え抜く持続力。壁にぶつかっても折れない心が、あなたの強みになりやすいです。",
    caution: "なんでも一人で抱えやすく、協力を得にくい局面もあるかもしれません。",
    action: "「信頼できる仲間を一人増やす」を目標にすると、道がぐっと広がります。",
  },
  "양인격": {
    tendency: "意志と行動力が強い、突破型の傾向があります。",
    strength: "決断と実行の速さ。迷っている人の中で、まず動けるのがあなたです。",
    caution: "スピード重視が対立や取り返しのつかない判断につながることも。",
    action: "大きな決定の前に「一晩おく」習慣をつけると、強さが安定に変わります。",
  },
};

// ── 격국별 인간관계 문장 (tendency 재활용 금지 — 문법 오류(「傾向」중복) 방지를 위해 독립 작성) ──
const GYEOKGUK_RELATIONSHIP_JA: Record<string, string> = {
  "정관격": "人との関わりでは、約束を守る姿勢がそのまま信頼につながりやすい傾向があります。",
  "편관격": "人との関わりでも、問題が起きたときに自分から動いて状況を変えようとする傾向があります。",
  "정재격": "人との関わりでは、焦らず距離を育てる丁寧な付き合い方が自然とできます。",
  "편재격": "人との関わりでは、初対面でも打ち解けやすく、縁を広げやすい傾向があります。",
  "식신격": "人との関わりでは、楽しんで共有できる話題や趣味が、自然なつながりを運びやすい傾向があります。",
  "상관격": "人との関わりでは、鋭い指摘が力になる一方、言葉選びを丁寧にすると伝わり方が変わるかもしれません。",
  "정인격": "人との関わりでは、聞き役に回る姿勢が安心感を与えやすい傾向があります。",
  "편인격": "人との関わりでは、少数の深い縁を大切にする付き合い方が合いやすい傾向があります。",
  "건록격": "人との関わりでは、自分から動いて支える姿勢が頼りにされやすい傾向があります。",
  "양인격": "人との関わりでは、物事をはっきり伝える潔さがあり、間に入って収める役になりやすい傾向があります。",
  "특수격": "人との関わりでは、独特の世界観が共感する人との深い縁を運びやすい傾向があります。",
};

// ── 격국별 강점 카드 문장 (hiddenStrength 전용 — GYEOKGUK_GUIDE.strength와 문장 분리) ──
const GYEOKGUK_HIDDEN_JA: Record<string, string> = {
  "정관격": "まじめさが形になったとき、まわりが一番安心できる存在になれるタイプです。",
  "편관격": "追い込まれた場面ほど頭が冷えて、普段以上の力を出せる珍しいタイプです。",
  "정재격": "続ける人が続けられないことを、自然と続けられる力の持ち主です。",
  "편재격": "人の輪の中心で、チャンスの芽をいち早く見つけられる嗅覚の持ち主です。",
  "식신격": "好きのプロセスそのものが才能で、続けるほど個性に変わっていくタイプです。",
  "상관격": "みんなが当たり前とするものに疑問を出せる、まれな視点の持ち主です。",
  "정인격": "聞いた学びを自分の言葉にできる吸収力は、多くの人より一段輝く面です。",
  "편인격": "誰も気づかない細部にいち早く気づく直感は、あなただけの探究の武器です。",
  "건록격": "壁にぶつかっても折れずに歩き続けられる、脚力のような強さがあります。",
  "양인격": "決断のスピードでは周囲を引き離す、突破のスペシャリストです。",
  "특수격": "平均から外れた世界観そのものが、唯一無二の看板になりやすい面です。",
};

// ── 격국별「日常での現れ方」(topPoints[격국].appear 전용) ──
const GYEOKGUK_APPEAR_JA: Record<string, string> = {
  "정관격": "任された仕事や家での役割を、真面目にこなす姿が周りによく見えるタイプです。",
  "편관격": "忙しい・大変な場面でこそ、いつもより鋭い判断が出るタイプです。",
  "정재격": "予定やお金の積み上げ管理が、自然と得意なタイプです。",
  "편재격": "初めての場所・初対面の人の前でも、会話が自然に広がるタイプです。",
  "식신격": "趣味や好きなことの話になると、目の色が変わって語りだすタイプです。",
  "상관격": "決められたやり方に「もっといい方法があるかも」と考えるタイプです。",
  "정인격": "本や人の話から学んだことを、すぐ生活に取り入れるタイプです。",
  "편인격": "誰も注目しない分野に、こっそり夢中になれるタイプです。",
  "건록격": "困っている人に頼られると放っておけない、面倒見のよさが出るタイプです。",
  "양인격": "みんなが迷っている場面で、先に一歩を出せるタイプです。",
  "특수격": "一般的な趣味とは違う、自分だけの世界を持つタイプです。",
};

// ── 대운 10년기 카테고리별 문장 (확보: personalHook 전용 — 다른 곳에 재사용 금지) ──
const TG_CATEGORY = (tenGod: string): "인성" | "재성" | "관성" | "아식" | "도형" =>
  ["편인", "정인"].includes(tenGod) ? "인성" : ["정재", "편재"].includes(tenGod) ? "재성" : ["편관", "정관"].includes(tenGod) ? "관성" : ["식신", "상관"].includes(tenGod) ? "아식" : "도형";

const DAEYUN_HOOK_BY_CATEGORY: Record<string, string> = {
  "인성": "学びや信頼できる人からの支援を取り入れると、次の成果につながりやすい時期です。",
  "재성": "動きの中での出会いや情報を大切にすると、流れに乗りやすい時期です。",
  "관성": "優先順位を決めて無理なく進めると、信頼を育てやすい時期です。",
  "아식": "好きなことや表現の場に時間を割くと、力が伸びやすい時期です。",
  "도형": "仲間との役割分担を意識すると、力が続きやすい時期です。",
};

// ── 대운 카테고리별 행동 문장 (topPoints[대운].use 전용) ──
// ── 대운 카테고리별 topPoints 행동 문장 (topPoints[대운].use 전용) ──
const DAEYUN_ACTION_BY_CATEGORY: Record<string, string> = {
  "인성": "学び直し・教わる機会・相談相手のどれかを、今月の予定に一つ入れてみてください。",
  "재성": "情報収集は早く、判断は丁寧に。このリズムが今の時期の味方になります。",
  "관성": "引き受けた役割を小さく分けて、完了を重ねると評価につながりやすいです。",
  "아식": "作ったもの・感じたことを週に一度公開すると、表現の流れが動きだします。",
  "도형": "「誰かに一つ任せる・相談する」を合言葉に、力の出口を作ると安定します。",
};

// ── 십성별 대운 행동 조언 (currentDaeyun.advice 전용 — 다른 필드에 전문 재사용 금지) ──
// ── 격국별 성장 제안 (termGuides 格局 use 전용 — tendency/strength와 문장 분리) ──
const GYEOKGUK_TERM_GUIDE_JA: Record<string, string> = {
  "정관격": "小さな約束を丁寧に守る日を重ねると、この型の信頼は目に見える実績に変わっていきます。",
  "편관격": "骨のある課題にあえて挑戦する選択を続けると、この型の気迫は揺るがない自信に育ちます。",
  "정재격": "完了した計画を記録して振り返る習慣が、この型の堅実さを確かな武器に変えていきます。",
  "편재격": "出会った人・得た情報をこまめに記録すると、この型の機動力は次の縁を呼び込みます。",
  "식신격": "続けやすい形（週1回・月1回）に落とし込むと、この型の創造力は着実に幅を広げます。",
  "상관격": "発信の場を一つ決めて続けると、この型の表現力は独自の色を増していきます。",
  "정인격": "学びを人に話す機会を増やすと、この型の吸収力は周囲からの信頼に育っていきます。",
  "편인격": "直感で動いた記録を残していくと、この型の独自性は確かな専門性に変わっていきます。",
  "건록격": "仲間と役割を分ける経験を重ねると、この型の自立心は人を引き寄せる力に変わります。",
  "양인격": "大きな決断の前に一晩置く習慣が、この型の速さを信頼される速さへと整えていきます。",
  "특수격": "その分野の仲間と交流を続けると、この型の独自性は共感できる形で開いていきます。",
};

// ── 대운 카테고리별 용어해설 성장 문장 (termGuides[大運].use 전용 — topPoints와 문장 분리) ──
const GYEOKGUK_TERM_USE_JA: Record<string, string> = {
  "정관격": "任せられた役割を最後まで守る経験を重ねると、この型の信頼力が育ちやすいでしょう。",
  "편관격": "負荷の高い局面ほど自分の成長を感じられるよう、挑戦の機会を計画的に選ぶと良いでしょう。",
  "정재격": "小さな計画を完遂する記録を積むと、この型の安定力が実感しやすくなるでしょう。",
  "편재격": "出会いや情報に敏感でいる習慣をつけると、この型の機動力が活きやすいでしょう。",
  "식신격": "好きな分野を続ける仕組み（週の予定・作品づくり）を作ると、この型の創造力が育ちやすいでしょう。",
  "상관격": "アイデアを定期的に発信する場所を一つ持つと、この型の表現力が開きやすいでしょう。",
  "정인격": "学んだことを誰かに伝える機会を設けると、この型の吸収力が信頼に変わるでしょう。",
  "편인격": "自分だけの視点を作品や研究の形に残すと、この型の独自性が強みになりやすいでしょう。",
  "건록격": "チームで役割を任される経験を増やすと、この型の自立力が協力を引き寄せやすいでしょう。",
  "양인격": "決断の前に一晩おく習慣をつけると、この型の行動力が安定した強さに変わるでしょう。",
  "특수격": "その分野のコミュニティに参加すると、この型の特異な才能が共感を集めやすいでしょう。",
};

// ── 대운 카테고리별「今すぐの一行行動」(actionNow 전용 — 他フィードと流用なし) ──
const DAEYUN_ACTION_NOW_BY_CATEGORY: Record<string, string> = {
  "인성": "学びたいこと・教わりたい人を一つ、今週の予定に加えること。",
  "재성": "動きたい・知りたいは早めに、決めるのは一晩おいて。",
  "관성": "役割を小さく分けて、完了を重ねること。",
  "아식": "作ったもの・感じたことを週に一度発信すること。",
  "도형": "仲間と役割を分担し、力の出口を一つ決めること。",
};

// ── 대운 카테고리별 용어해설 성장 문장 (termGuides[大運].use 전용 — topPoints와 문장 분리) ──
const TERM_DAEYUN_USE_JA: Record<string, string> = {
  "인성": "今の時期の学びは次の10年の土台になります。手を広げず、一つのテーマを深めるのがおすすめです。",
  "재성": "動きの多い時期ほど、お金と時間の記録を残すと流れをつかみやすくなります。",
  "관성": "任された役割を完遂する経験が、この時期の財産になります。",
  "아식": "作る・表現する経験を残すと、この時期の体験が次の時期の実力に変わります。",
  "도형": "仲間との関係を見直すいい機会です。一緒にいる人が力になるか、一度考えてみてください。",
};

// ── 용신 안내 문장 (termGuides[用神].use 전용 — elementNote 재사용 금지) ──
const YONG_TERM_USE_JA = (yongJa: string, heeJa: string) =>
  `日常では、色・方角・趣味・仕事選びの基準に「${yongJa}」を一つ置くことから始めてみてください。${heeJa ? `迷ったときは「${heeJa}」も味方になります。` : ""}`;

const TEN_GOD_ACTION_JA: Record<string, string> = {
  "비견": "自分の軸で動くと結果が出やすい時期です。仲間と役割を分けると、さらに力が出やすいでしょう。",
  "겁재": "行動力が高まる時期です。大きな出費や衝動的な決断だけは、一晩おいて確認すると安心かもしれません。",
  "식신": "興味のあることを楽しみながら学べる時期です。作品づくりや発信に向いていると読めます。",
  "상관": "表現力が際立つ時期です。独創的なアイデアを形にすると好転しやすいでしょう。言葉選びだけ丁寧に。",
  "편재": "動きの中でチャンスがつかみやすい時期です。情報収集は素早く、判断は一晩置くと安定しやすいでしょう。",
  "정재": "コツコツの積み重ねが実を結ぶ時期です。計画どおりに進めることが、いちばんの開運行動になりやすいでしょう。",
  "편관": "責任がのしかかりやすい時期です。優先順位を決めて、無理のない範囲で着実に進めると良いでしょう。",
  "정관": "信頼が育つ時期です。ルールと約束を丁寧に守ることが、評価に直結しやすいと読めます。",
  "편인": "直感が働く時期です。学び直しや独自の研究に向いているかもしれません。感覚をメモに残してみてください。",
  "정인": "支えられやすい時期です。学ぶこと・人に教わることが、そのまま運を開きやすいと読めます。",
};

// ── 신살별 강점·주의·행동 ──
const SINSAL_GUIDE_JA: Record<string, { strength: string; caution: string; cautionMinor: string; action: string }> = {
  "도화살": {
    strength: "人を惹きつける魅力と、愛される力を持つ星といわれています。",
    caution: "魅力が強い分、誤解やうわさ話がつきまといやすい面も。",
    cautionMinor: "人気と表現力として、クラスや仲間の中で好かれる力になります。",
    action: "第一印象（あいさつ・身だしなみ）を整えるだけで、この星は活きやすくなります。",
  },
  "역마살": {
    strength: "移動と変化を味方につける行動力の星で、新しい環境で伸びやすいです。",
    caution: "動きすぎて集中が散りやすい面も。",
    cautionMinor: "新しい環境や学びへの好奇心として、成長の原動力になります。",
    action: "旅行・転居・新しい学びなど「変化の予定」を前向きに計画に取り入れてみてください。",
  },
  "화개살": {
    strength: "学問・芸術・宗教に通じる深い才能の星で、没頭した分野で輝きやすいです。",
    caution: "一人の世界に入り込み、孤独に偏りやすい面も。",
    cautionMinor: "得意分野への没頭力として、創作や研究の才能になります。",
    action: "作品・研究を定期的に発表する場を作ると、孤独が才能に変わります。",
  },
  "양인살": {
    strength: "鋭い決断力と推進力を持つ星で、まず動ける強さはあなたの味方です。",
    caution: "勢いあまって、対立や突っ走りが起きやすい面も。",
    cautionMinor: "スポーツや競争の場面で力を発揮する、前向きな挑戦心になります。",
    action: "大きな決定の前に一晩おく。この習慣だけで、この星は強力な味方になります。",
  },
  "괴강살": {
    strength: "強い指導力とカリスマを持つ星で、中心になれる存在になりやすいです。",
    caution: "頑固さが対立を呼びやすい面も。",
    cautionMinor: "リーダー気質として、グループの中心になれる力になります。",
    action: "「まず聞く」を意識するだけで、指導力が信頼に変わります。",
  },
  "천을귀인": {
    strength: "どん底のときに必ず助けが現れるといわれる、最大の貴人運の星です。",
    caution: "助けを当てにしすぎて、自分の行動を後回しにしないこと。",
    cautionMinor: "困ったときに助けてくれる大人がいる、安心の星です。",
    action: "困ったら早めに相談。人に頼ることを覚えると、この星はさらに強く働きます。",
  },
  "천덕귀인": {
    strength: "天の徳に守られ、悪運を穏やかに流してくれる星とされています。",
    caution: "守られている安心感から、油断しやすい面も。",
    cautionMinor: "まわりに優しくされる機会が多い、穏やかな星です。",
    action: "受けた親切を言葉にして感謝すると、守りが続いていきます。",
  },
  "월덕귀인": {
    strength: "月の徳に守られ、災いを和らげる穏やかな貴人運の星とされています。",
    caution: "受け身でいると、せっかくの縁が遠のくことも。",
    cautionMinor: "友だちを思いやる優しさとして、信頼を集めます。",
    action: "仲間のサポート役に回ると、あなたの穏やかさが一番輝きます。",
  },
  "문창귀인": {
    strength: "学問・文章・試験に強い聡明さの星で、学びの場面で力を発揮しやすいです。",
    caution: "完璧を追い求めて、進むのが遅れることも。",
    cautionMinor: "勉強や作文、発表で力を発揮する学才の星です。",
    action: "学習・資格・執筆などの計画を細かく分けて、小さく完了を重ねてください。",
  },
  "금여록": {
    strength: "快適な環境と財に恵まれやすい星とされています。",
    caution: "快適さに流れて、甘えやすい面も。",
    cautionMinor: "恵まれた環境の中で、伸びやかに育つ星です。",
    action: "生活環境（部屋・持ち物・移動手段）を少しずつ整えると、運が安定していきます。",
  },
  "홍염살": {
    strength: "華やかな魅力と人気を呼ぶ星で、表現の場面で輝きやすいです。",
    caution: "魅力が人間関係のもつれにつながることも。",
    cautionMinor: "人気と表現力として、趣味や発表の場で輝きます。",
    action: "魅力を「仕事・趣味・発信」に活かすと、恋愛以外の面でも開きます。",
  },
};

// ── 격국 직업 라인 (한국어 → 일본어; saju-shared GYEOKGUK_DATA.career와 1:1) ──
const CAREER_LINE_JA: Record<string, string> = {
  "공직, 대기업, 법률": "公務員・大手企業・法律", "사업, 군경, 스포츠": "事業・スポーツ・警察・消防",
  "회계, 금융, 부동산": "会計・金融・不動産", "투자, 사업, 무역": "投資・事業・貿易",
  "예술, 요리, 교육": "芸術・料理・教育", "예술, IT, 혁신": "芸術・IT・イノベーション",
  "교육, 연구, 종교": "教育・研究・宗教", "IT, 예술, 철학": "IT・芸術・哲学",
  "자영업, 전문직": "独立開業・専門職", "군경, 스포츠, 수술의학": "警察・スポーツ・外科医療",
};

// ── 用神ガイド職業 (한국어 → 일본어; yong-sin-calculator GUIDES.careers와 1:1) ──
const YONG_CAREER_JA: Record<string, string> = {
  "교육": "教育", "출판": "出版", "목재": "木材", "식물": "植物", "환경": "環境",
  "의료(한의학)": "医療（中医学）", "섬유": "繊維", "미디어": "メディア", "예술": "芸術",
  "요리": "料理", "에너지": "エネルギー", "IT": "IT", "엔터테인먼트": "エンタメ", "뷰티": "美容",
  "부동산": "不動産", "건설": "建設", "농업": "農業", "식품": "食品", "금융": "金融",
  "공무원": "公務員", "관리직": "管理職", "법률": "法律", "의료(외과)": "医療（外科）",
  "기계": "機械", "자동차": "自動車", "귀금속": "貴金属", "IT하드웨어": "ITハードウェア",
  "유통": "流通", "운송": "運輸", "해운": "海運", "수산": "水産", "철학": "哲学",
  "연구": "研究", "IT소프트웨어": "ITソフトウェア", "여행": "旅行",
};

// ── 오행 기본 문장 ──
const ELEMENT_TRAIT_JA: Record<string, string> = {
  "목": "成長と向上心", "화": "情熱と表現力", "토": "安定と信頼", "금": "決断と秩序", "수": "知性と柔軟さ",
};

export interface PersonalSummary {
  /** 상단 후킹 2~3문장 (일간·격국·오행 강약·대운 근거) */
  hooks: string[];
  /** 개인화 서술형 후킹 3문장 (일간 본질 → 주의 패턴 → 대운 조언의 이야기 흐름) */
  personalHook: string;
  /** 상단 요약 4포인트 — 각 포인트마다 【計算根拠】【あなたへの現れ方】【活かし方】 3단 */
  topPoints: { label: string; basis: string; appear: string; use: string }[];
  /** 핵심 성향 (자연스러운 일본어 단락) */
  coreNature: string;
  /** 남들이 잘 모르는 강점 */
  hiddenStrength: string;
  /** 반복되기 쉬운 고민 */
  recurringWorry: string;
  /** 직업·재물에서 활용할 점 */
  careerWealth: string;
  /** 인간관계에서 주의할 점 */
  relationshipNote: string;
  /** 지금 바로 실천할 행동 */
  actionNow: string;
  /** 격국 4단 해설 (격국 없으면 null) */
  gyeokGukGuide: { nameJa: string; tendency: string; strength: string; caution: string; action: string } | null;
  /** 현재 대운 하이라이트 */
  currentDaeyun: {
    ageRange: string; pillarHan: string; tenGodJa: string;
    meaning: string; advice: string;
  } | null;
  /** 오행: 개수 분포 + 강위 점수 분리 */
  element: {
    distribution: { kanji: string; kana: string; color: string; count: number; pct: number }[];
    strengths: { kanji: string; color: string; score: number; status: string }[];
    note: string;
  };
  /** 신살 가이드 (강점·주의·행동) */
  sinsalGuides: { nameJa: string; typeJa: "吉星" | "凶星"; strength: string; caution: string; action: string }[];
  /** 용어 4단 해설 【意味】【あなたへの現れ方】【活かし方】【注意点】 */
  termGuides: { title: string; meaning: string; appear: string; use: string; caution: string }[];
  reader: { name: string; ageGroup: string; isMinor: boolean; daeyunClause: string };
}

function ageGroupOf(age: number): string {
  if (age < 10) return "10歳未満";
  if (age < 20) return "10代";
  if (age < 30) return "20代";
  if (age < 40) return "30代";
  if (age < 50) return "40代";
  if (age < 60) return "50代";
  if (age < 70) return "60代";
  return "70代以上";
}

const ELEMENT_ORDER = ["목", "화", "토", "금", "수"] as const;
const STATUS_JA: Record<string, string> = { "왕": "旺", "상": "相", "휴": "休", "수": "囚", "사": "死" };

export function buildPersonalSummary(opts: {
  saju: SajuResult;
  yongSin: YongSinResult;
  strength: DayMasterStrength | null;
  userName: string;
  gender: "남" | "여";
}): PersonalSummary {
  const { saju, yongSin, strength, userName } = opts;
  const now = new Date();
  const sol = saju.solarDate ?? saju.lunarDate;
  let age = now.getFullYear() - sol.year;
  if (now.getMonth() + 1 < sol.month || (now.getMonth() + 1 === sol.month && now.getDate() < sol.day)) age--;
  const isMinor = age < 18;
  const ageGroup = ageGroupOf(age);
  const namePart = userName && !containsHangul(userName) && userName !== "お客様" ? `${userName}さん` : "あなた";

  const dm = saju.dayMaster;
  const dmE = ELEMENT_JA[dm.element];
  const gyeok = saju.gyeokGuk;
  const gyeokJa = gyeok ? (GYEOKGUK_JA[gyeok.name] ?? gyeok.han) : "";
  const cur = saju.majorLuck.find((d) => d.startAge <= age && age <= d.endAge);
  const curTg = cur ? TEN_GOD_JA[cur.tenGod.name] : null;
  const daeyunClause = cur && curTg ? `いまは${cur.startAge}〜${cur.endAge}歳の「${curTg.short}」の時期` : "";

  // ── 현재 대운 하이라이트 ──
  const currentDaeyun = cur && curTg
    ? {
        ageRange: `${cur.startAge}〜${cur.endAge}歳`,
        pillarHan: `${cur.pillar.stem.han}${cur.pillar.branch.han}`,
        tenGodJa: curTg.short,
        meaning: curTg.desc,
        advice: TEN_GOD_ACTION_JA[cur.tenGod.name] ?? "",
      }
    : null;

  // ── 오행 분포 + 강위 분리 ──
  const ec = saju.elementCount;
  const ecTotal = ELEMENT_ORDER.reduce((a, k) => a + ec[k], 0);
  const distribution = ELEMENT_ORDER.map((k) => ({
    kanji: ELEMENT_JA[k].kanji, kana: ELEMENT_JA[k].kana, color: ELEMENT_JA[k].color,
    count: ec[k], pct: ecTotal ? Math.round((ec[k] / ecTotal) * 100) : 0,
  }));
  const strengths = [...saju.elementStrength].sort((a, b) => b.totalScore - a.totalScore).map((e) => ({
    kanji: ELEMENT_JA[e.element].kanji, color: ELEMENT_JA[e.element].color,
    score: e.totalScore, status: STATUS_JA[e.status] ?? e.status,
  }));
  const strongestEl = strengths[0]?.kanji ?? "";
  const weakestEl = strengths[strengths.length - 1]?.kanji ?? "";
  const yongJa = ELEMENT_JA[yongSin.yongSin]?.kanji ?? "";
  const heeJa = yongSin.heeSin.map((e) => ELEMENT_JA[e]?.kanji ?? "").filter(Boolean).join("・");
  const elementNote =
    `「${strongestEl}」のスコアがもっとも高く、「${weakestEl}」がもっとも低い構成です。` +
    `ただし五行の強弱は月令・季節・通根（地支の支持）を反映した参考値で、` +
    `「少ない五行をそのまま補えばよい」とは限りません。` +
    `あなたの命式を整える軸は、用神「${yongJa}」・喜神「${heeJa}」です。この2つを生活（色・方角・趣味・仕事選び）の基準にすると整いやすいです。`;

  // ── 후킹 문장 (3개) ──
  const hooks: string[] = [];
  hooks.push(
    `${namePart}の日干は${dm.han}（${dmE?.kanji}）。「${dmE?.desc}」を持つ生まれで、その性質が表れやすい傾向があります。`
  );
  if (gyeokJa && gyeok) {
    hooks.push(
      `月支の本気からは「${gyeokJa}」と読めます。${GYEOKGUK_GUIDE[gyeok.name]?.tendency ?? ""}`
    );
  } else {
    hooks.push(
      `五行のバランスでは「${strongestEl}」の力が強く出る構成で、${ELEMENT_TRAIT_JA[dm.element] ?? ""}が得意分野になりやすいかもしれません。`
    );
  }
  if (daeyunClause) {
    hooks.push(
      `${daeyunClause}。この流れを意識すると、次の一歩が決めやすいでしょう。`
    );
  }

  // ── 6개 개인화 문단 ──
  const coreNature = `${namePart}（${ageGroup}）の中心にあるのは、${dm.han}（${dmE?.kanji}）の「${dmE?.desc}」です。` +
    (gyeok ? `月支の本気から見た型は「${gyeokJa}」と読めます。` : "") +
    `強弱判定は「${strength ? (["극강", "강"].includes(strength.grade) ? "身強（自分の力が強い型）" : ["약", "극약"].includes(strength.grade) ? "身弱（周囲の支えを活かす型）" : "中和（バランス型）") : (yongSin.yongSinPresence.status === "강함" ? "身強（自分の力が強い型）" : "身弱（周囲の支えを活かす型）")}」。どちらが良い悪いではなく、力の使い方の癖を示すものと考えるとよいでしょう。`;

  const hiddenStrengthParts: string[] = [];
  const luckyStars = saju.sinsal.filter((s) => s.type === "길신");
  if (gyeok) hiddenStrengthParts.push(GYEOKGUK_HIDDEN_JA[gyeok.name] ?? "この命式独自の型そのものが、強みの土台です。");
  if (luckyStars.length > 0) {
    hiddenStrengthParts.push(
      `さらに${luckyStars.slice(0, 2).map((s) => `${s.han.replace(/\s/g, "")}（${s.type === "길신" ? "吉星" : "凶星"}）`).join("・")}を持つことも、あなたの可能性を広げています。`
    );
  }
  if (hiddenStrengthParts.length === 0) hiddenStrengthParts.push(`五行の偏りそのものが個性です。「${strongestEl}」の力を活かす分野で、人とは違う強みになりやすいかもしれません。`);
  const hiddenStrength = hiddenStrengthParts.filter(Boolean).join("");

  const hardStars = saju.sinsal.filter((s) => s.type === "흉살");
  const recurringWorry =
    (gyeok ? `ただし${gyeokJa}の面では、${GYEOKGUK_GUIDE[gyeok.name]?.caution ?? ""}` : "") +
    (hardStars.length > 0
      ? `また${hardStars.slice(0, 2).map((s) => `${s.han.replace(/\s/g, "")}`).join("・")}の影響で、勢いや魅力が強く出るぶん、誤解やすれ違いが起きやすい場面があるかもしれません。`
      : "") +
    `五行で「${weakestEl}」が弱めなので、疲れや迷いがその分野（${weakestEl === "水" ? "落ち着き・柔軟さ" : weakestEl === "金" ? "決断・整理" : weakestEl === "土" ? "安定・継続" : weakestEl === "火" ? "表現・行動力" : "成長・挑戦"}）に現れやすいかもしれません。心当たりはありませんか。`;

  const careerWealth =
    (gyeok ? `向いている分野の目安は「${CAREER_LINE_JA[gyeok.career] ?? gyeok.career.replace(/[가-힣]/g, "").replace(/[\s,]+/g, "・")}」と読めます。` : "") +
    (yongSin.guide.careers.length > 0
      ? `用神の流れでは「${yongSin.guide.careers.slice(0, 3).map((c) => YONG_CAREER_JA[c] ?? c.replace(/[가-힣]/g, "")).filter(Boolean).join("・")}」も相性が良いと読めます。`
      : "") +
    `大事なのは職種そのものより、「${ELEMENT_TRAIT_JA[dm.element] ?? ""}を発揮できる環境か」です。` +
    `※これは${ELEMENT_TRAIT_JA[dm.element] ?? "あなたの強み"}を活かせる環境の例です。職種を断定するものではありません。` +
    (curTg
      ? `お金の流れは、いまの大運「${curTg.short}」の時期がひとつの目安です。大きなお金の動きは、記録と一晩の冷却期間をセットにすると安定しやすいでしょう。`
      : `お金の運は、計画的な積み立て型の行動が功を奏しやすい流れです。`);

  const relationshipNote =
    (gyeok
      ? GYEOKGUK_RELATIONSHIP_JA[gyeok.name] ?? `人との関わりでも、${dmE?.desc}の性質が自然と表れやすい傾向があります。`
      : `人間関係でも、${dmE?.desc}の性質が自然と表れやすい傾向があります。`) +
    `関わり方のポイントは、「${yongJa}」のエネルギーを持つ人・場所とつながること。心が整いやすい相手と過ごすと、あなたらしさが活きやすいです。` +
    (hardStars.length > 0
      ? `${hardStars[0].han.replace(/\s/g, "")}の影響で、勢いが強く出る場面があるかもしれません。そのときはひと呼吸おいて、まず相手の話を聞くと関係が整いやすいです。`
      : "正論・善意でも、まず相手の事情を聞くと、関係がぐっと安定しやすいです。");

  const actionNow = cur && curTg
    ? `いまの大運「${curTg.short}」で最初に取り入れたいこと：${DAEYUN_ACTION_NOW_BY_CATEGORY[TG_CATEGORY(cur.tenGod.name)] ?? "計画を小さく分けて、完了を重ねること。"}`
    : `まずは用神「${yongJa}」を日常に一つ取り入れること（色・方角・趣味のどれか一つ）。それだけで流れが整いやすいといわれています。`;

  // ── 격국 4단 ──
  const gyeokGukGuide = gyeok
    ? {
        nameJa: gyeokJa,
        tendency: GYEOKGUK_APPEAR_JA[gyeok.name] ?? "この型の性質が日常の選び方に表れやすい傾向があります。",
        strength: GYEOKGUK_HIDDEN_JA[gyeok.name] ?? "この命式独自の型そのものが強みの土台です。",
        caution: GYEOKGUK_GUIDE[gyeok.name]?.caution ?? "",
        action: GYEOKGUK_GUIDE[gyeok.name]?.action ?? "",
      }
    : null;

  // ── 신살 가이드 (강점·주의·행동) — 같은 별이 여러 지지에서 중복 검출되면 1회만 표시 ──
  const seenStars = new Set<string>();
  const sinsalGuides = saju.sinsal.map((s) => {
    const g = SINSAL_GUIDE_JA[s.name];
    const typeJa: "吉星" | "凶星" = s.type === "길신" ? "吉星" : "凶星";
    return {
      nameJa: s.han.replace(/\s/g, ""),
      typeJa,
      strength: g?.strength ?? "",
      caution: isMinor && g?.cautionMinor ? g.cautionMinor : (g?.caution ?? ""),
      action: g?.action ?? "",
    };
  }).filter((g) => {
    const key = g.nameJa.replace(/[（].*/, "");
    if (seenStars.has(key)) return false;
    seenStars.add(key);
    return Boolean(g.strength);
  });

  // ── 용어 4단 해설 ──
  const termGuides: PersonalSummary["termGuides"] = [
    {
      title: `日干 ${dm.han}（${dmE?.kanji}）`,
      meaning: `生まれた日の天干で、あなた自身の本質を表す最も大切な文字です。`,
      appear: `${ELEMENT_TRAIT_JA[dm.element] ?? ""}が、性格・判断・好きなものの選び方に自然と表れやすい傾向があります。`,
      use: `得意が発揮できる場面を自分で選ぶこと。${dmE?.desc}を活かす仕事・趣味に近づくほど力みなく動けます。`,
      caution: `日干だけで性格は決まりません。月支（環境）や大運（時期）の影響も受けるため、あくまで「傾向の入り口」として読んでみてください。`,
    },
  ];
  if (gyeok) {
    termGuides.push({
      title: `格局 ${gyeokJa}`,
      meaning: `月支に隠れた本気の干と日干の関係から決まる「人生の型」です。`,
      appear: `あなたの場合、この型は${GYEOKGUK_GUIDE[gyeok.name]?.tendency.split("。")[0] ?? "独自の行動パターン"}として日常に表れやすいと読めます。`,
      use: GYEOKGUK_TERM_GUIDE_JA[gyeok.name] ?? gyeokGukGuide?.action ?? "",
      caution: `格局だけで性格や運命を断定することはできません。大運や用神と併せて読むと、より立体的にあなたを理解できます。`,
    });
  }
  if (currentDaeyun) {
    termGuides.push({
      title: `大運（だいうん）${currentDaeyun.ageRange} ${currentDaeyun.pillarHan}`,
      meaning: `10年ごとに移り変わる人生の背景テーマです。`,
      appear: `${currentDaeyun.tenGodJa}の時期は、${currentDaeyun.meaning.split("。")[0]}という流れが背景にあると読めます。無理なく流れに乗ると、物事が進みやすいかもしれません。`,
      use: TERM_DAEYUN_USE_JA[TG_CATEGORY(cur?.tenGod.name ?? "")] ?? "この時期にできた経験は、次の10年につながります。今できていることを一つ、大切にしてみてください。",
      caution: `大運は絶対的な予定表ではありません。「〜しやすい時期」という傾向の目安として、行動のタイミングを考えるヒントにしてください。`,
    });
  }
  termGuides.push({
    title: `五行（ごぎょう）のバランス`,
    meaning: `木・火・土・金・水の5つのエネルギーの配分です。`,
    appear: `あなたは「${strongestEl}」が強く「${weakestEl}」が弱い型です。強い分野は得意として、弱い分野は「意識すれば伸びしろ」として表れやすい傾向があります。`,
    use: `軸は用神「${yongJa}」。まずは色や趣味など、生活の好きな場面一つに「${yongJa}」を取り入れるところから始めてみてください。`,
    caution: `分布（個数）と強弱（月令・通根を反映したスコア）は別物です。「不足しているから補えば良い」とは限らず、用神・喜神を軸に判断することが大切です。`,
  });
  termGuides.push({
    title: `用神（ようしん）「${yongJa}」`,
    meaning: `命式のバランスを最も整えてくれるエネルギーです。`,
    appear: `あなたの場合は「${yongJa}」を軸にすると、迷いが減りやすい傾向があります。`,
    use: YONG_TERM_USE_JA(yongJa, heeJa),
    caution: `用神の選定にはいくつかの方法があります。この判定は計算エンジンによる一つの目安であり、あなたの可能性を狭めるものではありません。`,
  });

  // ── 개인화 서술형 후킹 (3문장 이야기 흐름: 본질 → 주의 패턴 → 대운 조언) ──
  const dmTrait = ELEMENT_TRAIT_JA[dm.element] ?? "あなたの本質";
  const cautionLine = gyeok ? (GYEOKGUK_GUIDE[gyeok.name]?.caution ?? "") : "";
  const daeyunLine = cur && curTg
    ? `${cur.startAge}〜${cur.endAge}歳の今は、${DAEYUN_HOOK_BY_CATEGORY[TG_CATEGORY(cur.tenGod.name)] ?? "計画的な行動を続けると、次の成果につながりやすい時期です。"}`
    : `まずは用神「${yongJa}」を日常に一つ取り入れることが、流れを整える第一歩になりやすいです。`;
  const personalHook =
    `${namePart}は、${dmTrait}を日頃から発揮しやすい人です。` +
    (cautionLine ? `ただし、${cautionLine}` : `その分、力の使い方に癖が出やすい面もあるかもしれません。`) +
    daeyunLine;

  // ── 상단 요약 4포인트 — 【計算根拠】【あなたへの現れ方】【活かし方】 ──
  const strengthLabel = strength
    ? (["극강", "강"].includes(strength.grade) ? "身強（自分の力が強い型）" : ["약", "극약"].includes(strength.grade) ? "身弱（周囲の支えを活かす型）" : "中和（バランス型）")
    : (yongSin.yongSinPresence.status === "강함" ? "身強（自分の力が強い型）" : "身弱（周囲の支えを活かす型）");
  const topPoints: PersonalSummary["topPoints"] = [
    {
      label: `日干の本質 — ${dm.han}（${dmE?.kanji}）`,
      basis: `生まれた日の天干が${dm.han}。命式の中心に「${dmE?.desc}」のエネルギーを持つ型と読めます。`,
      appear: `${dmTrait}が、性格の軸・物の選び方・仕事のスタイルに自然と表れやすい傾向があります。`,
      use: `${dmE?.desc}を活かせる場面を自分から選ぶこと。力が自然と出る環境に身を置くと、成果につながりやすいでしょう。`,
    },
    ...(gyeok && gyeokJa
      ? [{
          label: `格局の型 — ${gyeokJa}`,
          basis: `月支「${saju.monthPillar.branch.han}」の中心にある本気が、日干${dm.han}から見て格局を形成しています。「${gyeokJa}」と判定しました。`,
          appear: GYEOKGUK_APPEAR_JA[gyeok.name] ?? "この型の性質が、日常の選び方に自然と表れやすい傾向があります。",
          use: GYEOKGUK_TERM_USE_JA[gyeok.name] ?? GYEOKGUK_GUIDE[gyeok.name]?.action ?? "",
        }]
      : []),
    ...(currentDaeyun
      ? [    {
      label: `いまの大運 — ${currentDaeyun.ageRange}・${currentDaeyun.pillarHan}（${currentDaeyun.tenGodJa}）`,
      basis: `生年月日と節気から計算した起運により、現在は${currentDaeyun.ageRange}の「${currentDaeyun.pillarHan}」（十神：${currentDaeyun.tenGodJa}）の時期に当たります。`,
          appear: `${currentDaeyun.meaning.split("。")[0]}という流れが背景にあり、物事が進みやすい面と、戸惑いやすい面の両方が表れやすい時期です。`,
          use: DAEYUN_ACTION_BY_CATEGORY[TG_CATEGORY(cur?.tenGod.name ?? "")] ?? currentDaeyun.advice,
        }]
      : []),
    {
      label: `強弱の型 — ${strengthLabel}`,
      basis: `五行の強弱スコアと用神の判定から「${strengthLabel}」と読めます。どちらが良い悪いではなく、力の使い方の癖を示す型です。`,
      appear: strengthLabel.includes("身強")
        ? `自分の力で押し進める場面では強さを発揮しやすい一方、周囲との調整を後回しにしやすい面もあるかもしれません。`
        : `周囲の支え・環境を取り入れると力を出しやすい型です。一人で抱え込むと消耗しやすい面もあるかもしれません。`,
      use: strengthLabel.includes("身強")
        ? `仲間と役割を分ける・進捗を言葉にするなど、「力の出口」を決めておくと安定しやすいでしょう。`
        : `信頼できる人・学び・環境を取り入れることを「計画の一部」にすると、次の成果につながりやすいでしょう。`,
    },
  ];

  return {
    hooks,
    personalHook,
    topPoints,
    coreNature,
    hiddenStrength,
    recurringWorry,
    careerWealth,
    relationshipNote,
    actionNow,
    gyeokGukGuide,
    currentDaeyun,
    element: { distribution, strengths, note: elementNote },
    sinsalGuides,
    termGuides,
    reader: { name: userName && !containsHangul(userName) ? userName : "", ageGroup, isMinor, daeyunClause },
  };
}

/**
 * PDF 앞부분에 넣는 계산엔진 기반 해석문.
 * GPT가 없어도 고객의 명식에서 실제로 계산된 값(일간·격국·강약·용신·합충·대운)을
 * 자연스러운 일본어 문단으로 바꾼다. 용어의 사전식 나열이 아니라
 * 「계산 근거 → 생활에서의 모습 → 활용법」 순서로 작성해 무료 결과와 유료 PDF의
 * 원국 페이지 사이 빈 공간을 채우고, 본문 전체의 해석 방향을 잡는 역할을 한다.
 */
export function buildPdfEngineNarrative(opts: {
  saju: SajuResult;
  yongSin: YongSinResult;
  strength: DayMasterStrength | null;
  userName: string;
  gender: "남" | "여";
}): string {
  const s = buildPersonalSummary(opts);
  const name = opts.userName && !containsHangul(opts.userName) && opts.userName !== "お客様" ? `${opts.userName}さん` : "あなた";
  const positionJa: Record<string, string> = {
    년간: "年干", 월간: "月干", 일간: "日干", 시간: "時干",
    년지: "年支", 월지: "月支", 일지: "日支", 시지: "時支",
  };
  const relationLines = [
    ...opts.saju.stemRelations.map((r) => `${r.description.replace(/[가-힣]+(?=\()/g, "")}（${r.positions.map((p) => positionJa[p] ?? p).join("・")}）`),
    ...opts.saju.branchRelations.map((r) => `${r.description.replace(/[가-힣]+(?=\()/g, "")}（${r.positions.map((p) => positionJa[p] ?? p).join("・")}）`),
  ].slice(0, 6);
  const pillarNames = [
    `年柱 ${opts.saju.yearPillar.stem.han}${opts.saju.yearPillar.branch.han}`,
    `月柱 ${opts.saju.monthPillar.stem.han}${opts.saju.monthPillar.branch.han}`,
    `日柱 ${opts.saju.dayPillar.stem.han}${opts.saju.dayPillar.branch.han}`,
    ...(opts.saju.hourPillar ? [`時柱 ${opts.saju.hourPillar.stem.han}${opts.saju.hourPillar.branch.han}`] : []),
  ];
  const relationParagraph = relationLines.length
    ? `四柱の関係では、${relationLines.join("、")}という配置が計算されています。これは吉凶を一言で決めるものではなく、環境・自分・将来の間で力が動く場所を示します。たとえば意見がぶつかる場面では、結論を急ぐより「誰の期待に応えようとしているのか」を一度分けて考えると、命式の強い動きを使いやすくなります。`
    : "四柱の間に目立つ合冲関係が少ないため、外からの急な刺激よりも、日々の選択を積み重ねることで個性が形になりやすい構成です。";
  const elementParagraph = `${s.element.note} 分布は${s.element.distribution.map((e) => `${e.kanji}${e.count}個`).join("・")}、強弱は${s.element.strengths.slice(0, 3).map((e) => `${e.kanji}${e.score}点（${e.status}）`).join("・")}として別々に確認します。数が多いことと、季節や通根を含めて強いことは同じではありません。${name}の場合は、用神を単なるラッキーカラーではなく、予定の組み方・人との距離・仕事の進め方を整える判断軸として使うのが実用的です。`;
  const pillarsParagraph = `${pillarNames.join("、")}を一枚の表として見ると、日干だけでなく、年柱（外から受ける印象）、月柱（社会での役割）、日柱（自分と身近な関係）、時柱（将来の伸び方）が連動しています。${s.coreNature} ${s.hiddenStrength}`;
  const actionParagraph = `この分析を生活に落とすなら、${s.actionNow} ${s.relationshipNote}`;
  const daeyunParagraph = s.currentDaeyun
    ? `現在の大運は${s.currentDaeyun.ageRange}の${s.currentDaeyun.pillarHan}（${s.currentDaeyun.tenGodJa}）です。${s.currentDaeyun.meaning} ${s.currentDaeyun.advice}`
    : "現在の大運は生年月日・起運の確定値と合わせて本文の大運表で確認してください。";
  return [
    "【計算エンジンによる原局の読み方】",
    `この章では${name}の原局を、用語の説明だけでなく「どのデータが、日常のどの場面に表れやすいか」という順番で読みます。`,
    "",
    "【四柱の全体像】",
    pillarsParagraph,
    "",
    "【強弱・格局・用神のつながり】",
    s.personalHook,
    s.gyeokGukGuide ? `${s.gyeokGukGuide.nameJa}は、${s.gyeokGukGuide.tendency} ${s.gyeokGukGuide.strength} 注意点は${s.gyeokGukGuide.caution} 活かし方は${s.gyeokGukGuide.action}` : "格局が明確に成立しない場合でも、五行の強弱と用神を軸に読むことで、生活に活かせる方向性を整理できます。",
    elementParagraph,
    "",
    "【合・冲・害・破と実生活】",
    relationParagraph,
    "",
    "【今の時期に使う方法】",
    daeyunParagraph,
    actionParagraph,
    "",
    "この計算結果は未来を固定する断定ではありません。原局の特徴を知り、選択の質を上げるための地図として、続く各章の具体例と一緒にお使いください。",
  ].join("\n");
}
