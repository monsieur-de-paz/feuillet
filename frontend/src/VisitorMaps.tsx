import { useEffect, useRef, useState } from "react";
import { FolderOpen, GitFork, Plus } from "lucide-react";
import { MindMap } from "./MindMap";
import { makeMap, type MapData } from "./mind-map-model";
import {
  maxMindMapProjectBytes, mindMapMarkdown, mindMapProjectExtension, normalizePortableMap, portableMindMap,
  readMindMapProject, saveMindMapFile, writeMindMapProject,
} from "./mind-map-project";
import { openVisitorMapDraft, type VisitorMapDraft } from "./visitor-map-draft";

const newMap = () => portableMindMap(makeMap());
type SaveState = "opening" | "ready" | "saving" | "saved" | "restored" | "unavailable" | "conflict";
const saveMessages: Record<SaveState, string> = {
  opening: "Recherche de ta carte dans ce navigateur…",
  ready: "Sauvegarde automatique dans ce navigateur.",
  saving: "Enregistrement de la carte…",
  saved: "Carte sauvegardée dans ce navigateur.",
  restored: "Dernière carte retrouvée dans ce navigateur.",
  unavailable: "Sauvegarde automatique indisponible. Télécharge le fichier pour conserver ta carte.",
  conflict: "Un autre onglet a enregistré une carte plus récente. Télécharge la carte de cet onglet pour la conserver.",
};

export function VisitorMaps() {
  const [map, setMap] = useState(newMap);
  const [key, setKey] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("opening");
  const [pending, setPending] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const unexported = useRef(false);
  const saveStatus = useRef<SaveState>("opening");
  const storage = useRef<VisitorMapDraft | null>(null);
  const revision = useRef(0);
  const queued = useRef<MapData | null | undefined>(undefined);
  const writing = useRef(false);

  function status(next: SaveState) {
    saveStatus.current = next;
    setSaveState(next);
  }

  useEffect(() => {
    let active = true;
    void openVisitorMapDraft(new URL(".", document.baseURI).pathname).then(async connection => {
      if (!active) {
        connection.close();
        return;
      }
      storage.current = connection;
      const record = await connection.read();
      if (!active) return;
      revision.current = record.revision;
      if (record.map === null) {
        status("ready");
        return;
      }
      try {
        setMap(normalizePortableMap(record.map));
        unexported.current = true;
        status("restored");
      } catch {
        setError("La carte sauvegardée est illisible. Tu peux créer une carte ou ouvrir un fichier.");
        status("ready");
      }
    }).catch(() => {
      if (active) {
        storage.current?.close();
        storage.current = null;
        status("unavailable");
      }
    });

    const beforeUnload = (event: BeforeUnloadEvent) => {
      const state = saveStatus.current;
      if (state !== "saving" && !(unexported.current && (state === "unavailable" || state === "conflict"))) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      active = false;
      storage.current?.close();
      storage.current = null;
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, []);

  function saveLocally(next: MapData) {
    if (!storage.current || saveStatus.current === "conflict") return;
    queued.current = next.nodes.length ? next : null;
    if (!writing.current) void persist();
  }

  async function persist() {
    const connection = storage.current;
    if (!connection) return;
    writing.current = true;
    status("saving");
    try {
      while (queued.current !== undefined) {
        const next = queued.current;
        queued.current = undefined;
        const saved = await connection.save(revision.current, next);
        if (storage.current !== connection) return;
        if (saved === null) {
          status("conflict");
          return;
        }
        revision.current = saved;
        if (queued.current === undefined) status(next === null ? "ready" : "saved");
      }
    } catch {
      if (storage.current === connection) status("unavailable");
    } finally {
      writing.current = false;
    }
  }

  function editDraft(next: MapData) {
    unexported.current = true;
    saveLocally(next);
  }

  function open(next: MapData) {
    setMap(next);
    setKey(current => current + 1);
    setPending(null);
    setError("");
    // A project opened from a file already has a separate copy.
    unexported.current = false;
    saveLocally(next);
  }

  function replace(next: MapData) {
    if (unexported.current) setPending(next);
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
      unexported.current = false;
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
        <p>Crée ta carte ici. Télécharge le fichier de projet pour l’ouvrir sur un autre appareil.</p>
        <p className="portable-maps-save" role="status">{saveMessages[saveState]}</p>
      </div>
      <div className="utility-actions">
        <input ref={input} hidden type="file" accept=".feuillet-map,.json,application/json"
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void openFile(file);
          }} />
        <button type="button" className="small-button" disabled={loading || saveState === "opening"} onClick={() => input.current?.click()}>
          <FolderOpen size={17} aria-hidden="true" /> {loading ? "Lecture du fichier…" : "Ouvrir un fichier de projet"}
        </button>
        {map.nodes.length > 0 && <button type="button" className="small-button" disabled={loading}
          onClick={() => replace(newMap())}>
          <Plus size={17} aria-hidden="true" /> Nouvelle carte
        </button>}
      </div>
    </div>
    {error && <p className="utility-error" role="alert">{error}</p>}
    {pending && <section className="utility-panel portable-maps-replace" aria-label="Remplacer la carte">
      <p>Télécharge la carte ouverte si tu veux en garder une copie avant de la remplacer.</p>
      <div className="utility-actions">
        <button type="button" className="utility-primary" onClick={() => open(pending)}>Remplacer la carte ouverte</button>
        <button type="button" className="small-button" onClick={() => setPending(null)}>Annuler</button>
      </div>
    </section>}
    {saveState !== "opening" && <MindMap key={key} data={map} onChange={next => {
      const edited = portableMindMap(next);
      setMap(edited);
      editDraft(edited);
    }} portable={{
      downloadProject,
      downloadMarkdown: current => saveMindMapFile(current.title, ".md", mindMapMarkdown(current), "text/markdown;charset=utf-8"),
      saveDraft: editDraft,
    }} />}
  </main>;
}
