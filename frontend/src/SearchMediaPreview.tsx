import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentLoadingTask, RenderTask } from "pdfjs-dist";
import { fileUrl, thumbUrl } from "./types";
import type { SearchResult } from "./PageSearch";

let pdfEngine: Promise<typeof import("pdfjs-dist")> | undefined;
function loadPdfEngine() {
  const url = new URL("pdf-engine.php", document.baseURI).href;
  pdfEngine ??= import(/* @vite-ignore */ url).then((module: typeof import("pdfjs-dist")) => {
    module.GlobalWorkerOptions.workerSrc = url + "?worker=1";
    return module;
  }).catch((failure) => {
    pdfEngine = undefined;
    throw failure;
  });
  return pdfEngine;
}

export function SearchMediaPreview({ item, fallback }: { item: SearchResult; fallback: ReactNode }) {
  const frame = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const isPdf = item.mime === "application/pdf" && !!item.file_id;
  const poster = item.poster_id ? thumbUrl(item.poster_id, 96) : item.poster_url;
  const image = item.type === "image" && item.file_id ? thumbUrl(item.file_id, 96) : poster;
  const video = !image && item.type === "video" && item.file_id ? fileUrl(item.file_id) : "";

  useEffect(() => {
    const element = frame.current;
    if (!element || !window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const target = canvas.current;
    if (!isPdf || !item.file_id || !visible || ready || !target) return;
    let cancelled = false;
    let loading: PDFDocumentLoadingTask | undefined;
    let rendering: RenderTask | undefined;
    async function draw(fileId: string, preview: HTMLCanvasElement) {
      try {
        const engine = await loadPdfEngine();
        if (cancelled) return;
        const base = (path: string) => new URL(path, document.baseURI).href;
        loading = engine.getDocument({
          url: base(fileUrl(fileId)),
          cMapUrl: base("vendor/pdfjs/cmaps/"), cMapPacked: true,
          standardFontDataUrl: base("vendor/pdfjs/standard_fonts/"),
          wasmUrl: base("vendor/pdfjs/wasm/"),
          disableAutoFetch: true, disableStream: true,
        });
        const pdf = await loading.promise;
        const page = await pdf.getPage(1);
        if (cancelled) return;
        const original = page.getViewport({ scale: 1 });
        const view = page.getViewport({ scale: Math.min(120 / original.width, 88 / original.height) });
        preview.width = Math.max(1, Math.ceil(view.width));
        preview.height = Math.max(1, Math.ceil(view.height));
        rendering = page.render({ canvas: preview, viewport: view });
        await rendering.promise;
        if (!cancelled) setReady(true);
      } catch {
        // Keep the PDF icon for unsupported, protected, or corrupt documents.
      } finally {
        const completed = loading;
        loading = undefined;
        if (completed) void completed.destroy().catch(() => {});
      }
    }
    void draw(item.file_id, target);
    return () => {
      cancelled = true;
      rendering?.cancel();
      const incomplete = loading;
      loading = undefined;
      if (incomplete) void incomplete.destroy().catch(() => {});
    };
  }, [isPdf, item.file_id, ready, visible]);

  return <span className={`page-search-icon search-media result-${item.type}`} aria-hidden="true">
    <span ref={frame} className="search-media-frame">
      {fallback}
      {image && <img src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        data-ready={ready} onLoad={() => setReady(true)} onError={() => setReady(false)} />}
      {video && visible && <video src={video + "#t=0.1"} preload="metadata" muted playsInline
        disablePictureInPicture onLoadedData={(event) => { event.currentTarget.dataset.ready = "true"; }} />}
      {isPdf && <canvas ref={canvas} data-ready={ready} />}
    </span>
  </span>;
}
