// Text extraction with the same pdf.js the viewer uses, so anchors that match
// here also match in the browser.

import fs from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

export interface PageText {
  page: number;
  items: { str: string; hasEOL: boolean }[];
}

export async function extractPages(pdfPath: string): Promise<PageText[]> {
  const data = new Uint8Array(await fs.readFile(pdfPath));
  const doc = await getDocument({ data, verbosity: 0 }).promise;
  const pages: PageText[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const items = content.items.flatMap((it) => ("str" in it ? [{ str: it.str, hasEOL: it.hasEOL }] : []));
    pages.push({ page: n, items });
  }
  await doc.loadingTask.destroy();
  return pages;
}

export function pageToText(p: PageText): string {
  let out = "";
  for (const it of p.items) {
    out += it.str;
    out += it.hasEOL ? "\n" : it.str && !it.str.endsWith(" ") ? " " : "";
  }
  return out
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
