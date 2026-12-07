import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import type { Node } from "@tiptap/pm/model";

export function presentationEditorRequest() {
  const params = new URLSearchParams(location.search);
  const slide = params.get("present_edit");
  const page = params.get("page");
  if (window.parent === window || !page) return null;
  if (params.get("quick_edit") === "1") return { page, slide: 0, kind: "quick" as const };
  return slide !== null && /^\d{1,5}$/.test(slide)
    ? { page, slide: Number(slide), kind: "presentation" as const }
    : null;
}

function headingLevel(node: Node) {
  const heading = node.type.name === "toggleHeading" ? node.firstChild : node;
  return heading?.type.name === "heading" ? Number(heading.attrs.level || 2) : 7;
}

export function focusPresentationSection(editor: Editor, slide: number) {
  if (slide === 0) {
    editor.commands.focus("start");
    return;
  }
  const doc = editor.state.doc;
  let depth = 7;
  doc.forEach(node => { depth = Math.min(depth, headingLevel(node)); });
  let section = 0;
  let offset = 0;
  if (depth < 7) doc.forEach((node, at) => {
    if (headingLevel(node) === depth && ++section === slide) offset = at + 1;
  });
  const selection = TextSelection.near(doc.resolve(offset));
  editor.view.dispatch(editor.state.tr.setSelection(selection).scrollIntoView());
  editor.view.focus();
}
