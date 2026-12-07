// Finds an anchor quote in a page's extracted text, forgivingly: case, spacing,
// punctuation, ligatures and accents are ignored, so "Gradient descent:" on the
// slide matches the anchor "gradient descent". Used by the viewer (to draw
// highlights) and by `npm run validate` (to check Claude's anchors).

export interface AnchorTextItem {
  str: string;
}

interface CharRef {
  item: number;
  char: number; // code-point index inside item.str
}

export interface TextIndex {
  key: string;
  refs: CharRef[];
}

/** The part of one text item covered by a match, in code points: [start, end). */
export interface AnchorSpan {
  item: number;
  start: number;
  end: number;
}

const KEEP = /[\p{L}\p{N}]/u;

function fold(ch: string): string {
  return ch.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

export function normalizeAnchor(text: string): string {
  let key = "";
  for (const ch of text) for (const c of fold(ch)) if (KEEP.test(c)) key += c;
  return key;
}

export function buildTextIndex(items: AnchorTextItem[]): TextIndex {
  let key = "";
  const refs: CharRef[] = [];
  items.forEach((it, item) => {
    let char = 0;
    for (const ch of it.str) {
      for (const c of fold(ch)) {
        if (KEEP.test(c)) {
          key += c;
          refs.push({ item, char });
        }
      }
      char++;
    }
  });
  return { key, refs };
}

export function findAnchor(index: TextIndex, anchor: string): AnchorSpan[] | null {
  const k = normalizeAnchor(anchor);
  if (k.length < 2) return null;
  const at = index.key.indexOf(k);
  if (at < 0) return null;
  const spans = new Map<number, AnchorSpan>();
  for (let p = at; p < at + k.length; p++) {
    const { item, char } = index.refs[p];
    const s = spans.get(item);
    if (!s) spans.set(item, { item, start: char, end: char + 1 });
    else {
      s.start = Math.min(s.start, char);
      s.end = Math.max(s.end, char + 1);
    }
  }
  return [...spans.values()];
}
