import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUpRight } from "lucide-react";

const tools = [
  ["calendar", "Calendrier", "Consulter uniquement les événements publiés par l’administrateur."],
  ["screens", "Écrans de projection", "Un écran enregistré sur l’appareil du visiteur, avec horloge, consignes, tableau, agenda et compteur manuel."],
  ["clock", "Horloge géante", "Horloge, consignes et réglages d’affichage sur l’appareil."],
  ["draw", "Roue du destin", "Liste saisie par le visiteur. Les tirages restent dans son navigateur."],
  ["notes", "Prise de notes", "Éditeur dans le navigateur, avec export Markdown."],
  ["public-maps", "Cartes mentales", "Création locale, reprise par fichier et exports PDF et Markdown."],
] as const;
type Tool = (typeof tools)[number][0];
type Mode = "off" | "link" | "menu";
export type VisitorTools = Partial<Record<Tool, Mode>>;

export function VisitorToolsSettings({ value, onSave, flushRef }: {
  value?: VisitorTools;
  onSave: (value: VisitorTools) => Promise<void>;
  flushRef: RefObject<(() => Promise<void>) | null>;
}) {
  const [draft, setDraft] = useState<VisitorTools>(value ?? {});
  const [saved, setSaved] = useState<VisitorTools>(value ?? {});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(false);
  const saving = useRef<Promise<void> | null>(null);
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
    <div className="utility-actions">
      <button className="utility-primary" disabled={!dirty || busy}>{busy ? "Enregistrement…" : "Appliquer les accès visiteurs"}</button>
      {notice && <span role="status">Accès visiteurs enregistrés.</span>}
    </div>
    {error && <p role="alert" className="utility-error">{error}</p>}
  </form>;
}
