// Everything that touches the library/ folder on disk.

import fs from "node:fs/promises";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { parseNotes } from "../shared/notes";
import { isPending, type CourseSummary, type DeckData, type DeckSummary, type QuestionsFile, type Thread, type ThreadMessage } from "../shared/types";

export const LIBRARY_DIR = path.resolve(process.env.STUDY_LIBRARY ?? "library");
mkdirSync(LIBRARY_DIR, { recursive: true });

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface DeckRef {
  id: string;
  course: string;
  name: string;
  pdf: string;
  notesPath: string;
  questionsPath: string;
}

/** Deck ids are paths inside library/ without the .pdf extension, always with "/" separators. */
export function resolveDeck(id: string): DeckRef {
  if (!id || id.includes("\0")) throw new HttpError(400, "Missing deck id");
  const base = path.resolve(LIBRARY_DIR, ...id.split("/"));
  if (!base.startsWith(LIBRARY_DIR + path.sep)) throw new HttpError(400, "Deck id escapes the library");
  const pdf = [".pdf", ".PDF"].map((ext) => base + ext).find((p) => existsSync(p));
  if (!pdf) throw new HttpError(404, `No PDF for deck "${id}"`);
  const parts = id.split("/");
  return {
    id,
    course: parts.length > 1 ? parts[0] : "Unsorted",
    name: parts.at(-1)!,
    pdf,
    notesPath: base + ".notes.md",
    questionsPath: base + ".questions.json",
  };
}

/** Resolves a library-relative path from the CLI (a .pdf, .notes.md or .questions.json, or a bare id). */
export function deckFromPath(p: string): DeckRef {
  const abs = path.resolve(p);
  const rel = abs.startsWith(LIBRARY_DIR + path.sep) ? path.relative(LIBRARY_DIR, abs) : p;
  const id = rel
    .split(path.sep)
    .join("/")
    .replace(/\.(pdf|notes\.md|questions\.json)$/i, "");
  return resolveDeck(id);
}

async function findPdfs(dir: string, prefix = ""): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...(await findPdfs(path.join(dir, entry.name), rel)));
    else if (/\.pdf$/i.test(entry.name)) out.push(rel.replace(/\.pdf$/i, ""));
  }
  return out;
}

async function readText(p: string): Promise<string | null> {
  try {
    return await fs.readFile(p, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function readQuestions(p: string): Promise<QuestionsFile> {
  const raw = await readText(p);
  if (!raw) return { version: 1, threads: [] };
  const parsed = JSON.parse(raw) as QuestionsFile;
  return { version: 1, threads: parsed.threads ?? [] };
}

const locks = new Map<string, Promise<unknown>>();

/** Read-modify-write of a questions file, serialised per file and written atomically. */
export async function updateQuestions<T>(p: string, fn: (q: QuestionsFile) => T): Promise<T> {
  const run = async () => {
    const q = await readQuestions(p);
    const result = fn(q);
    const tmp = `${p}.tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmp, JSON.stringify(q, null, 2) + "\n");
    await fs.rename(tmp, p);
    return result;
  };
  const prev = locks.get(p) ?? Promise.resolve();
  const next = prev.then(run, run);
  locks.set(
    p,
    next.catch(() => {}),
  );
  return next;
}

export async function listLibrary(): Promise<CourseSummary[]> {
  const ids = (await findPdfs(LIBRARY_DIR)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const courses = new Map<string, DeckSummary[]>();
  for (const id of ids) {
    const deck = resolveDeck(id);
    const notesSrc = await readText(deck.notesPath);
    const questions = await readQuestions(deck.questionsPath).catch(() => ({ version: 1 as const, threads: [] }));
    const parsed = notesSrc !== null ? parseNotes(notesSrc).notes : null;
    const summary: DeckSummary = {
      id,
      course: deck.course,
      name: deck.name,
      title: parsed?.pages[1]?.title,
      hasNotes: parsed !== null,
      annotatedPages: parsed ? Object.keys(parsed.pages).length : 0,
      threads: questions.threads.length,
      pending: questions.threads.filter(isPending).length,
    };
    if (!courses.has(deck.course)) courses.set(deck.course, []);
    courses.get(deck.course)!.push(summary);
  }
  return [...courses].map(([name, decks]) => ({ name, decks }));
}

export async function loadDeck(id: string): Promise<DeckData> {
  const deck = resolveDeck(id);
  const notesSrc = await readText(deck.notesPath);
  const parsed = notesSrc !== null ? parseNotes(notesSrc) : null;
  let questions: QuestionsFile;
  const warnings = parsed?.warnings ?? [];
  try {
    questions = await readQuestions(deck.questionsPath);
  } catch (err) {
    questions = { version: 1, threads: [] };
    warnings.push(`Could not read ${path.basename(deck.questionsPath)}: ${(err as Error).message}`);
  }
  return { id, notes: parsed?.notes ?? null, warnings, questions };
}

const now = () => new Date().toISOString();

export async function createThread(deck: DeckRef, page: number, text: string, quote?: string): Promise<Thread> {
  const thread: Thread = {
    id: randomUUID().slice(0, 8),
    page,
    ...(quote ? { quote } : {}),
    createdAt: now(),
    messages: [{ role: "user", text, at: now() }],
  };
  await updateQuestions(deck.questionsPath, (q) => {
    q.threads.push(thread);
  });
  return thread;
}

export async function appendMessage(deck: DeckRef, threadId: string, msg: Omit<ThreadMessage, "at">): Promise<Thread> {
  return updateQuestions(deck.questionsPath, (q) => {
    const t = q.threads.find((x) => x.id === threadId);
    if (!t) throw new HttpError(404, `No thread ${threadId}`);
    t.messages.push({ ...msg, at: now() });
    return structuredClone(t);
  });
}

export async function getThread(deck: DeckRef, threadId: string): Promise<Thread> {
  const t = (await readQuestions(deck.questionsPath)).threads.find((x) => x.id === threadId);
  if (!t) throw new HttpError(404, `No thread ${threadId}`);
  return t;
}

export async function deleteThread(deck: DeckRef, threadId: string): Promise<void> {
  await updateQuestions(deck.questionsPath, (q) => {
    q.threads = q.threads.filter((x) => x.id !== threadId);
  });
}

/** Every deck in the library, for the CLI scripts. */
export async function allDecks(): Promise<DeckRef[]> {
  return (await findPdfs(LIBRARY_DIR)).map(resolveDeck);
}
