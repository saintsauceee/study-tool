import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatStatus, CourseSummary, DeckData, Note } from "../shared/types";
import { isPending } from "../shared/types";
import { AskPanel, type AskDraft } from "./components/AskPanel";
import { NotesPanel } from "./components/NotesPanel";
import { OverviewPanel } from "./components/OverviewPanel";
import { PdfViewer, type ScrollRequest } from "./components/PdfViewer";
import { Icon, Logo } from "./components/Icon";
import { Sidebar } from "./components/Sidebar";
import { api, deckIdOfFile } from "./lib/api";

type Tab = "notes" | "ask" | "overview";

function readHash(): { deck: string | null; page: number } {
  const params = new URLSearchParams(location.hash.slice(1));
  return { deck: params.get("deck"), page: Math.max(1, Number(params.get("p")) || 1) };
}

function writeHash(deck: string, page: number) {
  const params = new URLSearchParams({ deck, p: String(page) });
  history.replaceState(null, "", `#${params}`);
}

export default function App() {
  const [library, setLibrary] = useState<CourseSummary[]>([]);
  const [status, setStatus] = useState<ChatStatus | null>(null);
  const [deckId, setDeckId] = useState<string | null>(() => readHash().deck);
  const [deck, setDeck] = useState<DeckData | null>(null);
  const [page, setPage] = useState(() => readHash().page);
  const [numPages, setNumPages] = useState(0);
  const [tab, setTab] = useState<Tab>("notes");
  const [zoom, setZoom] = useState(1);
  const [selectedNote, setSelectedNote] = useState<string | null>(null);
  const [hoverNote, setHoverNote] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<ScrollRequest | null>(() => ({ page: readHash().page, nonce: 0 }));
  const [draft, setDraft] = useState<AskDraft | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const deckIdRef = useRef(deckId);
  deckIdRef.current = deckId;

  const loadLibrary = useCallback(() => api.library().then(setLibrary).catch(console.error), []);
  const loadDeck = useCallback(() => {
    const id = deckIdRef.current;
    if (!id) return;
    api
      .deck(id)
      .then((d) => deckIdRef.current === d.id && setDeck(d))
      .catch(console.error);
  }, []);

  useEffect(() => {
    loadLibrary();
    api.status().then(setStatus).catch(console.error);
  }, [loadLibrary]);

  // Open the first deck if none is selected yet.
  useEffect(() => {
    if (!deckId && library[0]?.decks[0]) openDeck(library[0].decks[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, deckId]);

  useEffect(() => {
    setDeck(null);
    setNumPages(0);
    setSelectedNote(null);
    loadDeck();
  }, [deckId, loadDeck]);

  // Live reload when files in library/ change: Claude writing notes, answers arriving, new PDFs.
  useEffect(() => {
    const es = new EventSource("/api/events");
    let libTimer: number | undefined;
    es.onmessage = (e) => {
      const { file } = JSON.parse(e.data) as { file: string };
      clearTimeout(libTimer);
      libTimer = window.setTimeout(loadLibrary, 300);
      if (deckIdOfFile(file) === deckIdRef.current) loadDeck();
    };
    return () => {
      es.close();
      clearTimeout(libTimer);
    };
  }, [loadLibrary, loadDeck]);

  useEffect(() => {
    if (deckId) writeHash(deckId, page);
  }, [deckId, page]);

  // Follow links and hand-edited URLs (#deck=…&p=…). Our own updates use replaceState and don't fire this.
  useEffect(() => {
    const onHash = () => {
      const h = readHash();
      if (h.deck && h.deck !== deckIdRef.current) setDeckId(h.deck);
      setPage(h.page);
      setScrollTo({ page: h.page, nonce: Date.now() });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const openDeck = (id: string) => {
    if (id === deckId) return;
    setDeckId(id);
    setPage(1);
    setScrollTo({ page: 1, nonce: Date.now() });
  };

  const jump = useCallback((p: number, smooth = false) => {
    setPage(p);
    setScrollTo({ page: p, smooth, nonce: Date.now() });
  }, []);

  const onPageChange = useCallback((p: number) => {
    setPage(p);
    setSelectedNote(null);
  }, []);

  const onPinClick = useCallback((note: Note, p: number) => {
    setTab("notes");
    setPage(p);
    setSelectedNote(note.id);
  }, []);

  const onSelectionAsk = useCallback((p: number, quote: string, explainNow: boolean) => {
    setTab("ask");
    setDraft(
      explainNow
        ? { page: p, quote, text: "Explain this part of the slide: what it means, why it matters, and anything easy to get wrong.", send: true, nonce: Date.now() }
        : { page: p, quote, nonce: Date.now() },
    );
  }, []);

  const onAskAbout = useCallback(
    (note: Note) => {
      setTab("ask");
      setDraft({ page, quote: note.title, text: "", nonce: Date.now() });
    },
    [page],
  );

  // Keyboard: j/k or arrows for slides, 1/2/3 for tabs, / to ask.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "j" || e.key === "ArrowRight") jump(Math.min(numPages || page, page + 1), true);
      else if (e.key === "k" || e.key === "ArrowLeft") jump(Math.max(1, page - 1), true);
      else if (e.key === "1") setTab("notes");
      else if (e.key === "2") setTab("ask");
      else if (e.key === "3") setTab("overview");
      else if (e.key === "/") {
        e.preventDefault();
        setTab("ask");
        setDraft({ page, nonce: Date.now() });
      } else return;
      if (t instanceof HTMLButtonElement) t.blur(); // a shortcut shouldn't leave a focus ring on the last-clicked button
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [jump, page, numPages]);

  const threads = deck?.questions.threads ?? [];
  const pendingCount = threads.filter(isPending).length;
  const deckInfo = library.flatMap((c) => c.decks).find((d) => d.id === deckId);

  const lectureTitle = deck?.notes?.pages[1]?.title ?? deckInfo?.title;
  const zoomBy = (d: number) => setZoom((z) => Math.min(2.5, Math.max(0.5, +(z + d).toFixed(2))));

  return (
    <div className={`app${sidebarOpen ? "" : " no-sidebar"}`}>
      {sidebarOpen && (
        <Sidebar
          library={library}
          deckId={deckId}
          notes={deck?.notes ?? null}
          threads={threads}
          numPages={numPages}
          page={page}
          onOpenDeck={openDeck}
          onJump={(p) => jump(p)}
          onCollapse={() => setSidebarOpen(false)}
        />
      )}

      <main className="main">
        <header className="toolbar">
          {!sidebarOpen && (
            <button className="ghost icon" onClick={() => setSidebarOpen(true)} title="Show sidebar">
              <Icon name="panelLeft" />
            </button>
          )}
          {deckInfo && (
            <div className="crumbs">
              <span className="crumb-course">{deckInfo.course}</span>
              <Icon name="chevronRight" size={14} className="crumb-sep" />
              <span className="crumb-deck">{deckInfo.name}</span>
              {lectureTitle && <span className="crumb-title">{lectureTitle}</span>}
            </div>
          )}
          <span className="spacer" />
          {deck && !deck.notes && <span className="tag">Not annotated yet</span>}
        </header>

        {deckId ? (
          <PdfViewer
            key={deckId}
            deckId={deckId}
            notes={deck?.notes ?? null}
            zoom={zoom}
            focusNoteId={hoverNote ?? selectedNote}
            scrollTo={scrollTo}
            onPageChange={onPageChange}
            onNumPages={setNumPages}
            onPinClick={onPinClick}
            onSelectionAsk={onSelectionAsk}
          />
        ) : (
          <div className="welcome">
            <Logo size={44} />
            <h2>Welcome to Study</h2>
            <p className="muted">
              Drop lecture PDFs into <code>library/&lt;course&gt;/</code>, then ask Claude Code to annotate them.
            </p>
          </div>
        )}

        {numPages > 0 && (
          <div className="dock" role="toolbar" aria-label="Slide navigation">
            <button className="ghost icon" onClick={() => jump(Math.max(1, page - 1), true)} disabled={page <= 1} title="Previous slide (k)">
              <Icon name="chevronLeft" />
            </button>
            <PageInput page={page} numPages={numPages} onJump={(p) => jump(p)} />
            <button className="ghost icon" onClick={() => jump(Math.min(numPages, page + 1), true)} disabled={page >= numPages} title="Next slide (j)">
              <Icon name="chevronRight" />
            </button>
            <span className="dock-sep" />
            <button className="ghost icon" onClick={() => zoomBy(-0.1)} title="Zoom out">
              <Icon name="minus" />
            </button>
            <button className="ghost zoom-level" onClick={() => setZoom(1)} title="Fit to width">
              {Math.round(zoom * 100)}%
            </button>
            <button className="ghost icon" onClick={() => zoomBy(0.1)} title="Zoom in">
              <Icon name="plus" />
            </button>
          </div>
        )}
      </main>

      {deckId && (
        <aside className="panel">
          <nav className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "notes"} className={tab === "notes" ? "on" : ""} onClick={() => setTab("notes")} title="Notes (1)">
              <Icon name="notes" size={15} /> Notes
            </button>
            <button role="tab" aria-selected={tab === "ask"} className={tab === "ask" ? "on" : ""} onClick={() => setTab("ask")} title="Ask (2)">
              <Icon name="message" size={15} /> Ask
              {pendingCount > 0 && <span className="count">{pendingCount}</span>}
            </button>
            <button role="tab" aria-selected={tab === "overview"} className={tab === "overview" ? "on" : ""} onClick={() => setTab("overview")} title="Overview (3)">
              <Icon name="layers" size={15} /> Overview
            </button>
          </nav>
          <div className="panel-body">
            {tab === "notes" && (
              <NotesPanel
                deckId={deckId}
                notes={deck?.notes ?? null}
                page={page}
                selectedNoteId={selectedNote}
                onSelectNote={setSelectedNote}
                onHoverNote={setHoverNote}
                onAskAbout={onAskAbout}
              />
            )}
            {tab === "overview" && <OverviewPanel deckId={deckId} notes={deck?.notes ?? null} warnings={deck?.warnings ?? []} onJump={(p) => jump(p)} />}
            <div hidden={tab !== "ask"} className="ask-host">
              <AskPanel deckId={deckId} threads={threads} page={page} status={status} draft={draft} onJump={(p) => jump(p)} onChanged={loadDeck} />
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

/** "12 / 58" where the first number is an input: type a slide number and press Enter. */
function PageInput({ page, numPages, onJump }: { page: number; numPages: number; onJump: (p: number) => void }) {
  const [text, setText] = useState(String(page));
  useEffect(() => setText(String(page)), [page]);
  const commit = () => {
    const n = Math.round(Number(text));
    if (n >= 1 && n <= numPages) onJump(n);
    else setText(String(page));
  };
  return (
    <label className="page-input" title="Go to slide">
      <input
        value={text}
        inputMode="numeric"
        aria-label="Slide number"
        style={{ width: `${String(numPages).length + 0.6}ch` }}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setText(String(page));
            e.currentTarget.blur();
          }
        }}
      />
      <span className="of">/ {numPages}</span>
    </label>
  );
}
