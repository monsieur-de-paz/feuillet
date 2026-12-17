import { accentForeground, contrast, mixColor } from "./theme-colors";
import type { Doc } from "./types";

export const clockTextLimit = 4000;
export const clockTextColor = (value: unknown) =>
  typeof value === "string" && /^#[a-f\d]{6}$/i.test(value) ? value : undefined;
export const clockTextAlignment = (value: unknown) =>
  value === "center" || value === "right" ? value : "left";

const inlineMarks = ["bold", "italic", "underline", "strike"];
const blocks = ["paragraph", "heading", "bulletList", "orderedList"];

export function clockDocumentFromText(text: string): Doc {
  return {
    type: "doc",
    content: text
      .slice(0, clockTextLimit)
      .split(/\r?\n/)
      .map((line) => ({
        type: "paragraph",
        ...(line ? { content: [{ type: "text", text: line }] } : {}),
      })),
  };
}

export function cleanClockTextDocument(input: unknown): Doc | undefined {
  if (
    typeof input !== "object" ||
    input === null ||
    (input as Doc).type !== "doc"
  )
    return;
  let nodes = 0;
  let characters = 0;

  function clean(
    raw: Doc,
    parentsChildren: string[],
    depth: number,
  ): Doc | null {
    if (
      !raw ||
      typeof raw !== "object" ||
      !parentsChildren.includes(raw.type) ||
      depth > 12 ||
      ++nodes > 8500
    )
      return null;
    const { type } = raw;
    if (type === "text") {
      const text =
        typeof raw.text === "string"
          ? raw.text.slice(0, Math.max(0, clockTextLimit - characters))
          : "";
      if (!text) return null;
      characters += text.length;
      const marks = Array.isArray(raw.marks)
        ? raw.marks.slice(0, 6).flatMap((mark) => {
            if (inlineMarks.includes(mark?.type)) return [{ type: mark.type }];
            if (mark?.type !== "textStyle" && mark?.type !== "highlight")
              return [];
            const color = clockTextColor(mark.attrs?.color);
            return color ? [{ type: mark.type, attrs: { color } }] : [];
          })
        : [];
      return marks.length ? { type, text, marks } : { type, text };
    }
    if (type === "hardBreak") return { type };
    const children =
      type === "doc"
        ? blocks
        : type === "listItem"
          ? ["paragraph", "bulletList", "orderedList"]
          : type === "bulletList" || type === "orderedList"
            ? ["listItem"]
            : ["text", "hardBreak"];
    const content = Array.isArray(raw.content)
      ? raw.content
          .slice(0, 8500)
          .flatMap((item) => clean(item, children, depth + 1) || [])
      : [];
    if ((type === "bulletList" || type === "orderedList") && !content.length)
      return null;
    if (
      (type === "doc" && !content.length) ||
      (type === "listItem" && content[0]?.type !== "paragraph")
    ) {
      content.unshift({ type: "paragraph" });
    }
    const attrs =
      type === "heading"
        ? {
            level: raw.attrs?.level === 3 ? 3 : 2,
            textAlign: clockTextAlignment(raw.attrs?.textAlign),
          }
        : type === "paragraph"
          ? { textAlign: clockTextAlignment(raw.attrs?.textAlign) }
          : undefined;
    return {
      type,
      ...(attrs ? { attrs } : {}),
      ...(content.length ? { content } : {}),
    };
  }

  return clean(input as Doc, ["doc"], 0) ?? undefined;
}

export function clockDocumentHasText(doc: Doc): boolean {
  return Boolean(doc.text?.trim() || doc.content?.some(clockDocumentHasText));
}

export function readableClockText(color: string, background: string) {
  if (contrast(color, background) >= 4.5) return color;
  const ink = accentForeground(background);
  for (let amount = 0.08; amount < 1; amount += 0.08) {
    const candidate = mixColor(ink, color, amount);
    if (contrast(candidate, background) >= 4.5) return candidate;
  }
  return ink;
}
