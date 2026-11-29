import manifest from "../../public/emoji/catalog.json";

const codes = new Set(manifest.codes);
export function emojiSvg(value: string): string {
  if (!value || value.length > 64) return "";
  const full = [...value]
    .map((char) => char.codePointAt(0)!.toString(16))
    .join("-");
  const code = codes.has(full) ? full : full.replace(/-fe0f(?=-|$)/g, "");
  if (!codes.has(code)) return "";
  const group = (parseInt(code.split("-")[0], 16) >>> 4).toString(16);
  return `emoji/${group}.svg?v=${manifest.version}#e${code}`;
}
