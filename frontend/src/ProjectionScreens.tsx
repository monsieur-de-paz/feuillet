import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, Scan, Copy, LayoutDashboard, Maximize, Palette, Pencil, Plus, Presentation, Trash2, Undo2, WandSparkles, X } from "lucide-react";
import { api, ApiError, setCsrf } from "./types";
import { makeWidget, widgetKinds, widgetSizeHint, widgetTypes, WidgetDisplay, type ClassCount, type ScreenWidget } from "./ScreenWidgets";
import { ScreenBento, type AddPosition } from "./ScreenBento";
import { automaticBento, bentoFromWidgets, compactBento, fitBento, insertBento, moveBento, reorderBento, sameBento, snapBento, type BentoRect, type BentoTile } from "./bento-layout";
import { screenStyle, type ScreenAppearance, type ScreenTheme } from "./screen-appearance";
import { ScreenAddButton, ScreenAppearanceFields, ScreenCardStyleFields, ScreenDialog, ScreenWidgetChooser, WidgetPalette, type WidgetKind } from "./ScreenInspector";
import { ScreenThumbnail, previewTiles, type PreviewTile } from "./ScreenThumbnail";
import { FloatingSurface } from "./FloatingSurface";
import { ScreenCardMenu } from "./ScreenCardMenu";
import { changeScreenCardKind, decodeScreenCard, duplicateScreenCard, encodeScreenCard, isCardTextTarget, screenCardClipboardPrefix } from "./screen-card-clipboard";
import "./projection-screens.css";
import "./screen-bento.css";

type CardSurface =
  | { kind: "style"; id: string; anchor: HTMLElement }
  | { kind: "menu"; id: string; anchor: HTMLElement; point: { x: number; y: number }; slot?: BentoRect };

