import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CornerDownLeft,
  FilePlus2,
  Search,
  X,
} from "lucide-react";
import { FeuilletIcon } from "./IconPicker";
import { searchLabel } from "./interface-geometry";
import { api, thumbUrl, type Doc, type Page, type Space } from "./types";
import "./tab-picker.css";

function title(page: Page) {
  return page.title || "Sans titre";
}

// Render a small, inert excerpt. Never start a video, form or embed on hover.
function excerpt(doc?: Doc) {
  const lines: { text: string; heading: boolean; image?: string }[] = [];
  function walk(node: Doc) {
    if (lines.length >= 9) return;
    const attrs = node.attrs || {};
    if (node.type === "image" && attrs.fileId) {
      lines.push({
        text: attrs.alt || "",
        heading: false,
        image: attrs.fileId,
      });
    } else if (["paragraph", "heading", "codeBlock"].includes(node.type)) {
      const text = (node.content || [])
        .map((item) => item.text || " ")
        .join("")
        .trim();
      if (text)
        lines.push({
          text: text.slice(0, 320),
          heading: node.type === "heading",
        });
    } else {
      const label = attrs.label || attrs.title || attrs.name;
      if (typeof label === "string")
        lines.push({ text: label, heading: node.type === "toggleHeading" });
      for (const child of node.content || []) {
        walk(child);
        if (lines.length >= 9) break;
      }
    }
  }
  if (doc) walk(doc);
  return lines;
}

function Preview({
  page,
  path,
  cache,
}: {
  page: Page;
  path: string;
  cache: Map<string, ReturnType<typeof excerpt>>;
}) {
  const [lines, setLines] = useState(() =>
    page.content ? excerpt(page.content) : cache.get(page.id),
  );
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (lines) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ page: Page }>("page", undefined, { id: page.id }, controller.signal)
        .then((result) => {
          const summary = excerpt(result.page.content);
          cache.set(page.id, summary);
          setLines(summary);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }, 160);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [page.id, cache, lines]);
  const pos = page.cover_position;
  return (
    <aside aria-label="Aperçu de la page" className="tab-preview">
      {page.cover_id && (
        <img
          className="tab-cover"
          src={thumbUrl(page.cover_id)}
          alt=""
          style={{
            objectPosition: (pos?.x ?? 50) + "% " + (pos?.y ?? 50) + "%",
          }}
        />
      )}
      <div className="tab-paper">
        <FeuilletIcon icon={page.icon} iconId={page.icon_id} size={38} />
        <small>{path}</small>
        <h3>{title(page)}</h3>
        {page.description && <p>{page.description}</p>}
        {failed ? (
          <small>Aperçu indisponible</small>
        ) : !lines ? (
          <div className="tab-skeleton" aria-label="Chargement de l’aperçu" />
        ) : (
          lines.map((item, i) =>
            item.image ? (
              <img key={i} alt={item.text} src={thumbUrl(item.image, 320)} />
            ) : item.heading ? (
              <strong key={i}>{item.text}</strong>
            ) : (
              <p key={i}>{item.text}</p>
            ),
          )
        )}
      </div>
    </aside>
  );
}

