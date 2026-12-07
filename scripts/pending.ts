// npm run pending
// Lists questions asked in the app that have no answer yet, with their context,
// so Claude Code can answer them (then: npm run answer -- <thread id> <answer.md>).

import path from "node:path";
import { allDecks, readQuestions } from "../server/library";
import { isPending } from "../shared/types";

let total = 0;
for (const deck of await allDecks()) {
  const { threads } = await readQuestions(deck.questionsPath);
  for (const t of threads.filter(isPending)) {
    total++;
    console.log(`\n── thread ${t.id} · ${deck.id} · slide ${t.page}`);
    console.log(`   pdf: ${path.relative(process.cwd(), deck.pdf)}`);
    if (t.quote) console.log(`   selected text: "${t.quote}"`);
    for (const m of t.messages) {
      console.log(`   ${m.role === "user" ? "STUDENT" : "CLAUDE"}: ${m.text.replace(/\n/g, "\n            ")}`);
    }
  }
}
console.log(total ? `\n${total} pending question(s).` : "No pending questions.");
