import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DeckNotes, Note } from "../../shared/types";
import { api } from "../lib/api";
import { getDocument, type PDFDocumentProxy } from "../lib/pdf";
import { PageView } from "./PageView";
import { Icon } from "./Icon";

export interface ScrollRequest {
  page: number;
  smooth?: boolean;
  nonce: number;
}

interface Props {
  deckId: string;
  notes: DeckNotes | null;
  zoom: number;
  focusNoteId: string | null;
  scrollTo: ScrollRequest | null;
  onPageChange: (page: number) => void;
  onNumPages: (n: number) => void;
  onPinClick: (note: Note, page: number) => void;
  onSelectionAsk: (page: number, quote: string, explainNow: boolean) => void;
}

interface SelectionMenu {
  x: number;
  y: number;
  page: number;
  text: string;
}

export function PdfViewer({ deckId, notes, zoom, focusNoteId, scrollTo, onPageChange, onNumPages, onPinClick, onSelectionAsk }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [aspects, setAspects] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [menu, setMenu] = useState<SelectionMenu | null>(null);
  const currentPage = useRef(1);

  useEffect(() => {
    let live = true;
    setPdf(null);
    setAspects([]);
    setError(null);
    const task = getDocument({ url: api.pdfUrl(deckId) });
    task.promise
      .then(async (d) => {
        const sizes = await Promise.all(
          Array.from({ length: d.numPages }, (_, i) =>
            d.getPage(i + 1).then((p) => {
              const v = p.getViewport({ scale: 1 });
              return v.height / v.width;
            }),
          ),
        );
        if (!live) return;
        setPdf(d);
        setAspects(sizes);
        onNumPages(d.numPages);
      })
      .catch((err: Error) => live && setError(err.message));
    return () => {
      live = false;
      void task.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setRoot(el);
    let timer: number | undefined;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(() => setContainerWidth(el.clientWidth), containerWidth ? 120 : 0);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pageWidth = Math.max(320, Math.min(containerWidth - 72, 1100) * zoom);

  const ready = pdf !== null && containerWidth > 0;
  const jump = (page: number, smooth = false) => {
    const el = scrollRef.current?.querySelector(`[data-page="${page}"]`)?.parentElement;
    el?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
  };

  // Jump to a page when asked to (outline click, keyboard, restoring the last position).
  useEffect(() => {
    if (!ready || !scrollTo) return;
    currentPage.current = scrollTo.page;
    jump(scrollTo.page, scrollTo.smooth);
  }, [scrollTo, ready]);

  // Stay on the same slide when the page size changes (zoom, window resize).
  const lastWidth = useRef(pageWidth);
  useEffect(() => {
    if (!ready || lastWidth.current === pageWidth) return;
    lastWidth.current = pageWidth;
    jump(currentPage.current);
  }, [pageWidth, ready]);

  const onScroll = useCallback(() => {
    setMenu(null);
    const el = scrollRef.current;
    if (!el) return;
    const probe = el.scrollTop + el.clientHeight * 0.35;
    let found = 1;
    for (const wrap of el.querySelectorAll<HTMLElement>(".page-wrap")) {
      if (wrap.offsetTop <= probe) found = Number(wrap.querySelector<HTMLElement>("[data-page]")?.dataset.page ?? found);
      else break;
    }
    if (found !== currentPage.current) {
      currentPage.current = found;
      onPageChange(found);
    }
  }, [onPageChange]);

  const onMouseUp = useCallback(() => {
    // Wait for the browser to finish updating the selection.
    setTimeout(() => {
      const sel = window.getSelection();
      const text = sel?.toString().replace(/\s+/g, " ").trim() ?? "";
      if (!sel || !text || !sel.rangeCount) return setMenu(null);
      const node = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      const pageEl = node?.closest<HTMLElement>("[data-page]");
      if (!pageEl) return setMenu(null);
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setMenu({ x: rect.left + rect.width / 2, y: rect.top, page: Number(pageEl.dataset.page), text });
    });
  }, []);

  const act = (explainNow: boolean) => {
    if (!menu) return;
    onSelectionAsk(menu.page, menu.text, explainNow);
    window.getSelection()?.removeAllRanges();
    setMenu(null);
  };

  return (
    <div className="viewer" ref={scrollRef} onScroll={onScroll} onMouseUp={onMouseUp}>
      {error && <div className="viewer-msg error">Could not open this PDF: {error}</div>}
      {!error && !pdf && (
        <div className="viewer-msg">
          <span className="spinner" /> Loading slides…
        </div>
      )}
      {pdf && containerWidth > 0 && (
        <div className="pages">
          {aspects.map((aspect, i) => (
            <PageView
              key={i}
              pdf={pdf}
              pageNumber={i + 1}
              aspect={aspect}
              width={pageWidth}
              root={root}
              pageNotes={notes?.pages[i + 1]}
              focusNoteId={focusNoteId}
              onPinClick={onPinClick}
            />
          ))}
        </div>
      )}
      {menu && (
        <div className="sel-menu" style={{ left: menu.x, top: menu.y }} onMouseUp={(e) => e.stopPropagation()}>
          <button onMouseDown={(e) => e.preventDefault()} onClick={() => act(true)}>
            <Icon name="sparkles" size={14} /> Explain this
          </button>
          <button onMouseDown={(e) => e.preventDefault()} onClick={() => act(false)}>
            <Icon name="message" size={14} /> Ask about it…
          </button>
        </div>
      )}
    </div>
  );
}
