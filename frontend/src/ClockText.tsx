import { useState, type ReactNode } from "react";
import { Extension, Mark } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Paintbrush,
  Palette,
  Strikethrough,
  Underline,
} from "lucide-react";
import {
  clockTextAlignment,
  clockTextColor,
  clockTextLimit,
  readableClockText,
} from "./clock-text-document";
import { accentForeground } from "./theme-colors";
import type { Doc } from "./types";

function authoredColor(value: string) {
  const match = /^rgb\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})\s*\)$/.exec(
    value,
  );
  return (
    clockTextColor(value) ??
    (match && match.slice(1).every((channel) => Number(channel) <= 255)
      ? "#" +
        match
          .slice(1)
          .map((channel) => Number(channel).toString(16).padStart(2, "0"))
          .join("")
      : null)
  );
}

const TextColour = Mark.create({
  name: "textStyle",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => authoredColor(element.style.color),
        renderHTML: (attrs) =>
          clockTextColor(attrs.color) ? { style: `color:${attrs.color}` } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[style*=color]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", HTMLAttributes, 0];
  },
});

const ClockHighlight = Mark.create({
  name: "highlight",
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) =>
          clockTextColor(element.dataset.color) ??
          authoredColor(element.style.backgroundColor),
        renderHTML: (attrs) =>
          clockTextColor(attrs.color)
            ? { style: `background-color:${attrs.color};color:inherit` }
            : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: "mark" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["mark", HTMLAttributes, 0];
  },
});

const ClockTextRules = Extension.create({
  name: "clockTextRules",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          textAlign: {
            default: "left",
            parseHTML: (element) => clockTextAlignment(element.style.textAlign),
            renderHTML: (attributes) => ({
              style: `text-align:${clockTextAlignment(attributes.textAlign)}`,
            }),
          },
        },
      },
    ];
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        filterTransaction(transaction) {
          return (
            !transaction.docChanged ||
            (transaction.doc.textContent.length <= clockTextLimit &&
              transaction.doc.content.size <= 12000)
          );
        },
      }),
    ];
  },
});
const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    link: false,
    code: false,
    codeBlock: false,
    blockquote: false,
    horizontalRule: false,
  }),
  TextColour,
  ClockHighlight,
  ClockTextRules,
];
const swatches = [
  ["Rouge", "#ea516e"],
  ["Orange", "#f69338"],
  ["Jaune", "#f5d252"],
  ["Vert", "#43c28c"],
  ["Turquoise", "#4ac9d3"],
  ["Bleu", "#588af5"],
  ["Violet", "#aa79e8"],
  ["Rose", "#ed92c7"],
];
const commandList = [
  ["Texte en gras", Bold, "bold"],
  ["Italique", Italic, "italic"],
  ["Souligner", Underline, "underline"],
  ["Barrer", Strikethrough, "strike"],
  ["Titre", Heading2, "heading2"],
  ["Sous-titre", Heading3, "heading3"],
  ["Liste à puces", List, "bulletList"],
  ["Liste numérotée", ListOrdered, "orderedList"],
  ["Aligner à gauche", AlignLeft, "left"],
  ["Centrer", AlignCenter, "center"],
  ["Aligner à droite", AlignRight, "right"],
] as const;

