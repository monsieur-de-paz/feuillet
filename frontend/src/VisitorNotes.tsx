import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Editor } from "@tiptap/core";
import { Columns3, Download, Plus, SlidersHorizontal, X } from "lucide-react";
import { AppContext, useApp } from "./context";
import CourseEditor, { type NotesRequest } from "./Editor";
import { saveMindMapFile } from "./mind-map-project";
import { noteMarkdown } from "./notes-markdown";
import { noteImageFormats, prepareNoteImage } from "./note-image";
import { openNotesStorage, type NoteDraft, type NotesWorkspace, type NotesStorage } from "./visitor-notes-draft";
import { emptyDoc, type Doc, safeLink } from "./types";

type SaveState = "opening" | "ready" | "saving" | "saved" | "unavailable" | "conflict";
const saveMessages: Record<SaveState, string> = {
  opening: "Ouverture des brouillons…",
  ready: "Brouillons enregistrés dans ce navigateur",
  saving: "Enregistrement local…",
  saved: "Brouillons enregistrés dans ce navigateur",
  unavailable: "Sauvegarde locale indisponible. Télécharge les notes que tu veux conserver.",
  conflict: "Un autre onglet du navigateur a enregistré une version plus récente. Télécharge tes modifications avant de recharger.",
};

function newNote(): NoteDraft {
  return { id: crypto.randomUUID(), title: "", doc: emptyDoc };
}
function blankWorkspace(): NotesWorkspace {
  const note = newNote();
  return { tabs: [note], active: note.id, panes: [note.id], split: false };
}
function restoreWorkspace(value: NotesWorkspace | null): NotesWorkspace {
  if (!value || !Array.isArray(value.tabs) || !value.tabs.length) return blankWorkspace();
  const tabs = value.tabs.filter(note => note && typeof note.id === "string" && typeof note.title === "string" &&
    /^[a-f0-9-]{36}$/i.test(note.id) && note.doc?.type === "doc" && Array.isArray(note.doc.content));
  if (!tabs.length) return blankWorkspace();
  const ids = new Set(tabs.map(tab => tab.id));
  const active = ids.has(value.active) ? value.active : tabs[0].id;
  const panes = (Array.isArray(value.panes) ? value.panes : []).filter(id => ids.has(id));
  return { tabs, active, panes: [...new Set([active, ...panes])].slice(0, 3), split: value.split === true && tabs.length > 1 };
}
function noteLabel(note: NoteDraft, index: number) {
  return note.title.trim() || (index ? `Sans titre ${index + 1}` : "Sans titre");
}

function withPane(workspace: NotesWorkspace, id: string): string[] {
  if (workspace.panes.includes(id)) return workspace.panes;
  if (workspace.panes.length < 3) return [...workspace.panes, id];
  const active = workspace.panes.indexOf(workspace.active);
  return workspace.panes.map((pane, index) => index === (active < 0 ? 2 : active) ? id : pane);
}

