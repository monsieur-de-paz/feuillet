import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Scan, Copy, Layers2, LayoutDashboard, LayoutTemplate, Maximize, Palette, Pause, Pencil, Play, SlidersHorizontal, Trash2, Undo2, WandSparkles, X } from "lucide-react";
import { api, ApiError, setCsrf } from "./types";
import { makeWidget, widgetKinds, widgetSizeHint, widgetTypes, WidgetDisplay, type ClassCount, type ScreenWidget } from "./ScreenWidgets";
import { ScreenBento, type AddPosition } from "./ScreenBento";
import { automaticBento, bentoFromWidgets, compactBento, fitBento, insertBento, insertBentoGroup, moveBento, reorderBento, sameBento, snapBento, type BentoRect, type BentoTile } from "./bento-layout";
import { screenStyle } from "./screen-appearance";
import { ScreenAddButton, ScreenCardStyleFields, ScreenDialog, ScreenWidgetChooser, type WidgetKind } from "./ScreenInspector";
import { previewTiles } from "./ScreenThumbnail";
import { ScreenLibrary, type SavedScreen, type ScreenCatalog, type ScreenSummary } from "./ScreenLibrary";
import { ScreenSettings, type ScreenSettingsSection } from "./ScreenSettings";
import { FloatingSurface } from "./FloatingSurface";
import { ScreenCardMenu } from "./ScreenCardMenu";
import { changeScreenCardKind, decodeScreenCards, duplicateScreenCard, encodeScreenCards, isCardTextTarget, isScreenCardClipboard, maxCardClipboardSize } from "./screen-card-clipboard";
import { ScreenBackdrop } from "./ScreenBackdrop";
import { ScreenPresets } from "./ScreenPresets";
import { emptyScreen, type ScreenContent } from "./screen-presets";
import "./projection-screens.css";
import "./screen-bento.css";
import "./screen-studio.css";

type CardSurface =
  | { kind: "style"; id: string; anchor: HTMLElement }
  | { kind: "menu"; id: string; anchor: HTMLElement; point: { x: number; y: number }; slot?: BentoRect };

type CardClipboard = { text: string; at: number };

