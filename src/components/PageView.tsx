import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { buildTextIndex, findAnchor } from "../../shared/anchor";
import type { Note, PageNotes } from "../../shared/types";
import { IMPORTANCE, KINDS } from "../lib/kinds";
import { TextLayer, isTextItem, measureSpans, type Box, type PDFDocumentProxy, type PDFPageProxy, type TextContent } from "../lib/pdf";

interface Props {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  aspect: number; // height / width
  width: number; // CSS px
  root: HTMLElement | null; // the scroll container
  pageNotes?: PageNotes;
  focusNoteId: string | null;
  onPinClick: (note: Note, page: number) => void;
}

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

export const PageView = memo(function PageView({ pdf, pageNumber, aspect, width, root, pageNotes, focusNoteId, onPinClick }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [text, setText] = useState<TextContent | null>(null);
  const [textDivs, setTextDivs] = useState<HTMLElement[] | null>(null);

  // Only pages near the viewport keep a rendered canvas.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: "150% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!near || page) return;
    let live = true;
    pdf.getPage(pageNumber).then(async (p) => {
      const content = await p.getTextContent();
      if (!live) return;
      setPage(p);
      setText(content);
    });
    return () => {
      live = false;
    };
  }, [near, page, pdf, pageNumber]);

  const scale = page ? width / page.getViewport({ scale: 1 }).width : 1;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!near || !page) {
      canvas.width = canvas.height = 0; // free the bitmap
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const viewport = page.getViewport({ scale: scale * dpr });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const task = page.render({ canvas, viewport });
    task.promise.catch(() => {}); // cancelled renders reject
    return () => task.cancel();
  }, [near, page, scale]);

  useEffect(() => {
    const el = textRef.current;
    if (!el || !near || !page || !text) return;
    el.replaceChildren();
    const layer = new TextLayer({ textContentSource: text, container: el, viewport: page.getViewport({ scale }) });
    layer
      .render()
      .then(() => setTextDivs([...layer.textDivs]))
      .catch(() => {});
    return () => layer.cancel();
  }, [near, page, text, scale]);

  // Highlight boxes, measured on the rendered text layer (one span per text item),
  // stored as fractions of the page so they survive zooming.
  const highlights = useMemo(() => {
    const pageEl = ref.current;
    if (!text || !pageNotes || !textDivs || !pageEl) return [];
    const items = text.items.filter(isTextItem);
    const index = buildTextIndex(items);
    const pageRect = pageEl.getBoundingClientRect();
    return pageNotes.notes.map((note) => {
      const boxes: Box[] = [];
      for (const a of note.anchors) {
        const spans = findAnchor(index, a);
        if (spans) boxes.push(...measureSpans(spans, items, textDivs, pageRect));
      }
      for (const r of note.regions) boxes.push({ ...r, region: true });
      return { note, boxes };
    });
  }, [text, pageNotes, textDivs]);

  // Footnote-style pins at the end of each note's first highlight, nudged apart when they collide.
  const pins = useMemo(() => {
    const placed: { x: number; y: number; note: Note }[] = [];
    const gap = 20 / Math.max(width, 1);
    for (const { note, boxes } of highlights) {
      const b = boxes[0];
      if (!b) continue;
      let x = b.x + b.w;
      while (placed.some((p) => Math.abs(p.x - x) < gap && Math.abs(p.y - b.y) < 0.03)) x += gap;
      placed.push({ x, y: b.y, note });
    }
    return placed;
  }, [highlights, width]);

  const style = {
    width,
    height: Math.round(width * aspect),
    "--total-scale-factor": scale,
    "--scale-round-x": "1px",
    "--scale-round-y": "1px",
  } as CSSProperties;

  return (
    <section className="page-wrap">
      <header className="page-label">
        <span className="page-num">{pageNumber}</span>
        {pageNotes?.title && <span className="page-title">{pageNotes.title}</span>}
        {pageNotes?.importance === 3 && <span className={`imp imp-3`}>{IMPORTANCE[3]}</span>}
        {pageNotes && pageNotes.notes.length > 0 && <span className="page-count">{pageNotes.notes.length === 1 ? "1 note" : `${pageNotes.notes.length} notes`}</span>}
      </header>
      <div className="page" data-page={pageNumber} ref={ref} style={style}>
        <canvas ref={canvasRef} />
        <div className="hl-layer">
          {highlights.flatMap(({ note, boxes }) =>
            boxes.map((b, i) => (
              <div
                key={`${note.id}-${i}`}
                className={`hl${b.region ? " region" : ""}${focusNoteId === note.id ? " focus" : ""}`}
                style={{ left: pct(b.x), top: pct(b.y), width: pct(b.w), height: pct(b.h), "--kind": KINDS[note.kind].color } as CSSProperties}
              />
            )),
          )}
        </div>
        <div className="textLayer" ref={textRef} />
        <div className="pin-layer">
          {pins.map(({ x, y, note }) => (
            <button
              key={note.id}
              className={`pin${focusNoteId === note.id ? " focus" : ""}`}
              style={{ left: pct(x), top: pct(y), "--kind": KINDS[note.kind].color } as CSSProperties}
              title={`${KINDS[note.kind].label}: ${note.title}`}
              onClick={() => onPinClick(note, pageNumber)}
            >
              {note.index}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
});
