import type { DeckNotes } from "../../shared/types";
import { Icon } from "./Icon";
import { Markdown } from "./Markdown";
import { QuizCard } from "./NotesPanel";

interface Props {
  deckId: string;
  notes: DeckNotes | null;
  warnings: string[];
  onJump: (page: number) => void;
}

export function OverviewPanel({ deckId, notes, warnings, onJump }: Props) {
  if (!notes) {
    return (
      <div className="empty">
        <h3>No overview yet</h3>
        <p>In your terminal, ask Claude Code:</p>
        <code className="cmd">annotate library/{deckId}.pdf</code>
      </div>
    );
  }
  const pages = Object.values(notes.pages).sort((a, b) => a.page - b.page);
  const core = pages.filter((p) => p.importance === 3);
  const quiz = pages.flatMap((p) => p.quiz.map((item) => ({ page: p.page, item })));

  return (
    <div className="overview">
      <header className="notes-head">
        <div className="eyebrow">
          <span>Lecture overview</span>
          <span className="faint">
            {pages.length} slides · {core.length} core · {quiz.length} questions
          </span>
        </div>
        {notes.pages[1]?.title && <h2>{notes.pages[1].title}</h2>}
      </header>
      {notes.overview ? <Markdown className="overview-md">{notes.overview}</Markdown> : <p className="muted">No overview section in the notes.</p>}

      {core.length > 0 && (
        <section>
          <h4>
            <Icon name="target" size={14} /> Core slides <span className="faint">{core.length}</span>
          </h4>
          <ul className="core-list">
            {core.map((p) => (
              <li key={p.page}>
                <button onClick={() => onJump(p.page)}>
                  <span className="page-pill">{p.page}</span>
                  <span className="core-title">{p.title ?? `Slide ${p.page}`}</span>
                  <Icon name="chevronRight" size={14} className="faint" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {quiz.length > 0 && (
        <section className="quiz">
          <h4>
            <Icon name="help" size={14} /> Practice questions <span className="faint">{quiz.length}</span>
          </h4>
          {quiz.map(({ page, item }, i) => (
            <div key={i} className="quiz-row">
              <button className="slide-link" onClick={() => onJump(page)}>
                Slide {page} <Icon name="chevronRight" size={12} />
              </button>
              <QuizCard item={item} />
            </div>
          ))}
        </section>
      )}

      {warnings.length > 0 && (
        <details className="warnings">
          <summary>Notes format warnings ({warnings.length})</summary>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