export function TabPicker({
  pages,
  spaces,
  current,
  openIds,
  onChoose,
  onCreate,
  onClose,
}: {
  pages: Page[];
  spaces: Space[];
  current: Page | null;
  openIds: string[];
  onChoose: (id: string) => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const cache = useRef(new Map<string, ReturnType<typeof excerpt>>());
  const [wide, setWide] = useState(
    () => matchMedia("(min-width: 701px)").matches,
  );
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const entries = useMemo(() => {
    const lookup = new Map(pages.map((page) => [page.id, page]));
    const names = new Map(spaces.map((space) => [space.id, space.name]));
    return pages
      .map((page) => {
        const path: string[] = [];
        let parent = page.parent_id;
        while (parent && path.length < 5) {
          const p = lookup.get(parent);
          if (!p) break;
          path.unshift(title(p));
          parent = p.parent_id;
        }
        const notebook = names.get(page.space_id || "");
        if (notebook) path.unshift(notebook);
        return {
          page,
          path: path.join(" / "),
          search: searchLabel([title(page), ...path].join(" ")),
        };
      })
      .sort(
        (a, b) =>
          Number(a.page.id === current?.id) -
            Number(b.page.id === current?.id) ||
          (b.page.updated_at || "").localeCompare(a.page.updated_at || "") ||
          title(a.page).localeCompare(title(b.page), "fr"),
      );
  }, [pages, spaces, current?.id]);
  const words = searchLabel(query).trim().split(/\s+/);
  const results = entries.filter((item) =>
    words.every((word) => item.search.includes(word)),
  );
  const selected = results[index];
  useLayoutEffect(() => {
    const media = matchMedia("(min-width: 701px)");
    const resize = () => setWide(media.matches);
    media.addEventListener("change", resize);
    const node = dialog.current!;
    node.showModal();
    node.querySelector("input")?.focus();
    const viewport = window.visualViewport;
    function fit() {
      if (!viewport) return;
      node.style.setProperty("--available", viewport.height + "px");
      node.style.top = viewport.offsetTop + "px";
    }
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    return () => {
      media.removeEventListener("change", resize);
      node.close();
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="tab-picker"
      aria-label="Nouvel onglet"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => e.stopPropagation()}
    >
      <div className="tab-picker-body">
        <div className="tab-query">
          <Search size={20} />
          <input
            role="combobox"
            aria-expanded="true"
            aria-controls="tab-results"
            aria-activedescendant={selected ? "tab-result-" + index : undefined}
            aria-label="Rechercher une page"
            placeholder="Ouvrir dans un nouvel onglet…"
            value={query}
            autoComplete="off"
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
              list.current?.scrollTo(0, 0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !results.length) return;
              if (e.key === "Enter" && selected) {
                e.preventDefault();
                onChoose(selected.page.id);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                const next =
                  (index + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                  results.length;
                setIndex(next);
                list.current?.children[next]?.scrollIntoView({
                  block: "nearest",
                });
              }
            }}
          />
          <button
            type="button"
            className="icon-button"
            aria-label="Fermer"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <div className="tab-picker-main">
          <div className="tab-choices">
            <button type="button" className="tab-create" onClick={onCreate}>
              <FilePlus2 size={18} /> Nouvelle page
              <ChevronRight size={15} />
            </button>
            <div className="tab-count" aria-live="polite">
              {query.trim()
                ? results.length +
                  " résultat" +
                  (results.length === 1 ? "" : "s")
                : "Dernières modifications"}
            </div>
            <div
              ref={list}
              id="tab-results"
              role="listbox"
              aria-label="Pages"
              className="tab-results"
            >
              {results.map(({ page, path }, i) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={i === index}
                  key={page.id}
                  id={"tab-result-" + i}
                  tabIndex={-1}
                  onPointerMove={(e) => {
                    if (e.pointerType === "mouse") setIndex(i);
                  }}
                  onClick={() => onChoose(page.id)}
                >
                  <FeuilletIcon
                    icon={page.icon}
                    iconId={page.icon_id}
                    size={20}
                  />
                  <span>
                    <strong>{title(page)}</strong>
                    {path && <small>{path}</small>}
                  </span>
                  {openIds.includes(page.id) ? (
                    <small>Ouverte</small>
                  ) : (
                    i === index && <CornerDownLeft size={15} />
                  )}
                </button>
              ))}
            </div>
            {!results.length && <p>Aucune page trouvée.</p>}
          </div>
          {!wide ? null : selected ? (
            <Preview
              key={selected.page.id}
              page={current?.id === selected.page.id ? current : selected.page}
              path={selected.path}
              cache={cache.current}
            />
          ) : (
            <div className="tab-empty">
              <Search size={32} />
              Essaie un autre titre ou nom de carnet.
            </div>
          )}
        </div>
        <footer>
          <span>
            <ArrowUp size={13} />
            <ArrowDown size={13} /> Parcourir
          </span>
          <span>
            <CornerDownLeft size={13} /> Ouvrir
          </span>
          <span>Échap · Fermer</span>
        </footer>
      </div>
    </dialog>
  );
}
