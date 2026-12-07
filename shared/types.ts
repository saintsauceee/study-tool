// Data shared by the server, the browser app and the CLI scripts.

export const NOTE_KINDS = [
  "explain",
  "definition",
  "example",
  "exam",
  "pitfall",
  "math",
  "connection",
  "aside",
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

/** A box on the slide, as fractions (0–1) of the page width/height, origin top-left. */
export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Note {
  id: string; // "p3-n2"
  index: number; // 1-based number shown on the pin
  kind: NoteKind;
  title: string;
  body: string; // Markdown + KaTeX
  anchors: string[]; // exact slide text to highlight
  regions: Region[]; // boxes for figures/diagrams without text
}

export interface QuizItem {
  q: string;
  a: string;
}

export interface PageNotes {
  page: number;
  title?: string;
  importance?: 1 | 2 | 3;
  summary: string;
  notes: Note[];
  quiz: QuizItem[];
}

export interface DeckNotes {
  overview: string;
  pages: Record<number, PageNotes>;
}

export interface ThreadMessage {
  role: "user" | "assistant";
  text: string;
  at: string;
  /** Who wrote an assistant message: the live API, or Claude Code answering from the terminal. */
  by?: "api" | "claude-code";
}

export interface Thread {
  id: string;
  page: number;
  quote?: string;
  createdAt: string;
  messages: ThreadMessage[];
}

export interface QuestionsFile {
  version: 1;
  threads: Thread[];
}

export interface DeckSummary {
  id: string; // path inside library/ without ".pdf", e.g. "COMP512/lecture-15"
  course: string;
  name: string;
  title?: string; // lecture title: the title of slide 1 in the notes
  hasNotes: boolean;
  annotatedPages: number;
  threads: number;
  pending: number;
}

export interface CourseSummary {
  name: string;
  decks: DeckSummary[];
}

export interface DeckData {
  id: string;
  notes: DeckNotes | null;
  warnings: string[];
  questions: QuestionsFile;
}

export interface ChatStatus {
  liveChat: boolean;
  model: string;
  reason?: string;
}

/** Events streamed back from POST /api/ask. */
export type AskEvent =
  | { type: "thread"; thread: Thread }
  | { type: "delta"; text: string }
  | { type: "done"; thread: Thread }
  | { type: "queued"; reason?: string }
  | { type: "error"; message: string };

export function isPending(t: Thread): boolean {
  return t.messages.at(-1)?.role === "user";
}
