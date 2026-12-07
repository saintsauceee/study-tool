// Parser for <deck>.notes.md, the annotation format Claude writes (see CLAUDE.md).
//
//   # Overview            free Markdown about the whole deck
//   # Page 3 — Title      one section per slide
//   importance: 3         optional, 1–3
//   Summary paragraph(s).
//   ## exam: Title        a note; kind before the colon
//   anchor: "exact slide text"     optional, repeatable
//   region: 0.1, 0.4, 0.5, 0.3     optional, repeatable (x, y, w, h)
//   Body Markdown...
//   ## quiz
//   Q: question
//   A: answer

import { NOTE_KINDS, type DeckNotes, type Note, type NoteKind, type PageNotes, type Region } from "./types";

const KIND_ALIASES: Record<string, NoteKind> = {
  explain: "explain",
  explanation: "explain",
  intuition: "explain",
  why: "explain",
  definition: "definition",
  def: "definition",
  term: "definition",
  example: "example",
  "worked example": "example",
  eg: "example",
  exam: "exam",
  "exam tip": "exam",
  "likely exam": "exam",
  pitfall: "pitfall",
  mistake: "pitfall",
  trap: "pitfall",
  warning: "pitfall",
  math: "math",
  derivation: "math",
  formula: "math",
  proof: "math",
  connection: "connection",
  connect: "connection",
  link: "connection",
  "see also": "connection",
  aside: "aside",
  context: "aside",
  "fun fact": "aside",
  note: "aside",
};

