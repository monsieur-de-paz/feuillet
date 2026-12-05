import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from "lucide-react";
import { FeuilletIcon } from "./IconPicker";
import { searchLabel } from "./interface-geometry";
import { api, type Category, type Page, type Space } from "./types";

export function PageSearch({ pages, spaces, categories, onOpen, onClose }: {
  pages: Page[];
  spaces: Space[];
  categories: Category[];
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<{ key: string; pages: Page[] | null }>();
  const term = query.trim().slice(0, 120);
  const key = JSON.stringify([term, category]);

  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node?.showModal();
    input.current?.focus();
    return () => {
      node?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await api<{ pages: Page[] }>("search", undefined, {
          q: term, ...(category ? { category_id: category } : {}),
        }, controller.signal);
        if (!controller.signal.aborted) setRemote({ key, pages: response.pages });
      } catch {
        if (!controller.signal.aborted) setRemote({ key, pages: null });
      }
    }, 220);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [term, category, key]);

  const normalized = searchLabel(term);
  const local = pages.filter((page) => (!category || page.category_id === category) &&
    (!normalized || searchLabel([page.title, page.description, ...(page.tags || [])].join(" ")).includes(normalized)));
  const matches = term && remote?.key === key && remote.pages ? remote.pages : local;
  const results = term || category ? matches : [...matches]
    .sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || "")).slice(0, 8);
  const pending = !!term && remote?.key !== key;
  const selected = Math.min(active, Math.max(0, results.length - 1));
  const usedCategories = new Set(pages.map((page) => page.category_id));
  const categoryNames = new Map(categories.map((item) => [item.id, item.name]));
  const spaceNames = new Map(spaces.map((item) => [item.id, item.name]));

  function changeResults() {
    setActive(0);
    list.current?.scrollTo(0, 0);
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !results.length) return;
    if (event.key === "Enter") {
      event.preventDefault();
      onOpen(String(results[selected].id));
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (selected + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      setActive(next);
      list.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: "nearest" });
    }
  }

  return (
    <dialog
      ref={dialog}
      className="page-search-dialog"
      aria-label="Rechercher dans Feuillet"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="page-search-surface">
        <div className="page-search-input">
          <Search size={22} aria-hidden="true" />
          <input ref={input} role="combobox" aria-label="Rechercher une page" placeholder="Rechercher une page…" autoComplete="off"
            aria-expanded="true" aria-autocomplete="list" aria-controls="page-search-results"
            aria-activedescendant={results.length ? `page-search-result-${selected}` : undefined}
            maxLength={120} value={query} onKeyDown={navigate}
            onChange={(event) => { setQuery(event.target.value); changeResults(); }} />
          <button type="button" className="icon-button" aria-label="Fermer la recherche" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="page-search-filters">
          <label>Catégorie
            <select value={category} onChange={(event) => { setCategory(event.target.value); changeResults(); }}>
              <option value="">Toutes les catégories</option>
              {categories.filter((item) => !item.deleted_at && (item.space_id || usedCategories.has(item.id))).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}{spaces.length > 1 && item.space_id && spaceNames.has(item.space_id) ? ` · ${spaceNames.get(item.space_id)}` : ""}
                </option>
              ))}
            </select>
          </label>
          <span role="status">{pending ? "Recherche…" : term || category ? `${results.length} résultat${results.length === 1 ? "" : "s"}` : "Pages récentes"}</span>
        </div>
        <div ref={list} id="page-search-results" role="listbox" aria-label="Pages trouvées" aria-busy={pending}>
          {results.map((page, index) => {
            const detail = [page.space_id && spaceNames.get(page.space_id), page.category_id && categoryNames.get(page.category_id)].filter(Boolean).join(" · ");
            return (
              <button id={`page-search-result-${index}`} role="option" aria-selected={index === selected} key={page.id}
                type="button" tabIndex={-1} onClick={() => onOpen(String(page.id))}>
                  <span className="page-search-icon"><FeuilletIcon icon={page.icon} iconId={page.icon_id} size={19} /></span>
                  <span className="page-search-result-title"><strong>{page.title || "Sans titre"}</strong>{detail && <small>{detail}</small>}</span>
                  {index === selected && <CornerDownLeft size={15} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        {!results.length && !pending && <p className="page-search-empty">Aucune page trouvée.</p>}
        {term && remote?.key === key && remote.pages === null && <p className="page-search-empty">Recherche dans les titres et les descriptions uniquement.</p>}
        <footer className="page-search-footer"><span><ArrowUp size={13} /><ArrowDown size={13} /> Parcourir</span><span><kbd>Entrée</kbd> Ouvrir</span><span><kbd>Échap</kbd> Fermer</span></footer>
      </div>
    </dialog>
  );
}
