// npm run answer -- <thread id> <answer.md>
// Saves a Markdown answer to a pending question. The open app shows it right away.

import fs from "node:fs/promises";
import { allDecks, appendMessage, readQuestions } from "../server/library";

const [threadId, file] = process.argv.slice(2);
if (!threadId || !file) {
  console.error("usage: npm run answer -- <thread id> <answer.md>");
  process.exit(1);
}

const text = (await fs.readFile(file, "utf8")).trim();
if (!text) {
  console.error(`${file} is empty`);
  process.exit(1);
}

for (const deck of await allDecks()) {
  const { threads } = await readQuestions(deck.questionsPath);
  if (threads.some((t) => t.id === threadId)) {
    await appendMessage(deck, threadId, { role: "assistant", text, by: "claude-code" });
    console.log(`Answered thread ${threadId} in ${deck.id}`);
    process.exit(0);
  }
}
console.error(`No thread ${threadId} in the library`);
process.exit(1);
