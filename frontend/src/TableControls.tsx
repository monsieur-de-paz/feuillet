import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import type { Command } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import {
  TableMap,
  addRow,
  addColumn,
  CellSelection,
  addRowBefore,
  addRowAfter,
  addColumnBefore,
  addColumnAfter,
  deleteRow,
  deleteColumn,
  deleteTable,
  mergeCells,
  splitCell,
  toggleHeaderRow,
  toggleHeaderColumn,
  selectedRect,
  deleteCellSelection,
} from "@tiptap/pm/tables";
import {
  Plus,
  MoreHorizontal,
  GripVertical,
  Table2,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Merge,
  Split,
  Heading,
  Pin,
  PinOff,
  Palette,
  Paintbrush,
  ArrowDownUp,
  ArrowLeft as Back,
} from "lucide-react";
import { ContextMenu, type MenuAction } from "./ContextMenu";
import {
  selectTableAxis,
  tableAtSelection,
  type TableAxis,
} from "./table-selection";
import { moveTableAxis, tableMovePlan, type TableMove } from "./table-moving";
import "./table-controls.css";
import { TableTemplatePicker } from "./TableTemplatePicker";
import { TableSortPicker } from "./TableSortPicker";
import { sortTableRows } from "./table-sorting";
import { tableTones, colorTableCells, styleTable, type TableTemplate } from "./table-formatting";

type Metrics = {
  pos: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  visibleTop: number;
  visibleBottom: number;
  rows: { index: number; center: number; start: number; end: number }[];
  columns: { index: number; center: number; start: number; end: number }[];
};
type Menu = { axis: TableAxis | "cell"; x: number; y: number; index?: number; cell?: { row: number; column: number }; panel?: "colors" | "templates" | "sort"; template?: TableTemplate };
type Track = TableMove["axis"];
type TrackGesture = {
  pointer: number;
  pos: number;
  table: PMNode;
  first: number;
  last: number;
  origin: number;
  moved: boolean;
};

function TableExpansionPreview({ metrics, axis, count }: {
  metrics: Metrics;
  axis: "row" | "column";
  count: number;
}) {
  const isRow = axis === "row";
  const buttonEnd = (isRow ? metrics.bottom : metrics.right) + 32;
  const outsideSpace = (isRow ? innerHeight : innerWidth) - buttonEnd - 8;
  const insideSpace = isRow ? metrics.visibleBottom - metrics.visibleTop : metrics.right - metrics.left;
  const unit = isRow ? 40 : 86;
  const outside = outsideSpace >= unit;
  const room = outside ? outsideSpace : insideSpace;
  if (room < 20) return null;

  const size = Math.min(unit, room);
  const visibleCount = Math.min(Math.max(1, count), Math.floor(room / size), 4);
  const extent = size * visibleCount;
  const offset = outside ? buttonEnd + 4 : (isRow ? metrics.bottom : metrics.right) - extent;
  const start = isRow ? metrics.left : metrics.visibleTop;
  const end = isRow ? metrics.right : metrics.visibleBottom;
  const bounds = [start];
  const edges = (isRow ? metrics.columns : metrics.rows).map(({ end }) => end).sort((a, b) => a - b);
  for (const edge of edges) {
    if (edge - bounds[bounds.length - 1] >= 16 && end - edge >= 16) bounds.push(edge);
  }
  bounds.push(end);
  const tracks = bounds.slice(1).map((edge, index) => `${edge - bounds[index]}px`).join(" ");

  return (
    <div
      className="table-expansion-preview"
      aria-hidden="true"
      style={isRow
        ? { left: start, top: offset, width: end - start, height: extent, gridTemplateColumns: tracks, gridAutoRows: size, gridAutoFlow: "row" }
        : { left: offset, top: start, width: extent, height: end - start, gridTemplateRows: tracks, gridAutoColumns: size, gridAutoFlow: "column" }}
    >
      {Array.from({ length: visibleCount * (bounds.length - 1) }, (_, index) => (
        <span className="table-expansion-cell" key={index} />
      ))}
    </div>
  );
}

