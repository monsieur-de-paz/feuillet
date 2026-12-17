import { createRoot } from "react-dom/client";
import { PageSearch, type SearchResult } from "./PageSearch";
import { searchLabel } from "./interface-geometry";

export function openReaderSearch(trigger: HTMLElement) {
  const page = document.querySelector<HTMLElement>(".reader-page[data-page-key]");
  const id = page?.dataset.pageKey || "";
  const reader = { page: id, root: trigger.dataset.readerSearch || "" };
  const host = document.createElement("div");
  document.body.append(host);
  const control = createRoot(host);
  trigger.setAttribute("aria-expanded", "true");
  const close = () => {
    control.unmount();
    host.remove();
    trigger.setAttribute("aria-expanded", "false");
  };
  async function open(result: SearchResult, term?: string) {
    close();
    const pageId = result.page_id || result.id;
    if (pageId !== id && result.url) {
      const navigate = (window as Window & { FeuilletReaderNavigate?: (url: URL) => Promise<void> }).FeuilletReaderNavigate;
      const url = new URL(result.url, location.href);
      if (!navigate) { location.assign(url); return; }
      await navigate(url).catch(() => {});
    }
    const target = document.querySelector<HTMLElement>(".reader-page[data-page-key]");
    if (target?.dataset.pageKey !== pageId) return;
    const words = searchLabel(term?.trim() || "").split(/\s+/).filter(Boolean);
    const file = result.file_id && [...document.querySelectorAll<HTMLElement>(".reader-page [data-file-preview], .reader-page a[href^='media.php?'], .reader-page img[src^='media.php?'], .page-cover img[src^='media.php?']")]
      .find(element => element.dataset.filePreview === result.file_id ||
        new URL(element.getAttribute("href") || element.getAttribute("src") || "", location.href).searchParams.get("id") === result.file_id);
    const match = file || (words.length && [...target.querySelectorAll<HTMLElement>("h1,h2,h3,h4,p,li,td,th,summary,pre,figcaption")]
      .find(element => words.every(word => searchLabel(element.textContent || "").includes(word))));
    if (match) {
      for (let parent = match.parentElement; parent && parent !== target; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
    }
    const focus = match || target;
    focus.setAttribute("tabindex", "-1");
    focus.focus({ preventScroll: true });
    focus.scrollIntoView({ block: "center" });
    if (file && file.hasAttribute("data-file-preview")) file.click();
  }
  control.render(<PageSearch pages={[]} admin={false} reader={reader} onClose={close} onOpen={(result, term) => void open(result, term)} />);
}
