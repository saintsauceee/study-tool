// npm run validate -- library/COURSE/deck.pdf
// Checks <deck>.notes.md: format problems, page numbers, and whether every
// anchor can be found on its slide. Exits non-zero if anything needs fixing.

import fs from "node:fs/promises";
import { buildTextIndex, findAnchor } from "../shared/anchor";
import { parseNotes } from "../shared/notes";
import { deckFromPath } from "../server/library";
import { extractPages, pageToText } from "./pdf-text";

const arg = process.argv[2];
if (!arg) {
  console.error("usage: npm run validate -- library/<course>/<deck>.pdf");
  process.exit(1);
}

const deck = deckFromPath(arg);
const src = await fs.readFile(deck.notesPath, "utf8").catch(() => null);
if (src === null) {
  console.error(`No notes yet: ${deck.notesPath}`);
  process.exit(1);
}

const { notes, warnings } = parseNotes(src);
const pages = await extractPages(deck.pdf);
const problems = [...warnings];
let anchors = 0;
let found = 0;
let noteCount = 0;
let quizCount = 0;

for (const p of Object.values(notes.pages)) {
  noteCount += p.notes.length;
  quizCount += p.quiz.length;
  const text = pages[p.page - 1];
  if (!text) {
    problems.push(`Page ${p.page}: the deck only has ${pages.length} pages`);
    continue;
  }
  if (!p.summary) problems.push(`Page ${p.page}: no summary`);
  const index = buildTextIndex(text.items);
  for (const n of p.notes) {
    for (const a of n.anchors) {
      anchors++;
      if (findAnchor(index, a)) found++;
      else problems.push(`Page ${p.page}, note ${n.index} "${n.title}": anchor not found on slide: "${a}"`);
    }
  }
}

const missing = pages.map((p) => p.page).filter((n) => !notes.pages[n]);
console.log(`${deck.id}: ${Object.keys(notes.pages).length}/${pages.length} pages annotated, ${noteCount} notes, ${quizCount} quiz questions, ${found}/${anchors} anchors found`);
if (!notes.overview) problems.push("No # Overview section");
if (missing.length) console.log(`Pages without notes: ${missing.join(", ")}`);

if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const p of problems) console.log(`  - ${p}`);
  const badPages = new Set(problems.map((p) => /^Page (\d+), note/.exec(p)?.[1]).filter(Boolean).map(Number));
  for (const n of badPages) {
    console.log(`\n  Text of page ${n}, to copy anchors from:\n${pageToText(pages[n - 1]).replace(/^/gm, "    | ")}`);
  }
  process.exit(1);
}
console.log("OK");
