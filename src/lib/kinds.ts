import type { NoteKind } from "../../shared/types";

export const KINDS: Record<NoteKind, { label: string; color: string }> = {
  explain: { label: "Explanation", color: "#3b82f6" },
  definition: { label: "Definition", color: "#8b5cf6" },
  example: { label: "Example", color: "#10b981" },
  exam: { label: "Exam focus", color: "#ef4444" },
  pitfall: { label: "Common mistake", color: "#f59e0b" },
  math: { label: "Math", color: "#0ea5a4" },
  connection: { label: "Connection", color: "#ec4899" },
  aside: { label: "Aside", color: "#64748b" },
};

export const IMPORTANCE: Record<1 | 2 | 3, string> = {
  3: "Core",
  2: "Important",
  1: "Background",
};