export function TableControls({ editor }: { editor: Editor }) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [hovered, setHovered] = useState({ row: -1, column: -1, corner: false });
  const measured = useRef<Metrics | null>(null);
  measured.current = metrics;
  const [menu, setMenu] = useState<Menu | null>(null);
  const tablePos = useRef<number | null>(null);
  const drag = useRef<{ pointer: number; pos: number; axis: "row" | "column"; origin: number } | null>(null);
  const consumedClick = useRef(false);
  const trackGesture = useRef<TrackGesture | null>(null);
  const movedTrack = useRef(false);
  const [dropLine, setDropLine] = useState<{ axis: Track; boundary: number } | null>(null);
  const [expansion, setExpansion] = useState<{axis: "row" | "column"; count: number} | null>(null);
  const rangeAnchor = useRef<{
    pos: number;
    axis: TableAxis;
    index: number;
  } | null>(null);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const pos = tablePos.current;
      const node = pos === null ? null : editor.state.doc.nodeAt(pos);
      const dom = pos === null ? null : editor.view.nodeDOM(pos);
      const table =
        dom instanceof HTMLTableElement
          ? dom
          : dom instanceof HTMLElement
            ? dom.querySelector("table")
            : null;
      if (!node || node.type.name !== "table" || !table?.isConnected) {
        setMetrics(null);
        return;
      }
      const rect = table.getBoundingClientRect();
      const wrapper =
        table.closest(".tableWrapper")?.getBoundingClientRect() ?? rect;
      const headerBottom =
        table.closest(".main-panel")?.querySelector(".page-navigation")
          ?.getBoundingClientRect().bottom ?? 0;
      const left = Math.max(32, rect.left, wrapper.left);
      const right = Math.min(innerWidth - 34, rect.right, wrapper.right);
      const visibleTop = Math.max(headerBottom + 34, rect.top, wrapper.top);
      const visibleBottom = Math.min(innerHeight - 40, rect.bottom, wrapper.bottom);
      const map = TableMap.get(node);
      const columns = [
        ...table.querySelectorAll<HTMLTableColElement>("colgroup > col"),
      ];
      setMetrics({
        pos: pos!,
        left,
        right,
        top: rect.top,
        bottom: rect.bottom,
        visibleTop,
        visibleBottom,
        rows: [...table.rows]
          .map((row, index) => {
            const box = row.getBoundingClientRect();
            const pinned = [...row.cells].find((cell) => cell.hasAttribute("data-feuillet-pin-row"));
            const top = pinned?.getBoundingClientRect().top ?? box.top;
            return { index, center: top + box.height / 2, start: top, end: top + box.height };
          })
          .filter(
            (row) => row.center >= Math.max(visibleTop - 20, wrapper.top) && row.center <= visibleBottom,
          ),
        columns: Array.from({ length: map.width }, (_, index) => {
          const box = columns[index]?.getBoundingClientRect();
          return {
            index,
            start: box && box.width > 0 ? box.left : rect.left + rect.width * index / map.width,
            end: box && box.width > 0 ? box.right : rect.left + rect.width * (index + 1) / map.width,
            center:
              box && box.width > 0
                ? box.left + box.width / 2
                : rect.left + (rect.width * (index + 0.5)) / map.width,
          };
        }).filter((column) => column.center >= left && column.center <= right),
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const fromCell = (cell: HTMLTableCellElement) => {
      const $pos = editor.state.doc.resolve(editor.view.posAtDOM(cell, 0));
      for (let depth = $pos.depth; depth > 0; depth--) {
        if ($pos.node(depth).type.name === "table") return $pos.before(depth);
      }
      return null;
    };
    const hover = (event: PointerEvent) => {
      const cell = (event.target as Element).closest<HTMLTableCellElement>(
        "td,th",
      );
      if (cell && editor.view.dom.contains(cell)) {
        tablePos.current = fromCell(cell);
        schedule();
      }
    };
    const reveal = (event: PointerEvent) => {
      if ((event.target as Element).closest?.(".feuillet-floating")) return;
      const m = measured.current;
      const x = event.clientX, y = event.clientY;
      const nearby = m && x >= m.left - 32 && x <= m.right + 32 && y >= m.visibleTop - 32 && y <= m.visibleBottom + 32;
      const row = nearby ? m.rows.find(r => y >= r.start && y <= r.end)?.index ?? -1 : -1;
      const column = nearby ? m.columns.find(c => x >= c.start && x <= c.end)?.index ?? -1 : -1;
      const corner = !!nearby && x < m.left && y < m.top;
      setHovered(old => old.row === row && old.column === column && old.corner === corner ? old : { row, column, corner });
    };
    const hide = () => setHovered({ row: -1, column: -1, corner: false });
    const update = () => {
      const selected = tableAtSelection(editor.state);
      tablePos.current = selected;
      if (selected === null) setMenu(null);
      schedule();
    };
    const context = (event: Event) => {
      const mouse = event as globalThis.MouseEvent;
      if (mouse.shiftKey) return;
      const cell = (event.target as Element).closest<HTMLTableCellElement>(
        "td,th",
      );
      if (!cell || !editor.view.dom.contains(cell)) return;
      const pos = fromCell(cell);
      if (pos === null) return;
      const cellPos = editor.view.posAtDOM(cell, 0) - 1;
      const map = TableMap.get(editor.state.doc.nodeAt(pos)!);
      if (!map.map.includes(cellPos - pos - 1)) return;
      const box = map.findCell(cellPos - pos - 1);
      event.preventDefault();
      event.stopPropagation();
      tablePos.current = pos;
      const selection = editor.state.selection;
      let included = false;
      if (selection instanceof CellSelection)
        selection.forEachCell((_node, p) => {
          if (p === cellPos) included = true;
        });
      if (!included)
        editor.view.dispatch(
          editor.state.tr.setSelection(
            TextSelection.near(editor.state.doc.resolve(cellPos + 1)),
          ),
        );
      schedule();
      setMenu({ axis: "cell", x: mouse.clientX, y: mouse.clientY, cell: { row: box.top, column: box.left } });
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (
        !editor.view.dom.contains(target) &&
        !target.closest(".feuillet-table-controls,.feuillet-floating")
      ) {
        setMenu(null);
        tablePos.current = tableAtSelection(editor.state);
        schedule();
      }
    };
    editor.view.dom.addEventListener("pointerover", hover);
    editor.view.dom.addEventListener("contextmenu", context, true);
    editor.on("transaction", update);
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("pointermove", reveal);
    document.documentElement.addEventListener("pointerleave", hide);
    const observer = new ResizeObserver(schedule);
    observer.observe(editor.view.dom);
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      editor.view.dom.removeEventListener("pointerover", hover);
      editor.view.dom.removeEventListener("contextmenu", context, true);
      editor.off("transaction", update);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("pointermove", reveal);
      document.documentElement.removeEventListener("pointerleave", hide);
    };
  }, [editor]);

  function select(axis: TableAxis, index: number, extend = false) {
    if (!metrics || metrics.pos !== tablePos.current) return false;
    const previous = rangeAnchor.current;
    const anchor =
      extend && previous?.pos === metrics.pos && previous.axis === axis
        ? previous.index
        : index;
    const tr = selectTableAxis(editor.state, metrics.pos, axis, index, anchor);
    if (!tr) return false;
    if (!extend || previous?.axis !== axis || previous.pos !== metrics.pos)
      rangeAnchor.current = { pos: metrics.pos, axis, index };
    editor.view.dispatch(tr);
    return true;
  }
  function run(command: Command) {
    if (editor.isDestroyed) return;
    rangeAnchor.current = null;
    editor.view.dispatch(closeHistory(editor.state.tr));
    command(
      editor.state,
      (tr) => {
        const change = {
          row: command === addRowBefore || command === addRowAfter || command === deleteRow,
          column: command === addColumnBefore || command === addColumnAfter || command === deleteColumn,
        };
        if (change.row || change.column) {
          const rect = selectedRect(editor.state);
          const field = change.row ? "pinRow" : "pinColumn";
          const index = rect.table.attrs[field];
          const at = tr.mapping.map(rect.tableStart - 1);
          const table = tr.doc.nodeAt(at);
          if (table?.type.name === "table" && typeof index === "number" && index >= 0) {
            const start = change.row ? rect.top : rect.left;
            const end = change.row ? rect.bottom : rect.right;
            const deleting = command === deleteRow || command === deleteColumn;
            const insertion = command === addRowBefore || command === addColumnBefore ? start : end;
            let next = index;
            if (deleting && index >= start) next = index < end ? -1 : index - (end - start);
            if (!deleting && index >= insertion) next++;
            if (next !== index) tr.setNodeMarkup(at, undefined, { ...table.attrs, [field]: next });
          }
        }
        editor.view.dispatch(tr.scrollIntoView());
      },
      editor.view,
    );
    editor.view.dispatch(closeHistory(editor.state.tr));
    editor.view.focus();
  }
  function open(
    event: MouseEvent<HTMLButtonElement>,
    axis: TableAxis,
    index: number,
  ) {
    if (!select(axis, index, event.shiftKey)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    // Keep the row gutter reachable for Shift-click range selection.
    setMenu({ axis, index, x: axis === "row" ? metrics!.left + 10 : rect.left, y: rect.bottom + 4 });
  }

  function trackRange(axis: Track, index: number, pos: number) {
    const state = editor.state;
    const selection = state.selection;
    if (selection instanceof CellSelection && tableAtSelection(state) === pos &&
      (axis === "row" ? selection.isRowSelection() : selection.isColSelection())) {
      const rect = selectedRect(state);
      const first = axis === "row" ? rect.top : rect.left;
      const end = axis === "row" ? rect.bottom : rect.right;
      if (first <= index && index < end) return { first, last: end - 1 };
    }
    return { first: index, last: index };
  }

  function axisHandle(axis: Track, index: number) {
    function destination(event: ReactPointerEvent<HTMLButtonElement>, gesture: TrackGesture) {
      const current = measured.current;
      if (!current || current.pos !== gesture.pos || editor.state.doc.nodeAt(gesture.pos) !== gesture.table ||
        event.clientX < current.left - 40 || event.clientX > current.right + 32 ||
        event.clientY < current.visibleTop - 34 || event.clientY > current.visibleBottom + 32) return null;
      const coordinate = axis === "row" ? event.clientY : event.clientX;
      const tracks = axis === "row" ? current.rows : current.columns;
      const adjacent = tracks.find(({ start, end }) => start <= coordinate && coordinate < end);
      if (!adjacent) return null;
      const move = { axis, first: gesture.first, last: gesture.last, target: { index: adjacent.index } };
      const plan = tableMovePlan(gesture.table, move);
      return plan && { move, boundary: plan.boundary };
    }
    return {
      onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
        if (event.button !== 0 || !event.isPrimary || event.shiftKey || !metrics) return;
        const table = editor.state.doc.nodeAt(metrics.pos);
        if (table?.type.name !== "table") return;
        movedTrack.current = false;
        trackGesture.current = {
          pointer: event.pointerId, pos: metrics.pos, table,
          ...trackRange(axis, index, metrics.pos),
          origin: axis === "row" ? event.clientY : event.clientX, moved: false,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
        const gesture = trackGesture.current;
        if (gesture?.pointer !== event.pointerId) return;
        const coordinate = axis === "row" ? event.clientY : event.clientX;
        if (!gesture.moved && Math.abs(coordinate - gesture.origin) < 6) return;
        gesture.moved = true;
        setMenu(null);
        const drop = destination(event, gesture);
        setDropLine((previous) => drop
          ? previous?.axis === axis && previous.boundary === drop.boundary ? previous : { axis, boundary: drop.boundary }
          : null);
      },
      onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
        const gesture = trackGesture.current;
        if (gesture?.pointer !== event.pointerId) return;
        trackGesture.current = null;
        setDropLine(null);
        if (!gesture.moved) return;
        movedTrack.current = true;
        const drop = destination(event, gesture);
        if (drop) run(moveTableAxis(gesture.pos, drop.move));
      },
      onLostPointerCapture() {
        trackGesture.current = null;
        setDropLine(null);
      },
      onClick(event: MouseEvent<HTMLButtonElement>) {
        if (!movedTrack.current || event.detail === 0 || event.shiftKey) open(event, axis, index);
        movedTrack.current = false;
      },
      onContextMenu(event: MouseEvent<HTMLButtonElement>) {
        event.preventDefault();
        open(event, axis, index);
      },
    };
  }

  function append(axis: "row" | "column", count = 1, position = metrics?.pos) {
    if (position === undefined) return;
    run((state, dispatch) => {
      const transaction = state.tr;
      for (let index = 0; index < count; index++) {
        const table = transaction.doc.nodeAt(position);
        if (!table || table.type.name !== "table") return false;
        const map = TableMap.get(table);
        const temporary = EditorState.create({ doc: transaction.doc }).tr;
        const rect = { table, map, tableStart: position + 1, top: 0, left: 0, bottom: map.height, right: map.width };
        if (axis === "row") addRow(temporary, rect, map.height);
        else addColumn(temporary, rect, map.width);
        temporary.steps.forEach((step) => transaction.step(step));
      }
      dispatch?.(transaction);
      return true;
    });
  }

  function edgeDrag(axis: "row" | "column") {
    const coordinate = (event: ReactPointerEvent<HTMLButtonElement>) => axis === "row" ? event.clientY : event.clientX;
    const steps = (delta: number) => {
      const distance = Math.abs(delta);
      return distance < 12 ? 0 : Math.min(40, 1 + Math.floor((distance - 12) / (axis === "row" ? 30 : 54)));
    };
    return {
      onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
        if (event.button !== 0 || !event.isPrimary || !metrics) return;
        consumedClick.current = false;
        drag.current = { pointer: event.pointerId, pos: metrics.pos, axis, origin: coordinate(event) };
        event.currentTarget.setPointerCapture(event.pointerId);
        setExpansion({ axis, count: 0 });
      },
      onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
        const gesture = drag.current;
        if (!gesture || gesture.pointer !== event.pointerId) return;
        const count = steps(coordinate(event) - gesture.origin);
        setExpansion((current) => current?.axis === axis && current.count === count ? current : { axis, count });
      },
      onPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
        const gesture = drag.current;
        if (!gesture || gesture.pointer !== event.pointerId) return;
        const count = steps(coordinate(event) - gesture.origin);
        drag.current = null;
        setExpansion(null);
        if (!count) return;
        consumedClick.current = true;
        append(axis,count,gesture.pos);
      },
      onLostPointerCapture() {
        drag.current = null;
        setExpansion(null);
      },
      onClick(event: MouseEvent<HTMLButtonElement>) {
        if (!consumedClick.current || event.detail === 0) append(axis);
        consumedClick.current = false;
      },
    };
  }

  function pinAction(axis: "row" | "column", index: number): MenuAction {
    const at = metrics!.pos;
    const table = editor.state.doc.nodeAt(at)!;
    const field = axis === "row" ? "pinRow" : "pinColumn";
    const first = table.firstChild;
    const implicit = axis === "row" && first && first.childCount > 0 &&
      Array.from({length:first.childCount}, (_,cell) => first.child(cell)).every((cell) => cell.type.name === "tableHeader");
    const pinned = (table.attrs[field] ?? (implicit ? 0 : -1)) === index;
    const subject = axis === "row" ? "la ligne" : "la colonne";
    return {
      label: pinned ? `Déverrouiller ${subject}` : `Verrouiller ${subject}`,
      icon: pinned ? <PinOff /> : <Pin />,
      group: axis === "row" ? "rows" : "columns",
      run: () => run((state,dispatch) => {
        const current = state.doc.nodeAt(at);
        if (current?.type.name !== "table") return false;
        dispatch?.(state.tr.setNodeMarkup(at,undefined,{...current.attrs,[field]:pinned ? -1 : index}));
        return true;
      }),
    };
  }

  function actions(): MenuAction[] {
    const back: MenuAction = { label: "Retour aux actions", icon: <Back />, group: "back", run: () => setMenu({ ...menu!, panel: undefined, template: undefined }) };
    if (menu?.panel === "colors") return [back,
      ...tableTones.map(([tone, label]) => ({ label, icon: <span className="table-color-swatch" data-cell-tone={tone} />, group: "palette", run: () => run(menu.template ? styleTable(menu.template, tone) : colorTableCells(tone)) })),
      ...(!menu.template ? [{label: "Fond par défaut", group: "reset", run: () => run(colorTableCells(null))}] : []),
    ];
    const action = (
      label: string,
      command: Command,
      icon: React.ReactNode,
      group: string,
      danger = false,
    ): MenuAction => ({
      label,
      icon,
      group,
      danger,
      disabled: !command(editor.state),
      run: () => run(command),
    });
    const moveActions = (axis: Track) => {
      if (!metrics || (menu?.axis !== axis && menu?.axis !== "cell")) return [];
      const index = menu.index ?? menu.cell?.[axis];
      if (index === undefined) return [];
      const range = trackRange(axis, index, metrics.pos);
      const earlier = moveTableAxis(metrics.pos, { axis, ...range, target: { step: -1 } });
      const later = moveTableAxis(metrics.pos, { axis, ...range, target: { step: 1 } });
      const plural = range.first !== range.last;
      const subject = axis === "row" ? plural ? "les lignes" : "la ligne" : plural ? "les colonnes" : "la colonne";
      const group = `move-${axis}`;
      return axis === "row" ? [
        action(`Déplacer ${subject} vers le haut`, earlier, <ArrowUp />, group),
        action(`Déplacer ${subject} vers le bas`, later, <ArrowDown />, group),
      ] : [
        action(`Déplacer ${subject} à gauche`, earlier, <ArrowLeft />, group),
        action(`Déplacer ${subject} à droite`, later, <ArrowRight />, group),
      ];
    };
    const items: MenuAction[] = [
      ...moveActions("row"),
      ...moveActions("column"),
      ...(menu?.axis === "row" ? [pinAction("row",menu.index ?? 0)] :
        menu?.axis === "column" ? [pinAction("column",menu.index ?? 0)] : []),
      { label: "Trier les lignes…", icon: <ArrowDownUp />, group: "sort", run: () => setMenu({ ...menu!, panel: "sort" }) },
      { label: "Couleur de fond…", icon: <Palette />, group: "appearance", run: () => setMenu({ ...menu!, panel: "colors" }) },
      { label: "Modèles de tableau…", icon: <Paintbrush />, group: "appearance", run: () => setMenu({ ...menu!, panel: "templates" }) },
      action("Insérer une ligne au-dessus", addRowBefore, <ArrowUp />, "rows"),
      action(
        "Insérer une ligne en dessous",
        addRowAfter,
        <ArrowDown />,
        "rows",
      ),
      action(
        "Supprimer les lignes sélectionnées",
        deleteRow,
        <Trash2 />,
        "rows",
        true,
      ),
      action(
        "Insérer une colonne à gauche",
        addColumnBefore,
        <ArrowLeft />,
        "columns",
      ),
      action(
        "Insérer une colonne à droite",
        addColumnAfter,
        <ArrowRight />,
        "columns",
      ),
      action(
        "Supprimer les colonnes sélectionnées",
        deleteColumn,
        <Trash2 />,
        "columns",
        true,
      ),
      action("Fusionner les cellules", mergeCells, <Merge />, "cells"),
      action("Séparer la cellule", splitCell, <Split />, "cells"),
      action(
        "Vider les cellules sélectionnées",
        deleteCellSelection,
        <Trash2 />,
        "cells",
      ),
      action(
        "Activer / désactiver la ligne d’en-tête",
        toggleHeaderRow,
        <Heading />,
        "headers",
      ),
      action(
        "Activer / désactiver la colonne d’en-tête",
        toggleHeaderColumn,
        <Heading />,
        "headers",
      ),
      action("Supprimer le tableau", deleteTable, <Trash2 />, "delete", true),
    ];
    if (menu?.axis === "cell") {
      const rect = selectedRect(editor.state);
      items.unshift(
        {
          label: "Sélectionner la ligne",
          icon: <MoreHorizontal />,
          group: "select",
          run: () => {
            if (select("row", rect.top)) setMenu({ ...menu, axis: "row", index: rect.top });
          },
          danger: false,
          disabled: false,
        },
        {
          label: "Sélectionner la colonne",
          icon: <GripVertical />,
          group: "select",
          run: () => {
            if (select("column", rect.left))
              setMenu({ ...menu, axis: "column", index: rect.left });
          },
          danger: false,
          disabled: false,
        },
      );
    }
    return items.filter((item) => {
      if (menu?.axis === "row")
        return (
          item.group !== "columns" &&
          item.label !== "Activer / désactiver la colonne d’en-tête" &&
          item.group !== "delete"
        );
      if (menu?.axis === "column")
        return (
          item.group !== "rows" &&
          item.label !== "Activer / désactiver la ligne d’en-tête" &&
          item.group !== "delete"
        );
      if (menu?.axis === "table")
        return item.group !== "rows" && item.group !== "columns";
      return true;
    });
  }

  if (
    !metrics ||
    metrics.right <= metrics.left ||
    metrics.visibleBottom <= metrics.visibleTop
  )
    return null;
  const topVisible = metrics.top >= metrics.visibleTop;
  const trackItems = dropLine?.axis === "row" ? metrics.rows : metrics.columns;
  const dropAt = dropLine ? trackItems.find(({ index }) => index === dropLine.boundary)?.start ??
    trackItems.find(({ index }) => index === dropLine.boundary - 1)?.end : undefined;
  return (
    <div className="feuillet-table-controls" contentEditable={false}>
      {dropLine && dropAt !== undefined && (
        <div
          className={`table-track-drop table-track-drop-${dropLine.axis}`}
          aria-hidden="true"
          style={dropLine.axis === "row"
            ? { left: metrics.left, top: dropAt, width: metrics.right - metrics.left }
            : { left: dropAt, top: metrics.visibleTop, height: metrics.visibleBottom - metrics.visibleTop }}
        />
      )}
      {expansion && <TableExpansionPreview metrics={metrics} axis={expansion.axis} count={expansion.count} />}
      {metrics.rows.map((row) => (
        <button
          type="button"
          className={`table-axis-handle table-row-handle ${hovered.row === row.index || (menu?.axis === "row" && menu.index === row.index) ? "is-revealed" : ""}`}
          style={{ left: metrics.left - 29, top: row.center - 13 }}
          key={row.index}
          aria-haspopup="menu"
          aria-label={`Actions de la ligne ${row.index + 1}`}
          title={`Ligne ${row.index + 1} · Glisser pour déplacer · Maj + clic pour étendre la sélection`}
          onMouseDown={(event) => event.preventDefault()}
          {...axisHandle("row", row.index)}
        >
          <MoreHorizontal size={15} />
        </button>
      ))}
      {topVisible &&
        metrics.columns.map((column) => (
          <button
            type="button"
            className={`table-axis-handle table-column-handle ${hovered.column === column.index || (menu?.axis === "column" && menu.index === column.index) ? "is-revealed" : ""}`}
            style={{ left: column.center - 13, top: metrics.top - 29 }}
            key={column.index}
            aria-haspopup="menu"
            aria-label={`Actions de la colonne ${column.index + 1}`}
            title={`Colonne ${column.index + 1} · Glisser pour déplacer · Maj + clic pour étendre la sélection`}
            onMouseDown={(event) => event.preventDefault()}
            {...axisHandle("column", column.index)}
          >
            <GripVertical size={15} />
          </button>
        ))}
      {topVisible && (
        <button
          type="button"
          className={`table-axis-handle ${hovered.corner || menu?.axis === "table" ? "is-revealed" : ""}`}
          style={{ left: metrics.left - 29, top: metrics.top - 29 }}
          aria-label="Sélectionner tout le tableau"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => open(event, "table", 0)}
        >
          <Table2 size={15} />
        </button>
      )}
      {metrics.bottom <= metrics.visibleBottom + 2 && (
        <button
          type="button"
          className="table-edge-add table-add-row"
          style={{
            left: metrics.left,
            top: metrics.bottom + 4,
            width: metrics.right - metrics.left,
          }}
          aria-label="Ajouter une ligne à la fin du tableau"
          onMouseDown={(event) => event.preventDefault()}
          title="Cliquer ou glisser verticalement pour ajouter plusieurs lignes"
          {...edgeDrag("row")}
        >
          <Plus size={16} />
          <span>{expansion?.axis === "row" && expansion.count > 0 ? `+${expansion.count} ${expansion.count === 1 ? "ligne" : "lignes"}` : "Ajouter une ligne"}</span>
        </button>
      )}
      <button
        type="button"
        className="table-edge-add table-add-column"
        style={{
          left: metrics.right + 4,
          top: metrics.visibleTop,
          height: metrics.visibleBottom - metrics.visibleTop,
        }}
        aria-label="Ajouter une colonne à la fin du tableau"
        title="Cliquer ou glisser horizontalement pour ajouter plusieurs colonnes"
        onMouseDown={(event) => event.preventDefault()}
        {...edgeDrag("column")}
      >
        {expansion?.axis === "column" && expansion.count > 0 ? `+${expansion.count}` : <Plus size={16} />}
      </button>
      {menu?.panel === "templates" && <TableTemplatePicker
        editor={editor} pos={metrics.pos} point={{x:menu.x,y:menu.y}}
        onBack={()=>setMenu({...menu,panel:undefined})}
        onClose={()=>{setMenu(null);editor.view.focus();}}
        onApply={(template,tone)=>{setMenu(null);run(styleTable(template,tone));}}
      />}
      {menu?.panel === "sort" && <TableSortPicker
        editor={editor} pos={metrics.pos} column={menu.axis === "column" ? menu.index ?? 0 : selectedRect(editor.state).left} point={{x:menu.x,y:menu.y}}
        onBack={()=>setMenu({...menu,panel:undefined})}
        onClose={()=>{setMenu(null);editor.view.focus();}}
        onApply={options=>{setMenu(null);run(sortTableRows(metrics.pos,options));}}
      />}
      {menu && menu.panel !== "templates" && menu.panel !== "sort" && (
        <ContextMenu
          key={`${menu.axis}-${menu.panel ?? "actions"}-${menu.template ?? "selection"}`}
          point={{ x: menu.x, y: menu.y }}
          title={
            menu.panel === "colors"
              ? menu.template ? "Couleur du modèle" : "Couleur de la sélection"
              : menu.panel === "templates" ? "Modèles · tout le tableau"
              : menu.axis === "row"
              ? "Lignes sélectionnées"
              : menu.axis === "column"
                ? "Colonnes sélectionnées"
                : "Tableau et cellules"
          }
          actions={actions()}
          onClose={() => setMenu(null)}
          onRestoreFocus={() => editor.view.focus()}
        />
      )}
    </div>
  );
}
