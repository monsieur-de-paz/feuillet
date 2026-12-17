import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { Check, Ellipsis, Expand, Palette, Plus, Scaling, X } from "lucide-react";
import {
  bentoBottom,
  bentoColumns,
  bentoRows,
  freeBentoSlot,
  moveBento,
  moveBentoGroup,
  reorderBento,
  reorderBentoGroup,
  sameBento,
  snapBento,
  snapBentoGroup,
  type BentoRect,
  type BentoTile,
} from "./bento-layout";
import {
  WidgetDisplay,
  WidgetFields,
  widgetTypes,
  type ClassCount,
  type ScreenWidget,
} from "./ScreenWidgets";
import {
  tileStyle,
  cardMaterial,
  type ScreenAppearance,
  type ScreenTheme,
} from "./screen-appearance";

import { isCardTextTarget } from "./screen-card-clipboard";

const ScreenGlass = lazy(() => import("./ScreenGlass"));

export type AddPosition = {
  slot?: BentoRect;
  anchor?: { x: number; y: number };
};
type GestureMode = "move" | "resize";
type Gesture = {
  id: string;
  mode: GestureMode;
  pointer: number;
  target: HTMLElement;
  elements: HTMLElement[];
  group: BentoTile[];
  base: BentoTile[];
  item: BentoTile;
  next: BentoTile[];
  start: { x: number; y: number };
  point: { x: number; y: number };
  stepX: number;
  stepY: number;
  centers: number[];
  last: BentoRect;
  started: boolean;
  fromControl: boolean;
  toggle: boolean;
};

function area(tile: BentoRect) {
  return `${tile.y + 1} / ${tile.x + 1} / span ${tile.h} / span ${tile.w}`;
}

function ScreenCardBody({ widget, classes, editing, presenting, onChange }: {
  widget: ScreenWidget;
  classes: ClassCount[];
  editing: boolean;
  presenting: boolean;
  onChange: (widget: ScreenWidget) => void;
}) {
  const [mediaOpened, setMediaOpened] = useState(false);
  const isMedia = widget.kind === "image" || widget.kind === "video";
  useEffect(() => {
    if (editing && isMedia) setMediaOpened(true);
  }, [editing, isMedia]);

  return <div className="bento-card-body" data-inline-editor={editing || undefined}>
    {/* Keep in-progress uploads and video links alive when the card loses focus. */}
    {(editing || isMedia && mediaOpened) && <div className="screen-inline-fields screen-widget-fields" hidden={!editing}>
      <WidgetFields widget={widget} change={onChange} classes={classes} inline />
    </div>}
    {!editing && <WidgetDisplay widget={widget} classes={classes} presenting={presenting} onChange={onChange} />}
  </div>;
}

