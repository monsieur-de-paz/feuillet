import { branchColor, underlined } from "./mind-map-geometry";
import { colors, type Bubble, type MapData } from "./mind-map-model";
import { accentForeground, contrast, luminance, mixColor } from "./theme-colors";

function hex(value: string | undefined, fallback: string): string {
  const clean = value?.trim().toUpperCase() ?? "";
  if (/^#[0-9A-F]{6}$/.test(clean)) return clean;
  if (/^#[0-9A-F]{3}$/.test(clean)) return "#" + [...clean.slice(1)].map((c) => c + c).join("");
  return fallback;
}

export function mindMapContrast(color: string, against: string | string[], target = 4.5): string {
  const original = hex(color, "#243A36");
  const backgrounds = Array.isArray(against) ? against : [against];
  const score = (ink: string) => Math.min(...backgrounds.map((bg) => contrast(ink, bg)));
  if (score(original) >= target) return original;
  const limit = score("#FFFFFF") >= score("#000000") ? "#FFFFFF" : "#000000";
  if (score(limit) < target) return limit;
  let low = 0, high = 1;
  for (let i = 0; i < 10; i++) {
    const weight = (low + high) / 2;
    if (score(mixColor(limit, original, weight)) >= target) high = weight;
    else low = weight;
  }
  return mixColor(limit, original, high);
}

export function mindMapPalette(style?: Pick<CSSStyleDeclaration, "getPropertyValue">) {
  const read = (key: string, fallback: string) => hex(style?.getPropertyValue(key), fallback);
  const canvas = read("--surface-muted", "#F8FAF9");
  const soft = read("--surface-soft", "#EEF1EF");
  const inkOnCanvas = accentForeground(canvas);
  const source = read("--surface", "#FFFFFF");
  const surface = contrast(inkOnCanvas, source) >= 4.5 ? source : canvas;
  const surfaces = [surface, canvas, soft];
  const ink = mindMapContrast(read("--ink", "#243A36"), surfaces);
  const muted = mindMapContrast(read("--muted", "#64746E"), surfaces);
  const accent = mindMapContrast(read("--accent", "#52796C"), surfaces);
  return { canvas, surface, soft, ink, muted, accent, accentInk: accentForeground(accent) };
}

export function mindMapNodeColors(data: MapData, node: Bubble, canvas: string) {
  const root = !node.parent;
  const flat = underlined(data, node);
  const organic = data.theme === "organic" && !root && !node.row;
  const classic = data.theme === "classic" && !root && !flat;
  const standard = colors.slice(0, 6).some((color) => color === node.fill.toUpperCase());
  const branch = branchColor(data, node);
  const rawFill = !standard ? node.fill
    : data.theme === "classic" && root ? "#FFE780"
    : data.theme === "organic" && root ? "#E4E8E6"
    : classic ? branch : node.fill;
  const dark = luminance(canvas) < 0.18;
  const surfaceColor = (value: string) => {
    const solid = hex(value, "#E4EEE8");
    // Keep the hue of bright authored colors without a pale patch on the dark canvas.
    return dark && luminance(solid) > 0.18 ? mixColor(solid, canvas, 0.28) : solid;
  };
  const fill = flat ? canvas : surfaceColor(rawFill);
  const headingFill = organic ? surfaceColor(branch) : fill;
  return {
    fill, headingFill,
    line: mindMapContrast(branch, canvas, 3.2),
    ink: mindMapContrast(node.ink, fill),
    headingInk: mindMapContrast(node.ink, headingFill),
  };
}

export type MindMapNodeColors = ReturnType<typeof mindMapNodeColors>;
