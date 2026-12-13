import { Table } from "@tiptap/extension-table";
import { Plugin } from "@tiptap/pm/state";
import { TableMap } from "@tiptap/pm/tables";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const PinnedTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      pinRow: { default: null, rendered: false },
      pinColumn: { default: null, rendered: false },
    };
  },
  addProseMirrorPlugins() {
    return [
      ...(this.parent?.() ?? []),
      new Plugin({
        state: {
          init: (_, state) => pinDecorations(state.doc),
          apply: (transaction, previous) =>
            transaction.docChanged ? pinDecorations(transaction.doc) : previous,
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});

function pinDecorations(doc: import("@tiptap/pm/model").Node) {
  const decorations: Decoration[] = [];
  doc.descendants((node, at) => {
    if (node.type.name !== "table") return;
    if (node.attrs.pinRow === -1 && node.attrs.pinColumn == null) return;
    const first = node.firstChild;
    const hasHeader =
      first &&
      first.childCount > 0 &&
      Array.from({ length: first.childCount }, (_, index) =>
        first.child(index),
      ).every((cell) => cell.type.name === "tableHeader");
    const row = node.attrs.pinRow ?? (hasHeader ? 0 : -1);
    const column = node.attrs.pinColumn ?? -1;
    if (row < 0 && column < 0) return;
    const map = TableMap.get(node);
    for (const offset of new Set(map.map)) {
      const cell = node.nodeAt(offset);
      if (!cell) continue;
      const box = map.findCell(offset);
      const attrs: Record<string, string> = {};
      if (row === box.top) attrs["data-feuillet-pin-row"] = "";
      if (box.left <= column && column < box.right)
        attrs["data-feuillet-pin-column"] = "";
      if (Object.keys(attrs).length)
        decorations.push(
          Decoration.node(
            at + 1 + offset,
            at + 1 + offset + cell.nodeSize,
            attrs,
          ),
        );
    }
  });
  return DecorationSet.create(doc, decorations);
}