type CardClipboard = { text: string; at: number };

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
  const [cardSurface, setCardSurface] = useState<CardSurface | null>(null);
  const [cardFocus, setCardFocus] = useState<{ id: string; reveal: boolean } | null>(null);
  const [conversionUndo, setConversionUndo] = useState<ScreenWidget | null>(null);
  const clipboard = useRef<CardClipboard | null>(null);
  const clipboardChannel = useRef<BroadcastChannel | null>(null);
  const clipboardScope = new URL("./", location.href).href + (admin ? "admin" : "visitor");
  const [panel, setPanel] = useState<"widgets" | "appearance">("widgets");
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

  const surfaceWidget = draft.widgets.find(widget => widget.id === cardSurface?.id);
  const surfaceIndex = layout.findIndex(tile => tile.id === cardSurface?.id);
  const kinds = widgetKinds.filter(kind => admin || widgetTypes[kind].local);
  const showBoard = !admin || !!selected && !library;
  const editingBoard = showBoard && !presenting;
  const editingBoardRef = useRef(editingBoard);
  editingBoardRef.current = editingBoard;

  useLayoutEffect(() => {
    if (!cardFocus || cardFocus.id !== activeWidget) return;
    const card = canvas.current?.querySelector<HTMLElement>(
      `[data-bento-id="${CSS.escape(cardFocus.id)}"] .bento-card`,
    );
    if (!card) return;
    if (cardFocus.reveal) card.scrollIntoView({ block: "nearest", inline: "nearest" });
    const text = card.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      '.screen-inline-fields :is(textarea,input:not([type],[disabled]))',
    );
    if (text) {
      text.focus({ preventScroll: true });
      text.setSelectionRange(text.value.length, text.value.length);
    } else card.focus({ preventScroll: true });
    setCardFocus(null);
  }, [activeWidget, cardFocus]);

  useEffect(() => {
    if (!editingBoard || (!activeWidget && !cardSurface)) return;
    function clickOutside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(".screen-card-surface")) return;
      if (target.closest<HTMLElement>("[data-bento-id]")?.dataset.bentoId !== activeWidget) deselectCard();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !cardSurface && !stage.current?.querySelector("dialog[open]")) {
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && focused.closest(".bento-card")) focused.blur();
        deselectCard();
      }
    }
    window.addEventListener("pointerdown", clickOutside, true);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", clickOutside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [activeWidget, cardSurface, editingBoard]);

  useEffect(() => {
    if (typeof BroadcastChannel !== "function") return;
    const channel = new BroadcastChannel(`feuillet.bento.clipboard:${clipboardScope}`);
    clipboardChannel.current = channel;
    channel.onmessage = ({ data }) => {
      if (data === "latest") {
        if (clipboard.current) channel.postMessage(clipboard.current);
      } else if (typeof data?.text === "string" && data.text.length <= 200000 && Number.isFinite(data.at) &&
                 data.at > (clipboard.current?.at ?? 0) && data.text.startsWith(screenCardClipboardPrefix)) {
        clipboard.current = { text: data.text, at: data.at };
      }
    };
    channel.postMessage("latest");
    return () => { channel.close(); clipboardChannel.current = null; };
  }, [clipboardScope]);

  useEffect(() => {
    if (!editingBoard) return;
    function onCopy(event: ClipboardEvent) {
      if (event.defaultPrevented || !event.clipboardData || !activeWidget || document.getSelection()?.toString()) return;
      const target = event.target;
      if (isCardTextTarget(target)) {
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) ||
            !target.closest("[data-bento-id]") || target.selectionStart === null ||
            target.selectionStart !== target.selectionEnd) return;
      }
      const widget = current.current.widgets.find(item => item.id === activeWidget);
      if (!widget) return;
      event.clipboardData.setData("text/plain", rememberCard(widget));
      event.preventDefault();
      reportCardAction("Carte copiée.");
    }
    function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented || !event.clipboardData || stage.current?.querySelector("dialog[open]")) return;
      const text = event.clipboardData.getData("text/plain");
      if (!text.startsWith(screenCardClipboardPrefix)) return;
      event.preventDefault();
      pasteCard(text, cardSurface?.kind === "menu" ? cardSurface.slot : undefined);
    }
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, [activeWidget, cardSurface, editingBoard, clipboardScope]);

  function openScreen(screen: SavedScreen) {
    saved.current = screen;
    current.current = screen;
    setSelected(screen);
    setDraft(screen);
    closeInspector();
    setRetiring("");
    setConversionUndo(null);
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
    if (!admin) { change(content); closeInspector(); return; }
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
      closeInspector();
      setConfirmDelete(false);
      setLibrary(true);
      setError("");
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  function deselectCard() {
    setActiveWidget("");
    setCardFocus(null);
    setCardSurface(null);
  }

  function closeInspector() {
    setPanelOpen(false);
    setPanel("widgets");
    deselectCard();
  }

  function selectCard(id: string, focus = false, reveal = false) {
    setActiveWidget(id);
    if (focus) setCardFocus({ id, reveal });
  }

  function openCardStyle(id: string, anchor: HTMLElement) {
    if (cardSurface?.kind === "style" && cardSurface.id === id) { closeCardSurface(); return; }
    selectCard(id);
    setCardSurface({ kind: "style", id, anchor: anchor.closest<HTMLElement>(".bento-tile") ?? anchor });
  }

  function openCardMenu(id: string, anchor: HTMLElement, point: { x: number; y: number }, slot?: BentoRect) {
    setActiveWidget(id);
    setCardSurface({ kind: "menu", id, anchor: anchor.closest<HTMLElement>(".bento-tile") ?? anchor, point, slot });
  }

  function closeCardSurface() {
    if (document.activeElement?.closest(".screen-card-surface") && cardSurface?.id) {
      cardSurface.anchor.querySelector<HTMLElement>(".bento-card")?.focus({ preventScroll: true });
    }
    setCardSurface(null);
  }

  function reportCardAction(message: string, previous: ScreenWidget | null = null) {
    setLayoutUndo(null);
    setConversionUndo(previous);
    setLayoutNotice(message);
  }

  function rememberCard(widget: ScreenWidget) {
    const data = current.current;
    const tile = bentoFromWidgets(data.widgets, data.columns).find(item => item.id === widget.id);
    const grid = tile && { x: tile.x, y: tile.y, w: tile.w, h: tile.h };
    const text = encodeScreenCard({ ...widget, grid }, clipboardScope);
    const entry = { text, at: Date.now() };
    clipboard.current = entry;
    clipboardChannel.current?.postMessage(entry);
    return text;
  }

  function copyCard(widget: ScreenWidget) {
    const text = rememberCard(widget);
    void navigator.clipboard?.writeText(text).catch(() => {});
    closeCardSurface();
    reportCardAction("Carte copiée.");
  }

  function pasteCard(text: string, slot?: BentoRect) {
    const widget = decodeScreenCard(text, clipboardScope);
    if (!widget || (!admin && !widgetTypes[widget.kind].local)) {
      reportCardAction("Copie une carte de cet espace avant de la coller.");
      return;
    }
    if (insertCard(duplicateScreenCard(widget), slot)) reportCardAction("Carte collée.");
    else reportCardAction("Cet écran contient déjà 16 cartes.");
  }

  async function pasteFromMenu(slot?: BentoRect) {
    closeCardSurface();
    const screenId = saved.current?.id;
    const text = clipboard.current?.text || await navigator.clipboard?.readText().catch(() => "") || "";
    if (!editingBoardRef.current || saved.current?.id !== screenId) return;
    pasteCard(text, slot);
  }

  function duplicateCard(widget: ScreenWidget) {
    if (insertCard(duplicateScreenCard(widget))) reportCardAction("Carte dupliquée.");
  }

  function convertCard(widget: ScreenWidget, kind: WidgetKind) {
    changeWidget(changeScreenCardKind(widget, kind));
    setCardSurface(null);
    selectCard(widget.id, true);
    reportCardAction(`Carte convertie en « ${widgetTypes[kind].label} ».`, widget);
  }

  function undoConversion(widget: ScreenWidget) {
    const converted = current.current.widgets.find(item => item.id === widget.id);
    if (!converted) return;
    changeWidget({ ...widget, grid: converted.grid, wide: converted.wide });
    reportCardAction("Type précédent rétabli.");
    selectCard(widget.id, true);
  }

  function writeLayout(next: BentoTile[], widgets = current.current.widgets) {
    setLayoutUndo(null);
    setLayoutNotice("");
    setConversionUndo(null);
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

  function insertCard(widget: ScreenWidget, slot?: BentoRect) {
    const data = current.current;
    if (data.widgets.length >= 16) return false;
    const { w, h } = widget.grid ?? widgetTypes[widget.kind];
    const next = insertBento(bentoFromWidgets(data.widgets, data.columns), widget.id, w, h, slot);
    if (!next.some(tile => tile.id === widget.id)) return false;
    writeLayout(next, [...data.widgets, widget]);
    setChooser(null);
    setCardSurface(null);
    selectCard(widget.id, true, true);
    return true;
  }

  function add(kind: WidgetKind, position?: AddPosition) {
    insertCard(makeWidget(kind), position?.slot);
  }

  function changeWidget(widget: ScreenWidget) {
    if (conversionUndo?.id === widget.id) {
      setConversionUndo(null);
      setLayoutNotice("");
    }
    const data = current.current;
    change({ ...data, widgets: data.widgets.map(item => item.id === widget.id ? widget : item) });
  }

  function resize(w: number, h: number) {
    const tile = layout[surfaceIndex];
    if (tile) writeLayout(moveBento(layout, tile.id, snapBento({ ...tile, w, h })));
  }

  function finishRemoving(id: string) {
    setLayoutUndo(null);
    setLayoutNotice("");
    setConversionUndo(null);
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

  useEffect(() => {
    if (!layoutNotice || layoutUndo || conversionUndo) return;
    const timeout = window.setTimeout(() => setLayoutNotice(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [layoutNotice, layoutUndo, conversionUndo]);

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

  const activeTheme = showBoard ? draft.theme : "nuit";
  const appearance = showBoard ? draft.appearance : undefined;
  const panelTitle = panel === "appearance" ? "Apparence de l’écran" : "Ajouter une carte";
  const canAdd = draft.widgets.length < 16;

  const inspectorContents = panel === "appearance"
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
                  deselectCard(); setPanel("appearance"); setPanelOpen(true);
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
              {(layoutUndo || conversionUndo) && <button type="button" onClick={() => {
                if (layoutUndo) writeLayout(layoutUndo);
                else if (conversionUndo) undoConversion(conversionUndo);
              }}><Undo2 size={15} /> Annuler</button>}
            </div>}
            <ScreenBento key={selected?.id || "visitor"} layout={fittedLayout} widgets={draft.widgets} classes={classes} appearance={draft.appearance} theme={draft.theme}
              stacked={stacked && !fitted} presenting={presenting} fitted={fitted} activeWidget={activeWidget} retiring={retiring}
              canAdd={canAdd} onLayout={writeLayout} onSelect={selectCard} onStyle={openCardStyle}
              onContext={openCardMenu} onRemove={removeWidget} onExpand={setExpanded} onWidgetChange={changeWidget} onAdd={setChooser} />
          </div>
          {!presenting && !compact &&
            <aside className="screen-inspector" aria-label="Réglages du tableau de bord">
              <div className="screen-inspector-tabs">
                <button type="button" aria-pressed={panel === "widgets"} onClick={closeInspector}><Plus size={16} /> Cartes</button>
                <button type="button" aria-pressed={panel === "appearance"} onClick={() => {
                  setPanel("appearance"); deselectCard();
                }}><Palette size={16} /> Apparence</button>
              </div>
              {inspectorContents}
              {!canAdd && panel === "widgets" && <p className="screen-placeholder">Cet écran contient déjà 16 cartes.</p>}
            </aside>}
        </div>
        {editingBoard && cardSurface?.kind === "style" && surfaceWidget && layout[surfaceIndex] &&
          <FloatingSurface key={`style-${surfaceWidget.id}`} anchor={cardSurface.anchor} onClose={closeCardSurface}
            className="screen-card-surface screen-card-style" label="Style et taille de la carte" role="dialog" matchAnchorWidth={false} stayBesideAnchor>
            <div className="screen-card-style-head">
              <Palette size={17} aria-hidden="true" /><strong>Style et taille</strong>
              <button type="button" aria-label="Fermer les réglages de la carte" onClick={closeCardSurface}><X size={17} /></button>
            </div>
            <ScreenCardStyleFields widget={surfaceWidget} tile={layout[surfaceIndex]} theme={draft.theme} appearance={draft.appearance}
              canMoveUp={surfaceIndex > 0} canMoveDown={surfaceIndex < layout.length - 1} onChange={changeWidget} onSize={resize}
              onReorder={delta => writeLayout(reorderBento(layout, surfaceWidget.id, surfaceIndex + delta))} />
          </FloatingSurface>}
        {editingBoard && cardSurface?.kind === "menu" && <FloatingSurface key={`menu-${cardSurface.id}`}
          anchor={cardSurface.anchor} point={cardSurface.point} onClose={closeCardSurface}
          className="screen-card-surface screen-card-menu" label={surfaceWidget ? "Actions de la carte" : "Actions de la grille"}
          matchAnchorWidth={false}>
          <ScreenCardMenu widget={surfaceWidget} kinds={kinds} canAdd={canAdd}
            onStyle={() => surfaceWidget && openCardStyle(surfaceWidget.id, cardSurface.anchor)}
            onCopy={() => surfaceWidget && copyCard(surfaceWidget)}
            onPaste={() => void pasteFromMenu(cardSurface.slot)}
            onDuplicate={() => surfaceWidget && duplicateCard(surfaceWidget)}
            onKind={kind => surfaceWidget && convertCard(surfaceWidget, kind)}
            onRemove={() => surfaceWidget && removeWidget(surfaceWidget.id)} />
        </FloatingSurface>}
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
