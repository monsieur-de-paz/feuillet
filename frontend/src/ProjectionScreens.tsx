import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, Copy, LayoutDashboard, Library, Maximize, Pencil, Plus, Presentation, Trash2 } from "lucide-react";
import { api, ApiError, setCsrf } from "./types";
import { makeWidget, WidgetDisplay, WidgetFields, widgetKinds, widgetTypes, type ClassCount, type ScreenWidget } from "./ScreenWidgets";
import "./projection-screens.css";

type Theme = "nuit" | "papier" | "lagon";
type ScreenContent = { name: string; theme: Theme; columns: 1 | 2; widgets: ScreenWidget[] };
type SavedScreen = ScreenContent & { id: string; revision: number; updated_at: string };
type ScreenSummary = Omit<SavedScreen, "widgets"> & { widgetCount: number };
function summarize({ widgets, ...screen }: SavedScreen): ScreenSummary {
  return { ...screen, widgetCount: widgets.length };
}
const visitorKey = "feuillet.visitor-projection-screen";
const emptyScreen: ScreenContent = { name: "Écran sans titre", theme: "nuit", columns: 2, widgets: [] };

const presets = [
  { id: "blank", name: "Écran vierge", note: "Compose ton écran à partir de zéro." },
  { id: "class", name: "Séance de classe", note: "Horloge, consignes, agenda et compteur." },
  { id: "exam", name: "Épreuve", note: "Horloge et consignes lisibles de loin." },
] as const;
type Preset = typeof presets[number]["id"];

function presetContent(id: Preset): ScreenContent {
  if (id === "blank") return { ...emptyScreen };
  const instructions = makeWidget("text");
  const clock = makeWidget("clock");
  const isClass = id === "class";
  return {
    ...emptyScreen,
    name: isClass ? "Séance de classe" : "Épreuve",
    theme: isClass ? "lagon" : "nuit",
    widgets: [
      { ...clock, wide: !isClass },
      { ...instructions, title: "Consignes", wide: !isClass },
      ...(isClass ? [makeWidget("agenda"), makeWidget("sessions")] : []),
    ],
  };
}

function readVisitorScreen(): ScreenContent {
  try {
    const saved = JSON.parse(localStorage.getItem(visitorKey) || "null");
    if (typeof saved?.name === "string" && Array.isArray(saved.widgets)) {
      return { ...saved, widgets: saved.widgets.filter((item: ScreenWidget) => item?.kind !== "image").map((item: ScreenWidget) =>
        item.kind === "sessions" ? { ...item, classId: "" } : item) };
    }
  } catch {}
  return { ...emptyScreen };
}

