import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Editor } from "@tiptap/core";
import { Download, X } from "lucide-react";
import { AppContext, useApp } from "./context";
import CourseEditor, { type NotesRequest } from "./Editor";
import { maxMindMapProjectBytes, readMindMapProject, saveMindMapFile } from "./mind-map-project";
import { noteMarkdown } from "./notes-markdown";
import { type Doc, safeLink } from "./types";

const empty: Doc = { type: "doc", content: [{ type: "paragraph" }] };
const fileLimit = 32 * 1024 * 1024;
const raster = "image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp";
const fileTypes = { image: raster, gallery: raster, pdf: "application/pdf,.pdf", audio: "audio/*", video: "video/*", file: "", mapLibrary: ".feuillet-map,.json" } as const;
type FileKind = keyof typeof fileTypes;
type NotesPrompt = { kind: Exclude<NotesRequest, "page" | "database">; editor: Editor };

function attachmentData(file: File): Promise<string> {
  const mime = /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|audio\/[a-z\d.+-]+|video\/[a-z\d.+-]+|application\/pdf)$/i.test(file.type)
    ? file.type : "application/octet-stream";
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Une pièce jointe est illisible."));
    reader.onload = () => {
      const result = String(reader.result);
      resolve("data:" + mime + result.slice(result.indexOf(";base64,")));
    };
    reader.readAsDataURL(file);
  });
}

