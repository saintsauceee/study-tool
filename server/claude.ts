// Live answers in the Ask panel, through the Claude API.
// Credentials come from the environment: ANTHROPIC_API_KEY, or an `ant auth login` profile.

import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import type { ChatStatus, PageNotes, Thread } from "../shared/types";
import type { DeckRef } from "./library";

export const MODEL = "claude-opus-5-5";

// Base64 grows the PDF by a third; this keeps the request under the API's 32 MB cap.
const MAX_PDF_BYTES = 22 * 1024 * 1024;

const SYSTEM_PROMPT = `You are a private tutor helping a university student prepare for a major exam (a midterm or a final). The student is studying a lecture slide deck, attached as a PDF, and asks you questions while looking at one slide.

How to answer:
- Lead with the direct answer, then build the intuition behind it. Use a small worked example or a concrete analogy when it makes the idea click.
- Stay grounded in the slides: use the deck's notation and terminology, and refer to slides by number ("slide 12"). When you go beyond what the slides cover, say so briefly, so the student knows what is core material and what is extra context.
- When it is relevant, say how this is likely to be tested and which mistakes students commonly make.
- If the question rests on a misunderstanding, correct it plainly and kindly.
- Write in Markdown. Use LaTeX for math: $...$ inline and $$...$$ for display equations.
- Match the length to the question. A few focused paragraphs is usually right; go longer only when the student asks for depth or a derivation.`;

let client: Anthropic | null = null;
let status: ChatStatus | null = null;

function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/** Whether live answers work. Listing models is free, so this costs nothing. */
export async function chatStatus(refresh = false): Promise<ChatStatus> {
  if (status && !refresh) return status;
  try {
    await getClient().models.list({ limit: 1 });
    status = { liveChat: true, model: MODEL };
  } catch (err) {
    client = null;
    status = { liveChat: false, model: MODEL, reason: describeError(err) };
  }
  return status;
}

export function markUnavailable(err: unknown) {
  status = { liveChat: false, model: MODEL, reason: describeError(err) };
}

export function describeError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "The API rejected the credentials (run `ant auth login` or check ANTHROPIC_API_KEY).";
  if (err instanceof Anthropic.PermissionDeniedError) return `Permission denied: ${err.message}`;
  if (err instanceof Anthropic.RateLimitError) return "Rate limited by the API — wait a moment and retry.";
  if (err instanceof Anthropic.BadRequestError) return `The API rejected the request: ${err.message}`;
  if (err instanceof Anthropic.APIError) return `API error ${err.status ?? ""}: ${err.message}`;
  if (err instanceof Error) {
    if (/auth|api key|credential/i.test(err.message)) return "No Claude API credentials found (run `ant auth login`, or set ANTHROPIC_API_KEY).";
    return err.message;
  }
  return String(err);
}

function pageNotesText(notes: PageNotes | undefined): string {
  if (!notes) return "";
  const parts = [notes.summary, ...notes.notes.map((n) => `### ${n.title} (${n.kind})\n${n.body}`)];
  return parts.filter(Boolean).join("\n\n");
}

function firstTurnText(deck: DeckRef, thread: Thread, question: string, notes: PageNotes | undefined): string {
  const lines = [`I'm looking at slide ${thread.page} of "${deck.name}" (course: ${deck.course}).`];
  if (thread.quote) lines.push("", "I selected this on the slide:", ...thread.quote.split("\n").map((l) => `> ${l}`));
  const notesText = pageNotesText(notes);
  if (notesText) lines.push("", "Your study notes for this slide, for reference:", "<slide_notes>", notesText, "</slide_notes>");
  lines.push("", `My question: ${question}`);
  return lines.join("\n");
}

function buildMessages(
  deck: DeckRef,
  thread: Thread,
  pdfBase64: string | null,
  pageImage: string | undefined,
  notes: PageNotes | undefined,
): Anthropic.Beta.BetaMessageParam[] {
  const messages: Anthropic.Beta.BetaMessageParam[] = thread.messages.map((m, i) => {
    if (i > 0) return { role: m.role, content: m.text };
    const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (pdfBase64) {
      // The deck is the big, stable prefix: cache it so every question on this deck reuses it.
      blocks.push({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data: pdfBase64 },
        title: deck.name,
        cache_control: { type: "ephemeral" },
      });
    } else if (pageImage) {
      blocks.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: pageImage } });
    }
    blocks.push({ type: "text", text: firstTurnText(deck, thread, m.text, notes) });
    return { role: "user", content: blocks };
  });

  // Second cache breakpoint at the end of the conversation, for follow-up questions.
  const last = messages.at(-1)!;
  if (typeof last.content === "string") {
    last.content = [{ type: "text", text: last.content, cache_control: { type: "ephemeral" } }];
  } else {
    const block = last.content?.at(-1);
    if (block?.type === "text") block.cache_control = { type: "ephemeral" };
  }
  return messages;
}

export async function streamAnswer(opts: {
  deck: DeckRef;
  thread: Thread;
  notes: PageNotes | undefined;
  pageImage?: string; // base64 JPEG of the slide, used when the PDF is too large to attach
  deep: boolean;
  onText: (delta: string) => void;
}): Promise<string> {
  const pdf = await fs.readFile(opts.deck.pdf);
  const pdfBase64 = pdf.length <= MAX_PDF_BYTES ? pdf.toString("base64") : null;

  const stream = getClient().beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: opts.deep ? "high" : "medium" },
    system: SYSTEM_PROMPT,
    messages: buildMessages(opts.deck, opts.thread, pdfBase64, opts.pageImage, opts.notes),
  });
  stream.on("text", (delta) => opts.onText(delta));
  const final = await stream.finalMessage();

  if (final.stop_reason === "refusal") {
    throw new Error("Claude declined to answer this one. Try rephrasing the question.");
  }
  let text = final.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (final.stop_reason === "max_tokens") text += "\n\n*(The answer was cut off — ask a follow-up to continue.)*";
  return text;
}
