import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, CalendarDays, Clock3, Code2, Hash, Image, List, Play, Table2, Type, Upload, Video, X, Plus } from "lucide-react";
import { api, fileUrl, thumbUrl, uploadLibraryFile, type FileRecord } from "./types";
import { HtmlFrame, OnlineVideoForm, safeVideoPlayback, type VideoSource } from "./ExternalEmbed";
import { bentoMaxHeight, type BentoRect, type BentoSizeHint } from "./bento-layout";
import { ScreenList, ScreenListFields, newScreenListItem, type ListFormat, type ScreenListItem } from "./ScreenList";
import type { TileAppearance } from "./screen-appearance";
import type { SearchResult } from "./PageSearch";

type WidgetBase = { id: string; title: string; wide: boolean; grid?: BentoRect; appearance?: TileAppearance };
const imageShapes = { original: "Originale", circle: "Ronde", app: "Icône d’application", square: "Carrée" } as const;
type ImageShape = keyof typeof imageShapes;
export type CalendarEntry = { date: string; time: string; label: string };
export type ContentWidget = WidgetBase & ({ kind: "text"; text: string } | { kind: "table"; rows: string[][] });
type Alignment = "start" | "center" | "end";
export type ScreenWidget = ContentWidget | (WidgetBase & (
  { kind: "clock"; seconds: boolean; date: boolean } |
  { kind: "image"; file: string; alt: string; shape?: ImageShape; fit?: "contain" | "cover"; size?: number } |
  { kind: "video"; source: "online" | "file"; file: string; fileName: string; online: VideoSource | null } |
  { kind: "embed"; code: string; auto: boolean } |
  { kind: "agenda"; events: CalendarEntry[] } |
  { kind: "sessions"; remaining: number; completed?: number; classId: string; alignX?: Alignment; alignY?: Alignment } |
  { kind: "list"; format: ListFormat; items: ScreenListItem[] }
));
export type ClassCount = { id: string; label: string; school: string; year: number; remaining: number; completed?: number; total: number };

export const widgetTypes = {
  clock: { label: "Horloge", detail: "Heure et date", icon: Clock3, tone: "mint", w: 6, h: 4, local: true },
  text: { label: "Texte", detail: "Consignes ou annonces", icon: Type, tone: "lilac", w: 6, h: 3, local: true },
  list: { label: "Liste", detail: "Puces, numéros, lettres ou cases à cocher", icon: List, tone: "mint", w: 6, h: 4, local: true },
  table: { label: "Tableau", detail: "Données en lignes et colonnes", icon: Table2, tone: "blue", w: 8, h: 4, local: true },
  agenda: { label: "Agenda", detail: "Événements et horaires", icon: CalendarDays, tone: "peach", w: 6, h: 4, local: true },
  sessions: { label: "Séances restantes", detail: "Compteur manuel ou par classe", icon: Hash, tone: "yellow", w: 4, h: 3, local: true },
  image: { label: "Image", detail: "Bibliothèque et cadrage", icon: Image, tone: "rose", w: 6, h: 4, local: false },
  video: { label: "Vidéo", detail: "Fichier ou lecteur en ligne", icon: Video, tone: "peach", w: 8, h: 5, local: false },
  embed: { label: "Intégration HTML", detail: "Code fourni par un site", icon: Code2, tone: "blue", w: 8, h: 5, local: false },
};
export const widgetKinds = Object.keys(widgetTypes) as ScreenWidget["kind"][];