export function ClockTextEditor({
  doc,
  onChange,
}: {
  doc: Doc;
  onChange: (doc: Doc, plain: string) => void;
}) {
  const [palette, setPalette] = useState<"textStyle" | "highlight" | null>(
    null,
  );
  const editor = useEditor(
    {
      content: doc,
      extensions,
      editorProps: {
        attributes: {
          role: "textbox",
          "aria-label": "Texte à projeter",
          "aria-multiline": "true",
          class: "clock-rich-input",
        },
      },
      onUpdate: ({ editor }) =>
        onChange(editor.getJSON() as Doc, editor.getText()),
    },
    [],
  );
  const state = useEditorState({
    editor,
    selector: ({ editor }) => {
      const active = commandList.filter(([, , name]) =>
        name === "heading2"
          ? editor?.isActive("heading", { level: 2 })
          : name === "heading3"
            ? editor?.isActive("heading", { level: 3 })
            : name === "left" || name === "center" || name === "right"
              ? editor?.isActive({ textAlign: name })
              : editor?.isActive(name),
      );
      return {
        active: active.map(([, , name]) => name),
        color: clockTextColor(editor?.getAttributes("textStyle").color),
        highlight: clockTextColor(editor?.getAttributes("highlight").color),
      };
    },
  });
  if (!editor) return null;

  function apply(name: (typeof commandList)[number][2]) {
    const chain = editor!.chain().focus();
    switch (name) {
      case "bold":
        chain.toggleBold().run();
        return;
      case "italic":
        chain.toggleItalic().run();
        return;
      case "underline":
        chain.toggleUnderline().run();
        return;
      case "strike":
        chain.toggleStrike().run();
        return;
      case "heading2":
        chain.toggleHeading({ level: 2 }).run();
        return;
      case "heading3":
        chain.toggleHeading({ level: 3 }).run();
        return;
      case "bulletList":
        chain.toggleBulletList().run();
        return;
      case "orderedList":
        chain.toggleOrderedList().run();
        return;
    }
    chain
      .command(({ commands }) => {
        commands.updateAttributes("paragraph", { textAlign: name });
        commands.updateAttributes("heading", { textAlign: name });
        return true;
      })
      .run();
  }

  function applyColor(value: string | null, focus: boolean) {
    if (!palette) return;
    const chain = editor!.chain();
    if (focus) chain.focus();
    if (value) chain.setMark(palette, { color: value }).run();
    else chain.unsetMark(palette).run();
  }

  return (
    <div className="clock-rich-editor">
      <div
        className="clock-format-actions"
        role="group"
        aria-label="Mise en forme du texte"
      >
        {commandList.map(([label, Icon, name]) => (
          <button
            key={name}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={state?.active.includes(name) ?? false}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => apply(name)}
          >
            <Icon size={16} />
          </button>
        ))}
        <button
          type="button"
          aria-label="Couleur du texte"
          title="Couleur du texte"
          aria-expanded={palette === "textStyle"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            setPalette(palette === "textStyle" ? null : "textStyle")
          }
        >
          <Palette size={16} style={{ color: state?.color }} />
        </button>
        <button
          type="button"
          aria-label="Surligner"
          title="Surligner"
          aria-expanded={palette === "highlight"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            setPalette(palette === "highlight" ? null : "highlight")
          }
        >
          <Highlighter size={16} style={{ color: state?.highlight }} />
        </button>
        <button
          type="button"
          aria-label="Effacer la mise en forme"
          title="Effacer la mise en forme"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            editor.chain().focus().unsetAllMarks().clearNodes().run()
          }
        >
          <Paintbrush size={16} />
        </button>
      </div>
      {palette && (
        <div
          className="clock-format-colors"
          role="group"
          aria-label={
            palette === "textStyle"
              ? "Palette du texte"
              : "Palette du surlignage"
          }
        >
          {swatches.map(([name, color]) => (
            <button
              key={color}
              type="button"
              aria-label={name}
              title={name}
              style={{ backgroundColor: color }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => applyColor(color, true)}
            />
          ))}
          <input
            type="color"
            aria-label="Couleur personnalisée"
            value={
              (palette === "textStyle" ? state?.color : state?.highlight) ||
              "#588af5"
            }
            onChange={(event) => applyColor(event.target.value, false)}
          />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => applyColor(null, true)}
          >
            Par défaut
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}

export function ClockTextDisplay({
  doc,
  background,
}: {
  doc: Doc;
  background: string;
}) {
  function draw(node: Doc, index: number): ReactNode {
    if (node.type === "text") {
      const color = clockTextColor(
        node.marks?.find((mark) => mark.type === "textStyle")?.attrs?.color,
      );
      const highlight = clockTextColor(
        node.marks?.find((mark) => mark.type === "highlight")?.attrs?.color,
      );
      let text: ReactNode = node.text;
      for (const mark of node.marks ?? []) {
        if (mark.type === "bold") text = <strong>{text}</strong>;
        if (mark.type === "italic") text = <em>{text}</em>;
        if (mark.type === "underline") text = <u>{text}</u>;
        if (mark.type === "strike") text = <s>{text}</s>;
      }
      const ink = color
        ? readableClockText(color, highlight ?? background)
        : highlight
          ? accentForeground(highlight)
          : undefined;
      return (
        <span key={index} style={{ color: ink, backgroundColor: highlight }}>
          {text}
        </span>
      );
    }
    if (node.type === "hardBreak") return <br key={index} />;
    const children = node.content?.map(draw);
    switch (node.type) {
      case "heading":
        return node.attrs?.level === 3 ? (
          <h4
            key={index}
            style={{ textAlign: clockTextAlignment(node.attrs?.textAlign) }}
          >
            {children}
          </h4>
        ) : (
          <h3
            key={index}
            style={{ textAlign: clockTextAlignment(node.attrs?.textAlign) }}
          >
            {children}
          </h3>
        );
      case "bulletList":
        return <ul key={index}>{children}</ul>;
      case "orderedList":
        return <ol key={index}>{children}</ol>;
      case "listItem":
        return <li key={index}>{children}</li>;
      default:
        return (
          <p
            key={index}
            style={{ textAlign: clockTextAlignment(node.attrs?.textAlign) }}
          >
            {children?.length ? children : <br />}
          </p>
        );
    }
  }
  return <div className="clock-rich-content">{doc.content?.map(draw)}</div>;
}