export function ScreenBento({
  layout,
  widgets,
  theme,
  appearance,
  classes,
  stacked,
  presenting,
  fitted,
  activeWidget,
  selectedCards,
  retiring,
  canAdd,
  onLayout,
  onSelect,
  onToggleSelection,
  onStyle,
  onContext,
  onRemove,
  onExpand,
  onWidgetChange,
  onAdd,
}: {
  layout: BentoTile[];
  widgets: ScreenWidget[];
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  classes: ClassCount[];
  stacked: boolean;
  presenting: boolean;
  fitted: boolean;
  activeWidget: string;
  selectedCards: string[];
  retiring: string;
  canAdd: boolean;
  onLayout: (layout: BentoTile[]) => void;
  onSelect: (id: string, focus?: boolean) => void;
  onToggleSelection: (id: string) => void;
  onStyle: (id: string, anchor: HTMLElement) => void;
  onContext: (id: string, anchor: HTMLElement, point: { x: number; y: number }, slot?: BentoRect) => void;
  onRemove: (id: string) => void;
  onExpand: (id: string) => void;
  onWidgetChange: (widget: ScreenWidget) => void;
  onAdd: (position: AddPosition) => void;
}) {
  const opticalCards = widgets.filter(widget => cardMaterial(appearance,widget.appearance) === "glass")
    .slice(0,8).map(widget => widget.id);
  const grid = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef(0);
  const animations = useRef(new Map<string, Animation>());
  type TileBox = Pick<DOMRect, "left" | "top" | "width" | "height">;
  const before = useRef<Map<string, TileBox> | null>(null);
  const settled = useRef<{
    context: string;
    tiles: Map<string, TileBox>;
  } | null>(null);
  const [preview, setPreview] = useState<BentoTile[] | null>(null);
  const [held, setHeld] = useState("");
  const [hoverSlot, setHoverSlot] = useState<BentoRect | null>(null);
  const [notice, setNotice] = useState("");
  const [overflowing, setOverflowing] = useState<string[]>([]);

  useEffect(() => {
    if (!fitted || !grid.current) return;
    const bodies = Array.from(grid.current.querySelectorAll<HTMLElement>(".bento-card-body"));
    let frameId = 0;
    function inspect() {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        const ids = bodies.filter(body => body.scrollHeight > body.clientHeight + 2 || body.querySelector(".screen-table-wrap") &&
          body.querySelector(".screen-table-wrap")!.scrollWidth > body.clientWidth + 2)
          .map(body => body.closest<HTMLElement>("[data-bento-id]")!.dataset.bentoId!);
        setOverflowing(previous => previous.join("|") === ids.join("|") ? previous : ids);
      });
    }
    const observer = new ResizeObserver(inspect);
    bodies.forEach(body => observer.observe(body));
    inspect();
    return () => { observer.disconnect(); cancelAnimationFrame(frameId); };
  },[fitted, layout, widgets, classes]);
  const visible = preview ?? layout;
  const rows = Math.max(
    layout.length ? bentoBottom(visible) + (presenting || !canAdd ? 0 : 2) : 4,
    1,
  );

  function tileElements() {
    return Array.from(
      grid.current?.querySelectorAll<HTMLElement>(":scope > [data-bento-id]") ??
        [],
    );
  }

  function measurements() {
    const origin = grid.current?.getBoundingClientRect();
    return new Map(
      tileElements().map((tile) => {
        const { left, top, width, height } = tile.getBoundingClientRect();
        return [
          tile.dataset.bentoId!,
          {
            left: left - (origin?.left ?? 0),
            top: top - (origin?.top ?? 0),
            width,
            height,
          },
        ];
      }),
    );
  }

  function capture() {
    before.current = measurements();
  }

  const signature = visible
    .map(({ id, x, y, w, h }) => `${id}:${x},${y},${w},${h}`)
    .join("|");
  const rendered =
    held || preview
      ? layout.map(
          (tile) => visible.find((item) => item.id === tile.id) ?? tile,
        )
      : visible;

  useLayoutEffect(() => {
    const context = `${presenting}:${stacked}:${grid.current?.clientWidth}`;
    const previous =
      before.current ??
      (settled.current?.context === context ? settled.current.tiles : null);
    before.current = null;
    const ongoing = animations.current;
    ongoing.forEach((animation) => animation.cancel());
    ongoing.clear();
    const boxes = measurements();
    settled.current = { context, tiles: boxes };
    if (!previous || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    for (const tile of tileElements()) {
      const id = tile.dataset.bentoId!;
      const old = previous.get(id);
      const next = boxes.get(id);
      if (
        !old ||
        !next ||
        (gesture.current?.mode === "move" && gesture.current.group.some(item => item.id === id)) ||
        !next.width ||
        !next.height ||
        !tile.animate
      )
        continue;
      const dx = old.left - next.left,
        dy = old.top - next.top;
      const sx = old.width / next.width,
        sy = old.height / next.height;
      if (
        Math.abs(dx) +
          Math.abs(dy) +
          Math.abs(sx - 1) * 40 +
          Math.abs(sy - 1) * 40 <
        1
      )
        continue;
      const animation = tile.animate(
        [
          { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` },
          { transform: "none" },
        ],
        {
          duration: id === held ? 210 : 330,
          easing: "cubic-bezier(.18,.8,.24,1)",
        },
      );
      ongoing.set(id, animation);
      animation.onfinish = () => {
        if (ongoing.get(id) === animation) ongoing.delete(id);
      };
    }
  }, [signature, held, presenting, stacked]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      animations.current.forEach((animation) => animation.cancel());
    },
    [],
  );

  function metrics() {
    const root = grid.current!;
    const rect = root.getBoundingClientRect();
    const css = getComputedStyle(root);
    const gapX = parseFloat(css.columnGap) || 0;
    const gapY = parseFloat(css.rowGap) || 0;
    return {
      rect,
      stepX: (rect.width + gapX) / bentoColumns,
      stepY: (parseFloat(css.gridTemplateRows) || 48) + gapY,
      gapY,
    };
  }

  function groupFor(item: BentoTile) {
    return selectedCards.includes(item.id) ? layout.filter(tile => selectedCards.includes(tile.id)) : [item];
  }

  function start(
    event: PointerEvent<HTMLElement>,
    item: BentoTile,
    mode: GestureMode,
  ) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      gesture.current ||
      !grid.current
    )
      return;
    const target = event.currentTarget;
    if (mode === "move" && event.target instanceof Element &&
        event.target.closest("button,input,textarea,select,label,a,video,audio,iframe,[contenteditable=true]")) return;
    const tile = target.closest<HTMLElement>("[data-bento-id]");
    if (!tile) return;
    if (event.pointerType === "mouse" || mode === "resize") event.preventDefault();
    target.setPointerCapture(event.pointerId);
    const { rect, stepX, stepY, gapY } = metrics();
    const elements = tileElements();
    const group = mode === "move" ? groupFor(item) : [item];
    const centers = elements.map((element) => {
      const box = element.getBoundingClientRect();
      return box.top + box.height / 2 - rect.top;
    });
    gesture.current = {
      id: item.id,
      mode,
      elements: elements.filter(element => group.some(tile => tile.id === element.dataset.bentoId)),
      group,
      target,
      base: layout,
      item,
      next: layout,
      pointer: event.pointerId,
      start: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      point: { x: event.clientX, y: event.clientY },
      stepX,
      stepY: stacked ? (tile.offsetHeight + gapY) / item.h : stepY,
      centers,
      last: item,
      started: false,
      fromControl: mode === "resize",
      toggle: mode === "move" && event.shiftKey,
    };
    setHoverSlot(null);
  }

  function updateGesture() {
    frame.current = 0;
    const drag = gesture.current;
    if (!drag || drag.toggle || !grid.current) return;
    const rect = grid.current.getBoundingClientRect();
    const dx = drag.point.x - rect.left - drag.start.x;
    const dy = drag.point.y - rect.top - drag.start.y;
    if (!drag.started) {
      if (Math.hypot(dx, dy) < 4) return;
      drag.started = true;
      setHeld(drag.id);
    }
    const unitsX = dx / drag.stepX;
    const unitsY = dy / drag.stepY;
    if (stacked && drag.mode === "move") {
      const index = drag.base.findIndex((tile) => tile.id === drag.id);
      const center = drag.centers[index] + dy;
      const destination = drag.centers.reduce(
        (closest, value, i, all) =>
          Math.abs(value - center) < Math.abs(all[closest] - center)
            ? i
            : closest,
        index,
      );
      const next = drag.group.length > 1
        ? reorderBentoGroup(drag.base, drag.group, drag.id, destination)
        : reorderBento(drag.base, drag.id, destination);
      if (next.some((tile,i) => drag.next[i]?.id !== tile.id || !sameBento(tile,drag.next[i]))) {
        capture();
        drag.next = next;
        setPreview(next);
      }
    } else {
      const { item } = drag;
      const driftLimit = Math.min(
        bentoRows - item.h,
        Math.max(0, bentoBottom(drag.base) + 2 - item.h),
      );
      const displacement = snapBentoGroup(drag.group,unitsX,unitsY,Math.min(bentoRows,bentoBottom(drag.base)+2));
      const proposed =
        drag.mode === "move"
          ? { ...item, x: item.x + displacement.dx, y: Math.min(driftLimit,item.y + displacement.dy) }
          : snapBento({
              ...item,
              w: stacked
                ? item.w
                : Math.min(bentoColumns - item.x, item.w + unitsX),
              h: item.h + unitsY,
            });
      if (!sameBento(drag.last, proposed)) {
        capture();
        drag.last = proposed;
        drag.next = drag.group.length > 1
          ? moveBentoGroup(drag.base, drag.group, displacement.dx, displacement.dy)
          : moveBento(drag.base, drag.id, proposed);
        setPreview(drag.next);
      }
      if (!stacked && drag.mode === "move") {
        const glide = `${Math.max(-24, Math.min(24, dx - (proposed.x - item.x) * drag.stepX))}px ${Math.max(-24, Math.min(24, dy - (proposed.y - item.y) * drag.stepY))}px`;
        for (const element of drag.elements) element.style.translate = glide;
      }
    }
    const root = grid.current.closest(".screen-canvas-scroll");
    if (!root) return;
    const { top, bottom } = root.getBoundingClientRect();
    if (drag.point.y < top || drag.point.y > bottom) return;
    const edge = Math.min(70, (bottom - top) / 4);
    const speed =
      drag.point.y < top + edge
        ? (drag.point.y - top - edge) / 5
        : drag.point.y > bottom - edge
          ? (drag.point.y - bottom + edge) / 5
          : 0;
    if (speed) {
      const oldTop = root.scrollTop;
      root.scrollTop += speed;
      if (root.scrollTop !== oldTop)
        frame.current = requestAnimationFrame(updateGesture);
    }
  }

  function pointerMove(event: PointerEvent<HTMLElement>) {
    const drag = gesture.current;
    if (!drag || event.pointerId !== drag.pointer) return;
    drag.point = { x: event.clientX, y: event.clientY };
    if (!frame.current) frame.current = requestAnimationFrame(updateGesture);
  }

  function finish(commit: boolean, pointer?: number) {
    const drag = gesture.current;
    if (!drag || (pointer !== undefined && drag.pointer !== pointer)) return;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    if (commit) updateGesture();
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    gesture.current = null;
    if (drag.started) {
      capture();
      for (const element of drag.elements) element.style.removeProperty("translate");
      setPreview(null);
      setHeld("");
      if (
        commit &&
        drag.next.some((tile) => {
          const old = drag.base.find((item) => item.id === tile.id);
          return old && !sameBento(tile, old);
        })
      ) {
        onLayout(drag.next);
        const tile = drag.next.find((item) => item.id === drag.id)!;
        setNotice(
          drag.mode === "resize"
            ? `Largeur ${tile.w} colonnes, hauteur ${tile.h} rangées.`
            : drag.group.length > 1
            ? `${drag.group.length} cartes déplacées ensemble.`
            : `Carte déplacée en colonne ${tile.x + 1}, rangée ${tile.y + 1}.`,
        );
      }
    }
    if (drag.target.hasPointerCapture(drag.pointer))
      drag.target.releasePointerCapture(drag.pointer);
    if (commit && !drag.started && !drag.fromControl) {
      drag.target.focus({ preventScroll: true });
      if (drag.toggle) onToggleSelection(drag.id);
      else onSelect(drag.id, true);
    }
  }

  function handleKey(
    event: KeyboardEvent<HTMLElement>,
    item: BentoTile,
    mode: GestureMode,
  ) {
    if (event.target !== event.currentTarget) return;
    if (mode === "move" && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      if (event.shiftKey) onToggleSelection(item.id);
      else onSelect(item.id,true);
      return;
    }
    if (mode === "move" && (event.key === "ContextMenu" || event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      const bounds = event.currentTarget.getBoundingClientRect();
      onContext(item.id,event.currentTarget,{ x: bounds.left + 12, y: bounds.top + 12 });
      return;
    }
    if (event.key === "Escape" && gesture.current) {
      event.preventDefault();
      finish(false);
      return;
    }
    const dx =
      Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const dy =
      Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    if ((!dx && !dy) || gesture.current) return;
    event.preventDefault();
    if (mode === "move") {
      const group = groupFor(item);
      const index = layout.findIndex(tile => tile.id === item.id) + (dy || dx);
      if (stacked || group.length > 1) {
        const next = stacked
          ? group.length > 1 ? reorderBentoGroup(layout, group, item.id, index) : reorderBento(layout,item.id,index)
          : moveBentoGroup(layout,group,dx,dy);
        if (next !== layout) {
          capture();
          onLayout(next);
          if (group.length > 1) setNotice(`${group.length} cartes déplacées ensemble.`);
        }
        return;
      }
    }
    const target =
      mode === "move"
        ? { ...item, x: item.x + dx, y: item.y + dy }
        : {
            ...item,
            w: Math.min(bentoColumns - item.x, item.w + dx),
            h: item.h + dy,
          };
    const next = snapBento(target);
    if (sameBento(item, next)) return;
    capture();
    onLayout(moveBento(layout, item.id, next));
    setNotice(
      mode === "resize"
        ? `Largeur ${next.w} colonnes, hauteur ${next.h} rangées.`
        : `Carte déplacée en colonne ${next.x + 1}, rangée ${next.y + 1}.`,
    );
  }

  function seekSlot(event: PointerEvent<HTMLDivElement>) {
    if (
      stacked ||
      presenting ||
      !canAdd ||
      gesture.current ||
      event.pointerType === "touch" ||
      !grid.current
    )
      return;
    const target = event.target as HTMLElement;
    if (target.closest(".bento-slot-add")) return;
    const { rect, stepX, stepY } = metrics();
    const x = Math.floor((event.clientX - rect.left) / stepX);
    const y = Math.floor((event.clientY - rect.top) / stepY);
    const visibleSlot = target.closest("[data-bento-id]")
      ? null
      : freeBentoSlot(layout, x, y, rows);
    setHoverSlot((previous) =>
      previous && visibleSlot && sameBento(previous, visibleSlot)
        ? previous
        : visibleSlot,
    );
  }

  function handles(item: BentoTile, mode: GestureMode) {
    return {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (mode === "resize") event.stopPropagation();
        start(event, item, mode);
      },
      onPointerMove: pointerMove,
      onPointerUp: (event: PointerEvent<HTMLElement>) =>
        finish(true, event.pointerId),
      onPointerCancel: (event: PointerEvent<HTMLElement>) =>
        finish(false, event.pointerId),
      onLostPointerCapture: (event: PointerEvent<HTMLElement>) =>
        finish(false, event.pointerId),
      onKeyDown: (event: KeyboardEvent<HTMLElement>) =>
        handleKey(event, item, mode),
    };
  }

  return (
    <>
      {!presenting && <>
        <p className="screen-sr-only" id="bento-gesture-help">
          Fais glisser la carte pour la déplacer. Maintiens Maj pour sélectionner plusieurs cartes. Au clavier, utilise Maj et Espace pour modifier la sélection, les flèches pour déplacer et Maj et F10 pour ouvrir les actions.
        </p>
        <div className="screen-sr-only" role="status">{notice}</div>
      </>}
      <div
        className="screen-bento"
        ref={grid}
        data-stacked={stacked}
        data-gesture={!!held}
        style={{ "--bento-rows": Math.min(bentoRows, rows) } as CSSProperties}
        onPointerMove={seekSlot}
        onPointerLeave={() => setHoverSlot(null)}
        onContextMenu={event => {
          if (presenting || (event.target as Element).closest("[data-bento-id]")) return;
          const {rect,stepX,stepY} = metrics();
          const slot = stacked ? undefined : freeBentoSlot(layout,
            Math.floor((event.clientX - rect.left) / stepX),Math.floor((event.clientY - rect.top) / stepY),rows) || undefined;
          event.preventDefault();
          onContext("",event.currentTarget,{x:event.clientX,y:event.clientY},slot);
        }}
      >
        {rendered.map((item) => {
          const widget = widgets.find((data) => data.id === item.id);
          if (!widget) return null;
          const { icon: Icon, label, tone } = widgetTypes[widget.kind];
          const title = widget.title || (widget.kind === "sessions" ? "Séances" : label);
          const expandedControl = fitted && overflowing.includes(item.id);
          const editing = activeWidget === item.id && !presenting;
          const selected = !presenting && selectedCards.includes(item.id);
          const grouped = selected && selectedCards.length > 1;
          const material = cardMaterial(appearance,widget.appearance);
          const style = tileStyle(theme, appearance, widget.appearance);
          return (
            <article
              className="bento-tile"
              data-bento-id={item.id}
              data-held={!!held && gesture.current?.group.some(tile => tile.id === item.id)}
              data-kind={widget.kind}
              data-selected={selected}
              data-grouped={grouped}
              onClickCapture={event => {
                if (!presenting && event.shiftKey && (event.target as Element).closest("button,input,textarea,select,label,a")) {
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.querySelector<HTMLElement>(".bento-card")?.focus({preventScroll:true});
                  onToggleSelection(item.id);
                }
              }}
              data-retiring={retiring === item.id}
              key={item.id}
              style={
                {
                  gridArea: area(item),
                  order: stacked
                    ? visible.findIndex((tile) => tile.id === item.id)
                    : undefined,
                  "--bento-h": item.h,
                  ...style,
                } as CSSProperties
              }
            >
              <div
                className="bento-card"
                data-material={material}
                data-theme={material === "glass" ? style.colorScheme : undefined}
                data-font={widget.appearance?.font || undefined}
                tabIndex={presenting ? undefined : 0}
                aria-label={presenting ? undefined : grouped ? `${title}, carte sélectionnée` : title}
                aria-describedby={presenting ? undefined : "bento-gesture-help"}
                {...(!presenting && handles(item,"move"))}
                onContextMenu={event => {
                  if (presenting || isCardTextTarget(event.target)) return;
                  event.preventDefault();
                  onContext(item.id,event.currentTarget,{x:event.clientX,y:event.clientY});
                }}
              >
                {material === "glass" && <Suspense fallback={null}>
                  <ScreenGlass refract={editing || opticalCards.includes(item.id)} />
                </Suspense>}
                <div className="bento-card-head">
                  <span className="bento-card-icon" data-tone={tone}><Icon size={16} aria-hidden="true" /></span>
                  {editing ? <input className="bento-title-input" aria-label="Titre de la carte" maxLength={100}
                    value={widget.title} placeholder={title} onChange={event => onWidgetChange({...widget,title:event.target.value})} /> :
                    <h2>{title}</h2>}
                  {expandedControl && <button className="bento-expand" aria-label={`Agrandir ${title}`}
                    title="Afficher tout le contenu" onClick={() => onExpand(item.id)}><Expand size={16} /></button>}
                </div>
                <ScreenCardBody key={widget.kind} widget={widget} editing={editing}
                  classes={classes} presenting={presenting} onChange={onWidgetChange} />
                {!presenting && !grouped && (
                  <button
                    className="bento-resize"
                    aria-label={`Redimensionner ${title}`}
                    title="Redimensionner la carte"
                    aria-describedby="bento-gesture-help"
                    {...handles(item, "resize")}
                  >
                    <Scaling size={17} />
                  </button>
                )}
              </div>
              {grouped && <span className="bento-selection-mark" aria-hidden="true"><Check size={12} /></span>}
              {!presenting && <div className="bento-card-actions">
                  {editing && <button className="bento-style" aria-label={`Style de ${title}`}
                    title="Style et taille" onClick={event => onStyle(item.id,event.currentTarget.closest(".bento-tile")!.querySelector<HTMLElement>(".bento-card")!)}><Palette size={16} /></button>}
                  <button className="bento-more" aria-label={`Actions de ${title}`} title="Actions de la carte" aria-haspopup="menu"
                    onClick={event => {
                      const anchor = event.currentTarget.closest(".bento-tile")!.querySelector<HTMLElement>(".bento-card")!;
                      const bounds = event.currentTarget.getBoundingClientRect();
                      onContext(item.id,anchor,{x:bounds.left,y:bounds.bottom+4});
                    }}><Ellipsis size={18} /></button>
                  {!grouped && <button className="bento-close" aria-label={`Retirer ${title}`} title="Retirer la carte"
                    onClick={() => onRemove(item.id)}><X size={16} /></button>}
                </div>}
            </article>
          );
        })}
        {!presenting && canAdd && !layout.length && (
          <button className="bento-empty" onClick={() => onAdd({})}>
            <Plus size={25} /> Ajouter une première carte
          </button>
        )}
        {canAdd && hoverSlot && !presenting && !held && (
          <div className="bento-slot-add" style={{ gridArea: area(hoverSlot) }}>
            <button
              type="button"
              aria-label="Ajouter une carte ici"
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                onAdd({
                  slot: hoverSlot,
                  anchor: {
                    x: rect.left + rect.width / 2,
                    y: rect.bottom + 10,
                  },
                });
                setHoverSlot(null);
              }}
            >
              <Plus size={23} />
            </button>
          </div>
        )}
        {held && !stacked && gesture.current?.mode === "move" &&
          visible.filter(item => gesture.current?.group.some(tile => tile.id === item.id)).map(item =>
            <div key={item.id} className="bento-drop-marker" aria-hidden="true" style={{ gridArea: area(item) }} />
          )}

      </div>
    </>
  );
}
