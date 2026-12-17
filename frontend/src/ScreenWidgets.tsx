import { useEffect, useState } from "react";
import { CalendarDays, Clock3, Hash, Image, Table2, Type, X, Plus } from "lucide-react";
import { api, thumbUrl } from "./types";
import type { SearchResult } from "./PageSearch";

type WidgetBase = { id: string; title: string; wide: boolean };
export type CalendarEntry = { date: string; time: string; label: string };
export type ContentWidget = WidgetBase & ({ kind: "text"; text: string } | { kind: "table"; rows: string[][] });
export type ScreenWidget = ContentWidget | (WidgetBase & (
  { kind: "clock"; seconds: boolean; date: boolean } |
  { kind: "image"; file: string; alt: string } |
  { kind: "agenda"; events: CalendarEntry[] } |
  { kind: "sessions"; remaining: number; classId: string }
));
export type ClassCount = { id: string; label: string; school: string; year: number; remaining: number; total: number };

export const widgetTypes = {
  clock: { label: "Horloge", icon: Clock3 },
  text: { label: "Texte", icon: Type },
  table: { label: "Tableau", icon: Table2 },
  agenda: { label: "Agenda", icon: CalendarDays },
  sessions: { label: "Séances restantes", icon: Hash },
  image: { label: "Image", icon: Image },
};
export const widgetKinds = Object.keys(widgetTypes) as ScreenWidget["kind"][];

export function makeWidget(kind: ContentWidget["kind"]): ContentWidget;
export function makeWidget(kind: ScreenWidget["kind"]): ScreenWidget;
export function makeWidget(kind: ScreenWidget["kind"]): ScreenWidget {
  const base = { id: crypto.randomUUID(), title: "", wide: kind === "table" };
  switch (kind) {
    case "clock": return { ...base, kind, seconds: false, date: true };
    case "text": return { ...base, kind, text: "" };
    case "table": return { ...base, kind, rows: [["", ""], ["", ""]] };
    case "image": return { ...base, kind, file: "", alt: "" };
    case "agenda": return { ...base, kind, events: [{ date: "", time: "", label: "" }] };
    case "sessions": return { ...base, kind, remaining: 0, classId: "" };
  }
}

function WidgetClock({ seconds, date }: { seconds: boolean; date: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return <div className="screen-widget-clock">
    <time>{new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", second: seconds ? "2-digit" : undefined }).format(now)}</time>
    {date && <span>{new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(now)}</span>}
  </div>;
}

const agendaDate = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export function WidgetDisplay({ widget, classes = [] }: { widget: ScreenWidget; classes?: ClassCount[] }) {
  switch (widget.kind) {
    case "text": return <p className="screen-widget-text">{widget.text || "Consignes à renseigner"}</p>;
    case "table": return <div className="screen-table-wrap"><table aria-label={widget.title || "Tableau"}><thead><tr>
      {widget.rows[0]?.map((cell, index) => <th key={index} scope="col">{cell || "\u00a0"}</th>)}
    </tr></thead><tbody>{widget.rows.slice(1).map((row, i) => <tr key={i}>
      {row.map((cell, j) => <td key={j}>{cell || "\u00a0"}</td>)}
    </tr>)}</tbody></table></div>;
    case "image": return widget.file
      ? <img className="screen-widget-image" src={thumbUrl(widget.file, 1280)} alt={widget.alt} />
      : <p className="screen-placeholder">Choisis une image dans la bibliothèque.</p>;
    case "clock": return <WidgetClock seconds={widget.seconds} date={widget.date} />;
    case "sessions": {
      const match = classes.find(item => item.id === widget.classId);
      return <div className="screen-session-count"><strong>{widget.classId ? match?.remaining ?? "—" : widget.remaining}</strong>
        {widget.classId && <span>{match ? `${match.label} · sur ${match.total} planifiée${match.total === 1 ? "" : "s"}` : "Suivi de classe indisponible"}</span>}
      </div>;
    }
    case "agenda": {
      const events = widget.events.filter(event => event.label.trim()).sort((a,b) =>
        (a.date || "9999").localeCompare(b.date || "9999") || a.time.localeCompare(b.time));
      return events.length ? <ul className="screen-agenda">
        {events.map((event,index) => <li key={index}>
          {(event.date || event.time) && <span>{event.date && agendaDate.format(new Date(event.date + "T12:00:00Z"))}{event.date && event.time && " · "}{event.time}</span>}
          <strong>{event.label}</strong>
        </li>)}
      </ul> : <p className="screen-placeholder">Aucun événement renseigné.</p>;
    }
  }
}

function ScreenImagePicker({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("Recherche…");
      try {
        const response = await api<{results: SearchResult[]}>("workspace_search", undefined, { q: query.trim(), type: "image" }, controller.signal);
        if (!controller.signal.aborted) {
          const images = response.results.filter(item => item.file_id);
          setResults(images);
          setStatus(images.length ? "" : "Aucune image trouvée.");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("Recherche indisponible.");
      }
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);
  return <div className="screen-image-picker">
    <label>Rechercher dans la bibliothèque<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    {status && <small role="status">{status}</small>}
    <div>{results.map(item => <button key={item.id} type="button" aria-pressed={item.file_id === selected}
      onClick={() => onSelect(item.file_id!)}><img alt="" src={thumbUrl(item.file_id!, 96)} loading="lazy" /><span>{item.title}</span></button>)}</div>
  </div>;
}

export function WidgetFields({ widget, classes = [], change }: { widget: ScreenWidget; classes?: ClassCount[]; change: (widget: ScreenWidget) => void }) {
  switch (widget.kind) {
    case "text": return <label>Texte à projeter<textarea rows={4} maxLength={4000} value={widget.text}
      onChange={event => change({ ...widget, text: event.target.value })} /></label>;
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
    case "clock": return <div className="screen-fields-inline">
      <label className="screen-check"><input type="checkbox" checked={widget.date} onChange={event => change({ ...widget, date: event.target.checked })} /> Date</label>
      <label className="screen-check"><input type="checkbox" checked={widget.seconds} onChange={event => change({ ...widget, seconds: event.target.checked })} /> Secondes</label>
    </div>;
    case "image": return <>
      <ScreenImagePicker selected={widget.file} onSelect={file => change({ ...widget, file })} />
      <label>Description de l’image<input maxLength={160} value={widget.alt} onChange={event => change({ ...widget, alt: event.target.value })} /></label>
    </>;
    case "sessions": return <>
      {(classes.length > 0 || widget.classId) && <label>Source du compteur<select value={widget.classId}
        onChange={event => change({ ...widget, classId: event.target.value })}>
        <option value="">Saisie manuelle</option>
        {widget.classId && !classes.some(item => item.id === widget.classId) && <option value={widget.classId}>Classe indisponible</option>}
        {classes.map(item => <option value={item.id} key={item.id}>{[item.label,item.school,item.year].filter(Boolean).join(" · ")}</option>)}
      </select></label>}
      {!widget.classId && <label>Séances restantes<input type="number" min={0} max={999} value={widget.remaining}
        onChange={event => change({ ...widget, remaining: Math.max(0, Math.min(999, Math.trunc(Number(event.target.value)))) })} /></label>}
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
