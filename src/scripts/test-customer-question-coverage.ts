import { getPlan, PLANS } from "../lib/prompts";

let pass = 0;
let fail = 0;
for (const id of Object.keys(PLANS) as (keyof typeof PLANS)[]) {
  const plan = getPlan(id);
  const missing = plan.customerQuestions.filter((question) => {
    return !plan.context.includes(question) && !plan.chapters.some((chapter) => chapter.instruction.includes(question));
  });
  if (missing.length) {
    fail++;
    console.log(`✗ ${id}: ${missing.join(" / ")}`);
  } else {
    pass++;
    console.log(`✓ ${id}: ${plan.customerQuestions.length} customer questions covered by prompt contract`);
  }
}
if (fail) process.exit(1);
console.log(`customer question coverage: ${pass} pass / ${fail} fail; GPT calls: 0`);
