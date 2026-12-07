import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { DeckNotes, Note, QuizItem } from "../../shared/types";
import { IMPORTANCE, KINDS } from "../lib/kinds";
import { Icon } from "./Icon";
import { InlineMarkdown, Markdown } from "./Markdown";

interface Props {
  deckId: string;
  notes: DeckNotes | null;
  page: number;
  selectedNoteId: string | null;
  onSelectNote: (id: string | null) => void;
  onHoverNote: (id: string | null) => void;
  onAskAbout: (note: Note) => void;
}

export function NotesPanel({ deckId, notes, page, selectedNoteId, onSelectNote, onHoverNote, onAskAbout }: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectedNoteId) return;
    listRef.current?.querySelector(`[data-note="${selectedNoteId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedNoteId]);

  if (!notes) {
    return (
      <div className="empty">
        <span className="empty-icon">
          <Icon name="sparkles" size={22} />
        </span>
        <h3>Not annotated yet</h3>
        <p>In your terminal, ask Claude Code:</p>
        <code className="cmd">annotate library/{deckId}.pdf</code>
        <p className="muted">Notes appear here and on the slides as Claude writes them.</p>
      </div>
    );
  }

  const p = notes.pages[page];
  if (!p) {
    return (
      <div className="empty">
        <span className="empty-icon">
          <Icon name="notes" size={22} />
        </span>
        <h3>Slide {page}</h3>
        <p className="muted">No notes for this slide.</p>
      </div>
    );
  }

  return (
    <div className="notes" ref={listRef}>
      <header className="notes-head">
        <div className="eyebrow">
          <span>Slide {page}</span>
          {p.importance && <span className={`imp imp-${p.importance}`}>{IMPORTANCE[p.importance]}</span>}
          {p.notes.length > 0 && <span className="faint">{p.notes.length === 1 ? "1 note" : `${p.notes.length} notes`}</span>}
        </div>
        {p.title && (
          <h2>
            <InlineMarkdown>{p.title}</InlineMarkdown>
          </h2>
        )}
      </header>
      {p.summary && (
        <div className="summary">
          <div className="summary-label">
            <Icon name="sparkles" size={13} /> In short
          </div>
          <Markdown>{p.summary}</Markdown>
        </div>
      )}

      {p.notes.map((n) => (
        <article
          key={n.id}
          data-note={n.id}
          className={`note${selectedNoteId === n.id ? " selected" : ""}`}
          style={{ "--kind": KINDS[n.kind].color } as CSSProperties}
          onMouseEnter={() => onHoverNote(n.id)}
          onMouseLeave={() => onHoverNote(null)}
          onClick={() => onSelectNote(selectedNoteId === n.id ? null : n.id)}
        >
          <header>
            <span className="badge">{n.index}</span>
            <span className="kind">{KINDS[n.kind].label}</span>
            <button
              className="ghost small ask-about"
              title="Ask Claude about this note"
              onClick={(e) => {
                e.stopPropagation();
                onAskAbout(n);
              }}
            >
              <Icon name="sparkles" size={13} /> Ask
            </button>
          </header>
          <h3>
            <InlineMarkdown>{n.title}</InlineMarkdown>
          </h3>
          {n.body && <Markdown>{n.body}</Markdown>}
        </article>
      ))}

      {p.quiz.length > 0 && (
        <section className="quiz">
          <h4>
            <Icon name="target" size={14} /> Test yourself <span className="faint">{p.quiz.length}</span>
          </h4>
          {p.quiz.map((item, i) => (
            <QuizCard key={`${page}-${i}`} item={item} />
          ))}
        </section>
      )}
    </div>
  );
}

export function QuizCard({ item }: { item: QuizItem }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`quiz-card${open ? " open" : ""}`}>
      <div className="quiz-q">
        <span className="quiz-tag">Q</span>
        <Markdown className="q">{item.q}</Markdown>
      </div>
      {open ? (
        <div className="quiz-a">
          <span className="quiz-tag a">A</span>
          <Markdown className="a">{item.a}</Markdown>
        </div>
      ) : (
        <button className="reveal" onClick={() => setOpen(true)}>
          <Icon name="eye" size={14} /> Show answer
        </button>
      )}
    </div>
  );
}
