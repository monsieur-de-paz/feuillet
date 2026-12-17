import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Download, FileText } from "lucide-react";

function Attachment({ node }: NodeViewProps) {
  const { name, url, mime } = node.attrs;
  const local = typeof url === "string" && url.startsWith("blob:") ? url : undefined;
  const image = /^image\/(?:png|jpeg|gif|webp|avif|bmp)$/.test(mime);
  return <NodeViewWrapper className="notes-attachment" contentEditable={false}>
    {local && image && <img src={local} alt={name} />}
    {local && mime.startsWith("audio/") && <audio src={local} controls preload="none" />}
    {local && mime.startsWith("video/") && <video src={local} controls preload="none" />}
    <a href={local} download={name}><FileText size={17} aria-hidden="true" /><span>{name}</span><Download size={15} aria-hidden="true" /></a>
  </NodeViewWrapper>;
}

export const NotesAttachment = Node.create({
  name: "notesAttachment",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { name: { default: "Fichier" }, url: { default: "" }, mime: { default: "" } };
  },
  renderHTML: () => ["div", { "data-notes-attachment": "" }],
  addNodeView() { return ReactNodeViewRenderer(Attachment); },
});
