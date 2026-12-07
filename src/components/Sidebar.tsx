import { useEffect, useRef, useState } from "react";
import type { CourseSummary, DeckNotes, Thread } from "../../shared/types";
import { isPending } from "../../shared/types";
import { Icon, Logo } from "./Icon";

interface Props {
  library: CourseSummary[];
  deckId: string | null;
  notes: DeckNotes | null;
  threads: Thread[];
  numPages: number;
  page: number;
  onOpenDeck: (id: string) => void;
  onJump: (page: number) => void;
  onCollapse: () => void;
}

export function Sidebar({ library, deckId, notes, threads, numPages, page, onOpenDeck, onJump, onCollapse }: Props) {
  const outlineRef = useRef<HTMLOListElement>(null);
  const libraryRef = useRef<HTMLElement>(null);
  const [closed, setClosed] = useState<Set<string>>(new Set());

  useEffect(() => {
    outlineRef.current?.querySelector(".current")?.scrollIntoView({ block: "nearest" });
  }, [page]);

  useEffect(() => {
    libraryRef.current?.querySelector(".deck.current")?.scrollIntoView({ block: "nearest" });
  }, [deckId, library.length]);

  const pendingByPage = new Map<number, number>();
  const askedByPage = new Map<number, number>();
  for (const t of threads) {
    askedByPage.set(t.page, (askedByPage.get(t.page) ?? 0) + 1);
    if (isPending(t)) pendingByPage.set(t.page, (pendingByPage.get(t.page) ?? 0) + 1);
  }

  const toggleCourse = (name: string) =>
    setClosed((c) => {
      const next = new Set(c);
      if (!next.delete(name)) next.add(name);
      return next;
    });

  return (
    <aside className="sidebar">
      <div className="brand">
        <Logo />
        <span className="brand-name">Study</span>
        <span className="spacer" />
        <button className="ghost icon" onClick={onCollapse} title="Hide sidebar">
          <Icon name="panelLeft" />
        </button>
      </div>

      <nav className="library" ref={libraryRef}>
        {library.length === 0 && (
          <div className="empty small">
            <p>No slides yet.</p>
            <p className="muted">
              Put PDFs in <code>library/&lt;course&gt;/</code> and they appear here.
            </p>
          </div>
        )}
        {library.map((course) => {
          const open = !closed.has(course.name);
          const done = course.decks.filter((d) => d.hasNotes).length;
          return (
            <section key={course.name} className="course">
              <button className="course-head" onClick={() => toggleCourse(course.name)} aria-expanded={open}>
                <Icon name="chevronDown" size={14} className={`chev${open ? "" : " shut"}`} />
                <span className="course-name">{course.name}</span>
                <span className="course-count" title={`${done} of ${course.decks.length} decks annotated`}>
                  {done}/{course.decks.length}
                </span>
              </button>
              {open &&
                course.decks.map((d) => (
                  <button
                    key={d.id}
                    className={`deck${d.id === deckId ? " current" : ""}`}
                    onClick={() => onOpenDeck(d.id)}
                    title={d.title ? `${d.name}: ${d.title}` : d.id}
                  >
                    <Icon
                      name={d.hasNotes ? "checkCircle" : "circle"}
                      size={15}
                      className={`deck-status${d.hasNotes ? " done" : ""}`}
                    />
                    <span className="deck-name">{d.name}</span>
                    {d.title && <span className="deck-title">{d.title}</span>}
                    {d.pending > 0 && (
                      <span className="count" title={`${d.pending} unanswered question(s)`}>
                        {d.pending}
                      </span>
                    )}
                  </button>
                ))}
            </section>
          );
        })}
      </nav>

      {deckId && numPages > 0 && (
        <div className="outline-wrap">
          <div className="section-label">
            Slides <span className="faint">{numPages}</span>
          </div>
          <ol className="outline" ref={outlineRef}>
            {Array.from({ length: numPages }, (_, i) => {
              const n = i + 1;
              const p = notes?.pages[n];
              const asked = askedByPage.get(n) ?? 0;
              return (
                <li key={n}>
                  <button className={n === page ? "current" : ""} onClick={() => onJump(n)}>
                    <span className="num">{n}</span>
                    <span className={`title${p?.importance === 1 ? " dim" : ""}`}>{p?.title ?? ""}</span>
                    {asked > 0 && (
                      <span className={`q${pendingByPage.get(n) ? " pending" : ""}`} title="Questions on this slide">
                        <Icon name="message" size={12} />
                        {asked}
                      </span>
                    )}
                    {p?.importance === 3 && <span className="core-dot" title="Core exam material" />}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </aside>
  );
}
