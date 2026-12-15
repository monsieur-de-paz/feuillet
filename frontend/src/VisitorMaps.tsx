import { useEffect, useRef, useState } from "react";
import { FolderOpen, GitFork, Plus } from "lucide-react";
import { MindMap } from "./MindMap";
import { makeMap, type MapData } from "./mind-map-model";
import {
  maxMindMapProjectBytes, mindMapMarkdown, mindMapProjectExtension, portableMindMap,
  readMindMapProject, saveMindMapFile, writeMindMapProject,
} from "./mind-map-project";

export function VisitorMaps() {
  const [map, setMap] = useState(() => portableMindMap(makeMap()));
  const [key, setKey] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const unsaved = useRef(false);
  function markDirty(value: boolean) {
    unsaved.current = value;
    setDirty(value);
  }

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  function open(next: MapData) {
    setMap(next);
    setKey(current => current + 1);
    setPending(null);
    setError("");
    markDirty(false);
  }

  function replace(next: MapData) {
    if (unsaved.current) setPending(next);
    else open(next);
  }

  async function openFile(file: File) {
    setPending(null);
    setLoading(true);
    setError("");
    try {
      if (file.size > maxMindMapProjectBytes) throw new Error("Le fichier dépasse la limite de 32 Mo.");
      replace(readMindMapProject(await file.text()));
    } catch (error) {
      setError(error instanceof SyntaxError ? "Choisis un fichier de projet téléchargé depuis l’atelier Feuillet." : (error as Error).message);
    } finally { setLoading(false); }
  }

  function downloadProject(current: MapData) {
    try {
      saveMindMapFile(current.title, mindMapProjectExtension, writeMindMapProject(current), "application/json");
      markDirty(false);
      return "Fichier de projet téléchargé.";
    } catch {
      return "Impossible de télécharger cette carte. Vérifie le nombre d’idées et les liaisons.";
    }
  }

  return <main className="utility-workspace portable-maps-workspace">
    <div className="portable-maps-header">
      <div>
        <span className="utility-emblem"><GitFork aria-hidden="true" /></span>
        <h1>Atelier de cartes mentales</h1>
        <p>Crée ta carte ici. Télécharge le fichier de projet pour la reprendre plus tard.</p>
      </div>
      <div className="utility-actions">
        <input ref={input} hidden type="file" accept=".feuillet-map,.json,application/json"
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void openFile(file);
          }} />
        <button type="button" className="small-button" disabled={loading} onClick={() => input.current?.click()}>
          <FolderOpen size={17} aria-hidden="true" /> {loading ? "Lecture du fichier…" : "Ouvrir un fichier de projet"}
        </button>
        {map.nodes.length > 0 && <button type="button" className="small-button" disabled={loading}
          onClick={() => replace(portableMindMap(makeMap()))}>
          <Plus size={17} aria-hidden="true" /> Nouvelle carte
        </button>}
      </div>
    </div>
    {error && <p className="utility-error" role="alert">{error}</p>}
    {pending && <section className="utility-panel portable-maps-replace" aria-label="Remplacer la carte">
      <p>La carte ouverte contient des modifications. Télécharge-la pour les conserver avant de la remplacer.</p>
      <div className="utility-actions">
        <button type="button" className="utility-primary" onClick={() => open(pending)}>Remplacer la carte ouverte</button>
        <button type="button" className="small-button" onClick={() => setPending(null)}>Annuler</button>
      </div>
    </section>}
    <MindMap key={key} data={map} onChange={next => { setMap(portableMindMap(next)); markDirty(true); }}
      portable={{
        downloadProject,
        downloadMarkdown: current => saveMindMapFile(current.title, ".md", mindMapMarkdown(current), "text/markdown;charset=utf-8"),
      }} />
  </main>;
}