export function VisitorNotes() {
  const [workspace, setWorkspace] = useState(blankWorkspace);
  const latest = useRef(workspace);
  const storage = useRef<NotesStorage | null>(null);
  const revision = useRef(0);
  const queued = useRef<NotesWorkspace | null>(null);
  const writing = useRef(false);
  const statusRef = useRef<SaveState>("opening");
  const [status, setStatus] = useState<SaveState>("opening");
  const [download, setDownload] = useState("");
  const [closing, setClosing] = useState<string | null>(null);
  const dirty = useRef(new Set<string>());
  const tabButtons = useRef(new Map<string, HTMLButtonElement>());
  const closeDialog = useRef<HTMLDialogElement>(null);

  function saveState(next: SaveState) {
    statusRef.current = next;
    setStatus(next);
  }
  useEffect(() => {
    let alive = true;
    const directory = new URL(".", document.baseURI).pathname;
    void openNotesStorage(directory).then(async connection => {
      if (!alive) { connection.close(); return; }
      storage.current = connection;
      const record = await connection.read();
      if (!alive) return;
      revision.current = record.revision;
      const restored = restoreWorkspace(record.workspace);
      latest.current = restored;
      setWorkspace(restored);
      saveState(record.workspace ? "saved" : "ready");
    }).catch(() => {
      if (!alive) return;
      storage.current?.close();
      storage.current = null;
      saveState("unavailable");
    });

    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!event.repeat && statusRef.current !== "opening") exportNote(latest.current.active);
      }
    };
    const leave = (event: BeforeUnloadEvent) => {
      const current = statusRef.current;
      if (current !== "saving" && !(dirty.current.size && (current === "unavailable" || current === "conflict"))) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("keydown", shortcut, true);
    window.addEventListener("beforeunload", leave);
    return () => {
      alive = false;
      storage.current?.close();
      storage.current = null;
      window.removeEventListener("keydown", shortcut, true);
      window.removeEventListener("beforeunload", leave);
    };
  }, []);

  useEffect(() => {
    if (closing && !closeDialog.current?.open) closeDialog.current?.showModal();
  }, [closing]);

  async function persist() {
    const connection = storage.current;
    if (!connection) return;
    writing.current = true;
    saveState("saving");
    try {
      while (queued.current) {
        const next = queued.current;
        queued.current = null;
        const saved = await connection.save(revision.current, next);
        if (storage.current !== connection) return;
        if (saved === null) {
          saveState("conflict");
          return;
        }
        revision.current = saved;
      }
      dirty.current.clear();
      saveState("saved");
    } catch {
      if (storage.current === connection) saveState("unavailable");
    } finally { writing.current = false; }
  }

  function change(next: NotesWorkspace) {
    latest.current = next;
    setWorkspace(next);
    if (!storage.current || statusRef.current === "conflict") return;
    queued.current = next;
    if (!writing.current) void persist();
  }

  function update(id: string, patch: Partial<NoteDraft>) {
    const current = latest.current;
    if (!current.tabs.some(note => note.id === id)) return;
    dirty.current.add(id);
    setDownload("");
    change({ ...current, tabs: current.tabs.map(note => note.id === id ? { ...note, ...patch } : note) });
  }

  function exportNote(id: string) {
    const note = latest.current.tabs.find(item => item.id === id);
    if (!note) return;
    try {
      saveMindMapFile(note.title.trim() || "Notes", ".md", noteMarkdown(note.doc), "text/markdown;charset=utf-8");
      dirty.current.delete(id);
      setDownload(`Fichier Markdown téléchargé · ${note.title.trim() || "Sans titre"}`);
    } catch {
      setDownload("Impossible de télécharger cette note.");
    }
  }

  function activate(id: string, scroll = false) {
    const current = latest.current;
    if (id !== current.active) {
      change({ ...current, active: id, panes: current.split ? withPane(current,id) : current.panes });
    }
    if (scroll) requestAnimationFrame(() => {
      tabButtons.current.get(id)?.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (latest.current.split && matchMedia("(max-width: 860px)").matches)
        document.getElementById(`notes-panel-${id}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  function addNote() {
    const current = latest.current;
    const note = newNote();
    change({ ...current, tabs: [...current.tabs, note], active: note.id,
      panes: current.split ? withPane(current,note.id) : current.panes });
    activate(note.id, true);
    requestAnimationFrame(() => document.getElementById(`notes-title-${note.id}`)?.focus());
  }

  function requestClose(id: string) {
    const note = latest.current.tabs.find(item => item.id === id);
    if (!note) return;
    if (!note.title.trim() && JSON.stringify(note.doc) === JSON.stringify(emptyDoc)) removeNote(id);
    else setClosing(id);
  }

  function removeNote(id: string) {
    const current = latest.current;
    const index = current.tabs.findIndex(note => note.id === id);
    if (index < 0) return;
    const tabs = current.tabs.filter(note => note.id !== id);
    dirty.current.delete(id);
    if (!tabs.length) change(blankWorkspace());
    else {
      const active = current.active === id ? tabs[Math.min(index, tabs.length - 1)].id : current.active;
      const panes = current.panes.filter(pane => pane !== id);
      if (!panes.includes(active)) {
        if (panes.length === 3) panes.pop();
        panes.push(active);
      }
      change({ tabs, active, panes, split: current.split && tabs.length > 1 });
    }
    setClosing(null);
    requestAnimationFrame(() => tabButtons.current.get(latest.current.active)?.focus());
  }

  function toggleSplit() {
    const current = latest.current;
    if (current.tabs.length < 2) return;
    const panes = current.split || current.panes.length > 1 ? withPane(current,current.active) :
      [current.active, ...current.tabs.filter(note => note.id !== current.active).slice(0, 2).map(note => note.id)];
    change({ ...current, split: !current.split, panes });
    if (!current.split) activate(current.active, true);
  }

  function togglePane(id: string) {
    const current = latest.current;
    if (current.panes.includes(id)) {
      if (current.panes.length <= 1) return;
      const panes = current.panes.filter(pane => pane !== id);
      change({ ...current, panes, active: id === current.active ? panes[0] : current.active });
    } else if (current.panes.length < 3) {
      change({ ...current, panes: [...current.panes, id] });
    }
  }

  function handleTabKeys(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const { tabs } = latest.current;
    const next = event.key === "ArrowRight" ? (index + 1) % tabs.length :
      event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length :
      event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
    if (next >= 0) {
      event.preventDefault();
      activate(tabs[next].id, true);
      tabButtons.current.get(tabs[next].id)?.focus({ preventScroll: true });
    } else if (event.key === "Delete") {
      event.preventDefault();
      requestClose(tabs[index].id);
    }
  }

  const { tabs, active, panes, split } = workspace;
  const shown = split ? tabs.filter(note => panes.includes(note.id)) : tabs.filter(note => note.id === active);
  const paneLayout = split && shown.length > 1;
  const activeName = noteLabel(tabs.find(note => note.id === active)!, tabs.findIndex(note => note.id === active));
  return <main className="visitor-notes" aria-label="Prise de notes" data-split={paneLayout}>
    <header className="notes-toolbar">
      <div className="notes-toolbar-main">
        <a href="index.php" className="notes-home">Feuillet</a>
        <span className="notes-draft-status" role="status" data-state={status}>{saveMessages[status]}</span>
        <button type="button" className="notes-save" disabled={status === "opening"}
          onClick={() => exportNote(active)} aria-label={`Enregistrer la note ${activeName}`}
          title="Télécharger la note active en Markdown (Ctrl ou ⌘ + S)">
          <Download size={17} aria-hidden="true" /> Enregistrer
        </button>
      </div>
      {status !== "opening" && <div className="notes-tabbar">
        <div className="notes-tabs" role="tablist" aria-label="Notes ouvertes">
          {tabs.map((note,index) => {
            const label = noteLabel(note,index);
            return <div key={note.id} className="notes-tab-item" role="presentation" data-active={note.id === active}
              data-pane={split && panes.includes(note.id)}>
              <button type="button" id={`notes-tab-${note.id}`} role="tab" aria-selected={note.id === active}
                aria-controls={`notes-panel-${note.id}`} tabIndex={note.id === active ? 0 : -1}
                title={label} ref={element => { if (element) tabButtons.current.set(note.id,element); else tabButtons.current.delete(note.id); }}
                onKeyDown={event => handleTabKeys(event,index)} onClick={() => activate(note.id,true)}>
                {label}
              </button>
              <button type="button" className="notes-tab-close" aria-label={`Fermer la note ${label}`} tabIndex={-1}
                onClick={() => requestClose(note.id)}><X size={14} aria-hidden="true" /></button>
            </div>;
          })}
        </div>
        <button type="button" className="notes-tool-icon" aria-label="Nouvelle note" title="Nouvelle note" onClick={addNote}>
          <Plus size={19} aria-hidden="true" />
        </button>
        <button type="button" className="notes-tool-icon" aria-label="Afficher les notes côte à côte" title="Afficher les notes côte à côte"
          aria-pressed={split} disabled={tabs.length < 2} onClick={toggleSplit}>
          <Columns3 size={18} aria-hidden="true" />
        </button>
        {split && <details className="notes-pane-picker">
          <summary className="notes-tool-icon" aria-label="Choisir les notes affichées" title="Choisir les notes affichées">
            <SlidersHorizontal size={17} aria-hidden="true" />
          </summary>
          <div className="notes-pane-popover">
            <strong>Notes affichées côte à côte</strong>
            <small>{panes.length} sur 3</small>
            {tabs.map((note,index) => <label key={note.id}>
              <input type="checkbox" checked={panes.includes(note.id)}
                disabled={panes.includes(note.id) ? panes.length <= 1 : panes.length >= 3}
                onChange={() => togglePane(note.id)} />
              <span>{noteLabel(note,index)}</span>
            </label>)}
          </div>
        </details>}
      </div>}
    </header>
    {download && <div className="notes-message" role="status">{download}</div>}
    {status !== "opening" && tabs.filter(note => !shown.includes(note)).map(note =>
      <div key={note.id} id={`notes-panel-${note.id}`} role="tabpanel" aria-labelledby={`notes-tab-${note.id}`} hidden />
    )}
    {status !== "opening" && <div className="notes-panes" style={paneLayout ? { gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` } : undefined}>
      {shown.map(note => <NoteSheet key={note.id} note={note}
        onUpdate={patch => update(note.id,patch)} onActivate={() => activate(note.id)}
        onNotice={setDownload} selected={note.id === active} />)}
    </div>}
    <dialog ref={closeDialog} className="notes-dialog" aria-label="Fermer la note" onClose={() => setClosing(null)}>
      <div>
        <header><h2>Fermer cette note ?</h2><button type="button" aria-label="Annuler" onClick={() => closeDialog.current?.close()}><X size={20} aria-hidden="true" /></button></header>
        <p>Cette action retire le brouillon de ce navigateur.</p>
        <div className="notes-close-actions">
          <button type="button" className="notes-save" onClick={() => { if (closing) exportNote(closing); }}>Télécharger la note</button>
          <button type="button" className="notes-save" onClick={() => {
            const id = closing;
            closeDialog.current?.close();
            if (id) removeNote(id);
          }}>Fermer la note</button>
        </div>
      </div>
    </dialog>
  </main>;
}

