// npm run extract -- library/COURSE/deck.pdf
// Writes the slide text, page by page, to .cache/<deck id>.txt for Claude to read
// while annotating, and reports pages with little text (figures, scans) that need
// to be looked at visually.

import fs from "node:fs/promises";
import path from "node:path";
import { deckFromPath } from "../server/library";
import { extractPages, pageToText } from "./pdf-text";

const arg = process.argv[2];
if (!arg) {
  console.error("usage: npm run extract -- library/<course>/<deck>.pdf");
  process.exit(1);
}

const deck = deckFromPath(arg);
const pages = await extractPages(deck.pdf);
const out = path.resolve(".cache", ...deck.id.split("/")) + ".txt";
await fs.mkdir(path.dirname(out), { recursive: true });

const sparse: number[] = [];
const text = pages
  .map((p) => {
    const t = pageToText(p);
    if (t.length < 40) sparse.push(p.page);
    return `=== Page ${p.page} ===\n${t || "(no text layer)"}\n`;
  })
  .join("\n");
await fs.writeFile(out, text);

console.log(`Deck:   ${deck.id}`);
console.log(`Pages:  ${pages.length}`);
console.log(`Text:   ${path.relative(process.cwd(), out)} (${text.length} chars)`);
console.log(`Notes:  ${path.relative(process.cwd(), deck.notesPath)}`);
if (sparse.length) console.log(`Little or no text on pages: ${sparse.join(", ")} — read these visually; use region: instead of anchor:`);