export function ProjectionScreens() {
  const admin = document.body.dataset.toolAdmin === "1";
  const stage = useRef<HTMLElement>(null);
  const [screens, setScreens] = useState<ScreenSummary[]>([]);
  const [selected, setSelected] = useState<SavedScreen | null>(null);
  const [draft, setDraft] = useState<ScreenContent>(() => admin ? emptyScreen : readVisitorScreen());
  const current = useRef(draft);
  const saved = useRef<SavedScreen | null>(null);
  const pending = useRef<Promise<boolean> | null>(null);
  const [library, setLibrary] = useState(admin);
  const [activeWidget, setActiveWidget] = useState("");
  const [presenting, setPresenting] = useState(false);
  const [loading, setLoading] = useState(admin);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [classes, setClasses] = useState<ClassCount[]>([]);
  const [error, setError] = useState("");
  const [localError, setLocalError] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [ready, setReady] = useState(!admin);
  const dirty = admin && !!selected && draft !== selected;

  function openScreen(screen: SavedScreen) {
    saved.current = screen;
    current.current = screen;
    setSelected(screen);
    setDraft(screen);
    setActiveWidget("");
    setLibrary(false);
    setConfirmDelete(false);
    setConflict(false);
    setError("");
  }

  useEffect(() => {
    if (!admin) return;
    let alive = true;
    const controller = new AbortController();
    async function init() {
      try {
        const { csrf } = await api<{ csrf: string }>("session", undefined, {}, controller.signal);
        const { screens } = await api<{ screens: ScreenSummary[] }>("screen_list", undefined, {}, controller.signal);
        if (!alive) return;
        setCsrf(csrf);
        setScreens(screens);
        setReady(true);
      } catch (reason) {
        if (alive) setError((reason as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    }
    void init();
    return () => { alive = false; controller.abort(); };
  }, [admin]);

  const hasSessionWidget = draft.widgets.some(widget => widget.kind === "sessions");
  useEffect(() => {
    if (!admin || !ready || !hasSessionWidget) return;
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const result = await api<{ classes: ClassCount[] }>("screen_counts", undefined, {}, controller.signal);
        setClasses(result.classes);
      } catch {}
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [admin, ready, hasSessionWidget]);

  function change(next: ScreenContent) {
    current.current = next;
    setDraft(next);
    if (!admin) {
      try { localStorage.setItem(visitorKey, JSON.stringify(next)); setLocalError(false); }
      catch { setLocalError(true); }
    }
  }

  function save() {
    if (pending.current) return pending.current;
    if (!saved.current || current.current === saved.current) return Promise.resolve(true);
    pending.current = (async () => {
      try {
        while (saved.current && current.current !== saved.current) {
          const snapshot = current.current;
          const previous = saved.current;
          const { screen } = await api<{ screen: SavedScreen }>("screen_save", {
            ...snapshot, id: previous.id, revision: previous.revision,
          });
          // Keep the text being typed intact when applying the new server revision.
          const acknowledged = { ...snapshot, id: screen.id, revision: screen.revision, updated_at: screen.updated_at };
          saved.current = acknowledged;
          setSelected(acknowledged);
          setScreens(items => items.map(item => item.id === screen.id ? summarize(screen) : item));
          if (current.current === snapshot) {
            current.current = acknowledged;
            setDraft(acknowledged);
          }
        }
        setError("");
        return true;
      } catch (reason) {
        setConflict(reason instanceof ApiError && ["conflict", "not_found"].includes(reason.code));
        setError((reason as Error).message);
        return false;
      } finally { pending.current = null; }
    })();
    return pending.current;
  }

  useEffect(() => {
    if (!dirty) return;
    const timeout = !conflict ? window.setTimeout(() => { void save(); }, 420) : null;
    const flushWhenHidden = () => { if (!conflict && document.hidden) void save(); };
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      if (timeout !== null) window.clearTimeout(timeout);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", flushWhenHidden);
    };
  }, [dirty, draft, conflict]);

  async function selectScreen(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      const { screen } = await api<{ screen: SavedScreen }>("screen_read", undefined, { id });
      openScreen(screen);
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  async function create(content: ScreenContent, saveOriginal = true) {
    if (!admin) { change(content); setActiveWidget(""); return; }
    if (busy) return;
    setBusy(true);
    try {
      if (saveOriginal && !await save()) return;
      const { name, theme, columns, widgets } = content;
      const { screen } = await api<{ screen: SavedScreen }>("screen_save", { name, theme, columns, widgets });
      setScreens(items => [summarize(screen), ...items]);
      openScreen(screen);
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      if (!await save() || !saved.current) return;
      const { id, revision } = saved.current;
      await api("screen_delete", { id, revision });
      setScreens(items => items.filter(item => item.id !== id));
      saved.current = null;
      current.current = emptyScreen;
      setSelected(null);
      setDraft(emptyScreen);
      setConfirmDelete(false);
      setLibrary(true);
      setError("");
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  function add(kind: ScreenWidget["kind"]) {
    if (draft.widgets.length >= 16) return;
    const widget = makeWidget(kind);
    change({ ...draft, widgets: [...draft.widgets, widget] });
    setActiveWidget(widget.id);
  }

  function move(index: number, offset: number) {
    const widgets = [...draft.widgets];
    [widgets[index],widgets[index+offset]] = [widgets[index+offset],widgets[index]];
    change({ ...draft, widgets });
  }

  function changeWidget(widget: ScreenWidget) {
    change({ ...draft, widgets: draft.widgets.map(item => item.id === widget.id ? widget : item) });
  }

  useEffect(() => {
    if (!presenting) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setPresenting(false); };
    const mode = () => { if (!document.fullscreenElement) setPresenting(false); };
    document.addEventListener("keydown", escape);
    document.addEventListener("fullscreenchange", mode);
    return () => { document.removeEventListener("keydown", escape); document.removeEventListener("fullscreenchange", mode); };
  }, [presenting]);

  async function project() {
    setPresenting(true);
    void save();
    try { await stage.current?.requestFullscreen?.(); } catch { /* The browser-sized projection is already active. */ }
  }

  const showBoard = !admin || !!selected && !library;
  return <main className="projection-screens" ref={stage} data-screen-theme={draft.theme} data-projecting={presenting} aria-label="Écrans de projection">
    <header className="screens-toolbar">
      <a href={admin ? "index.php?dashboard=1" : "index.php?read=1"}><ArrowLeft size={17} /> Feuillet</a>
      {!presenting && <span className="screens-tool-name"><LayoutDashboard size={17} /> Écrans de projection</span>}
      <div>
        {presenting ? <button onClick={() => { setPresenting(false); if (document.fullscreenElement === stage.current) void document.exitFullscreen(); }}><Pencil size={17} /> Quitter la projection</button> : <>
          {admin && showBoard && <button onClick={() => { void save().then(ok => { if (ok) { setLibrary(true); setActiveWidget(""); } }); }}><Library size={17} /> Mes écrans</button>}
          {showBoard && <button className="screen-primary" onClick={() => void project()}><Maximize size={17} /> Projeter</button>}
        </>}
      </div>
    </header>
    <div className="screens-inner">
      {!!error && !presenting && <div className="screen-alert" role="alert">{error}
        {dirty && (conflict ? <button type="button" disabled={busy}
          onClick={() => void create({ ...draft, name: (draft.name || emptyScreen.name).slice(0,92) + " (copie)" }, false)}>Enregistrer mes modifications dans une copie</button> :
          <button type="button" onClick={() => void save()}>Réessayer</button>)}
      </div>}
      {loading && <p role="status">Ouverture de la bibliothèque…</p>}
      {admin && ready && library && !presenting && <>
        <h1>Mes écrans</h1>
        {screens.length > 0 && <div className="screen-library">{screens.map(screen =>
          <button type="button" key={screen.id} className="screen-library-card" data-card-theme={screen.theme} disabled={busy} onClick={() => void selectScreen(screen.id)}>
            <span className="screen-library-thumbnail" aria-hidden="true">{Array.from({ length: Math.min(4,Math.max(1,screen.widgetCount)) },(_,i) => <i key={i} />)}</span>
            <strong>{screen.name}</strong><small>{screen.widgetCount} widget{screen.widgetCount === 1 ? "" : "s"}</small>
          </button>)}</div>}
        <h2>Nouvel écran</h2>
        <div className="screen-library">{presets.map(preset => <button type="button" key={preset.id}
          className="screen-preset" disabled={busy} onClick={() => void create(presetContent(preset.id))}>
          {preset.id === "blank" ? <Plus size={23} /> : <Presentation size={23} />}
          <strong>{preset.name}</strong><small>{preset.note}</small>
        </button>)}</div>
      </>}
      {showBoard && <>
        {presenting ? <h1>{draft.name.trim() || emptyScreen.name}</h1> :
          <div className="screen-board-heading">
            <label>Nom de l’écran<input maxLength={100} value={draft.name} onChange={event => change({ ...draft, name: event.target.value })} /></label>
            <p className="screen-saved" role="status">{localError ? "Stockage local indisponible" : error ? "Modifications à enregistrer" :
              dirty ? "Enregistrement…" : <><Check size={16} /> {admin ? "Enregistré" : "Sur cet appareil"}</>}</p>
          </div>}
        {!presenting && <div className="screen-board-settings">
          <label>Thème<select value={draft.theme} onChange={event => change({ ...draft, theme: event.target.value as Theme })}>
            <option value="nuit">Nuit</option><option value="papier">Papier</option><option value="lagon">Lagon</option>
          </select></label>
          <label>Disposition<select value={draft.columns} onChange={event => change({ ...draft, columns: event.target.value === "1" ? 1 : 2 })}>
            <option value="2">Deux colonnes</option><option value="1">Une colonne</option>
          </select></label>
          {admin && <>
            <button type="button" disabled={busy} onClick={() => void create({ ...draft, name: (draft.name || emptyScreen.name).slice(0,92) + " (copie)" })}><Copy size={16} /> Dupliquer</button>
            <button type="button" disabled={busy} aria-expanded={confirmDelete} onClick={() => setConfirmDelete(!confirmDelete)}><Trash2 size={16} /> Supprimer</button>
          </>}
        </div>}
        {!presenting && confirmDelete && <div className="screen-alert">
          Supprimer cet écran de la bibliothèque ?
          <button disabled={busy} onClick={() => void remove()}>Supprimer l’écran</button>
          <button onClick={() => setConfirmDelete(false)}>Annuler</button>
        </div>}
        <div className="screen-grid" data-columns={draft.columns}>
          {draft.widgets.map((widget,index) => {
            const { icon: Icon, label } = widgetTypes[widget.kind];
            const editing = activeWidget === widget.id && !presenting;
            return <article className="screen-widget" data-wide={widget.wide} key={widget.id}>
              <div className="screen-widget-head"><Icon size={18} />
                <h2>{widget.title || label}</h2>
                {!presenting && <button type="button" aria-expanded={editing} aria-label={`Modifier ${widget.title || label}`}
                  onClick={() => setActiveWidget(editing ? "" : widget.id)}><Pencil size={16} /><ChevronDown size={14} /></button>}
              </div>
              {editing ? <div className="screen-widget-fields">
                <label>Titre du widget<input maxLength={100} value={widget.title} onChange={event => changeWidget({ ...widget, title: event.target.value })} /></label>
                <WidgetFields widget={widget} change={changeWidget} classes={classes} />
                <div className="screen-fields-inline">
                  <label className="screen-check"><input type="checkbox" checked={widget.wide} onChange={event => changeWidget({ ...widget, wide: event.target.checked })} /> Pleine largeur</label>
                  <button type="button" disabled={index === 0} onClick={() => move(index,-1)} aria-label="Avancer le widget"><ArrowUp size={16} /></button>
                  <button type="button" disabled={index === draft.widgets.length-1} onClick={() => move(index,1)} aria-label="Reculer le widget"><ArrowDown size={16} /></button>
                  <button type="button" onClick={() => {
                    change({ ...draft, widgets: draft.widgets.filter(item => item.id !== widget.id) });
                    setActiveWidget("");
                  }} aria-label="Retirer le widget"><Trash2 size={16} /></button>
                  <button type="button" onClick={() => setActiveWidget("")}>Terminer</button>
                </div>
              </div> : <WidgetDisplay widget={widget} classes={classes} />}
            </article>;
          })}
        </div>
        {!presenting && <section className="screen-add">
          <h2>Ajouter un widget</h2>
          <div className="screen-fields-inline">{widgetKinds.filter(kind => admin || kind !== "image").map(kind => {
            const { icon: Icon, label } = widgetTypes[kind];
            return <button type="button" key={kind} aria-label={`Ajouter · ${label}`} disabled={draft.widgets.length >= 16} onClick={() => add(kind)}><Icon size={19} /> {label}</button>;
          })}</div>
        </section>}
      </>}
    </div>
  </main>;
}