export function VisitorNotes() {
  const base = useApp();
  const [prompt, setPrompt] = useState<NotesPrompt | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null);
  const title = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const zoomDialog = useRef<HTMLDialogElement>(null);
  const data = useRef(empty);
  const assets = useRef(new Map<string, File>());
  const changed = useRef(0);
  const saved = useRef(0);
  const saving = useRef(false);
  const busyFiles = useRef(false);
  const [busy, setBusy] = useState(false);
  const [promptError, setPromptError] = useState("");

  useEffect(() => {
    if (prompt && !dialog.current?.open) dialog.current?.showModal();
  }, [prompt]);
  useEffect(() => {
    if (zoom) zoomDialog.current?.showModal();
  }, [zoom]);
  useEffect(() => {
    const files = assets.current;
    return () => { files.forEach((_file, url) => URL.revokeObjectURL(url)); files.clear(); };
  }, []);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!event.repeat) void save();
      }
    };
    const leave = (event: BeforeUnloadEvent) => {
      if (saved.current === changed.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("keydown", shortcut, true);
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("keydown", shortcut, true);
      window.removeEventListener("beforeunload", leave);
    };
  }, []);

  function update() {
    changed.current++;
    setNotice("");
    setError("");
  }
  async function save() {
    if (saving.current) return;
    saving.current = true;
    setError("");
    const revision = changed.current;
    const doc = data.current;
    const name = title.current?.value.trim() || "Notes";
    setNotice("Préparation du fichier…");
    const included = new Set<string>();
    const scan = (node: Doc) => {
      if (node.type === "notesAttachment" && assets.current.has(node.attrs?.url)) included.add(node.attrs?.url);
      node.content?.forEach(scan);
    };
    scan(doc);
    try {
      const entries: [string, string][] = [];
      for (const url of included) entries.push([url, await attachmentData(assets.current.get(url)!)]);
      saveMindMapFile(name, ".md", noteMarkdown(doc, new Map(entries)), "text/markdown;charset=utf-8");
      saved.current = revision;
      setNotice(changed.current === revision ? "Fichier Markdown téléchargé." : "Fichier téléchargé. Des modifications sont encore en cours.");
    } catch (cause) {
      setNotice("");
      setError((cause as Error).message);
    } finally { saving.current = false; }
  }

  function request(kind: NotesRequest, editor: Editor) {
    if (kind === "database") {
      editor.chain().focus().insertTable({ rows: 4, cols: 3, withHeaderRow: true }).run();
      return;
    }
    if (kind === "page") {
      editor.chain().focus().setHeading({ level: 2 }).run();
      return;
    }
    setPromptError("");
    setPrompt({ kind, editor });
  }
  function finish(nodes: Doc[]) {
    if (!prompt || prompt.editor.isDestroyed) return false;
    const inserted = prompt.editor.chain().insertContent([...nodes, { type: "paragraph" }]).run();
    if (inserted) {
      dialog.current?.close();
      prompt.editor.commands.focus();
    }
    return inserted;
  }
  function submitLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt) return;
    const form = new FormData(event.currentTarget);
    const target = safeLink(String(form.get("url") || "").trim());
    if (!target || !/^https?:\/\//i.test(target)) {
      setPromptError("Indique une adresse web commençant par https:// ou http://.");
      return;
    }
    const label = String(form.get("label") || "").trim() || (prompt.kind === "form" ? "Ouvrir le formulaire" : target);
    const type = prompt.kind === "bookmark" ? "bookmark" : "buttonLink";
    finish([{ type, attrs: { title: label, label, href: target, metadataHref: target } }]);
  }
  async function submitFiles(files: File[]) {
    if (!prompt || busyFiles.current || !files.length) return;
    setPromptError("");
    if (prompt.kind === "mapLibrary") {
      busyFiles.current = true; setBusy(true);
      try {
        if (files[0].size > maxMindMapProjectBytes) throw new Error("Ce fichier de carte mentale dépasse 32 Mo.");
        finish([{ type: "mindMap", attrs: { map: readMindMapProject(await files[0].text()) } }]);
      } catch (cause) { setPromptError((cause as Error).message); }
      finally { busyFiles.current = false; setBusy(false); }
      return;
    }
    const existing = [...assets.current.values()].reduce((total, file) => total + file.size, 0);
    if (existing + files.reduce((total, file) => total + file.size, 0) > fileLimit) {
      setPromptError("Les fichiers de cette note sont limités à 32 Mo au total.");
      return;
    }
    const parts = files.map(file => {
      const url = URL.createObjectURL(file);
      assets.current.set(url, file);
      return { type: "notesAttachment", attrs: { url, mime: file.type, name: file.name } };
    });
    let nodes: Doc[] = parts;
    if (prompt.kind === "gallery" && parts.length > 1) {
      nodes = [];
      for (let index = 0; index < parts.length; index += 2) {
        const pair = parts.slice(index,index + 2);
        nodes.push(pair.length === 1 ? pair[0] : { type: "columns", content: pair.map(part => ({ type: "column", content: [part] })) });
      }
    }
    if (!finish(nodes)) {
      for (const part of parts) {
        URL.revokeObjectURL(part.attrs.url);
        assets.current.delete(part.attrs.url);
      }
    }
  }

  const fileKind = prompt && Object.hasOwn(fileTypes, prompt.kind) ? prompt.kind as FileKind : null;
  const linkOnly = !!prompt && !fileKind;
  return <AppContext.Provider value={{
    ...base, admin: true, localNotes: true, notify: setNotice,
    zoomImage: (src, name) => setZoom({ src, name: name || "Image" }),
  }}>
    <main className="visitor-notes" aria-label="Prise de notes">
      <div className="notes-toolbar">
        <a href="index.php" className="notes-home">Feuillet</a>
        <input ref={title} aria-label="Nom de la note" placeholder="Sans titre" maxLength={100} onChange={update} />
        <button type="button" className="notes-save" onClick={() => void save()} title="Télécharger en Markdown (Ctrl ou ⌘ + S)">
          <Download size={17} aria-hidden="true" /> Enregistrer
        </button>
      </div>
      {(notice || error) && <div className="notes-message" role={error ? "alert" : "status"}>{error || notice}</div>}
      <div className="notes-sheet">
        <CourseEditor content={empty} admin notes={request} onRequest={request} onChange={doc => { data.current = doc; update(); }} />
      </div>
    </main>
    <dialog ref={dialog} className="notes-dialog" aria-label="Insérer une ressource" onClose={() => setPrompt(null)}>
      {prompt && <div>
        <header><h2>{fileKind ? "Ajouter un fichier" : "Ajouter un lien"}</h2><button type="button" aria-label="Fermer" onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true" /></button></header>
        {fileKind && <>
          <button type="button" className="small-button" disabled={busy} onClick={() => fileInput.current?.click()}>{busy ? "Lecture…" : fileKind === "gallery" ? "Choisir les images" : "Choisir sur cet appareil"}</button>
          <input ref={fileInput} hidden aria-label="Choisir le fichier" type="file" accept={fileTypes[fileKind]} multiple={fileKind === "gallery"}
            onChange={event => { void submitFiles(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />
        </>}
        {(linkOnly || fileKind === "image" || fileKind === "video") && <form className="notes-resource-form" onSubmit={event => {
          if (fileKind === "image") {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const url = safeLink(String(form.get("url") || "").trim());
            if (!/^https:\/\//i.test(url)) { setPromptError("Indique l’adresse HTTPS de l’image."); return; }
            finish([{ type: "image", attrs: { src: url, alt: String(form.get("label") || "") } }]);
          } else submitLink(event);
        }}>
          <label>Adresse web<input autoComplete="url" name="url" type="url" placeholder="https://…" required /></label>
          <label>Texte du lien ou description<input name="label" maxLength={200} /></label>
          <button type="submit" className="notes-save">Insérer</button>
        </form>}
        {promptError && <p role="alert" className="form-error">{promptError}</p>}
      </div>}
    </dialog>
    <dialog ref={zoomDialog} className="notes-image-dialog" aria-label={zoom?.name} onClose={() => setZoom(null)}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      {zoom && <img src={zoom.src} alt={zoom.name} />}
    </dialog>
  </AppContext.Provider>;
}
