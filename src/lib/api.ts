import type { AskEvent, ChatStatus, CourseSummary, DeckData } from "../../shared/types";

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

const q = encodeURIComponent;

export const api = {
  status: (refresh = false) => getJSON<ChatStatus>(`/api/status${refresh ? "?refresh=1" : ""}`),
  library: () => getJSON<CourseSummary[]>("/api/library"),
  deck: (id: string) => getJSON<DeckData>(`/api/deck?id=${q(id)}`),
  pdfUrl: (id: string) => `/api/pdf?id=${q(id)}`,
  deleteThread: (deckId: string, threadId: string) => fetch(`/api/thread?deck=${q(deckId)}&id=${q(threadId)}`, { method: "DELETE" }),
};

export interface AskRequest {
  deckId: string;
  threadId?: string;
  page?: number;
  quote?: string;
  text?: string;
  pageImage?: string;
  deep?: boolean;
}

/** POST a question and feed the streamed events to `onEvent`. */
export async function ask(body: AskRequest, onEvent: (e: AskEvent) => void): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    onEvent({ type: "error", message: `Could not reach the study server: ${(err as Error).message}` });
    return;
  }
  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    onEvent({ type: "error", message: err.error ?? res.statusText });
    return;
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let cut;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, cut);
      buf = buf.slice(cut + 2);
      for (const line of chunk.split("\n")) {
        if (line.startsWith("data: ")) onEvent(JSON.parse(line.slice(6)) as AskEvent);
      }
    }
  }
}

/** Which deck a changed library file belongs to. */
export function deckIdOfFile(file: string): string {
  return file.replace(/\.(notes\.md|questions\.json|pdf)$/i, "");
}
