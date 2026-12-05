import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, CopyPlus, GitFork, Plus, Search } from "lucide-react";
import { MindMap } from "./MindMap";
import type { MapData } from "./mind-map-model";
import { api } from "./types";
import type { SearchResult } from "./PageSearch";

export function MindMapLibrary({ initial, onCreate, onPage, onInsert }: {
  initial?: SearchResult;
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

  return <div className="map-library">
    {selected ? <>
      <div className="map-library-actions">
        <button type="button" className="text-button" onClick={() => setSelected(undefined)}><ArrowLeft size={16} /> Toutes les cartes</button>
        {selected.page_id && <button type="button" className="small-button" onClick={() => onPage(selected.page_id!)}><ArrowUpRight size={16} /> Ouvrir la page source</button>}
        {onInsert && map && <button type="button" className="primary-button" onClick={() => onInsert(map)}><CopyPlus size={16} /> Insérer une copie</button>}
      </div>
      <h3 ref={heading} tabIndex={-1}>{map?.title || selected.title}</h3>
      {map && (map.nodes.length ? <MindMap data={{ ...map, display: "preview" }} /> : <p className="muted">Cette carte est encore vide.</p>)}
    </> : <>
      <div className="map-library-actions">
        <label className="map-library-search"><Search size={16} /><input type="search" aria-label="Rechercher une carte mentale"
          placeholder="Nom ou idée de la carte…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        {onCreate && <button type="button" className="primary-button" onClick={onCreate}><Plus size={16} /> Nouvelle carte</button>}
      </div>
      {!loading && !items.length && !error && <p className="muted">{query ? "Aucune carte trouvée." : "Tes cartes mentales apparaîtront ici."}</p>}
      <div className="map-library-grid" aria-busy={loading}>
        {items.map((item) => <button type="button" key={item.id} onClick={() => setSelected(item)}>
          <span className="map-library-icon"><GitFork size={21} /></span>
          <span><strong>{item.title}</strong><small>{item.detail}</small></span><ArrowUpRight size={16} />
        </button>)}
      </div>
    </>}
    {loading && <p role="status" className="muted">Chargement des cartes…</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
  </div>;
}
