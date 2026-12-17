import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { MindMap, makeMap } from "./MindMap";
import { useApp } from "./context";
import { mindMapMarkdown, mindMapProjectExtension, saveMindMapFile, writeMindMapProject } from "./mind-map-project";
function View({ node, updateAttributes, editor }: NodeViewProps) {
  const { localNotes } = useApp();
  return (
    <NodeViewWrapper contentEditable={false}>
      <MindMap
        data={node.attrs.map || makeMap()}
        allowImport={!localNotes}
        portable={localNotes ? {
          downloadProject: map => {
            try {
              saveMindMapFile(map.title, mindMapProjectExtension, writeMindMapProject(map), "application/json");
              return "Fichier de projet téléchargé.";
            } catch { return "Impossible de télécharger cette carte."; }
          },
          downloadMarkdown: map => saveMindMapFile(map.title, ".md", mindMapMarkdown(map), "text/markdown;charset=utf-8"),
        } : undefined}
        onChange={
          editor.isEditable ? (map) => updateAttributes({ map }) : undefined
        }
      />
    </NodeViewWrapper>
  );
}
export const MindMapBlock = Node.create({
  name: "mindMap",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return { map: { default: null } };
  },
  parseHTML() {
    return [{ tag: "section[data-mind-map]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "section",
      mergeAttributes(HTMLAttributes, { "data-mind-map": "1" }),
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(View, { stopEvent: () => true });
  },
});