export function widgetSizeHint(widget: ScreenWidget): BentoSizeHint {
  const preferred = widgetTypes[widget.kind];
  const base = { id: widget.id, w: preferred.w, h: preferred.h, minWidth: 4 };
  const large = widget.appearance?.textSize === "large";
  switch (widget.kind) {
    case "text": {
      const lines = widget.text.trim().split(/\r?\n/).reduce((total, line) =>
        total + Math.max(1, Math.ceil(line.length / (large ? 34 : 51))), 0);
      return { ...base, w: lines > 7 ? 10 : lines > 3 ? 8 : 6,
        minWidth: lines > 7 ? 8 : 4, h: Math.min(bentoMaxHeight, 2 + Math.ceil(lines / 2)) };
    }
    case "table": {
      const columns = widget.rows[0]?.length ?? 2;
      return { ...base, w: Math.min(12, Math.max(6, columns * 2 + 1)), minWidth: Math.min(12, Math.max(4, columns * 2)),
        h: Math.min(bentoMaxHeight, Math.max(3, 2 + Math.ceil(widget.rows.length / 2))) };
    }
    case "agenda":
      return { ...base, h: Math.min(bentoMaxHeight,Math.max(3, 2 + Math.ceil(widget.events.filter(event => event.label.trim()).length / 2))) };
    case "list": return { ...base, h: Math.min(bentoMaxHeight, Math.max(3, 2 + Math.ceil(widget.items.filter(item => item.text.trim()).length / 2))) };
    case "sessions": return { ...base, minWidth: 4 };
    case "video": return widget.source === "online" && widget.online?.portrait
      ? { ...base, w: 4, h: 6, minWidth: 3 } : { ...base, minWidth: 5 };
    case "embed": return { ...base, minWidth: 6 };
    default: return base;
  }
}

export function makeWidget(kind: ContentWidget["kind"]): ContentWidget;
export function makeWidget(kind: ScreenWidget["kind"]): ScreenWidget;
export function makeWidget(kind: ScreenWidget["kind"]): ScreenWidget {
  const base = { id: crypto.randomUUID(), title: "", wide: kind === "table" };
  switch (kind) {
    case "clock": return { ...base, kind, seconds: false, date: true };
    case "text": return { ...base, kind, text: "" };
    case "table": return { ...base, kind, rows: [["", ""], ["", ""]] };
    case "image": return { ...base, kind, file: "", alt: "", shape: "original", size: 100, fit: "contain" };
    case "video": return { ...base, kind, source: "online", file: "", fileName: "", online: null };
    case "embed": return { ...base, kind, code: "", auto: true };
    case "agenda": return { ...base, kind, events: [{ date: "", time: "", label: "" }] };
    case "list": return { ...base, kind, format: "bullet", items: [newScreenListItem()] };
    case "sessions": return { ...base, kind, remaining: 0, completed: 0, classId: "", alignX: "center", alignY: "center" };
  }
}

