import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Scan, Copy, LayoutDashboard, Maximize, Palette, Pencil, Plus, Presentation, Trash2, Undo2, WandSparkles } from "lucide-react";
import { api, ApiError, setCsrf } from "./types";
import { makeWidget, widgetKinds, widgetSizeHint, widgetTypes, WidgetDisplay, type ClassCount, type ScreenWidget } from "./ScreenWidgets";
import { ScreenBento, type AddPosition } from "./ScreenBento";
import { automaticBento, bentoFromWidgets, compactBento, fitBento, insertBento, moveBento, reorderBento, sameBento, snapBento, type BentoTile } from "./bento-layout";
import { screenStyle, type ScreenAppearance, type ScreenTheme } from "./screen-appearance";
import { ScreenAddButton, ScreenAppearanceFields, ScreenCardFields, ScreenDialog, ScreenWidgetChooser, WidgetPalette, type WidgetKind } from "./ScreenInspector";
import { ScreenThumbnail, previewTiles, type PreviewTile } from "./ScreenThumbnail";
import "./projection-screens.css";
import "./screen-bento.css";

type ScreenContent = { name: string; theme: ScreenTheme; appearance?: ScreenAppearance; columns: 1 | 2; fitProjection?: boolean; widgets: ScreenWidget[] };
type SavedScreen = ScreenContent & { id: string; revision: number; updated_at: string };
type ScreenSummary = Omit<SavedScreen, "widgets"> & { widgetCount: number; preview: PreviewTile[] };
function summarize({ widgets, ...screen }: SavedScreen): ScreenSummary {
  return { ...screen, widgetCount: widgets.length, preview: previewTiles(widgets) };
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
  const isClass = id === "class";
  const clock = makeWidget("clock");
  const instructions = makeWidget("text");
  return {
    ...emptyScreen,
    name: isClass ? "Séance de classe" : "Épreuve",
    theme: isClass ? "lagon" : "nuit",
    widgets: isClass ? [
      { ...clock, grid: { x: 0, y: 0, w: 5, h: 4 } },
      { ...instructions, title: "Consignes", grid: { x: 5, y: 0, w: 7, h: 4 } },
      { ...makeWidget("agenda"), grid: { x: 0, y: 4, w: 8, h: 3 } },
      { ...makeWidget("sessions"), grid: { x: 8, y: 4, w: 4, h: 3 } },
    ] : [
      { ...clock, grid: { x: 0, y: 0, w: 12, h: 5 } },
      { ...instructions, title: "Consignes", grid: { x: 0, y: 5, w: 12, h: 3 } },
    ],
  };
}

