import { thumbUrl, type Page } from "./types";

export function updatePageFavicon(page: Pick<Page, "icon" | "icon_id"> | null) {
  const icon = page?.icon || "";
  const href = page?.icon_id ? thumbUrl(page.icon_id, 96) :
    ["", "📄", "lucide:file-text", "f.", "feuillet"].includes(icon)
      ? "favicon.svg" : `page-icon.php?icon=${encodeURIComponent(icon)}`;
  const link = document.querySelector<HTMLLinkElement>("link[data-feuillet-favicon]");
  if (link && link.getAttribute("href") !== href) link.setAttribute("href", href);
}
