import { GlobalWorkerOptions, TextLayer, getDocument } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy, PDFPageProxy, TextContent, TextItem, TextMarkedContent } from "pdfjs-dist/types/src/display/api";
import type { AnchorSpan } from "../../shared/anchor";

GlobalWorkerOptions.workerSrc = workerUrl;

export { TextLayer, getDocument };
export type { PDFDocumentProxy, PDFPageProxy, TextContent, TextItem };

export function isTextItem(x: TextItem | TextMarkedContent): x is TextItem {
  return "str" in x;
}

/** A rectangle as fractions of the page size, origin top-left. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  region?: boolean;
}

/** Where an anchor match sits on the page, measured on the text layer's spans (one per text item). */
export function measureSpans(spans: AnchorSpan[], items: TextItem[], textDivs: HTMLElement[], pageRect: DOMRect): Box[] {
  const boxes: Box[] = [];
  const range = document.createRange();
  for (const s of spans) {
    const node = textDivs[s.item]?.firstChild;
    if (!node || node.nodeType !== Node.TEXT_NODE) continue;
    const cps = [...items[s.item].str];
    const start = cps.slice(0, s.start).join("").length;
    const end = Math.min(cps.slice(0, s.end).join("").length, node.textContent?.length ?? 0);
    range.setStart(node, start);
    range.setEnd(node, end);
    for (const r of range.getClientRects()) {
      if (!r.width) continue;
      boxes.push({
        x: (r.left - pageRect.left) / pageRect.width,
        y: (r.top - pageRect.top) / pageRect.height,
        w: r.width / pageRect.width,
        h: r.height / pageRect.height,
      });
    }
  }
  return mergeBoxes(boxes);
}

function mergeBoxes(boxes: Box[]): Box[] {
  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: Box[] = [];
  for (const b of sorted) {
    const last = out.at(-1);
    const sameLine = last && Math.abs(last.y - b.y) < Math.min(last.h, b.h) * 0.5;
    if (last && sameLine && b.x <= last.x + last.w + 0.03) {
      const right = Math.max(last.x + last.w, b.x + b.w);
      const bottom = Math.max(last.y + last.h, b.y + b.h);
      last.x = Math.min(last.x, b.x);
      last.y = Math.min(last.y, b.y);
      last.w = right - last.x;
      last.h = bottom - last.y;
    } else out.push({ ...b });
  }
  return out;
}

/** A JPEG of a rendered slide, for questions about decks too large to attach whole. */
export function snapshotPage(page: number, maxWidth = 1600): string | undefined {
  const canvas = document.querySelector<HTMLCanvasElement>(`[data-page="${page}"] canvas`);
  if (!canvas || !canvas.width) return undefined;
  const scale = Math.min(1, maxWidth / canvas.width);
  const out = document.createElement("canvas");
  out.width = Math.round(canvas.width * scale);
  out.height = Math.round(canvas.height * scale);
  const ctx = out.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out.toDataURL("image/jpeg", 0.85);
}