type NotesPrompt = { kind: NotesRequest; editor: Editor };

function NoteSheet({ note, selected, onUpdate, onActivate, onNotice }: {
  note: NoteDraft;
  selected: boolean;
  onUpdate: (patch: Partial<NoteDraft>) => void;
  onActivate: () => void;
  onNotice: (message: string) => void;
}) {
  const base = useApp();
  const [prompt, setPrompt] = useState<NotesPrompt | null>(null);
  const [promptError, setPromptError] = useState("");
  const [preparing, setPreparing] = useState(false);
  const imageJob = useRef(0);
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const zoomDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (prompt && !dialog.current?.open) dialog.current?.showModal();
  }, [prompt]);
  useEffect(() => {
    if (zoom) zoomDialog.current?.showModal();
  }, [zoom]);

  function request(kind: NotesRequest, editor: Editor) {
    imageJob.current++;
    setPreparing(false);
    setPromptError("");
    setPrompt({ kind, editor });
  }

  async function submitResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt || prompt.editor.isDestroyed || preparing) return;
    const job=++imageJob.current;
    const { editor, kind } = prompt;
    const form = new FormData(event.currentTarget);
    const address = String(form.get("url") || "").trim();
    const label = String(form.get("label") || "").trim();
    const target = address ? safeLink(address) : "";
    const file = form.get("image-file");
    setPromptError("");
    try {
      let node: Doc;
      if (kind === "image") {
        const picked = file instanceof File && file.size > 0;
        if (!picked && !target.startsWith("https://")) throw new Error("Choisis une image ou indique son adresse HTTPS.");
        if (picked) setPreparing(true);
        const src = picked ? await prepareNoteImage(file) : target;
        node = { type: "image", attrs: { src, alt: label } };
      } else {
        if (!/^https?:\/\//i.test(target)) throw new Error("Indique une adresse web commençant par https:// ou http://.");
        node = { type: "bookmark", attrs: { title: label || target, href: target, metadataHref: target } };
      }
      if (job === imageJob.current && !editor.isDestroyed &&
          editor.chain().insertContent([node, { type: "paragraph" }]).run()) {
        dialog.current?.close();
        editor.commands.focus();
      }
    } catch (error) {
      if (job === imageJob.current) setPromptError((error as Error).message);
    } finally {
      if (job === imageJob.current) setPreparing(false);
    }
  }

  return <AppContext.Provider value={{
    ...base, admin: true, localNotes: true, notify: onNotice,
    zoomImage: (src, name) => setZoom({ src, name: name || "Image" }),
  }}>
    <article id={`notes-panel-${note.id}`} role="tabpanel" aria-labelledby={`notes-tab-${note.id}`}
      className="notes-sheet" data-active={selected} onFocusCapture={onActivate} onPointerDownCapture={onActivate}>
      <input id={`notes-title-${note.id}`} className="notes-title" aria-label="Nom de la note" placeholder="Sans titre" maxLength={100}
        value={note.title} onChange={event => onUpdate({ title: event.target.value })} />
      <CourseEditor content={note.doc} admin notes={request} onChange={doc => onUpdate({ doc })} />
    </article>
    <dialog ref={dialog} className="notes-dialog" aria-label="Insérer une ressource" onClose={() => { imageJob.current++; setPrompt(null); }}>
      {prompt && <div>
        <header><h2>{prompt.kind === "image" ? "Ajouter une image" : "Ajouter un lien"}</h2>
          <button type="button" aria-label="Fermer" onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true" /></button>
        </header>
        <form className="notes-resource-form" onSubmit={submitResource}>
          {prompt.kind === "image" && <label>Image de cet appareil<input name="image-file" type="file" accept={noteImageFormats} disabled={preparing} /></label>}
          <label>{prompt.kind === "image" ? "Ou adresse de l’image" : "Adresse web"}
            <input autoComplete="url" name="url" type="url" placeholder="https://…" required={prompt.kind === "link"} disabled={preparing} />
          </label>
          <label>{prompt.kind === "image" ? "Description de l’image" : "Texte du lien"}<input name="label" maxLength={200} disabled={preparing} /></label>
          <button type="submit" className="notes-save" disabled={preparing}>{preparing ? "Préparation locale…" : "Insérer"}</button>
        </form>
        {promptError && <p role="alert" className="form-error">{promptError}</p>}
      </div>}
    </dialog>
    <dialog ref={zoomDialog} className="notes-image-dialog" aria-label={zoom?.name} onClose={() => setZoom(null)}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      {zoom && <img src={zoom.src} alt={zoom.name} />}
    </dialog>
  </AppContext.Provider>;
}
