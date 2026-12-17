import type { CSSProperties } from "react";
import { accentForeground, contrast, mixColor } from "./theme-colors";
import type { Appearance } from "./types";

export type ScreenTheme = "nuit" | "papier" | "lagon" | "prune" | "sable";
export type ScreenBackdropStyle =
  "solid" | "linear" | "radial" | "conic" | "image";
export type ScreenBackdrop = {
  kind: ScreenBackdropStyle;
  colors?: string[];
  angle?: number;
  x?: number;
  y?: number;
  shade?: number;
  grain?: number;
  imageId?: string;
  localImage?: string;
};
export type ScreenAppearance = {
  background?: string;
  accent?: string;
  font?: Appearance["font"];
  material?: "solid" | "glass";
  backdrop?: ScreenBackdrop;
};
export type TileAppearance = {
  background?: string;
  font?: Appearance["font"];
  textSize?: "small" | "normal" | "large";
};

export const screenPalettes = {
  nuit: {
    label: "Nuit",
    background: "#111827",
    card: "#1d2a3c",
    accent: "#9ce5fe",
  },
  papier: {
    label: "Papier",
    background: "#f3f5f2",
    card: "#ffffff",
    accent: "#156753",
  },
  lagon: {
    label: "Lagon",
    background: "#0c2529",
    card: "#163a3d",
    accent: "#91edcb",
  },
  prune: {
    label: "Prune",
    background: "#231a38",
    card: "#382851",
    accent: "#e5bdff",
  },
  sable: {
    label: "Sable",
    background: "#f7eddc",
    card: "#fff8ec",
    accent: "#89522f",
  },
} satisfies Record<
  ScreenTheme,
  { label: string; background: string; card: string; accent: string }
>;

export const screenFonts: { id: Appearance["font"]; label: string }[] = [
  { id: "sans", label: "Système" },
  { id: "quicksand", label: "Quicksand" },
  { id: "nunito", label: "Nunito" },
  { id: "lexend", label: "Lexend" },
  { id: "serif", label: "Georgia" },
  { id: "fraunces", label: "Fraunces" },
  { id: "lora", label: "Lora" },
  { id: "source-serif", label: "Source Serif 4" },
  { id: "mono", label: "Monospace" },
];

export const tileSwatches = [
  "#29476b",
  "#174941",
  "#513673",
  "#663750",
  "#75402e",
  "#eedbb3",
  "#d9ebe4",
  "#e7ddf7",
];
const hexColor = (color?: string) =>
  color && /^#[\da-f]{6}$/i.test(color) ? color : "";
const readable = (color: string, surface: string, fallback: string) =>
  contrast(color, surface) >= 4.5 ? color : fallback;

export function paletteFor(theme: ScreenTheme, appearance?: ScreenAppearance) {
  const preset = screenPalettes[theme] ?? screenPalettes.nuit;
  const background = hexColor(appearance?.background) || preset.background;
  const accent = hexColor(appearance?.accent) || preset.accent;
  const ink = accentForeground(background);
  const card = appearance?.background
    ? mixColor(ink, background, ink === "#FFFFFF" ? 0.095 : 0.032)
    : preset.card;
  return { background, card, accent, ink };
}

export const backdropNumber = (
  value: number | undefined,
  min: number,
  max: number,
  fallback: number,
) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;

export function backdropColors(
  theme: ScreenTheme,
  appearance?: ScreenAppearance,
) {
  const { background, card, accent } = paletteFor(theme, appearance);
  const colors = appearance?.backdrop?.colors;
  const valid =
    Array.isArray(colors) &&
    colors.length >= 2 &&
    colors.length <= 3 &&
    colors.every(hexColor);
  return valid
    ? colors
    : [mixColor(accent, background, 0.34), card, background];
}

export function backdropGradient(
  theme: ScreenTheme,
  appearance?: ScreenAppearance,
) {
  const backdrop = appearance?.backdrop;
  const colors = backdropColors(theme, appearance);
  const { background } = paletteFor(theme, appearance);
  const point = `${backdropNumber(backdrop?.x, 0, 100, 42)}% ${backdropNumber(backdrop?.y, 0, 100, 38)}%`;
  const angle = `${backdropNumber(backdrop?.angle, 0, 360, 138)}deg`;
  switch (backdrop?.kind) {
    case "linear":
      return `linear-gradient(${angle}, ${colors.join(", ")})`;
    case "radial":
      return `radial-gradient(ellipse at ${point}, ${colors.join(", ")})`;
    case "conic":
      return `conic-gradient(from ${angle} at ${point}, ${[...colors, colors[0]].join(", ")})`;
    case "solid":
    case "image":
      return "none";
    default:
      return `radial-gradient(ellipse at 74% -10%, ${mixColor(paletteFor(theme, appearance).accent, background, 0.16)}, transparent 58%)`;
  }
}

export function screenStyle(
  theme: ScreenTheme,
  appearance?: ScreenAppearance,
): CSSProperties {
  const { background, card, accent, ink } = paletteFor(theme, appearance);
  return {
    colorScheme: ink === "#FFFFFF" ? "dark" : "light",
    "--screen-bg": background,
    "--screen-card": card,
    "--screen-ink": ink,
    "--screen-muted": readable(mixColor(ink, background, 0.7), background, ink),
    "--screen-accent": readable(accent, background, ink),
    "--screen-primary": accent,
    "--screen-on-primary": accentForeground(accent),
    "--screen-glow": mixColor(accent, background, 0.16),
  } as CSSProperties;
}

export function tileStyle(
  theme: ScreenTheme,
  appearance?: ScreenAppearance,
  tile?: TileAppearance,
): CSSProperties {
  const { card, accent } = paletteFor(theme, appearance);
  const background = hexColor(tile?.background) || card;
  const ink = accentForeground(background);
  // Design text against the least favourable underlying colour of either glass palette.
  const dark = ink === "#FFFFFF";
  const tint = mixColor(dark ? "#000000" : "#FFFFFF", background, 0.36);
  // Regular Glisse uses 86% of the supplied tint over its frosting.
  const opacity =
    [0.67, 0.73, 0.79, 0.85, 0.92].find(
      (strength) => contrast(ink, mixColor(tint, ink, strength * 0.86)) >= 4.65,
    ) ?? 0.96;
  const overGlass =
    appearance?.material === "glass"
      ? mixColor(tint, ink, opacity * 0.86)
      : background;
  return {
    colorScheme: ink === "#FFFFFF" ? "dark" : "light",
    "--tile-fill": background,
    "--tile-ink": ink,
    "--tile-glass": `color-mix(in srgb,${tint} ${Math.round(opacity * 100)}%,transparent)`,
    "--tile-muted": readable(mixColor(ink, overGlass, 0.76), overGlass, ink),
    "--tile-accent": readable(accent, overGlass, ink),
    "--tile-text-scale":
      tile?.textSize === "large" ? 1.24 : tile?.textSize === "small" ? 0.84 : 1,
  } as CSSProperties;
}
