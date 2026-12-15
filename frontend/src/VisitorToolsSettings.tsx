import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Page } from "./types";

const tools = [
  ["clock", "Horloge géante", "Horloge et réglages d’affichage sur l’appareil."],
  ["draw", "Roue du destin", "Liste saisie par le visiteur. Les tirages restent dans son navigateur."],
  ["public-maps", "Cartes mentales", "Lecture des pages publiées sélectionnées ci-dessous."],
] as const;
type Tool = (typeof tools)[number][0];
type Mode = "off" | "link" | "menu";
export type VisitorTools = Partial<Record<Tool, Mode>> & { map_pages?: string[] };

export function VisitorToolsSettings({ value, pages, onSave, flushRef }: {
  value?: VisitorTools;
  pages: Page[];
  onSave: (value: VisitorTools) => Promise<void>;
  flushRef: RefObject<(() => Promise<void>) | null>;
}) {
  const [draft, setDraft] = useState<VisitorTools>(value ?? {});
  const [saved, setSaved] = useState<VisitorTools>(value ?? {});
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(false);
  const saving = useRef<Promise<void> | null>(null);
  const selected = draft.map_pages ?? [];
  const visible = pages.filter(page => page.visibility === "public" && page.published_at &&
    page.title.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr")));
  const dirty = draft !== saved;

  useEffect(() => {
    flushRef.current = async () => {
      if (dirty) await save();
    };
    return () => { flushRef.current = null; };
  });

  function save() {
    if (saving.current) return saving.current;
    setBusy(true);
    setError("");
    setNotice(false);
    saving.current = onSave(draft).then(() => {
      setSaved(draft);
      setNotice(true);
    }).catch(error => {
      setError((error as Error).message);
      throw error;
    }).finally(() => {
      saving.current = null;
      setBusy(false);
    });
    return saving.current;
  }
  return <form className="utility-fields" onSubmit={event => {
    event.preventDefault();
    void save().catch(() => {});
  }}>
    {tools.map(([id, title, description]) => <div key={id} className="utility-tool-setting">
      <label>{title}<small>{description}</small>
        <select value={draft[id] ?? "off"} onChange={event => {
          setDraft(current => ({ ...current, [id]: event.target.value as Mode })); setNotice(false);
        }} disabled={busy}>
          <option value="off">Désactivé pour les visiteurs</option>
          <option value="link">Accessible par lien direct</option>
          <option value="menu">Visible dans le menu Outils</option>
        </select>
      </label>
      {(saved[id] === "link" || saved[id] === "menu") && <a className="small-button" href={`index.php?tool=${id}`} target="_blank" rel="noopener">
        Ouvrir le lien <ArrowUpRight size={16} aria-hidden="true" />
      </a>}
    </div>)}
    {draft["public-maps"] && draft["public-maps"] !== "off" && <fieldset className="utility-map-choice">
      <legend>Pages à proposer dans le catalogue</legend>
      <label>Rechercher une page publiée <input value={query} onChange={event => setQuery(event.target.value)} /></label>
      <div tabIndex={0} role="group" aria-label="Liste des pages publiées">
        {visible.map(page => <label key={page.id}>
          <input type="checkbox" checked={selected.includes(page.id)} disabled={busy || (selected.length >= 100 && !selected.includes(page.id))}
            onChange={event => {
              setDraft(current => ({ ...current, map_pages: event.target.checked
                ? [...selected, page.id] : selected.filter(id => id !== page.id) }));
              setNotice(false);
            }} /> {page.title}
        </label>)}
        {!visible.length && <small>Aucune page publiée trouvée.</small>}
      </div>
      <small>{selected.length} page{selected.length === 1 ? "" : "s"} sélectionnée{selected.length === 1 ? "" : "s"}</small>
    </fieldset>}
    <div className="utility-actions">
      <button className="utility-primary" disabled={!dirty || busy}>{busy ? "Enregistrement…" : "Appliquer les accès visiteurs"}</button>
      {notice && <span role="status">Accès visiteurs enregistrés.</span>}
    </div>
    {error && <p role="alert" className="utility-error">{error}</p>}
  </form>;
}