function useScreenMedia(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

const duplicateName = (name: string) => (name.trim() || emptyScreen.name).slice(0,92) + " (copie)";

function readVisitorScreen(): ScreenContent {
  try {
    const saved = JSON.parse(localStorage.getItem(visitorKey) || "null");
    if (typeof saved?.name === "string" && Array.isArray(saved.widgets)) {
      return { ...saved, widgets: saved.widgets.filter((item: ScreenWidget) => item && Object.hasOwn(widgetTypes,item.kind) && widgetTypes[item.kind].local).map((item: ScreenWidget) =>
        item.kind === "sessions" ? { ...item, classId: "" } : item) };
    }
  } catch {}
  return { ...emptyScreen };
}

export function ProjectionScreens() {
  const admin = document.body.dataset.toolAdmin === "1";
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState("");
  const [fitSize, setFitSize] = useState({ width: 0, height: 0 });
  const [screens, setScreens] = useState<ScreenSummary[]>([]);
  const [selected, setSelected] = useState<SavedScreen | null>(null);
  const [draft, setDraft] = useState<ScreenContent>(() => admin ? emptyScreen : readVisitorScreen());
  const current = useRef(draft);
  const saved = useRef<SavedScreen | null>(null);
  const pending = useRef<Promise<boolean> | null>(null);
  const [library, setLibrary] = useState(admin);
  const [activeWidget, setActiveWidget] = useState("");
  const [panel, setPanel] = useState<"widgets" | "appearance" | "card">("widgets");
  const [panelOpen, setPanelOpen] = useState(false);
  const [chooser, setChooser] = useState<AddPosition | null>(null);
  const [retiring, setRetiring] = useState("");
  const [layoutUndo, setLayoutUndo] = useState<BentoTile[] | null>(null);
  const [layoutNotice, setLayoutNotice] = useState("");
  const compact = useScreenMedia("(max-width: 1000px)");
  const stacked = useScreenMedia("(max-width: 560px)");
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
  const layout = useMemo(() => bentoFromWidgets(draft.widgets, draft.columns), [draft.widgets,draft.columns]);
  const fitted = presenting && !!draft.fitProjection;
  const fittedLayout = useMemo(() => {
    if (!fitted) return layout;
    const ordered = layout.map(tile => draft.widgets.find(widget => widget.id === tile.id)!);
    return fitBento(layout, ordered.map(widgetSizeHint), fitSize.width, fitSize.height);
  }, [fitted, layout, draft.widgets, fitSize]);
  const expandedWidget = draft.widgets.find(widget => widget.id === expanded);

  useEffect(() => {
    if (!fitted || !canvas.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setFitSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    });
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [fitted]);

  const editingWidget = draft.widgets.find(widget => widget.id === activeWidget);
  const activeIndex = layout.findIndex(tile => tile.id === activeWidget);
  const kinds = widgetKinds.filter(kind => admin || widgetTypes[kind].local);

  function openScreen(screen: SavedScreen) {
    saved.current = screen;
    current.current = screen;
    setSelected(screen);
    setDraft(screen);
    closeInspector();
    setRetiring("");
    setLayoutUndo(null);
    setLayoutNotice("");
    setLibrary(false);
    window.scrollTo(0,0);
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
      const { name, theme, columns, widgets, appearance, fitProjection } = content;
      const { screen } = await api<{ screen: SavedScreen }>("screen_save", { name, theme, columns, widgets, appearance, fitProjection });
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

  function closeInspector() {
    setPanelOpen(false);
    setActiveWidget("");
    setPanel("widgets");
  }

  function editWidget(id: string) {
    setActiveWidget(id);
    setPanel("card");
    setPanelOpen(true);
  }

  function writeLayout(next: BentoTile[], widgets = current.current.widgets) {
    setLayoutUndo(null);
    setLayoutNotice("");
    const indexed = new Map(widgets.map(widget => [widget.id,widget]));
    change({ ...current.current, widgets: next.flatMap(({ id, ...grid }) => {
      const widget = indexed.get(id);
      return widget ? [{ ...widget, grid, wide: grid.w === 12 }] : [];
    }) });
  }

  function adjustLayout() {
    const byId = new Map(current.current.widgets.map(widget => [widget.id,widget]));
    const next = automaticBento(layout.flatMap(tile => {
      const widget = byId.get(tile.id);
      return widget ? [widgetSizeHint(widget)] : [];
    }));
    if (next.every((tile, index) => tile.id === layout[index]?.id && sameBento(tile, layout[index]))) {
      setLayoutNotice("Les cartes sont déjà ajustées.");
      return;
    }
    writeLayout(next);
    setLayoutUndo(layout);
    setLayoutNotice("Disposition ajustée aux contenus.");
  }

  function add(kind: WidgetKind, position?: AddPosition) {
    if (draft.widgets.length >= 16) return;
    const widget = makeWidget(kind);
    const { w, h } = widgetTypes[kind];
    const next = insertBento(layout, widget.id, w, h, position?.slot);
    writeLayout(next, [...current.current.widgets, widget]);
    setChooser(null);
    editWidget(widget.id);
  }

  function changeWidget(widget: ScreenWidget) {
    const data = current.current;
    change({ ...data, widgets: data.widgets.map(item => item.id === widget.id ? widget : item) });
  }

  function resize(w: number, h: number) {
    const tile = layout[activeIndex];
    if (tile) writeLayout(moveBento(layout, tile.id, snapBento({ ...tile, w, h })));
  }

  function finishRemoving(id: string) {
    setLayoutUndo(null);
    setLayoutNotice("");
    const data = current.current;
    change({ ...data, widgets: data.widgets.filter(widget => widget.id !== id) });
    setRetiring("");
  }

  function removeWidget(id: string) {
    closeInspector();
    if (retiring) finishRemoving(retiring);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) finishRemoving(id);
    else setRetiring(id);
  }

  useEffect(() => {
    if (!retiring) return;
    const timer = window.setTimeout(() => finishRemoving(retiring), 215);
    return () => window.clearTimeout(timer);
  }, [retiring]);

  async function returnToLibrary() {
    if (retiring) finishRemoving(retiring);
    if (await save()) {
      closeInspector();
      setLibrary(true);
      window.scrollTo(0,0);
      setConfirmDelete(false);
    }
  }

  useEffect(() => {
    if (!presenting) return;
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !stage.current?.querySelector("dialog[open]")) setPresenting(false); };
    const mode = () => { if (!document.fullscreenElement) setPresenting(false); };
    document.addEventListener("keydown", escape);
    document.addEventListener("fullscreenchange", mode);
    return () => { document.removeEventListener("keydown", escape); document.removeEventListener("fullscreenchange", mode); };
  }, [presenting]);

  async function project() {
    if (retiring) finishRemoving(retiring);
    setPresenting(true);
    closeInspector();
    void save();
    window.scrollTo(0,0);
    try { await stage.current?.requestFullscreen?.(); } catch { /* The browser-sized projection is already active. */ }
  }

  const showBoard = !admin || !!selected && !library;
  const activeTheme = showBoard ? draft.theme : "nuit";
  const appearance = showBoard ? draft.appearance : undefined;
  const panelTitle = panel === "appearance" ? "Apparence de l’écran" :
    panel === "card" && editingWidget ? (editingWidget.title || widgetTypes[editingWidget.kind].label) : "Ajouter une carte";
  const canAdd = draft.widgets.length < 16;

  const inspectorContents = panel === "card" && editingWidget && layout[activeIndex]
    ? <ScreenCardFields key={editingWidget.id} widget={editingWidget} tile={layout[activeIndex]} theme={draft.theme}
        appearance={draft.appearance} classes={classes} canMoveUp={activeIndex > 0} canMoveDown={activeIndex < layout.length-1}
        onChange={changeWidget} onSize={resize} onReorder={delta => writeLayout(reorderBento(layout, activeWidget, activeIndex + delta))}
        onDone={closeInspector} onRemove={() => removeWidget(editingWidget.id)} />
    : panel === "appearance"
      ? <ScreenAppearanceFields theme={draft.theme} appearance={draft.appearance} canCompact={layout.length > 1}
          onTheme={theme => change({ ...current.current, theme, appearance: { font: current.current.appearance?.font } })}
          onStyle={value => change({ ...current.current, appearance: value })}
          onCompact={() => writeLayout(compactBento(layout))} />
      : <WidgetPalette kinds={kinds} admin={admin} disabled={!canAdd} onPick={kind => add(kind)} compact />;

  return <main className="projection-screens" ref={stage} data-screen-theme={activeTheme} data-font={appearance?.font || "sans"}
    style={screenStyle(activeTheme,appearance)} data-projecting={presenting} data-fit={fitted} aria-label="Écrans de projection">
    <header className="screens-toolbar">
      {!presenting && (admin && showBoard ?
        <button className="screen-back" type="button" onClick={() => void returnToLibrary()} disabled={busy}>
          <ArrowLeft size={17} /> Mes écrans
        </button> :
        <a className="screen-back" href={admin ? "index.php?dashboard=1" : "index.php?read=1"}><ArrowLeft size={17} /> Feuillet</a>)}
      {!presenting && <span className="screens-tool-name"><LayoutDashboard size={17} /> Écrans de projection</span>}
      <div className="screen-toolbar-actions">
        {presenting ? <>
          <button type="button" className="screen-fit-toggle" aria-pressed={fitted}
            onClick={() => change({ ...current.current, fitProjection: !fitted })}><Scan size={17} /> Adapter à l’écran</button>
          <button className="screen-exit" onClick={() => {
            setPresenting(false);
            setExpanded("");
            if (document.fullscreenElement === stage.current) void document.exitFullscreen();
          }}><Pencil size={17} /> Quitter la projection</button>
        </> : showBoard &&
          <button type="button" className="screen-primary" onClick={() => void project()}><Maximize size={17} /> Projeter</button>}
      </div>
    </header>
    <div className="screens-inner">
      {!!error && !presenting && <div className="screen-alert" role="alert">{error}
        {dirty && (conflict ? <button type="button" disabled={busy}
          onClick={() => void create({ ...draft, name: duplicateName(draft.name) }, false)}>Enregistrer mes modifications dans une copie</button> :
          <button type="button" onClick={() => void save()}>Réessayer</button>)}
      </div>}
      {loading && <p role="status">Ouverture de la bibliothèque…</p>}
      {admin && ready && library && !presenting && <div className="screen-library-page">
        <h1>Mes écrans</h1>
        {screens.length > 0 && <div className="screen-library">{screens.map(screen => {
          return <button type="button" key={screen.id} className="screen-library-card" disabled={busy} onClick={() => void selectScreen(screen.id)}>
            <ScreenThumbnail tiles={screen.preview} theme={screen.theme} columns={screen.columns} appearance={screen.appearance} />
            <strong>{screen.name}</strong><small>{screen.widgetCount} carte{screen.widgetCount === 1 ? "" : "s"}</small>
          </button>;
        })}</div>}
        <h2>Nouvel écran</h2>
        <div className="screen-library">{presets.map(preset => <button type="button" key={preset.id}
          className="screen-preset" disabled={busy} onClick={() => void create(presetContent(preset.id))}>
          {preset.id === "blank" ? <Plus size={23} /> : <Presentation size={23} />}
          <span><strong>{preset.name}</strong><small>{preset.note}</small></span><ArrowUpRight size={17} />
        </button>)}</div>
      </div>}
      {showBoard && <>
        {presenting ? <h1 className="screen-projection-heading">{draft.name.trim() || emptyScreen.name}</h1> :
          <div className="screen-board-heading">
            <label><span className="screen-sr-only">Nom de l’écran</span><input maxLength={100} value={draft.name} placeholder={emptyScreen.name}
              onChange={event => change({ ...draft, name: event.target.value })} /></label>
            <p className="screen-saved" role="status">{localError ? "Stockage local indisponible" : error ? "Modifications à enregistrer" :
              dirty ? "Enregistrement…" : <><Check size={16} /> {admin ? "Enregistré" : "Sur cet appareil"}</>}</p>
          </div>}
        {!presenting && confirmDelete && <div className="screen-alert">
          Supprimer cet écran de la bibliothèque ?
          <button disabled={busy} onClick={() => void remove()}>Supprimer l’écran</button>
          <button onClick={() => setConfirmDelete(false)}>Annuler</button>
        </div>}
        <div className="screen-editor-layout" data-has-inspector={!presenting && !compact}>
          <div className="screen-canvas" ref={canvas}>
            {!presenting && <div className="screen-canvas-bar">
              <div><LayoutDashboard size={16} aria-hidden="true" /><strong>Grille Bento</strong></div>
              <div className="screen-canvas-actions">
                {compact && <button type="button" aria-label="Apparence de l’écran" onClick={() => {
                  setActiveWidget(""); setPanel("appearance"); setPanelOpen(true);
                }}><Palette size={17} /></button>}
                {admin && <>
                  <button type="button" disabled={busy} aria-label="Dupliquer l’écran" title="Dupliquer l’écran"
                    onClick={() => void create({ ...draft, name: duplicateName(draft.name) })}><Copy size={17} /></button>
                  <button type="button" disabled={busy} aria-label="Supprimer l’écran" title="Supprimer l’écran"
                    aria-expanded={confirmDelete} onClick={() => setConfirmDelete(!confirmDelete)}><Trash2 size={17} /></button>
                </>}
                <button className="screen-auto-action" type="button" disabled={!layout.length || !!retiring}
                  aria-label="Disposition auto" title="Ajuster les tailles au contenu" onClick={adjustLayout}>
                  <WandSparkles size={17} /> <span>Disposition auto</span><span className="screen-auto-short">Auto</span>
                </button>
                {canAdd && <ScreenAddButton onClick={() => setChooser({})} />}
              </div>
            </div>}
            {!presenting && layoutNotice && <div className="screen-layout-feedback">
              <small role="status">{layoutNotice}</small>
              {layoutUndo && <button type="button" onClick={() => writeLayout(layoutUndo)}><Undo2 size={15} /> Annuler</button>}
            </div>}
            <ScreenBento layout={fittedLayout} widgets={draft.widgets} classes={classes} appearance={draft.appearance} theme={draft.theme}
              stacked={stacked && !fitted} presenting={presenting} fitted={fitted} activeWidget={activeWidget} retiring={retiring}
              canAdd={canAdd} onLayout={writeLayout} onEdit={editWidget} onRemove={removeWidget} onExpand={setExpanded} onWidgetChange={changeWidget} onAdd={setChooser} />
          </div>
          {!presenting && !compact &&
            <aside className="screen-inspector" aria-label="Réglages du tableau de bord">
              <div className="screen-inspector-tabs">
                <button type="button" aria-pressed={panel === "widgets"} onClick={closeInspector}><Plus size={16} /> Cartes</button>
                <button type="button" aria-pressed={panel === "appearance"} onClick={() => {
                  setPanel("appearance"); setActiveWidget("");
                }}><Palette size={16} /> Apparence</button>
              </div>
              {panel === "card" && <h2>{panelTitle}</h2>}
              {inspectorContents}
              {!canAdd && panel === "widgets" && <p className="screen-placeholder">Cet écran contient déjà 16 cartes.</p>}
            </aside>}
        </div>
        {presenting && expandedWidget && <ScreenDialog title={expandedWidget.title || widgetTypes[expandedWidget.kind].label} onClose={() => setExpanded("")}>
          <div className="screen-projection-detail">
            <WidgetDisplay widget={expandedWidget} classes={classes} presenting onChange={changeWidget} />
          </div>
        </ScreenDialog>}
        {!presenting && compact && panelOpen && !chooser && <ScreenDialog title={panelTitle} sheet onClose={closeInspector}>
          {inspectorContents}
        </ScreenDialog>}
        {!presenting && chooser && <ScreenDialog title={chooser.slot ? "Ajouter à cet emplacement" : "Ajouter une carte"} anchor={chooser.anchor}
          onClose={() => setChooser(null)}>
          <ScreenWidgetChooser kinds={kinds} admin={admin} onPick={kind => add(kind, chooser)} />
        </ScreenDialog>}
      </>}
    </div>
  </main>;
}