function summarize({ widgets, ...screen }: SavedScreen): ScreenSummary {
  return { ...screen, widgetCount: widgets.length, preview: previewTiles(widgets) };
}
const visitorKey = "feuillet.visitor-projection-screen";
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
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState("");
  const [fitSize, setFitSize] = useState({ width: 0, height: 0 });
  const [catalog, setCatalog] = useState<ScreenCatalog>({ screens: [], folders: [] });
  const [folderId, setFolderId] = useState<string | null>(null);
  const [selected, setSelected] = useState<SavedScreen | null>(null);
  const [draft, setDraft] = useState<ScreenContent>(() => admin ? emptyScreen : readVisitorScreen());
  const current = useRef(draft);
  const saved = useRef<SavedScreen | null>(null);
  const pending = useRef<Promise<boolean> | null>(null);
  const [library, setLibrary] = useState(admin);
  const [activeWidget, setActiveWidget] = useState("");
  const [selectedCards, setSelectedCards] = useState<string[]>([]);
  const [cardSurface, setCardSurface] = useState<CardSurface | null>(null);
  const [cardFocus, setCardFocus] = useState<{ id: string; reveal: boolean; edit: boolean } | null>(null);
  const [conversionUndo, setConversionUndo] = useState<ScreenWidget | null>(null);
  const clipboard = useRef<CardClipboard | null>(null);
  const clipboardChannel = useRef<BroadcastChannel | null>(null);
  const clipboardScope = new URL("./", location.href).href + (admin ? "admin" : "visitor");
  const [settingsSection, setSettingsSection] = useState<ScreenSettingsSection>("ambiance");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateCandidate, setTemplateCandidate] = useState<ScreenContent | null>(null);
  const [chooser, setChooser] = useState<AddPosition | null>(null);
  const [retiring, setRetiring] = useState("");
  const [layoutUndo, setLayoutUndo] = useState<BentoTile[] | null>(null);
  const [layoutNotice, setLayoutNotice] = useState("");
  const compact = useScreenMedia("(max-width: 1000px)");
  const stacked = useScreenMedia("(max-width: 560px)");
  const [presenting, setPresenting] = useState(false);
  const [wallpaperPaused, setWallpaperPaused] = useState(false);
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
    if (!cardFocus) return;
    const card = canvas.current?.querySelector<HTMLElement>(
      `[data-bento-id="${CSS.escape(cardFocus.id)}"] .bento-card`,
    );
    if (!card) return;
    if (cardFocus.reveal) card.scrollIntoView({ block: "nearest", inline: "nearest" });
    const text = cardFocus.edit && card.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      '.screen-inline-fields :is(textarea,input:not([type],[disabled]))',
    );
    if (text) {
      text.focus({ preventScroll: true });
      text.setSelectionRange(text.value.length, text.value.length);
    } else card.focus({ preventScroll: true });
    setCardFocus(null);
  }, [cardFocus]);

  useEffect(() => {
    if (!editingBoard || (!selectedCards.length && !cardSurface)) return;
    function clickOutside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(".screen-card-surface, [data-bento-id], [data-bento-selection]")) return;
      deselectCard();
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
  }, [selectedCards.length, cardSurface, editingBoard]);

  useEffect(() => {
    if (typeof BroadcastChannel !== "function") return;
    const channel = new BroadcastChannel(`feuillet.bento.clipboard:${clipboardScope}`);
    clipboardChannel.current = channel;
    channel.onmessage = ({ data }) => {
      if (data === "latest") {
        if (clipboard.current) channel.postMessage(clipboard.current);
      } else if (typeof data?.text === "string" && data.text.length <= maxCardClipboardSize && Number.isFinite(data.at) &&
                 data.at > (clipboard.current?.at ?? 0) && isScreenCardClipboard(data.text)) {
        clipboard.current = { text: data.text, at: data.at };
      }
    };
    channel.postMessage("latest");
    return () => { channel.close(); clipboardChannel.current = null; };
  }, [clipboardScope]);

  useEffect(() => {
    if (!editingBoard) return;
    function onCopy(event: ClipboardEvent) {
      if (event.defaultPrevented || !event.clipboardData || !selectedCards.length || document.getSelection()?.toString()) return;
      const target = event.target;
      if (isCardTextTarget(target)) {
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) ||
            !target.closest("[data-bento-id]") || target.selectionStart === null ||
            target.selectionStart !== target.selectionEnd) return;
      }
      const widgets = cardsForSelection(selectedCards);
      if (!widgets.length) return;
      event.clipboardData.setData("text/plain", rememberCards(widgets));
      event.preventDefault();
      reportCardAction(cardActionMessage(widgets.length,"copiée"));
    }

    function onPaste(event: ClipboardEvent) {
      if (event.defaultPrevented || !event.clipboardData || stage.current?.querySelector("dialog[open]")) return;
      const text = event.clipboardData.getData("text/plain");
      if (!isScreenCardClipboard(text)) return;
      event.preventDefault();
      pasteCards(text, cardSurface?.kind === "menu" ? cardSurface.slot : undefined);
    }
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, [selectedCards, cardSurface, editingBoard, clipboardScope]);

  function openScreen(screen: SavedScreen) {
    saved.current = screen;
    current.current = screen;
    setSelected(screen);
    setDraft(screen);
    resetEditorControls();
    closeTemplates();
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
        const catalog = await api<ScreenCatalog>("screen_list", undefined, {}, controller.signal);
        if (!alive) return;
        setCsrf(csrf);
        setCatalog(catalog);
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

  async function refreshCatalog() {
    try {
      const next = await api<ScreenCatalog>("screen_list");
      setCatalog(next);
      setFolderId((id) => next.folders.some((folder) => folder.id === id) ? id : null);
    } catch (reason) { setError((reason as Error).message); }
  }

  function updateSummary(screen: ScreenSummary) {
    setCatalog((data) => ({ ...data, screens: data.screens.map((item) => item.id === screen.id ? screen : item) }));
  }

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
          const acknowledged = { ...snapshot, id: screen.id, revision: screen.revision, updated_at: screen.updated_at, folderId: screen.folderId };
          saved.current = acknowledged;
          setSelected(acknowledged);
          updateSummary(summarize(screen));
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

  function closeTemplates() {
    setTemplatesOpen(false);
    setTemplateCandidate(null);
  }

  async function create(content: ScreenContent, saveOriginal = true) {
    if (!admin) {
      change(content);
      resetEditorControls();
      closeTemplates();
      window.scrollTo(0,0);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      if (saveOriginal && !await save()) return;
      const { name, theme, columns, widgets, appearance, fitProjection } = content;
      const destination = library ? folderId : saved.current?.folderId;
      const { screen } = await api<{ screen: SavedScreen }>("screen_save", {
        name, theme, columns, widgets, appearance, fitProjection, folderId: destination,
      });
      setCatalog((data) => ({ ...data, screens: [summarize(screen), ...data.screens] }));
      openScreen(screen);
    } catch (reason) {
      setError((reason as Error).message);
      if (library && reason instanceof ApiError && reason.code === "not_found") void refreshCatalog();
    }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      if (!await save() || !saved.current) return;
      const { id, revision } = saved.current;
      await api("screen_delete", { id, revision });
      setCatalog((data) => ({ ...data, screens: data.screens.filter((item) => item.id !== id) }));
      saved.current = null;
      current.current = emptyScreen;
      setSelected(null);
      setDraft(emptyScreen);
      resetEditorControls();
      setConfirmDelete(false);
      setLibrary(true);
      setError("");
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }

  function deselectCard() {
    setActiveWidget("");
    setSelectedCards([]);
    setCardFocus(null);
    setCardSurface(null);
  }

  function resetEditorControls() {
    setSettingsOpen(false);
    deselectCard();
  }

  function closeSettings() {
    setSettingsOpen(false);
    settingsTrigger.current?.focus({ preventScroll: true });
  }

  function selectCard(id: string, focus = false, reveal = false) {
    setActiveWidget(id);
    setSelectedCards([id]);
    if (focus) setCardFocus({ id, reveal, edit: true });
  }

  function toggleCardSelection(id: string) {
    setActiveWidget("");
    setCardFocus(null);
    setCardSurface(null);
    setSelectedCards(ids => ids.includes(id) ? ids.filter(key => key !== id) : [...ids,id]);
  }

  function openCardStyle(id: string, anchor: HTMLElement) {
    if (cardSurface?.kind === "style" && cardSurface.id === id) { closeCardSurface(); return; }
    selectCard(id);
    setCardSurface({ kind: "style", id, anchor: anchor.closest<HTMLElement>(".bento-tile") ?? anchor });
  }

  function openCardMenu(id: string, anchor: HTMLElement, point: { x: number; y: number }, slot?: BentoRect) {
    if (!id) deselectCard();
    else if (!selectedCards.includes(id)) selectCard(id);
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

  function cardsForSelection(ids: string[]) {
    const {widgets, columns} = current.current;
    return bentoFromWidgets(widgets,columns).filter(tile => ids.includes(tile.id)).map(({id,...grid}) =>
      ({...widgets.find(widget => widget.id === id)!, grid}));
  }

  function rememberCards(widgets: ScreenWidget[]) {
    const text = encodeScreenCards(widgets, clipboardScope);
    const entry = { text, at: Date.now() };
    clipboard.current = entry;
    clipboardChannel.current?.postMessage(entry);
    return text;
  }

  function cardActionMessage(count: number, action: "copiée" | "collée" | "dupliquée") {
    return count === 1 ? `Carte ${action}.` : `${count} cartes ${action}s.`;
  }

  function copySelection() {
    const widgets = cardsForSelection(selectedCards);
    if (!widgets.length) return;
    const text = rememberCards(widgets);
    void navigator.clipboard?.writeText(text).catch(() => {});
    closeCardSurface();
    reportCardAction(cardActionMessage(widgets.length,"copiée"));
  }

  function pasteCards(text: string, slot?: BentoRect) {
    const widgets = decodeScreenCards(text, clipboardScope);
    if (!widgets || (!admin && widgets.some(widget => !widgetTypes[widget.kind].local))) {
      reportCardAction("Copie une carte de cet espace avant de la coller.");
      return;
    }
    insertCopies(widgets,"collée",slot);
  }

  async function pasteFromMenu(slot?: BentoRect) {
    closeCardSurface();
    const screenId = saved.current?.id;
    const text = clipboard.current?.text || await navigator.clipboard?.readText().catch(() => "") || "";
    if (!editingBoardRef.current || saved.current?.id !== screenId) return;
    pasteCards(text, slot);
  }

  function insertCopies(widgets: ScreenWidget[], action: "collée" | "dupliquée", slot?: BentoRect) {
    const data = current.current;
    if (!widgets.length) return;
    if (data.widgets.length + widgets.length > 16) {
      reportCardAction("Cet écran peut contenir jusqu’à 16 cartes.");
      return;
    }
    const previous = bentoFromWidgets(data.widgets,data.columns);
    const copies = widgets.map(duplicateScreenCard);
    if (copies.length === 1) insertCard(copies[0],slot);
    else {
      const next = insertBentoGroup(previous,copies.map(({id,grid}) => ({id,...grid!})),slot);
      if (!next) {
        reportCardAction("Il manque de place pour cette disposition. Resserre les cartes ou choisis un autre écran.");
        return;
      }
      writeLayout(next,[...data.widgets,...copies]);
      setCardSurface(null);
      setActiveWidget("");
      setSelectedCards(copies.map(({id}) => id));
      setCardFocus({id:copies[0].id,reveal:true,edit:false});
    }
    reportCardAction(cardActionMessage(copies.length,action));
    setLayoutUndo(previous);
  }

  function duplicateSelection() {
    insertCopies(cardsForSelection(selectedCards),"dupliquée");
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
    setSelectedCards(ids => {
      const keep = ids.filter(id => next.some(tile => tile.id === id));
      return keep.length === ids.length ? ids : keep;
    });
    if (activeWidget && !next.some(tile => tile.id === activeWidget)) setActiveWidget("");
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
    deselectCard();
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
      resetEditorControls();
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
    setWallpaperPaused(false);
    resetEditorControls();
    void save();
    window.scrollTo(0,0);
    try { await stage.current?.requestFullscreen?.(); } catch { /* The browser-sized projection is already active. */ }
  }

  const activeTheme = showBoard ? draft.theme : "nuit";
  const appearance = showBoard ? draft.appearance : undefined;
  const canAdd = draft.widgets.length < 16;
  const groupCount = selectedCards.length;
  const surfaceCount = surfaceWidget ? groupCount : 0;
  const canDuplicate = draft.widgets.length + groupCount <= 16;

  const settings = editingBoard && settingsOpen && (
    <ScreenSettings id="screen-settings" section={settingsSection} onSection={setSettingsSection} sheet={compact}
        onClose={closeSettings} theme={draft.theme} appearance={draft.appearance} admin={admin}
        canCompact={layout.length > 1 && !retiring} canArrange={!!layout.length && !retiring}
        fitProjection={!!draft.fitProjection}
        onTheme={theme => change({ ...current.current, theme, appearance: { ...current.current.appearance, background:undefined,accent:undefined } })}
        onStyle={patch => change({ ...current.current, appearance: { ...current.current.appearance, ...patch } })}
        onBackdrop={patch => {
          if (!editingBoardRef.current || saved.current?.id !== selected?.id) return;
          const state = current.current;
          change({...state,appearance:{...state.appearance,backdrop:{kind:"solid",...state.appearance?.backdrop,...patch}}});
        }}
        onCompact={() => writeLayout(compactBento(layout))} onArrange={adjustLayout}
        onFit={() => change({ ...current.current, fitProjection: !current.current.fitProjection })} />
  );

  return <main className="projection-screens" ref={stage} data-screen-theme={activeTheme} data-font={appearance?.font || "sans"}
    style={screenStyle(activeTheme,appearance)} data-projecting={presenting} data-fit={fitted} data-editing={editingBoard}
    data-custom-backdrop={!!appearance?.backdrop && appearance.backdrop.kind !== "solid"}
    aria-label="Écrans de projection">
    <ScreenBackdrop theme={activeTheme} appearance={appearance} paused={presenting && wallpaperPaused} />
    <header className="screens-toolbar">
      {!presenting && (admin && showBoard ?
        <button className="screen-back" type="button" onClick={() => void returnToLibrary()} disabled={busy}>
          <ArrowLeft size={17} /> Mes écrans
        </button> :
        <a className="screen-back" href={admin ? "index.php?dashboard=1" : "index.php?read=1"}><ArrowLeft size={17} /> Feuillet</a>)}
      {!presenting && <span className="screens-tool-name"><LayoutDashboard size={17} /> Écrans de projection</span>}
      <div className="screen-toolbar-actions">
        {presenting ? <>
          {appearance?.backdrop?.kind === "animated" && appearance.backdrop.pace !== 0 &&
            <button type="button" className="screen-pause-wallpaper" aria-label="Mettre l’animation du fond en pause"
              aria-pressed={wallpaperPaused} title={wallpaperPaused ? "Relancer le fond animé" : "Mettre le fond en pause"}
              onClick={() => setWallpaperPaused(!wallpaperPaused)}>
              {wallpaperPaused ? <Play size={16} /> : <Pause size={16} />}
            </button>}
          <button type="button" className="screen-fit-toggle" aria-pressed={fitted}
            onClick={() => change({ ...current.current, fitProjection: !fitted })}><Scan size={17} /> Adapter à l’écran</button>
          <button className="screen-exit" onClick={() => {
            setPresenting(false);
            setExpanded("");
            if (document.fullscreenElement === stage.current) void document.exitFullscreen();
          }}><Pencil size={17} /> Quitter la projection</button>
        </> : showBoard && <>
          <button type="button" className="screen-settings-trigger" ref={settingsTrigger}
            aria-label="Réglages de l’écran" title="Réglages de l’écran" aria-expanded={settingsOpen}
            aria-controls={settingsOpen ? "screen-settings" : undefined} onClick={() => {
              if (settingsOpen) closeSettings();
              else { deselectCard(); setSettingsOpen(true); }
            }}>
            <SlidersHorizontal size={17} aria-hidden="true" /><span>Réglages</span>
          </button>
          <button type="button" className="screen-primary" onClick={() => void project()}><Maximize size={17} /> Projeter</button>
        </>}
      </div>
    </header>
    <div className="screens-inner">
      {!!error && !presenting && <div className="screen-alert" role="alert">{error}
        {dirty && (conflict ? <button type="button" disabled={busy}
          onClick={() => void create({ ...draft, name: duplicateName(draft.name) }, false)}>Enregistrer mes modifications dans une copie</button> :
          <button type="button" onClick={() => void save()}>Réessayer</button>)}
      </div>}
      {loading && <p role="status">Ouverture de la bibliothèque…</p>}
      {admin && ready && library && !presenting && <ScreenLibrary {...catalog} folderId={folderId} busy={busy}
        onFolder={setFolderId} onOpen={(id) => void selectScreen(id)} onCreate={() => setTemplatesOpen(true)}
        onSavedFolder={(folder) => setCatalog((data) => ({
          ...data, folders: [...data.folders.filter((item) => item.id !== folder.id), folder],
        }))}
        onDeletedFolder={(id) => {
          setCatalog((data) => ({
            folders: data.folders.filter((folder) => folder.id !== id),
            screens: data.screens.map((screen) => screen.folderId === id ? { ...screen, folderId: undefined } : screen),
          }));
          if (folderId === id) setFolderId(null);
        }}
        onMoved={updateSummary} onRefresh={() => void refreshCatalog()} />}
      {showBoard && <>
        {presenting ? <h1 className="screen-projection-heading">{draft.name.trim() || emptyScreen.name}</h1> :
          <div className="screen-board-heading">
            <label><span className="screen-sr-only">Nom de l’écran</span><input maxLength={100} value={draft.name} placeholder={emptyScreen.name}
              onChange={event => change({ ...current.current, name: event.target.value })} /></label>
            <p className="screen-saved" role="status">{localError ? "Stockage local indisponible" : error ? "Modifications à enregistrer" :
              dirty ? "Enregistrement…" : <><Check size={16} /> {admin ? "Enregistré" : "Sur cet appareil"}</>}</p>
          </div>}
        {!presenting && confirmDelete && <div className="screen-alert">
          Supprimer cet écran de la bibliothèque ?
          <button disabled={busy} onClick={() => void remove()}>Supprimer l’écran</button>
          <button onClick={() => setConfirmDelete(false)}>Annuler</button>
        </div>}
        <div className="screen-editor-layout" data-has-inspector={editingBoard && settingsOpen && !compact}>
          <div className="screen-canvas" ref={canvas}>
            {!presenting && <div className="screen-canvas-bar">
              {groupCount > 1 ? <div className="screen-group-actions" data-bento-selection>
                <span role="status">{groupCount} cartes sélectionnées</span>
                <button type="button" aria-label="Copier la sélection" title="Copier la sélection" onClick={copySelection}><Copy size={17} /></button>
                <button type="button" aria-label="Dupliquer la sélection" title="Dupliquer la sélection" disabled={!canDuplicate} onClick={duplicateSelection}><Layers2 size={17} /></button>
                <button type="button" aria-label="Désélectionner les cartes" title="Désélectionner les cartes" onClick={deselectCard}><X size={17} /></button>
              </div> : <div><LayoutDashboard size={16} aria-hidden="true" /><strong>Grille Bento</strong></div>}
              <div className="screen-canvas-actions">
                {!admin && <button type="button" aria-label="Modèles d’écran" title="Modèles d’écran"
                  onClick={() => setTemplatesOpen(true)}><LayoutTemplate size={17} /></button>}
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
            <div className="screen-canvas-scroll"><ScreenBento key={selected?.id || "visitor"} layout={fittedLayout} widgets={draft.widgets} classes={classes} appearance={draft.appearance} theme={draft.theme}
              stacked={stacked && !fitted} presenting={presenting} fitted={fitted} activeWidget={activeWidget} selectedCards={selectedCards} retiring={retiring}
              canAdd={canAdd} onLayout={writeLayout} onSelect={selectCard} onToggleSelection={toggleCardSelection} onStyle={openCardStyle}
              onContext={openCardMenu} onRemove={removeWidget} onExpand={setExpanded} onWidgetChange={changeWidget} onAdd={setChooser} /></div>
          </div>
          {!compact && settings}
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
          <ScreenCardMenu widget={surfaceWidget} count={surfaceCount} kinds={kinds} canAdd={canAdd} canDuplicate={canDuplicate}
            onStyle={() => surfaceWidget && openCardStyle(surfaceWidget.id, cardSurface.anchor)}
            onCopy={copySelection}
            onPaste={() => void pasteFromMenu(cardSurface.slot)}
            onDuplicate={duplicateSelection}
            onKind={kind => surfaceWidget && convertCard(surfaceWidget, kind)}
            onRemove={() => surfaceWidget && removeWidget(surfaceWidget.id)} />
        </FloatingSurface>}
        {presenting && expandedWidget && <ScreenDialog title={expandedWidget.title || widgetTypes[expandedWidget.kind].label} onClose={() => setExpanded("")}>
          <div className="screen-projection-detail">
            <WidgetDisplay widget={expandedWidget} classes={classes} presenting onChange={changeWidget} />
          </div>
        </ScreenDialog>}
        {compact && settings}
        {!presenting && chooser && <ScreenDialog title={chooser.slot ? "Ajouter à cet emplacement" : "Ajouter une carte"} anchor={chooser.anchor}
          onClose={() => setChooser(null)}>
          <ScreenWidgetChooser kinds={kinds} admin={admin} onPick={kind => add(kind, chooser)} />
        </ScreenDialog>}
      </>}
      {!presenting && templatesOpen && <ScreenDialog className="screen-template-dialog" title="Modèles d’écran" onClose={closeTemplates}>
        {admin && !!error && <p className="screen-alert" role="alert">{error}</p>}
        {templateCandidate ? <div className="screen-template-confirm">
          <p>Remplacer cet écran par « {templateCandidate.name} » ?</p>
          <div className="screen-fields-inline">
            <button type="button" onClick={() => setTemplateCandidate(null)}>Revenir aux modèles</button>
            <button type="button" className="screen-primary" onClick={() => void create(templateCandidate)}>Appliquer ce modèle</button>
          </div>
        </div> : <ScreenPresets admin={admin} busy={busy} onPick={content => {
          if (!admin && (draft.widgets.length || draft.appearance || draft.name !== emptyScreen.name)) setTemplateCandidate(content);
          else void create(content);
        }} />}
      </ScreenDialog>}
    </div>
  </main>;
}
