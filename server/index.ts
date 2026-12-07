import http from "node:http";
import { watch } from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import { createServer as createViteServer } from "vite";
import type { AskEvent } from "../shared/types";
import { chatStatus, describeError, markUnavailable, streamAnswer } from "./claude";
import { LIBRARY_DIR, HttpError, appendMessage, createThread, deleteThread, getThread, listLibrary, loadDeck, resolveDeck } from "./library";
import Anthropic from "@anthropic-ai/sdk";

const PORT = Number(process.env.PORT ?? 4747);
const app = express();
app.use(express.json({ limit: "25mb" }));

const asyncRoute =
  (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch(next);

app.get(
  "/api/status",
  asyncRoute(async (req, res) => {
    res.json(await chatStatus(req.query.refresh === "1"));
  }),
);

app.get(
  "/api/library",
  asyncRoute(async (_req, res) => {
    res.json(await listLibrary());
  }),
);

app.get(
  "/api/deck",
  asyncRoute(async (req, res) => {
    res.json(await loadDeck(String(req.query.id ?? "")));
  }),
);

app.get("/api/pdf", (req, res, next) => {
  try {
    res.sendFile(resolveDeck(String(req.query.id ?? "")).pdf);
  } catch (err) {
    next(err);
  }
});

app.delete(
  "/api/thread",
  asyncRoute(async (req, res) => {
    await deleteThread(resolveDeck(String(req.query.deck ?? "")), String(req.query.id ?? ""));
    res.json({ ok: true });
  }),
);

// Live reload: tell open pages when anything in library/ changes (new PDFs,
// Claude writing notes, answers arriving).
const listeners = new Set<Response>();
app.get("/api/events", (req, res) => {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  res.write(": connected\n\n");
  listeners.add(res);
  req.on("close", () => listeners.delete(res));
});
const pendingChanges = new Map<string, NodeJS.Timeout>();
watch(LIBRARY_DIR, { recursive: true }, (_event, filename) => {
  if (!filename || filename.includes(".tmp-")) return;
  const file = filename.split(path.sep).join("/");
  clearTimeout(pendingChanges.get(file));
  pendingChanges.set(
    file,
    setTimeout(() => {
      pendingChanges.delete(file);
      for (const res of listeners) res.write(`data: ${JSON.stringify({ file })}\n\n`);
    }, 150),
  );
});

interface AskBody {
  deckId: string;
  threadId?: string;
  page?: number;
  quote?: string;
  text?: string;
  pageImage?: string; // data URL
  deep?: boolean;
}

// Ask a question (new thread or follow-up). Always saved; answered live when the
// API is reachable, otherwise left pending for Claude Code to answer from the terminal.
app.post(
  "/api/ask",
  asyncRoute(async (req, res) => {
    const body = req.body as AskBody;
    const deck = resolveDeck(body.deckId);
    const text = body.text?.trim() ?? "";

    let thread;
    if (body.threadId) {
      thread = text ? await appendMessage(deck, body.threadId, { role: "user", text }) : await getThread(deck, body.threadId);
    } else {
      if (!text) throw new HttpError(400, "Empty question");
      thread = await createThread(deck, Math.max(1, Number(body.page) || 1), text, body.quote?.trim() || undefined);
    }
    if (thread.messages.at(-1)?.role !== "user") throw new HttpError(400, "Nothing to answer in this thread");

    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    const send = (e: AskEvent) => {
      if (!res.writableEnded) res.write(`data: ${JSON.stringify(e)}\n\n`);
    };
    send({ type: "thread", thread });

    const status = await chatStatus();
    if (!status.liveChat) {
      send({ type: "queued", reason: status.reason });
      res.end();
      return;
    }

    try {
      const deckData = await loadDeck(deck.id);
      // Keep going even if the browser goes away: the answer is saved either way.
      const answer = await streamAnswer({
        deck,
        thread,
        notes: deckData.notes?.pages[thread.page],
        pageImage: body.pageImage?.replace(/^data:image\/\w+;base64,/, ""),
        deep: !!body.deep,
        onText: (delta) => send({ type: "delta", text: delta }),
      });
      const saved = await appendMessage(deck, thread.id, { role: "assistant", text: answer, by: "api" });
      send({ type: "done", thread: saved });
    } catch (err) {
      console.error("[ask]", err);
      if (err instanceof Anthropic.AuthenticationError || /credential|authentication/i.test(String(err))) markUnavailable(err);
      send({ type: "error", message: describeError(err) });
    }
    res.end();
  }),
);

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = err instanceof HttpError ? err.status : 500;
  if (status === 500) console.error(err);
  if (res.headersSent) {
    res.end();
    return;
  }
  res.status(status).json({ error: err instanceof Error ? err.message : String(err) });
});

const server = http.createServer(app);
const vite = await createViteServer({
  server: { middlewareMode: true, ws: { server } },
  appType: "spa",
});
// API routes first; Vite serves the app for everything else.
app.use(vite.middlewares);
server.listen(PORT, "127.0.0.1", () => {
  console.log(`\n  Study tool running at http://localhost:${PORT}\n  Library: ${LIBRARY_DIR}\n`);
  chatStatus().then((s) =>
    console.log(s.liveChat ? `  Live answers: on (${s.model})\n` : `  Live answers: off — ${s.reason}\n  Questions are saved for Claude Code to answer.\n`),
  );
});
