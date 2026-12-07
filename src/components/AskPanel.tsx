import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { isPending, type ChatStatus, type Thread } from "../../shared/types";
import { api, ask } from "../lib/api";
import { snapshotPage } from "../lib/pdf";
import { Icon, type IconName } from "./Icon";
import { Markdown } from "./Markdown";

export interface AskDraft {
  page: number;
  quote?: string;
  text?: string;
  send?: boolean;
  nonce: number;
}

interface Props {
  deckId: string;
  threads: Thread[];
  page: number;
  status: ChatStatus | null;
  draft: AskDraft | null;
  onJump: (page: number) => void;
  onChanged: () => void;
}

const QUICK_PROMPTS = [
  "Explain this slide simply, as if I'm seeing it for the first time.",
  "Quiz me on this slide: one question at a time, then check my answer.",
  "How would an exam test this? Give me a likely question and a model answer.",
  "How does this connect to the rest of the course?",
];
const QUICK_LABELS = ["Explain simply", "Quiz me", "Likely exam question", "Big picture"];
const QUICK_ICONS: IconName[] = ["sparkles", "target", "help", "layers"];
const QUEUED_NOTICE = "Saved. Ask Claude Code in your terminal to “answer my study questions” — the answer will show up here.";

export function AskPanel({ deckId, threads, page, status, draft, onJump, onChanged }: Props) {
  const [scope, setScope] = useState<"page" | "all">("page");
  const [input, setInput] = useState("");
  const [quote, setQuote] = useState<string | undefined>();
  const [deep, setDeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, Thread>>({});
  const [streaming, setStreaming] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocal({});
    setStreaming({});
    setErrors({});
    setNotice(null);
  }, [deckId]);

  const all = useMemo(() => {
    const byId = new Map(threads.map((t) => [t.id, t]));
    for (const t of Object.values(local)) {
      const s = byId.get(t.id);
      if (!s || t.messages.length > s.messages.length) byId.set(t.id, t);
    }
    return [...byId.values()];
  }, [threads, local]);

  const shown = useMemo(() => {
    const list = scope === "page" ? all.filter((t) => t.page === page) : all;
    return [...list].sort((a, b) => (scope === "all" ? a.page - b.page : 0) || a.createdAt.localeCompare(b.createdAt));
  }, [all, scope, page]);

  const upsert = (t: Thread) => setLocal((l) => ({ ...l, [t.id]: t }));
  const stopStreaming = (id?: string) =>
    id &&
    setStreaming((s) => {
      const { [id]: _, ...rest } = s;
      return rest;
    });

  async function send(text: string, opts: { threadId?: string; page: number; quote?: string }) {
    let id = opts.threadId;
    setNotice(null);
    if (id) {
      const tid = id;
      setStreaming((s) => ({ ...s, [tid]: "" }));
      setErrors(({ [tid]: _, ...rest }) => rest);
    } else setBusy(true);

    await ask({ deckId, threadId: id, page: opts.page, quote: opts.quote, text, pageImage: snapshotPage(opts.page), deep }, (e) => {
      switch (e.type) {
        case "thread": {
          const tid = e.thread.id;
          id = tid;
          upsert(e.thread);
          setStreaming((s) => ({ ...s, [tid]: "" }));
          setBusy(false);
          requestAnimationFrame(() => listRef.current?.querySelector(`[data-thread="${tid}"]`)?.scrollIntoView({ block: "nearest" }));
          break;
        }
        case "delta": {
          const tid = id!;
          setStreaming((s) => ({ ...s, [tid]: (s[tid] ?? "") + e.text }));
          break;
        }
        case "done":
          upsert(e.thread);
          stopStreaming(id);
          onChanged();
          break;
        case "queued":
          stopStreaming(id);
          setNotice(QUEUED_NOTICE);
          onChanged();
          break;
        case "error":
          stopStreaming(id);
          if (id) {
            const tid = id;
            setErrors((x) => ({ ...x, [tid]: e.message }));
          } else setNotice(e.message);
          break;
      }
    });
    setBusy(false);
  }

  // Requests from elsewhere in the app: text selected on a slide, "Ask" on a note.
  useEffect(() => {
    if (!draft) return;
    setScope("page");
    if (draft.send && draft.text) {
      void send(draft.text, { page: draft.page, quote: draft.quote });
    } else {
      setQuote(draft.quote);
      if (draft.text) setInput(draft.text);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.nonce]);

  const submit = (text = input) => {
    const t = text.trim();
    if (!t || busy) return;
    void send(t, { page, quote });
    setInput("");
    setQuote(undefined);
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="ask">
      {status && !status.liveChat && (
        <div className="banner">
          <Icon name="info" size={16} />
          <div>
            <strong>Answers come from Claude Code.</strong> Your questions are saved here; tell Claude Code to <em>answer my study questions</em>{" "}
            and the replies appear in this panel.
            <details>
              <summary>Want instant answers?</summary>
              Sign in to the Claude API (<code>ant auth login</code> or set <code>ANTHROPIC_API_KEY</code>) and restart the app.
            </details>
          </div>
        </div>
      )}

      <div className="ask-scope">
        <div className="seg">
          <button className={scope === "page" ? "on" : ""} onClick={() => setScope("page")}>
            Slide {page}
          </button>
          <button className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>
            Whole deck ({all.length})
          </button>
        </div>
      </div>

      <div className="threads" ref={listRef}>
        {shown.length === 0 && (
          <div className="empty">
            <span className="empty-icon">
              <Icon name="message" size={22} />
            </span>
            <h3>{scope === "page" ? "No questions on this slide yet" : "No questions on this deck yet"}</h3>
            <p className="muted">Select text on a slide, pick a prompt below, or type your own question.</p>
          </div>
        )}
        {shown.map((t) => (
          <ThreadView
            key={t.id}
            thread={t}
            showPage={scope === "all"}
            streaming={streaming[t.id]}
            error={errors[t.id]}
            live={!!status?.liveChat}
            onJump={onJump}
            onReply={(text) => send(text, { threadId: t.id, page: t.page })}
            onRetry={() => send("", { threadId: t.id, page: t.page })}
            onDelete={async () => {
              await api.deleteThread(deckId, t.id);
              setLocal(({ [t.id]: _, ...rest }) => rest);
              onChanged();
            }}
          />
        ))}
        {notice && (notice !== QUEUED_NOTICE || all.some(isPending)) && <div className="notice">{notice}</div>}
      </div>

      <div className="composer">
        {!input && !quote && (
          <div className="quick">
            {QUICK_PROMPTS.map((p, i) => (
              <button key={i} className="chip" disabled={busy} onClick={() => void send(p, { page })}>
                <Icon name={QUICK_ICONS[i]} size={13} />
                {QUICK_LABELS[i]}
              </button>
            ))}
          </div>
        )}
        <div className="composer-box" onClick={() => inputRef.current?.focus()}>
          {quote && (
            <div className="quote-chip">
              <span>“{quote.length > 140 ? quote.slice(0, 140) + "…" : quote}”</span>
              <button className="ghost icon tiny" onClick={() => setQuote(undefined)} aria-label="Remove quote">
                <Icon name="x" size={13} />
              </button>
            </div>
          )}
          <textarea
            ref={inputRef}
            value={input}
            rows={2}
            placeholder={`Ask anything about slide ${page}…`}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
          />
          <div className="composer-row">
            <button
              className={`think${deep ? " on" : ""}`}
              aria-pressed={deep}
              title="Slower, more careful answers"
              onClick={(e) => {
                e.stopPropagation();
                setDeep((d) => !d);
              }}
            >
              <Icon name="zap" size={13} /> Think harder
            </button>
            <span className="spacer" />
            <span className="hint">Enter to send</span>
            <button className="send" disabled={!input.trim() || busy} onClick={() => submit()} aria-label="Ask" title="Ask">
              <Icon name="arrowUp" size={16} strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ThreadProps {
  thread: Thread;
  showPage: boolean;
  streaming?: string;
  error?: string;
  live: boolean;
  onJump: (page: number) => void;
  onReply: (text: string) => Promise<void>;
  onRetry: () => void;
  onDelete: () => void;
}

function ThreadView({ thread, showPage, streaming, error, live, onJump, onReply, onRetry, onDelete }: ThreadProps) {
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pending = isPending(thread);
  const isStreaming = streaming !== undefined;

  const sendReply = () => {
    const t = reply.trim();
    if (!t) return;
    void onReply(t);
    setReply("");
    setReplying(false);
  };

  return (
    <article className="thread" data-thread={thread.id}>
      {showPage && (
        <button className="slide-link" onClick={() => onJump(thread.page)}>
          Slide {thread.page} <Icon name="chevronRight" size={12} />
        </button>
      )}
      {thread.quote && <blockquote className="thread-quote">{thread.quote}</blockquote>}
      {thread.messages.map((m, i) =>
        m.role === "user" ? (
          <div key={i} className="msg user">
            {m.text}
          </div>
        ) : (
          <div key={i} className="msg assistant">
            <span className="avatar">
              <Icon name="sparkles" size={13} />
            </span>
            <div className="msg-body">
              <Markdown>{m.text}</Markdown>
              {m.by === "claude-code" && <div className="by">Answered from Claude Code</div>}
            </div>
          </div>
        ),
      )}
      {isStreaming && (
        <div className="msg assistant streaming">
          <span className="avatar">
            <Icon name="sparkles" size={13} />
          </span>
          <div className="msg-body">{streaming ? <Markdown>{streaming}</Markdown> : <span className="thinking">Thinking…</span>}</div>
        </div>
      )}
      {pending && !isStreaming && (
        <div className="msg waiting">
          {error ? <span className="error">{error}</span> : live ? "No answer yet." : "Waiting for Claude Code to answer…"}
          {live && (
            <button className="ghost small" onClick={onRetry}>
              {error ? "Retry" : "Answer now"}
            </button>
          )}
        </div>
      )}
      <footer className="thread-actions">
        {!pending && !isStreaming && !replying && (
          <button className="ghost small" onClick={() => setReplying(true)}>
            <Icon name="reply" size={13} /> Follow up
          </button>
        )}
        <span className="spacer" />
        {confirmDelete ? (
          <>
            <button className="ghost small danger" onClick={onDelete}>
              Delete thread
            </button>
            <button className="ghost small" onClick={() => setConfirmDelete(false)}>
              Keep
            </button>
          </>
        ) : (
          <button className="ghost icon tiny muted" onClick={() => setConfirmDelete(true)} disabled={isStreaming} title="Delete thread" aria-label="Delete thread">
            <Icon name="trash" size={14} />
          </button>
        )}
      </footer>
      {replying && (
        <div className="reply">
          <textarea
            autoFocus
            rows={2}
            value={reply}
            placeholder="Follow-up question…"
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                sendReply();
              }
              if (e.key === "Escape") setReplying(false);
            }}
          />
          <div className="composer-row">
            <button className="ghost small" onClick={() => setReplying(false)}>
              Cancel
            </button>
            <button className="primary small" disabled={!reply.trim()} onClick={sendReply}>
              Send
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
