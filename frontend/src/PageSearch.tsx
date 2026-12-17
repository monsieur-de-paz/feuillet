import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AudioLines, ArrowDown, ArrowUp, CornerDownLeft, Database, File, FileText, GitFork, Image, Link, Search, Table2, Video, X } from "lucide-react";
import { SearchMediaPreview } from "./SearchMediaPreview";
import { searchLabel } from "./interface-geometry";
import { api, type Page } from "./types";

export const searchKinds = {
  page: { title: "Pages", command: "page", icon: FileText },
  image: { title: "Images", command: "image", icon: Image },
  video: { title: "Vidéos", command: "vidéo", icon: Video },
  audio: { title: "Audio", command: "audio", icon: AudioLines },
  file: { title: "Fichiers", command: "fichier", icon: File },
  link: { title: "Liens", command: "lien", icon: Link },
  database: { title: "Bases de données", command: "base", icon: Database },
  row: { title: "Lignes de base", command: "ligne", icon: Table2 },
  map: { title: "Cartes mentales", command: "carte", icon: GitFork },
};
export type SearchKind = keyof typeof searchKinds;
export type SearchResult = {
  id: string;
  type: SearchKind;
  title: string;
  detail: string;
  file_id?: string;
  mime?: string;
  poster_id?: string;
  poster_url?: string;
  page_id?: string;
  database_id?: string;
  url?: string;
  index?: number;
  page_version?: number;
  idea_count?: number;
  preview?: Array<{ id: string; parent: string; x: number; y: number }>;
};

const aliases: Record<string, SearchKind> = {
  page: "page", pages: "page",
  image: "image", images: "image", photo: "image", svg: "image",
  video: "video", videos: "video",
  audio: "audio", son: "audio",
  fichier: "file", fichiers: "file", document: "file", pdf: "file",
  lien: "link", liens: "link", url: "link",
  base: "database", bdd: "database", database: "database",
  ligne: "row", donnees: "row",
  carte: "map", "carte-mentale": "map", mindmap: "map",
};
function pageResult(page: Page): SearchResult {
  return { id: String(page.id), type: "page", title: page.title || "Sans titre", detail: "Page" };
}

