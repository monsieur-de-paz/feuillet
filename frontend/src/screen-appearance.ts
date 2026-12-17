import type { CSSProperties } from "react";
import { accentForeground, contrast, mixColor } from "./theme-colors";
import type { Appearance } from "./types";

export type ScreenTheme = "nuit" | "papier" | "lagon" | "prune" | "sable";
export type ScreenAppearance = {
  background?: string;
  accent?: string;
  font?: Appearance["font"];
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
  return {
    colorScheme: ink === "#FFFFFF" ? "dark" : "light",
    "--tile-fill": background,
    "--tile-ink": ink,
    "--tile-muted": readable(mixColor(ink, background, 0.68), background, ink),
    "--tile-accent": readable(accent, background, ink),
    "--tile-text-scale":
      tile?.textSize === "large" ? 1.24 : tile?.textSize === "small" ? 0.84 : 1,
  } as CSSProperties;
}