const PAGE_RE = /^#\s+(?:page|slide)\s+(\d+)\s*(?:[—–:|-]\s*(.*?))?\s*$/i;
const OVERVIEW_RE = /^#\s+overview\s*$/i;
const H1_RE = /^#\s+/;
const H2_RE = /^##\s+(.+?)\s*#*\s*$/;
const FENCE_RE = /^\s*(```|~~~)/;
const QUIZ_RE = /^(quiz|self[- ]test|practice|test yourself)$/i;

export interface ParseResult {
  notes: DeckNotes;
  warnings: string[];
}

export function parseNotes(src: string): ParseResult {
  const warnings: string[] = [];
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((l, k) => k > 0 && l.trim() === "---");
    if (end > 0) i = end + 1;
  }

  const overview: string[] = [];
  const pages: Record<number, PageNotes> = {};

  type Mode = "none" | "overview" | "preamble" | "note" | "quiz";
  let mode: Mode = "none";
  let page: PageNotes | null = null;
  let preamble: string[] = [];
  let note: { kind: NoteKind; title: string; anchors: string[]; regions: Region[]; body: string[] } | null = null;
  let quizField: "q" | "a" | null = null;
  let inFence = false;

  const flushNote = () => {
    if (!page || !note) return;
    const body = note.body.join("\n").trim();
    if (!body && !note.anchors.length) warnings.push(`Page ${page.page}: note "${note.title}" is empty`);
    const index = page.notes.length + 1;
    const n: Note = {
      id: `p${page.page}-n${index}`,
      index,
      kind: note.kind,
      title: note.title,
      body,
      anchors: note.anchors,
      regions: note.regions,
    };
    page.notes.push(n);
    note = null;
  };

  const flushPreamble = () => {
    if (!page) return;
    const rest: string[] = [];
    for (const line of preamble) {
      const m = /^(importance|title)\s*:\s*(.+)$/i.exec(line.trim());
      if (m && !rest.some((l) => l.trim())) {
        if (m[1].toLowerCase() === "title") page.title = m[2].trim();
        else {
          const v = Number.parseInt(m[2], 10);
          if (v >= 1 && v <= 3) page.importance = v as 1 | 2 | 3;
          else warnings.push(`Page ${page.page}: importance must be 1, 2 or 3 (got "${m[2]}")`);
        }
      } else rest.push(line);
    }
    page.summary = [page.summary, rest.join("\n").trim()].filter(Boolean).join("\n\n");
    preamble = [];
  };

  const closeSection = () => {
    if (mode === "preamble") flushPreamble();
    if (mode === "note") flushNote();
    quizField = null;
  };

  for (; i < lines.length; i++) {
    const line = lines[i];
    if (FENCE_RE.test(line)) inFence = !inFence;
    const heading = !inFence && !FENCE_RE.test(line);

    if (heading && H1_RE.test(line) && !line.startsWith("##")) {
      const pm = PAGE_RE.exec(line);
      if (pm) {
        closeSection();
        const num = Number.parseInt(pm[1], 10);
        page = pages[num] ??= { page: num, summary: "", notes: [], quiz: [] };
        if (pm[2]) page.title = pm[2];
        mode = "preamble";
        continue;
      }
      if (OVERVIEW_RE.test(line)) {
        closeSection();
        page = null;
        mode = "overview";
        continue;
      }
      if (mode !== "overview") warnings.push(`Line ${i + 1}: unrecognised heading "${line.trim()}" (expected "# Page N — Title" or "# Overview")`);
    }

    if (heading && page && mode !== "overview") {
      const h2 = H2_RE.exec(line);
      if (h2 && !line.startsWith("###")) {
        closeSection();
        const text = h2[1];
        if (QUIZ_RE.test(text)) {
          mode = "quiz";
          continue;
        }
        const colon = text.indexOf(":");
        const prefix = colon > 0 ? text.slice(0, colon).trim().toLowerCase() : "";
        const kind = KIND_ALIASES[prefix];
        if (kind) {
          note = { kind, title: text.slice(colon + 1).trim(), anchors: [], regions: [], body: [] };
        } else {
          if (colon > 0 && prefix.split(/\s+/).length <= 2) {
            warnings.push(`Page ${page.page}: unknown note kind "${prefix}" — use one of ${NOTE_KINDS.join(", ")}`);
          }
          note = { kind: "explain", title: text, anchors: [], regions: [], body: [] };
        }
        mode = "note";
        continue;
      }
    }

    switch (mode) {
      case "none":
        if (line.trim()) overview.push(line);
        break;
      case "overview":
        overview.push(line);
        break;
      case "preamble":
        preamble.push(line);
        break;
      case "note": {
        const n = note!;
        const started = n.body.some((l) => l.trim());
        const am = /^anchor\s*:\s*(.+)$/i.exec(line.trim());
        const rm = /^region\s*:\s*(.+)$/i.exec(line.trim());
        if (!started && !inFence && am) {
          n.anchors.push(stripQuotes(am[1]));
        } else if (!started && !inFence && rm) {
          const parts = rm[1].split(/[\s,]+/).filter(Boolean).map(Number);
          if (parts.length === 4 && parts.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) {
            n.regions.push({ x: parts[0], y: parts[1], w: parts[2], h: parts[3] });
          } else warnings.push(`Page ${page!.page}: bad region "${rm[1]}" (want four numbers between 0 and 1: x, y, w, h)`);
        } else {
          n.body.push(line);
        }
        break;
      }
      case "quiz": {
        const qm = /^\s*Q\s*[:.]\s*(.*)$/.exec(line);
        const am = /^\s*A\s*[:.]\s*(.*)$/.exec(line);
        if (qm && !inFence) {
          page!.quiz.push({ q: qm[1], a: "" });
          quizField = "q";
        } else if (am && !inFence && page!.quiz.length) {
          page!.quiz.at(-1)!.a = am[1];
          quizField = "a";
        } else if (quizField && page!.quiz.length) {
          const item = page!.quiz.at(-1)!;
          item[quizField] += "\n" + line;
        } else if (line.trim()) {
          warnings.push(`Page ${page!.page}: quiz text outside a Q:/A: pair: "${line.trim().slice(0, 60)}"`);
        }
        break;
      }
    }
  }
  closeSection();

  for (const p of Object.values(pages)) {
    for (const item of p.quiz) {
      item.q = item.q.trim();
      item.a = item.a.trim();
      if (!item.a) warnings.push(`Page ${p.page}: quiz question has no answer: "${item.q.slice(0, 60)}"`);
    }
  }

  return { notes: { overview: overview.join("\n").trim(), pages }, warnings };
}

function stripQuotes(s: string): string {
  const t = s.trim();
  const m = /^(["“'`])(.*)(["”'`])$/.exec(t);
  return m ? m[2] : t;
}
