import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import type { Command } from "@tiptap/pm/state";
import { TableMap } from "@tiptap/pm/tables";
import { tableAxisSelection } from "./table-selection";

type Axis = "row" | "column";
export type TableMove = {
  axis: Axis;
  first: number;
  last: number;
  target: { step: -1 | 1 } | { index: number };
};

/** Every cut must fall between whole cells, even when spans overlap across rows. */
export function tableMovePlan(table: PMNode, { axis, first, last, target }: TableMove) {
  const map = TableMap.get(table);
  const row = axis === "row";
  const length = row ? map.height : map.width;
  const across = row ? map.width : map.height;
  if (![first, last].every(Number.isInteger) || first < 0 || last < first || last >= length ||
    across === 0 || map.problems?.some(({ type }) => type !== "colwidth mismatch")) return null;
  const sameCell = (cut: number, track: number) => {
    const before = row ? (cut - 1) * map.width + track : track * map.width + cut - 1;
    return map.map[before] === map.map[before + (row ? map.width : 1)];
  };
  const blocked = new Set<number>();
  for (let cut = 1; cut < length; cut++) {
    for (let track = 0; track < across; track++) {
      if (!sameCell(cut, track)) continue;
      blocked.add(cut);
      break;
    }
  }
  const startOf = (cut: number) => {
    while (blocked.has(cut)) cut--;
    return cut;
  };
  const endOf = (cut: number) => {
    while (blocked.has(cut)) cut++;
    return cut;
  };
  const from = startOf(first);
  const end = endOf(last + 1);
  const to = "index" in target ? target.index : target.step < 0 ? from - 1 : end;
  if (!Number.isInteger(to) || to < 0 || to >= length || (from <= to && to < end)) return null;
  const boundary = to < from ? startOf(to) : endOf(to + 1);
  return { from, end, boundary, length };
}

export function moveTableAxis(position: number, move: TableMove): Command {
  return (state, dispatch) => {
    if (!Number.isInteger(position) || position < 0 || position >= state.doc.content.size) return false;
    const table = state.doc.nodeAt(position);
    if (table?.type.name !== "table") return false;
    const plan = tableMovePlan(table, move);
    if (!plan) return false;
    if (!dispatch) return true;

    const { from, end, boundary, length } = plan;
    const count = end - from;
    const start = boundary > from ? boundary - count : boundary;
    const order = Array.from({ length }, (_, index) => index);
    const moved = order.splice(from, count);
    order.splice(start, 0, ...moved);
    const indices = new Map(order.map((original, index) => [original, index]));

    const rows: PMNode[] = [];
    if (move.axis === "row") {
      for (const index of order) rows.push(table.child(index));
    } else {
      const { map, width } = TableMap.get(table);
      const left = new Map<number, number>();
      map.forEach((offset, index) => {
        if (!left.has(offset)) left.set(offset, index % width);
      });
      table.forEach((row, rowOffset) => {
        const cells: { node: PMNode; index: number }[] = [];
        row.forEach((node, offset) => {
          cells.push({ node, index: indices.get(left.get(rowOffset + 1 + offset)!)! });
        });
        cells.sort((a, b) => a.index - b.index);
        rows.push(row.copy(Fragment.fromArray(cells.map(({ node }) => node))));
      });
    }

    const field = move.axis === "row" ? "pinRow" : "pinColumn";
    const header = table.firstChild;
    const implicit = move.axis === "row" && header?.childCount &&
      Array.from({ length: header.childCount }, (_, index) => header.child(index)).every((cell) => cell.type.name === "tableHeader");
    const pin = table.attrs[field] ?? (implicit ? 0 : -1);
    const relocated = indices.get(pin);
    const attrs = relocated !== undefined && relocated !== pin ? { ...table.attrs, [field]: relocated } : table.attrs;
    const replacement = table.type.createChecked(attrs, Fragment.fromArray(rows), table.marks);
    const transaction = state.tr.replaceWith(position, position + table.nodeSize, replacement);
    const selection = tableAxisSelection(transaction.doc, position, move.axis, start + count - 1, start);
    if (selection) transaction.setSelection(selection);
    dispatch(transaction);
    return true;
  };
}
