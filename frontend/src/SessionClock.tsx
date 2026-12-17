import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Clock3, Maximize, Minimize, PanelTop, Plus, Settings2, Trash2, X } from "lucide-react";

import { makeWidget, WidgetDisplay, WidgetFields, type ContentWidget } from "./ScreenWidgets";
import { ClockTextDisplay, ClockTextEditor } from "./ClockText";
import { cleanClockTextDocument, clockDocumentFromText, clockDocumentHasText, clockTextColor } from "./clock-text-document";
import { mixColor } from "./theme-colors";
import type { Doc } from "./types";
import "./projection-screens.css";

const placements = { before: "Au-dessus", left: "À gauche", right: "À droite", after: "En dessous" } as const;
type ClockContent = { place: keyof typeof placements; widget: ContentWidget; textDocument?: Doc };
const contentKey = "feuillet.clock-content." + (document.body.dataset.toolAdmin === "1" ? "admin" : "visitor");

function readContent(): ClockContent[] {
  try {
    const saved = JSON.parse(localStorage.getItem(contentKey) || "[]");
    if (Array.isArray(saved)) return saved.filter(item => item && Object.hasOwn(placements, item.place) &&
      (item.widget?.kind === "text" && typeof item.widget.text === "string" || item.widget?.kind === "table"))
      .map(item => ({...item,textDocument:cleanClockTextDocument(item.textDocument)}));
  } catch {}
  return [];
}

const fonts = {
  system: "Sans système", fraunces: "Fraunces", rounded: "Quicksand", mono: "Mono système",
  notosans: "Noto Sans", courier: "Courier New", georgia: "Georgia", verdana: "Verdana",
  impact: "Impact", book: "Palatino",
} as const;
type ClockFont = keyof typeof fonts;
const themes = [
  ["aurore", "Aurore", "system"], ["papier", "Papier", "fraunces"],
  ["terminal", "Terminal", "mono"], ["lagon", "Lagon", "rounded"],
  ["brique", "Brique", "impact"], ["ardoise", "Ardoise", "notosans"],
  ["lune", "Clair de lune", "georgia"], ["pixel", "Console", "courier"],
  ["rose", "Rosée", "verdana"], ["soleil", "Soleil bas", "book"],
] as const;
type ClockTheme = typeof themes[number][0];
type ClockSettings = {
  source: "device" | "custom";
  time: string;
  seconds: boolean;
  date: boolean;
  format: "24" | "12";
  theme: ClockTheme;
  font: ClockFont;
};
const storageKey = "feuillet.session-clock";
const defaults: ClockSettings = { source: "device", time: "08:00", seconds: true, date: true, format: "24", theme: "aurore", font: "system" };

function readSettings(): ClockSettings {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || "null");
    return {
      source: value?.source === "custom" ? "custom" : "device",
      time: /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value?.time) ? value.time : defaults.time,
      seconds: value?.seconds !== false,
      date: value?.date !== false,
      format: value?.format === "12" ? "12" : "24",
      theme: themes.find(([id]) => id === value?.theme)?.[0] ?? defaults.theme,
      font: typeof value?.font === "string" && Object.hasOwn(fonts, value.font) ? value.font : defaults.font,
    };
  } catch { return defaults; }
}
function clockTime(settings: ClockSettings): number {
  const now = new Date();
  if (settings.source === "device") return now.getTime();
  const [hour, minute] = settings.time.split(":").map(Number);
  return now.setHours(hour, minute, 0, 0);
}