export function PageSearch({ pages, admin, reader, onOpen, onClose }: {
  pages: Page[];
  admin: boolean;
  reader?: { page: string; root: string };
  onOpen: (result: SearchResult, term?: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<{ key: string; results: SearchResult[] | null }>();
  const command = /^(\/[^\s]*)(?:\s+(.*))?$/.exec(query.trim());
  const commandName = command ? searchLabel(command[1].slice(1)) : "";
  const type = admin && Object.hasOwn(aliases, commandName) ? aliases[commandName] : "";
  const term = (type ? command?.[2] || "" : query).trim().replace(type === "map" ? /^mentales?(?:\s+|$)/i : /$^/, "").slice(0, 120);
  const showCommands = admin && !!command && !type;
  const key = JSON.stringify([term, type, admin, reader]);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement;
    const root = document.documentElement;
    const viewport = window.visualViewport;

    function syncViewport() {
      if (!node || !viewport) return;
      node.style.setProperty("--search-viewport-height", `${viewport.height}px`);
      node.style.setProperty("--search-viewport-top", `${viewport.offsetTop}px`);
    }

    let lastTouchY = 0;
    function rememberTouch(event: TouchEvent) {
      if (event.touches.length === 1) lastTouchY = event.touches[0].clientY;
    }
    function containTouch(event: TouchEvent) {
      if (event.touches.length !== 1) return;
      const y = event.touches[0].clientY;
      const delta = y - lastTouchY;
      lastTouchY = y;
      const results = list.current;
      if (results && event.target instanceof Node && results.contains(event.target)) {
        const atTop = results.scrollTop <= 0;
        const atBottom = results.scrollTop + results.clientHeight >= results.scrollHeight - 1;
        if ((delta > 0 && !atTop) || (delta < 0 && !atBottom)) return;
      }
      if (event.cancelable) event.preventDefault();
    }

    root.classList.add("page-search-open");
    syncViewport();
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);
    document.addEventListener("touchstart", rememberTouch, { capture: true, passive: true });
    document.addEventListener("touchmove", containTouch, { capture: true, passive: false });
    node.showModal();
    input.current?.focus({ preventScroll: true });
    return () => {
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
      document.removeEventListener("touchstart", rememberTouch, true);
      document.removeEventListener("touchmove", containTouch, true);
      root.classList.remove("page-search-open");
      node.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if ((!term && !type && !reader) || showCommands) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = reader
          ? (await api<{ results: SearchResult[] }>("reader_search", undefined, { ...reader, q: term }, controller.signal)).results
          : admin ? (await api<{ results: SearchResult[] }>("workspace_search", undefined, { q: term, type }, controller.signal)).results
          : (await api<{ pages: Page[] }>("search", undefined, { q: term }, controller.signal)).pages.map(pageResult);
        if (!controller.signal.aborted) setRemote({ key, results: response });
      } catch {
        if (!controller.signal.aborted) setRemote({ key, results: null });
      }
    }, term ? 220 : 0);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [term, type, key, showCommands, admin, reader]);

  const normalized = searchLabel(term);
  const local = type && type !== "page" ? [] : pages
    .filter((page) => !normalized || searchLabel([page.title, page.description, ...(page.tags || [])].join(" ")).includes(normalized))
    .sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""))
    .slice(0, 8).map(pageResult);
  const commands = Object.entries(searchKinds).filter(([kind, info]) =>
    !commandName || searchLabel(info.command).startsWith(commandName) ||
    Object.entries(aliases).some(([alias, target]) => target === kind && alias.startsWith(commandName)));
  const results = showCommands ? [] : ((term || type || reader) && remote?.key === key ? remote.results : null) || local;
  const count = showCommands ? commands.length : results.length;
  const pending = !showCommands && !!(term || type || reader) && remote?.key !== key;
  const failed = !showCommands && !!(term || type || reader) && remote?.key === key && remote.results === null;
  const selected = Math.min(active, Math.max(0, count - 1));

  function changeQuery(value: string) {
    setQuery(value);
    setActive(0);
    list.current?.scrollTo(0, 0);
  }
  function chooseCommand(value: string) {
    changeQuery(`/${value} `);
    input.current?.focus();
  }
  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !count) return;
    if (event.key === "Enter") {
      event.preventDefault();
      if (showCommands) chooseCommand(commands[selected][1].command);
      else onOpen(results[selected], term);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (selected + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
      setActive(next);
      const resultsList = list.current;
      const option = resultsList?.querySelectorAll('[role="option"]')[next];
      if (resultsList && option) {
        const visible = resultsList.getBoundingClientRect();
        const row = option.getBoundingClientRect();
        if (row.top < visible.top) resultsList.scrollTop += row.top - visible.top;
        else if (row.bottom > visible.bottom) resultsList.scrollTop += row.bottom - visible.bottom;
      }
    }
  }

  return (
    <dialog ref={dialog} className="page-search-dialog" aria-label="Rechercher dans Feuillet"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="page-search-surface">
        <div className="page-search-input">
          <Search size={22} aria-hidden="true" />
          <input ref={input} role="combobox" aria-label="Rechercher dans Feuillet" placeholder={reader ? "Dans cette page et ses sous-pages…" : admin ? "Une page, un fichier, une donnée…" : "Rechercher une page…"}
            autoComplete="off" autoCorrect="off" inputMode="search" enterKeyHint="search" aria-expanded="true" aria-autocomplete="list" aria-controls="page-search-results"
            aria-activedescendant={count ? `page-search-result-${selected}` : undefined}
            maxLength={150} value={query} onKeyDown={navigate} onChange={(event) => changeQuery(event.target.value)} />
          <button type="button" className="icon-button" aria-label="Fermer la recherche" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="page-search-summary">
          <span role="status">{pending ? "Recherche…" : showCommands ? "Commandes de recherche" : type ? searchKinds[type].title : term ? `${results.length} résultat${results.length === 1 ? "" : "s"}` : reader ? "Cette page et ses sous-pages" : "Pages récentes"}</span>
          {admin && !query && <button className="text-button" type="button" onClick={() => chooseCommand("")}>Commandes <kbd>/</kbd></button>}
          {!!type && <button className="text-button" type="button" onClick={() => { changeQuery(term); input.current?.focus(); }}>Tous les types</button>}
        </div>
        <div ref={list} id="page-search-results" role="listbox" aria-label={showCommands ? "Commandes" : "Résultats"} aria-busy={pending}>
          {showCommands ? commands.map(([kind, info], index) => (
            <button id={`page-search-result-${index}`} role="option" aria-selected={index === selected} key={kind}
              type="button" tabIndex={-1} onClick={() => chooseCommand(info.command)}>
              <span className="page-search-icon"><info.icon size={17} /></span>
              <span className="page-search-result-title"><strong>{info.title}</strong></span><kbd>/{info.command}</kbd>
            </button>
          )) : results.map((item, index) => {
            const info = searchKinds[item.type], Icon = info.icon;
            const hasMedia = item.type === "image" || item.mime === "application/pdf" ||
              (item.type === "video" && !!(item.file_id || item.poster_url));
            return (
              <button id={`page-search-result-${index}`} role="option" aria-selected={index === selected} key={item.type + item.id}
                type="button" className={hasMedia ? "search-result-media" : undefined} tabIndex={-1} onClick={() => onOpen(item, term)}>
                {hasMedia ? <SearchMediaPreview item={item} fallback={<Icon size={19} />} /> :
                  <span className={`page-search-icon result-${item.type}`}><Icon size={17} /></span>}
                <span className="page-search-result-title"><strong>{item.title}</strong><small>{item.detail}</small></span>
                {index === selected && <CornerDownLeft size={15} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        {!count && !pending && <p className="page-search-empty">{showCommands ? "Commande inconnue." : failed ? "La recherche est momentanément indisponible." : "Aucun résultat."}</p>}
        {failed && count > 0 && <p className="page-search-empty">Seules les pages chargées sont affichées.</p>}
        <footer className="page-search-footer"><span><ArrowUp size={13} /><ArrowDown size={13} /> Parcourir</span><span><kbd>Entrée</kbd> Ouvrir</span><span><kbd>Échap</kbd> Fermer</span></footer>
      </div>
    </dialog>
  );
}