const bentoClockFormats = [
  new Intl.DateTimeFormat("fr-FR", {hour:"2-digit",minute:"2-digit"}),
  new Intl.DateTimeFormat("fr-FR", {hour:"2-digit",minute:"2-digit",second:"2-digit"}),
];
const bentoClockDate = new Intl.DateTimeFormat("fr-FR", {weekday:"long",day:"numeric",month:"long"});
function WidgetClock({ seconds, date }: { seconds: boolean; date: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return <div className="screen-widget-clock" data-date={date}>
    <time data-seconds={seconds}>{bentoClockFormats[Number(seconds)].format(now)}</time>
    {date && <span>{bentoClockDate.format(now)}</span>}
  </div>;
}

const agendaDate = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export function WidgetDisplay({ widget, classes = [], presenting = false, onChange }: {
  widget: ScreenWidget; classes?: ClassCount[]; presenting?: boolean; onChange?: (widget: ScreenWidget) => void;
}) {
  switch (widget.kind) {
    case "text": return widget.text.trim()
      ? <p className="screen-widget-text" data-spacious={widget.text.length <= 95 && widget.text.split("\n").length <= 3}>{widget.text}</p>
      : null;
    case "table": return <div className="screen-table-wrap" data-spacious={widget.rows.length > 0 && widget.rows.length <= 4}><table aria-label={widget.title || "Tableau"}><thead><tr>
      {widget.rows[0]?.map((cell, index) => <th key={index} scope="col">{cell || "\u00a0"}</th>)}
    </tr></thead><tbody>{widget.rows.slice(1).map((row, i) => <tr key={i}>
      {row.map((cell, j) => <td key={j}>{cell || "\u00a0"}</td>)}
    </tr>)}</tbody></table></div>;
    case "image": return widget.file
      ? <div className="screen-image-stage">
          <div className="screen-image-frame" data-shape={widget.shape || "original"}
            style={{ "--screen-image-size": `${widget.size ?? 100}%`, "--screen-image-ratio": (widget.size ?? 100) / 100 } as CSSProperties}>
            <img className="screen-widget-image" src={thumbUrl(widget.file, 1280)} data-fit={widget.fit || "contain"} alt={widget.alt} loading="lazy" />
          </div>
        </div>
      : <p className="screen-placeholder">Choisis une image dans la bibliothèque.</p>;
    case "video": return <ScreenVideo key={widget.source + widget.file + (widget.online?.src || "")} widget={widget} presenting={presenting} />;
    case "embed": return <ScreenEmbed key={widget.code} code={widget.code} auto={widget.auto} presenting={presenting} title={widget.title} />;
    case "clock": return <WidgetClock seconds={widget.seconds} date={widget.date} />;
    case "list": return <ScreenList format={widget.format} items={widget.items}
      onItems={onChange ? items => onChange({ ...widget, items }) : undefined} />;
    case "sessions": {
      const match = classes.find(item => item.id === widget.classId);
      const completed = widget.classId ? match ? match.completed ?? match.total - match.remaining : null : widget.completed ?? 0;
      const remaining = widget.classId ? match?.remaining ?? null : widget.remaining;
      const total = (completed ?? 0) + (remaining ?? 0);
      return <div className="screen-session-count" data-align-x={widget.alignX || "center"} data-align-y={widget.alignY || "center"}>
        <dl>
          <div><dt>Faites</dt><dd>{completed ?? "—"}</dd></div>
          <div><dt>Restantes</dt><dd>{remaining ?? "—"}</dd></div>
        </dl>
        {total > 0 && <progress aria-label="Progression des séances" value={completed ?? 0} max={total} />}
        {widget.classId && <span>{match?.label || "Suivi de classe indisponible"}</span>}
      </div>;
    }
    case "agenda": {
      const events = widget.events.filter(event => event.label.trim()).sort((a,b) =>
        (a.date || "9999").localeCompare(b.date || "9999") || a.time.localeCompare(b.time));
      return events.length ? <ul className="screen-agenda" data-spacious={events.length <= 3}>
        {events.map((event,index) => <li key={index}>
          {(event.date || event.time) && <span>{event.date && agendaDate.format(new Date(event.date + "T12:00:00Z"))}{event.date && event.time && " · "}{event.time}</span>}
          <strong>{event.label}</strong>
        </li>)}
      </ul> : <p className="screen-placeholder">Aucun événement renseigné.</p>;
    }
  }
}

function ScreenVideo({ widget, presenting }: { widget: Extract<ScreenWidget, { kind: "video" }>; presenting: boolean }) {
  const [playing, setPlaying] = useState(false);
  const online = widget.source === "online" ? widget.online : null;
  const playback = safeVideoPlayback(online?.url, online?.src, online?.kind);
  const source = widget.source === "file" && widget.file ? fileUrl(widget.file) : playback.src;
  const player = online?.kind === "player";
  const title = widget.title || online?.title || (widget.source === "file" ? widget.fileName : "") || "Vidéo";
  if (!source) return <p className="screen-placeholder">Choisis une vidéo dans les réglages de la carte.</p>;
  const loaded = playing || presenting && player;
  return <div className="screen-media-stage" data-portrait={online?.portrait === true}>
    {!loaded ? <button className="screen-media-trigger" onClick={() => setPlaying(true)}>
      <span className="screen-play-icon"><Play size={23} fill="currentColor" /></span>
      <span><strong>{title}</strong><small>{online?.label || "Lire la vidéo"}</small></span>
    </button> : player ?
      <iframe title={title} src={source} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        allow="fullscreen; encrypted-media; picture-in-picture" /> :
      <video src={source} controls playsInline autoPlay={playing} preload="none" aria-label={title} />}
    {playback.link && <a className="screen-media-link" href={playback.link.href} target="_blank" rel="noopener noreferrer"
      title="Ouvrir chez le fournisseur" aria-label={`Ouvrir ${title} chez le fournisseur`}><ArrowUpRight size={16} /></a>}
  </div>;
}

function ScreenEmbed({ code, title, auto, presenting }: { code: string; title: string; auto: boolean; presenting: boolean }) {
  const [visible, setVisible] = useState(false);
  if (!code.trim()) return <p className="screen-placeholder">Ajoute un code d’intégration dans les réglages de la carte.</p>;
  return <div className="screen-media-stage">
    {visible || presenting && auto ? <HtmlFrame code={code} title={title || "Intégration HTML"} /> :
      <button className="screen-media-trigger" onClick={() => setVisible(true)}>
        <span className="screen-play-icon"><Code2 size={26} /></span><strong>Afficher l’intégration</strong>
      </button>}
  </div>;
}

export function ScreenLibraryPicker({ kind, selected, onSelect }: {
  kind: "image" | "video"; selected: string; onSelect: (id: string, title: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("Recherche…");
      try {
        const response = await api<{results: SearchResult[]}>("workspace_search", undefined, { q: query.trim(), type: kind }, controller.signal);
        if (!controller.signal.aborted) {
          const files = response.results.filter(item => item.file_id);
          setResults(files);
          setStatus(files.length ? "" : kind === "image" ? "Aucune image trouvée." : "Aucune vidéo trouvée.");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("Recherche indisponible.");
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, kind]);
  return <div className="screen-image-picker">
    <label>Rechercher dans la bibliothèque<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    {status && <small role="status">{status}</small>}
    <div>{results.map(item => <button key={item.id} type="button" aria-pressed={item.file_id === selected}
      onClick={() => onSelect(item.file_id!, item.title)}>
      {kind === "image" ? <img alt="" src={thumbUrl(item.file_id!, 96)} loading="lazy" /> : <Video size={22} aria-hidden="true" />}
      <span>{item.title}</span>
    </button>)}</div>
  </div>;
}

export function ScreenUpload({ kind, onFile }: { kind: "image" | "video"; onFile: (file: FileRecord) => void }) {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  const callback = useRef(onFile);
  callback.current = onFile;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function send(file: File) {
    setError("");
    setProgress(0);
    try {
      const result = await uploadLibraryFile(file, file.name, value => { if (mounted.current) setProgress(value); });
      if (!mounted.current) return;
      if (!result.mime.startsWith(kind + "/")) {
        setError(kind === "video" ? "Ce fichier ne peut pas être lu comme vidéo." : "Ce fichier ne peut pas être affiché comme image.");
        return;
      }
      callback.current(result);
    } catch (reason) {
      if (mounted.current) setError((reason as Error).message);
    } finally { if (mounted.current) setProgress(null); }
  }
  return <div className="screen-upload">
    <label className="screen-file-button"><Upload size={17} /> Importer depuis l’appareil
      <input type="file" accept={kind + "/*"} disabled={progress !== null} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void send(file);
      }} />
    </label>
    {progress !== null && <progress aria-label="Envoi du fichier" max={1} value={progress} />}
    {error && <small role="alert">{error}</small>}
  </div>;
}

function ScreenEmbedFields({ widget, change }: {
  widget: Extract<ScreenWidget, { kind: "embed" }>; change: (widget: ScreenWidget) => void;
}) {
  const [error, setError] = useState("");
  return <>
    <label>Code d’intégration HTML<textarea rows={6} value={widget.code} maxLength={32000} spellCheck={false}
      placeholder={'<iframe src="https://…"></iframe>'} onChange={event => {
        const code = event.target.value;
        if (new TextEncoder().encode(code).length > 32000) { setError("Le code doit faire au maximum 32 Ko."); return; }
        setError("");
        change({ ...widget, code });
      }} /></label>
    {error && <small role="alert">{error}</small>}
    <label className="screen-check"><input type="checkbox" checked={widget.auto}
      onChange={event => change({ ...widget, auto: event.target.checked })} /> Afficher au lancement de la projection</label>
  </>;
}

export function WidgetFields({ widget, classes = [], inline = false, change }: {
  widget: ScreenWidget;
  classes?: ClassCount[];
  inline?: boolean;
  change: (widget: ScreenWidget) => void;
}) {
  switch (widget.kind) {
    case "text": return <label className={inline ? "screen-inline-text" : undefined}>
      <span className={inline ? "screen-sr-only" : undefined}>Texte à projeter</span>
      <textarea rows={inline ? 1 : 4} maxLength={4000} value={widget.text}
        placeholder={inline ? "Écrire du texte…" : undefined}
        onChange={event => change({ ...widget, text: event.target.value })} />
    </label>;
    case "table": {
      const width = widget.rows[0]?.length || 2;
      return <>
        <div className="screen-table-wrap"><table aria-label="Modifier les cellules"><tbody>{widget.rows.map((row, i) => <tr key={i}>
          {row.map((cell, j) => <td key={j}><input aria-label={i === 0 ? `En-tête ${j + 1}` : `Ligne ${i + 1}, colonne ${j + 1}`} maxLength={160} value={cell}
            onChange={event => change({ ...widget, rows: widget.rows.map((line,r) => r === i ? line.map((value,c) => c === j ? event.target.value : value) : line) })} /></td>)}
        </tr>)}</tbody></table></div>
        <div className="screen-fields-inline">
          <button type="button" disabled={widget.rows.length >= 10} onClick={() => change({ ...widget, rows: [...widget.rows, Array<string>(width).fill("")] })}>+ Ligne</button>
          <button type="button" disabled={width >= 6} onClick={() => change({ ...widget, rows: widget.rows.map(row => [...row, ""]) })}>+ Colonne</button>
          <button type="button" disabled={widget.rows.length <= 1} onClick={() => change({ ...widget, rows: widget.rows.slice(0,-1) })}>− Dernière ligne</button>
          <button type="button" disabled={width <= 1} onClick={() => change({ ...widget, rows: widget.rows.map(row => row.slice(0,-1)) })}>− Dernière colonne</button>
        </div>
      </>;
    }
    case "clock": return <>
      {inline && <WidgetClock seconds={widget.seconds} date={widget.date} />}
      <div className="screen-fields-inline">
        <label className="screen-check"><input type="checkbox" checked={widget.date} onChange={event => change({ ...widget, date: event.target.checked })} /> Date</label>
        <label className="screen-check"><input type="checkbox" checked={widget.seconds} onChange={event => change({ ...widget, seconds: event.target.checked })} /> Secondes</label>
      </div>
    </>;
    case "image": return <>
      {inline && widget.file && <img className="screen-inline-image-preview" alt="" src={thumbUrl(widget.file, 320)} />}
      <ScreenLibraryPicker kind="image" selected={widget.file} onSelect={file => change({ ...widget, file })} />
      <ScreenUpload kind="image" onFile={file => change({ ...widget, file: file.id })} />
      <label>Description de l’image<input maxLength={160} value={widget.alt} onChange={event => change({ ...widget, alt: event.target.value })} /></label>
      <div className="screen-control-pair">
        <label>Forme<select value={widget.shape || "original"} onChange={event => {
          const shape = event.target.value as ImageShape;
          change({ ...widget, shape, fit: shape === "original" ? "contain" : "cover" });
        }}>
          {Object.entries(imageShapes).map(([id,label]) => <option value={id} key={id}>{label}</option>)}
        </select></label>
        <label>Cadrage<select value={widget.fit || "contain"} onChange={event => change({ ...widget, fit: event.target.value === "cover" ? "cover" : "contain" })}>
          <option value="contain">Image entière</option><option value="cover">Remplir la forme</option>
        </select></label>
      </div>
      <label><span>Taille de l’image <output>{widget.size ?? 100} %</output></span>
        <input type="range" min={25} max={100} value={widget.size ?? 100} onChange={event => change({ ...widget, size: Number(event.target.value) })} />
      </label>
    </>;
    case "video": return <>
      <div className="screen-segmented" aria-label="Source de la vidéo">
        <button type="button" aria-pressed={widget.source === "online"} onClick={() => change({ ...widget, source: "online" })}>Lien web</button>
        <button type="button" aria-pressed={widget.source === "file"} onClick={() => change({ ...widget, source: "file" })}>Fichier vidéo</button>
      </div>
      {widget.source === "online" ? <OnlineVideoForm url={widget.online?.url} onInsert={online => change({ ...widget, online })} /> : <>
        {widget.fileName && <small>Vidéo choisie · {widget.fileName}</small>}
        <ScreenLibraryPicker kind="video" selected={widget.file}
          onSelect={(file,fileName) => change({ ...widget, file, fileName })} />
        <ScreenUpload kind="video" onFile={file => change({ ...widget, file: file.id, fileName: file.name })} />
      </>}
    </>;
    case "embed": return <ScreenEmbedFields widget={widget} change={change} />;
    case "list": return <ScreenListFields format={widget.format} items={widget.items}
      onFormat={format => change({ ...widget, format })} onItems={items => change({ ...widget, items })} />;
    case "sessions": return <>
      {(classes.length > 0 || widget.classId) && <label>Source du compteur<select value={widget.classId}
        onChange={event => change({ ...widget, classId: event.target.value })}>
        <option value="">Saisie manuelle</option>
        {widget.classId && !classes.some(item => item.id === widget.classId) && <option value={widget.classId}>Classe indisponible</option>}
        {classes.map(item => <option value={item.id} key={item.id}>{[item.label,item.school,item.year].filter(Boolean).join(" · ")}</option>)}
      </select></label>}
      {!widget.classId && <div className="screen-control-pair">
        <label>Séances faites<input type="number" min={0} max={999} value={widget.completed ?? 0}
          onChange={event => change({ ...widget, completed: Math.max(0, Math.min(999, Math.trunc(Number(event.target.value)))) })} /></label>
        <label>Séances restantes<input type="number" min={0} max={999} value={widget.remaining}
          onChange={event => change({ ...widget, remaining: Math.max(0, Math.min(999, Math.trunc(Number(event.target.value)))) })} /></label>
      </div>}
      <div className="screen-control-pair">
        <label>Alignement horizontal<select value={widget.alignX || "center"} onChange={event => change({ ...widget, alignX: event.target.value as Alignment })}>
          <option value="start">Gauche</option><option value="center">Centre</option><option value="end">Droite</option>
        </select></label>
        <label>Alignement vertical<select value={widget.alignY || "center"} onChange={event => change({ ...widget, alignY: event.target.value as Alignment })}>
          <option value="start">Haut</option><option value="center">Milieu</option><option value="end">Bas</option>
        </select></label>
      </div>
    </>;
    case "agenda": {
      const edit = (index: number, patch: Partial<CalendarEntry>) =>
        change({ ...widget, events: widget.events.map((event,i) => i === index ? { ...event, ...patch } : event) });
      return <>
        {widget.events.map((event,index) => <div className="screen-event-fields" key={index}>
          <label>Événement {index+1}<input maxLength={160} value={event.label} onChange={e => edit(index, {label:e.target.value})} /></label>
          <label>Date<input type="date" min="0001-01-01" max="9999-12-31" value={event.date} onChange={e => { if(e.target.validity.valid) edit(index,{date:e.target.value}); }} /></label>
          <label>Heure<input type="time" value={event.time} onChange={e => { if(e.target.validity.valid) edit(index,{time:e.target.value}); }} /></label>
          <button type="button" aria-label={`Retirer l’événement ${index+1}`} onClick={() => change({ ...widget, events:widget.events.filter((_,i) => i !== index) })}><X size={16} /></button>
        </div>)}
        <button type="button" disabled={widget.events.length >= 12} onClick={() => change({ ...widget, events:[...widget.events,{ date:"", time:"", label:"" }] })}><Plus size={16} /> Événement</button>
      </>;
    }
  }
}