export function SessionClock() {
  const stage = useRef<HTMLElement>(null);
  const [settings, setSettings] = useState(readSettings);
  const [config, setConfig] = useState(false);
  const [content, setContent] = useState(readContent);
  const contentRef = useRef(content);
  const [cardSurface, setCardSurface] = useState("#252830");
  const [editingContent, setEditingContent] = useState(false);
  const [contentId, setContentId] = useState("");
  const [contentError, setContentError] = useState(false);
  const editingItem = content.find(item => item.widget.id === contentId);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState("");
  const [time, setTime] = useState(() => clockTime(settings));
  const baseline = useRef({ device: Date.now(), chosen: time });
  const date = new Date(time);
  const display = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit", minute: "2-digit", second: settings.seconds ? "2-digit" : undefined,
    hourCycle: settings.format === "12" ? "h12" : "h23",
  }).formatToParts(date);
  const numbers = display.filter((part) => ["hour", "minute", "second"].includes(part.type));
  const period = display.find((part) => part.type === "dayPeriod")?.value.toUpperCase();
  const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
  const readable = numbers.map(({ value }) => value).join(":") + (period ? " " + period : "");

  useEffect(() => {
    if (!stage.current) return;
    const style = getComputedStyle(stage.current);
    const background = clockTextColor(style.getPropertyValue("--clock-bg").trim());
    const ink = clockTextColor(style.getPropertyValue("--clock-ink").trim());
    if (background && ink) setCardSurface(mixColor(ink,background,.12));
  }, [settings.theme]);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch {}
  }, [settings]);
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const current = settings.source === "device" ? now : baseline.current.chosen + now - baseline.current.device;
      setTime(Math.floor(current / 1000) * 1000);
    };
    const timer = window.setInterval(tick, 125);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [settings.source]);
  useEffect(() => {
    const listener = () => setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", listener);
    return () => document.removeEventListener("fullscreenchange", listener);
  }, []);

  useEffect(() => {
    if (!config && !editingContent) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setConfig(false); setEditingContent(false); }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [config, editingContent]);

  function updateContent(next: ClockContent[]) {
    contentRef.current = next;
    setContent(next);
    try { localStorage.setItem(contentKey, JSON.stringify(next)); setContentError(false); }
    catch { setContentError(true); }
  }
  function addContent(kind: ContentWidget["kind"]) {
    const widget = makeWidget(kind);
    updateContent([...contentRef.current, { place: "after", widget }]);
    setContentId(widget.id);
  }
  function writeContent(patch: Partial<ClockContent>) {
    updateContent(contentRef.current.map(item => item.widget.id === contentId ? { ...item, ...patch } : item));
  }
  const visibleContent = content.filter(({widget,textDocument}) => widget.kind !== "text" ||
    widget.title.trim() || (textDocument ? clockDocumentHasText(textDocument) : widget.text.trim()));
  function contentZone(place: ClockContent["place"]) {
    const items = visibleContent.filter(item => item.place === place);
    return items.length > 0 && <div className={`clock-content-zone clock-zone-${place}`}>
      {items.map(({widget,textDocument}) => <article className="screen-widget" key={widget.id}>
        {widget.title && <h2>{widget.title}</h2>}
        {widget.kind === "text" && textDocument ? <ClockTextDisplay doc={textDocument} background={cardSurface} /> :
          <WidgetDisplay widget={widget} />}
      </article>)}
    </div>;
  }

  function update(patch: Partial<ClockSettings>) {
    const next = { ...settings, ...patch };
    if (patch.source || patch.time) {
      baseline.current = { device: Date.now(), chosen: clockTime(next) };
      setTime(baseline.current.chosen);
    }
    setSettings(next);
  }
  async function toggleFullscreen() {
    try {
      setError("");
      if (document.fullscreenElement === stage.current) await document.exitFullscreen();
      else if (stage.current?.requestFullscreen) {
        setConfig(false);
        setEditingContent(false);
        await stage.current.requestFullscreen();
      }
      else setError("Le plein écran natif est indisponible dans ce navigateur.");
    } catch { setError("Le navigateur n’a pas activé le plein écran natif."); }
  }

  return <main className="session-clock" ref={stage} data-clock-style={settings.theme} data-clock-font={settings.font} data-has-content={visibleContent.length > 0} aria-label="Horloge géante">
    <header>
      <a className="clock-home" href={document.body.dataset.toolAdmin === "1" ? "index.php?dashboard=1" : "index.php?read=1"}><ArrowLeft size={17} /> Feuillet</a>
      <span className="clock-tool-title"><Clock3 size={18} /> Horloge géante</span>
      <div>
        <button className="icon-button" aria-label="Contenu autour de l’horloge" aria-expanded={editingContent}
          onClick={() => { setConfig(false); setEditingContent(!editingContent); }}><PanelTop size={20} /></button>
        <button className="icon-button" aria-label="Options de l’horloge" aria-expanded={config} onClick={() => { setEditingContent(false); setConfig(!config); }}><Settings2 size={20} /></button>
        <button className="icon-button" aria-label={fullscreen ? "Quitter le plein écran" : "Plein écran navigateur"} onClick={() => void toggleFullscreen()}>{fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}</button>
      </div>
    </header>
    <div className="clock-stage">
      <div className="clock-glow" aria-hidden="true" />
      {contentZone("before")}
      {contentZone("left")}
      <div className="clock-face">
      {settings.date && <p className="clock-date">{day}</p>}
      <time className="clock-digits" aria-label={readable}>
        {numbers.map(({ type, value }, index) => <span className="clock-group" key={type} aria-hidden="true">
          {index > 0 && <span className="clock-colon">:</span>}
          {[...value].map((digit, position) => <span className="clock-digit" key={position}><span key={digit}>{digit}</span></span>)}
        </span>)}
        {period && <span className="clock-period" aria-hidden="true">{period}</span>}
      </time>
      </div>
      {contentZone("right")}
      {contentZone("after")}
    </div>
    {editingContent && <section className="clock-settings clock-content-settings" aria-label="Contenu autour de l’horloge">
      <div className="clock-settings-heading">
        <h2>Contenu à projeter</h2>
        <button type="button" className="icon-button" aria-label="Fermer les contenus" onClick={() => setEditingContent(false)}><X size={18} /></button>
      </div>
      <div className="screen-fields-inline">
        <button type="button" disabled={content.length >= 8} onClick={() => addContent("text")}><Plus size={16} /> Texte</button>
        <button type="button" disabled={content.length >= 8} onClick={() => addContent("table")}><Plus size={16} /> Tableau</button>
      </div>
      {content.length > 0 && <label>Contenu<select value={editingItem?.widget.id ?? ""} onChange={event => setContentId(event.target.value)}>
        <option value="">Choisir un bloc</option>
        {content.map(({widget},index) => <option key={widget.id} value={widget.id}>{widget.title || `${widget.kind === "text" ? "Texte" : "Tableau"} ${index+1}`}</option>)}
      </select></label>}
      {editingItem && <div className="screen-widget-fields">
        <label>Titre<input maxLength={100} value={editingItem.widget.title}
          onChange={event => writeContent({widget:{...editingItem.widget,title:event.target.value}})} /></label>
        <label>Placement<select value={editingItem.place} onChange={event => writeContent({place:event.target.value as ClockContent["place"]})}>
          {Object.entries(placements).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        {editingItem.widget.kind === "text" ? <ClockTextEditor key={contentId}
          doc={editingItem.textDocument || clockDocumentFromText(editingItem.widget.text)}
          onChange={(textDocument,text) => {
            const widget = contentRef.current.find(item => item.widget.id === contentId)?.widget;
            if (widget?.kind === "text") writeContent({textDocument,widget:{...widget,text}});
          }} /> : <WidgetFields widget={editingItem.widget} change={widget => { if (widget.kind === "table") writeContent({ widget }); }} />}
        <button type="button" onClick={() => { updateContent(content.filter(item => item.widget.id !== contentId)); setContentId(""); }}><Trash2 size={16} /> Retirer ce bloc</button>
      </div>}
      {contentError && <p role="alert">Impossible d’enregistrer le contenu sur cet appareil.</p>}
    </section>}
    {config && <form className="clock-settings" aria-label="Options d’affichage de l’horloge" onSubmit={(event) => event.preventDefault()}>
      <div className="clock-settings-heading">
        <h2>Personnaliser l’horloge</h2>
        <button type="button" className="icon-button" aria-label="Fermer les options" onClick={() => setConfig(false)}><X size={18} /></button>
      </div>
      <fieldset className="clock-style-picker">
        <legend>Styles</legend>
        <div>
          {themes.map(([id, label, font]) => <button type="button" key={id} data-clock-style={id} data-clock-font={font}
            aria-pressed={settings.theme === id} onClick={() => update({ theme: id, font })}>
            <span className="clock-style-preview" aria-hidden="true">12:48{settings.theme === id && <Check size={12} />}</span>
            <span>{label}</span>
          </button>)}
        </div>
      </fieldset>
      <div className="clock-settings-controls">
      <label>Police<select value={settings.font} onChange={(event) => update({ font: event.target.value as ClockFont })}>
        {Object.entries(fonts).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
      </select></label>

      <label>Source de l’heure<select value={settings.source} onChange={(event) => update({ source: event.target.value as ClockSettings["source"] })}>
        <option value="device">Heure de l’appareil</option><option value="custom">Heure de départ personnalisée</option>
      </select></label>
      {settings.source === "custom" && <label>Heure de départ<input type="time" defaultValue={settings.time}
        onInput={(event) => { if (event.currentTarget.validity.valid && event.currentTarget.value) update({ time: event.currentTarget.value }); }} /></label>}
      <label>Format<select value={settings.format} onChange={(event) => update({ format: event.target.value as ClockSettings["format"] })}><option value="24">24 heures</option><option value="12">12 heures · AM/PM</option></select></label>
      <label className="clock-check"><input type="checkbox" checked={settings.date} onChange={(event) => update({ date: event.target.checked })} /> Afficher la date</label>
      <label className="clock-check"><input type="checkbox" checked={settings.seconds} onChange={(event) => update({ seconds: event.target.checked })} /> Afficher les secondes</label>
      </div>
    </form>}
    {error && <p className="clock-error" role="status">{error}</p>}
  </main>;
}
