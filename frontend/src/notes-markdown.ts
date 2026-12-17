import { mindMapMarkdown, normalizePortableMap } from "./mind-map-project";
import { safeLink, type Doc } from "./types";

const escape = (text: unknown) => String(text ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/[\\`*_{}\[\]#!|~]/g, "\\$&");
const block = (value: string) => value + "\n\n";
const quote = (value: string) => block(value.trimEnd().split("\n").map(line => "> " + line).join("\n"));
const inlineCode = (value: string) => {
  const ticks = "`".repeat(Math.max(0, ...[...value.matchAll(/`+/g)].map(match => match[0].length)) + 1);
  return /(^[ `]|[ `]$)/.test(value) ? ticks + " " + value + " " + ticks : ticks + value + ticks;
};
function fencedLiteral(value: string, language = "") {
  const ticks = "`".repeat(Math.max(2, ...[...value.matchAll(/`+/g)].map(match => match[0].length)) + 1);
  return block(ticks + language.replace(/[^\w+-]/g, "") + "\n" + value + "\n" + ticks);
}
const link = (label: unknown, href: string, image = false) => href && href !== "#"
  ? (image ? "!" : "") + "[" + escape(label || href) + "](<" + href.replace(/[<>\s]/g, encodeURIComponent) + ">)"
  : escape(label);
const raster = /^image\/(?:png|jpeg|gif|webp|avif|bmp)$/;

export function noteMarkdown(doc: Doc, attachments: ReadonlyMap<string, string> = new Map()): string {
  function render(node: Doc): string {
    const attrs = node.attrs ?? {};
    const children = node.content ?? [];
    const nested = () => children.map(render).join("");
    switch (node.type) {
      case "text": {
        const original = node.text || "";
        let text = escape(original);
        const marks = node.marks ?? [];
        // Code is literal, even when there are backticks in the source.
        if (marks.some(mark => mark.type === "code")) text = inlineCode(original);
        for (const mark of marks) {
          if (mark.type === "bold") text = "**" + text + "**";
          if (mark.type === "italic") text = "*" + text + "*";
          if (mark.type === "strike") text = "~~" + text + "~~";
          if (mark.type === "underline") text = "<u>" + text + "</u>";
          if (mark.type === "highlight") text = "<mark>" + text + "</mark>";
          if (mark.type === "link") {
            const url = safeLink(mark.attrs?.href);
            if (url !== "#") text = "[" + text + "](<" + url.replace(/[<>\s]/g, encodeURIComponent) + ">)";
          }
        }
        // Keep plain paragraphs beginning with Markdown list markers as plain text.
        return marks.length ? text : text.replace(/^(\s*)([-+])(?=\s)/, "$1\\$2").replace(/^(\s*\d+)\.(?=\s)/, "$1\\.");
      }
      case "hardBreak": return "\\" + "\n";
      case "heading":
        return block("#".repeat(Math.max(1, Math.min(6, Number(attrs.level) || 2))) + " " + nested().trim());
      case "toggleHeading": return nested();
      case "paragraph": return block(nested());
      case "horizontalRule": return block("---");
      case "blockquote": return quote(nested());
      case "callout": return quote(nested());
      case "details": return block("### " + escape(attrs.summary || "Détails")) + nested();
      case "codeBlock": return fencedLiteral(children.map(child => child.text || "").join(""), attrs.language || "");
      case "bulletList": case "orderedList": case "taskList": {
        let index = Number(attrs.start) || 1;
        return block(children.map(item => {
          const prefix = node.type === "orderedList" ? (index++) + ". " :
            node.type === "taskList" ? (item.attrs?.checked ? "- [x] " : "- [ ] ") : "- ";
          const parts = (item.content ?? []).map(render).join("").trimEnd().split("\n");
          return prefix + parts[0] + parts.slice(1).map(line => "\n" + " ".repeat(prefix.length) + line).join("");
        }).join("\n"));
      }
      case "table": {
        const rows = children.map(row => (row.content ?? []).flatMap(cell => [
          render(cell).trim().replace(/\n+/g, " "), ...Array(Math.max(1, Number(cell.attrs?.colspan) || 1) - 1).fill(""),
        ]));
        if (!rows.length) return "";
        const width = Math.max(...rows.map(row => row.length));
        const line = (row: string[]) => "| " + Array.from({length: width}, (_, index) => row[index] || "").join(" | ") + " |";
        return block([line(rows[0]), line(Array(width).fill("---")), ...rows.slice(1).map(line)].join("\n"));
      }
      case "buttonLink": case "bookmark": case "pageLink": case "webVideo":
        return block(link(attrs.label || attrs.title || attrs.buttonLabel, safeLink(attrs.href || attrs.url)));
      case "image":
        return block(link(attrs.alt || "Image", safeLink(attrs.src), true));
      case "notesAttachment":
        return block(link(attrs.name, attachments.get(attrs.url) || "", raster.test(attrs.mime)));
      case "mindMap":
        try { return block(mindMapMarkdown(normalizePortableMap(attrs.map)).trim()); } catch { return ""; }
      case "mapBlock":
        return attrs.address ? block(link(attrs.address, "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(attrs.address))) : "";
      case "htmlEmbed":
        return attrs.code ? fencedLiteral(attrs.code, "html") : "";
      case "quiz":
        return block("### " + escape(attrs.title || "Quiz")) + (attrs.questions || []).map((question: { prompt: string; options: string[] }) =>
          block("**" + escape(question.prompt) + "**\n" + question.options.map(option => "- [ ] " + escape(option)).join("\n"))
        ).join("");
      default: return nested();
    }
  }
  return render(doc).trimEnd() + "\n";
}
