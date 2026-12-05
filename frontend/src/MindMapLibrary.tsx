import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, CopyPlus, FileText, GitFork, Plus, Search, X } from "lucide-react";
import { MindMap } from "./MindMap";
import type { MapData } from "./mind-map-model";
import { api } from "./types";
import type { SearchResult } from "./PageSearch";

function MapThumbnail({ nodes = [] }: { nodes?: SearchResult["preview"] }) {
  if (nodes.length < 2) return <GitFork className="map-tile-placeholder" size={40} strokeWidth={1.35} />;
  const xs = nodes.map(({ x }) => x), ys = nodes.map(({ y }) => y);
  const x = Math.min(...xs), y = Math.min(...ys);
  const width = Math.max(100, Math.max(...xs) - x), height = Math.max(80, Math.max(...ys) - y);
  const scale = Math.min(196 / width, 86 / height);
  const positions = new Map(nodes.map((node) => [node.id, {
    x: 120 + (node.x - x - width / 2) * scale,
    y: 62 + (node.y - y - height / 2) * scale,
  }]));
  return <svg viewBox="0 0 240 124" aria-hidden="true" focusable="false">
    {nodes.map(({ id, parent }) => {
      const current = positions.get(id)!, from = positions.get(parent);
      if (!from) return null;
      const middle = (from.x + current.x) / 2;
      return <path key={id} d={`M${from.x} ${from.y} C${middle} ${from.y},${middle} ${current.y},${current.x} ${current.y}`}
        fill="none" stroke="currentColor" strokeWidth="1.7" opacity=".47" />;
    })}
    {nodes.map(({ id, parent }) => {
      const point = positions.get(id)!;
      return <circle key={id} cx={point.x} cy={point.y} r={parent ? 3.6 : 6.3} fill="currentColor" stroke="var(--map-paper)" strokeWidth="2" />;
    })}
  </svg>;
}

export function MindMapLibrary({ initial, standalone = false, busy = false, onCreate, onPage, onInsert }: {
  initial?: SearchResult;
  standalone?: boolean;
  busy?: boolean;
  onCreate?: () => void;
  onPage: (id: string) => void;
  onInsert?: (map: MapData) => void;
}) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<SearchResult | undefined>(initial);
  const [map, setMap] = useState<MapData>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setMap(undefined);
    const load = async () => {
      try {
        if (selected) {
          const result = await api<{ map: MapData }>("workspace_map_item", undefined, {
            id: selected.page_id || "", index: String(selected.index ?? 0), version: String(selected.page_version ?? ""),
          }, controller.signal);
          if (!controller.signal.aborted) setMap(result.map);
        } else {
          const result = await api<{ results: SearchResult[] }>("workspace_search", undefined, { type: "map", q: query }, controller.signal);
          if (!controller.signal.aborted) setItems(result.results);
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError((failure as Error).message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    const timer = window.setTimeout(load, !selected && query ? 180 : 0);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [selected, query]);
  useEffect(() => { if (selected) heading.current?.focus(); }, [selected]);

  return <section className={`map-library ${standalone ? "map-library-workspace" : "map-library-picker"}`} aria-label="Catalogue des cartes mentales">
    {selected ? <>
      <button type="button" className="text-button map-back" onClick={() => { setSelected(undefined); requestAnimationFrame(() => search.current?.focus()); }}>
        <ArrowLeft size={16} /> Toutes les cartes
      </button>
      <header className="map-library-header">
        <h2 ref={heading} tabIndex={-1}>{map?.title || selected.title}</h2>
        <div className="map-library-actions">
          {selected.page_id && <button type="button" className="small-button" onClick={() => onPage(selected.page_id!)}><ArrowUpRight size={16} /> Ouvrir la page source</button>}
          {onInsert && map && <button type="button" className="primary-button" onClick={() => onInsert(map)}><CopyPlus size={16} /> Insérer une copie</button>}
        </div>
      </header>
      {map && (map.nodes.length ? <MindMap data={{ ...map, display: "preview" }} /> : <p className="map-empty">Cette carte est encore vide.</p>)}
    </> : <>
      {standalone && <header className="map-library-header">
        <div><h1>Cartes mentales</h1><p>Retrouve et explore les cartes enregistrées dans tes pages.</p></div>
        {onCreate && <button type="button" className="primary-button" onClick={onCreate} disabled={busy}><Plus size={18} /> {busy ? "Création…" : "Nouvelle carte"}</button>}
      </header>}
      <div className="map-library-toolbar">
        <div className="map-library-search"><Search size={19} aria-hidden="true" /><input ref={search} type="search" aria-label="Rechercher une carte mentale"
          placeholder="Nom, idée ou page…" maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} />
          {query && <button type="button" className="icon-button" aria-label="Effacer la recherche" onClick={() => { setQuery(""); search.current?.focus(); }}><X size={15} /></button>}
        </div>
        <span className="map-library-count" role="status">{loading ? "Recherche…" : `${items.length} carte${items.length === 1 ? "" : "s"}`}</span>
      </div>
      {!loading && !items.length && !error && <div className="map-empty"><GitFork size={24} aria-hidden="true" />
        <p>{query ? "Aucune carte trouvée." : "Tes cartes mentales apparaîtront ici."}</p></div>}
      <div className="map-library-grid" aria-busy={loading}>
        {items.map((item, index) => <button type="button" className="map-tile" key={item.id} onClick={() => setSelected(item)} data-palette={index % 4}>
          <div className="map-tile-art" aria-hidden="true"><MapThumbnail nodes={item.preview} /><span><ArrowUpRight size={16} /></span></div>
          <div className="map-tile-body">
            <strong>{item.title}</strong>
            <small><FileText size={13} aria-hidden="true" />{item.detail}</small>
            {item.idea_count !== undefined && <span className="map-tile-count">{item.idea_count} idée{item.idea_count === 1 ? "" : "s"}</span>}
          </div>
        </button>)}
      </div>
    </>}
    {selected && loading && <p role="status" className="muted">Chargement de la carte…</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
  </section>;
}
