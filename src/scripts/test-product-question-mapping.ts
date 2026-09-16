import { PRODUCTS } from "../lib/catalog";
import { CUSTOMER_QUESTIONS_BY_PRODUCT, customerQuestionPromptForProduct } from "../lib/prompts";

let pass = 0;
let fail = 0;
const signatures = new Set<string>();
for (const product of PRODUCTS) {
  const questions = CUSTOMER_QUESTIONS_BY_PRODUCT[product.id] ?? [];
  const prompt = customerQuestionPromptForProduct(product.id);
  const unique = new Set(questions);
  const ok = questions.length >= 5 && unique.size === questions.length && questions.every((q) => prompt.includes(q));
  const signature = questions.join("|");
  const distinct = !signatures.has(signature);
  signatures.add(signature);
  if (ok && distinct) {
    pass++;
    console.log(`✓ ${product.id} (${product.name}): ${questions.length} product-specific questions`);
  } else {
    fail++;
    console.log(`✗ ${product.id}: questions=${questions.length}, unique=${unique.size}, prompt=${ok}, distinct=${distinct}`);
  }
}
if (pass !== PRODUCTS.length || fail) process.exit(1);
console.log(`product question mapping: ${pass} pass / ${fail} fail; GPT calls: 0`);
