import type { CSSProperties } from "react";
import { accentForeground, contrast, mixColor } from "./theme-colors";
import type { Appearance } from "./types";

export const screenMotionNames = {
  reflets: "Reflets",
  bulles: "Bulles",
  aurore: "Aurore",
  ondes: "Ondes",
  constellation: "Constellation",
} as const;
export type ScreenMotion = keyof typeof screenMotionNames;
export type ScreenBackdropStyle =
  "solid" | "linear" | "radial" | "conic" | "image" | "animated";
export type ScreenBackdrop = {
  kind: ScreenBackdropStyle;
  colors?: string[];
  angle?: number;
  x?: number;
  y?: number;
  shade?: number;
  grain?: number;
  motion?: ScreenMotion;
  pace?: number;
  imageId?: string;
  localImage?: string;
};
export const glassControls = {
  opacity: { label: "Opacité du verre", unit: "%", max: 100, initial: 63 },
  blur: { label: "Flou", unit: " px", max: 32, initial: 10 },
  bend: { label: "Déformation", unit: "%", max: 260, initial: 215 },
  dispersion: { label: "Diffraction", unit: "%", max: 200, initial: 124 },
  shine: { label: "Reflets du bord", unit: "%", max: 100, initial: 94 },
} as const;
export type GlassControl = keyof typeof glassControls;
export type GlassSettings = Partial<Record<GlassControl, number>>;
export const opaqueControls = {
  opacity: { label: "Opacité du fond", unit: "%", max: 100, initial: 100 },
  blur: { label: "Flou d’arrière-plan", unit: " px", max: 32, initial: 0 },
} as const;
export type OpaqueControl = keyof typeof opaqueControls;
export type OpaqueSettings = Partial<Record<OpaqueControl, number>>;
export type CardMaterial = "solid" | "glass";
type MaterialAppearance = {
  material?: CardMaterial;
  glass?: GlassSettings;
  opaque?: OpaqueSettings;
};
export type ScreenAppearance = MaterialAppearance & {
  background?: string;
  accent?: string;
  font?: Appearance["font"];
  backdrop?: ScreenBackdrop;
};
export type TileAppearance = MaterialAppearance & {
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
  graphite: {
    label: "Graphite",
    background: "#16191e",
    card: "#252a33",
    accent: "#d5e0f0",
  },
  petrole: {
    label: "Pétrole",
    background: "#102431",
    card: "#1c3745",
    accent: "#7ee0ee",
  },
  foret: {
    label: "Forêt",
    background: "#12231b",
    card: "#20392b",
    accent: "#b5e599",
  },
  braise: {
    label: "Braise",
    background: "#2c171d",
    card: "#43252e",
    accent: "#ffa790",
  },
  saphir: {
    label: "Saphir",
    background: "#15234b",
    card: "#24396e",
    accent: "#b1caff",
  },
  nacre: {
    label: "Nacre",
    background: "#f6efed",
    card: "#fff9f7",
    accent: "#93465b",
  },
  sauge: {
    label: "Sauge",
    background: "#e6ede1",
    card: "#f4f8ee",
    accent: "#366447",
  },
  lavande: {
    label: "Lavande",
    background: "#eee8f5",
    card: "#faf5ff",
    accent: "#65418b",
  },
  argile: {
    label: "Argile",
    background: "#f3e5da",
    card: "#fff5eb",
    accent: "#8c4a31",
  },
  brume: {
    label: "Brume",
    background: "#e6eef5",
    card: "#f5faff",
    accent: "#325f8d",
  },
};
export type ScreenTheme = keyof typeof screenPalettes;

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
  const preset = Object.hasOwn(screenPalettes, theme)
    ? screenPalettes[theme]
    : screenPalettes.nuit;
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

export function glassValue(
  key: GlassControl,
  override?: GlassSettings,
  inherited?: GlassSettings,
) {
  const { max, initial } = glassControls[key];
  return backdropNumber(
    override?.[key],
    0,
    max,
    backdropNumber(inherited?.[key], 0, max, initial),
  );
}

export function opaqueValue(
  key: OpaqueControl,
  override?: OpaqueSettings,
  inherited?: OpaqueSettings,
) {
  const { max, initial } = opaqueControls[key];
  return backdropNumber(
    override?.[key],
    0,
    max,
    backdropNumber(inherited?.[key], 0, max, initial),
  );
}

export function cardMaterial(
  appearance?: ScreenAppearance,
  tile?: TileAppearance,
): CardMaterial {
  return tile?.material ?? appearance?.material ?? "solid";
}

export function backdropMotion(value?: ScreenMotion) {
  return value && Object.hasOwn(screenMotionNames, value) ? value : "reflets";
}

export function motionColors(
  theme: ScreenTheme,
  appearance?: ScreenAppearance,
) {
  const { background, card, accent } = paletteFor(theme, appearance);
  const preset = appearance?.backdrop?.colors;
  if (
    preset &&
    Array.isArray(preset) &&
    preset.length >= 2 &&
    preset.length <= 3 &&
    preset.every(hexColor)
  ) {
    return [preset[0], preset[1], preset[2] || background] as const;
  }
  return [
    mixColor(accent, background, 0.65),
    mixColor(
      accentForeground(background) === "#FFFFFF" ? "#bf775f" : "#b36548",
      background,
      0.63,
    ),
    mixColor(accent, card, 0.32),
  ] as const;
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
    case "animated":
      return `radial-gradient(ellipse at 74% 14%, ${mixColor(motionColors(theme, appearance)[0], background, 0.2)}, ${background} 73%)`;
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

function strongestBackdrop(
  theme: ScreenTheme,
  appearance: ScreenAppearance | undefined,
  ink: string,
) {
  const { background, accent } = paletteFor(theme, appearance);
  const backdrop = appearance?.backdrop;
  const dark = ink === "#FFFFFF";
  const grain = backdropNumber(backdrop?.grain, 0, 50, 0);
  let colors = [background];
  switch (backdrop?.kind) {
    case "image":
      if (backdrop.imageId || backdrop.localImage)
        colors.push(
          mixColor(
            background,
            ink,
            backdropNumber(backdrop.shade, 0, 100, 52) / 100,
          ),
        );
      break;
    case "animated":
      colors.push(...motionColors(theme, appearance));
      break;
    case "linear":
    case "radial":
    case "conic":
      colors.push(...backdropColors(theme, appearance));
      break;
    case "solid":
      break;
    default:
      colors.push(mixColor(accent, background, 0.16));
  }
  const extreme =
    "#" +
    [1, 3, 5]
      .map((start) => {
        const channels = colors.map((color) =>
          parseInt(color.slice(start, start + 2), 16),
        );
        return (dark ? Math.max(...channels) : Math.min(...channels))
          .toString(16)
          .padStart(2, "0");
      })
      .join("");
  return grain ? mixColor(ink, extreme, grain * 0.0015) : extreme;
}

function readableSurface(
  tint: string,
  backdrop: string,
  ink: string,
  opacity: number,
) {
  const transmitted = mixColor(tint, backdrop, opacity);
  const veil =
    [0, 0.13, 0.26, 0.39, 0.52, 0.65, 0.78, 0.91, 1].find(
      (alpha) => contrast(ink, mixColor(tint, transmitted, alpha)) >= 4.65,
    ) ?? 1;
  return {
    veil,
    color: mixColor(tint, transmitted, veil),
    percentage: Math.ceil(100 * (veil + (1 - veil) * opacity) - 1e-8),
  };
}

export function tileStyle(
  theme: ScreenTheme,
  appearance?: ScreenAppearance,
  tile?: TileAppearance,
): CSSProperties {
  const { card, accent } = paletteFor(theme, appearance);
  const background = hexColor(tile?.background) || card;
  const ink = accentForeground(background);
  const common = {
    colorScheme: ink === "#FFFFFF" ? "dark" : "light",
    "--tile-fill": background,
    "--tile-ink": ink,
    "--tile-text-scale":
      tile?.textSize === "large" ? 1.24 : tile?.textSize === "small" ? 0.84 : 1,
  };
  if (cardMaterial(appearance, tile) === "solid") {
    const opacity = opaqueValue("opacity", tile?.opaque, appearance?.opaque);
    const blur = opaqueValue("blur", tile?.opaque, appearance?.opaque);
    const surface =
      opacity === 100
        ? { color: background, percentage: 100 }
        : readableSurface(
            background,
            strongestBackdrop(theme, appearance, ink),
            ink,
            opacity / 100,
          );
    return {
      ...common,
      "--tile-face":
        surface.percentage === 100
          ? background
          : `color-mix(in srgb,${background} ${surface.percentage}%,transparent)`,
      "--tile-face-filter":
        blur && surface.percentage < 100 ? `blur(${blur}px)` : "none",
      "--tile-muted": readable(
        mixColor(ink, surface.color, 0.76),
        surface.color,
        ink,
      ),
      "--tile-accent": readable(accent, surface.color, ink),
    } as CSSProperties;
  }

  const tint = mixColor(
    ink === "#FFFFFF" ? "#000000" : "#FFFFFF",
    background,
    0.36,
  );
  const get = (key: GlassControl) =>
    glassValue(key, tile?.glass, appearance?.glass);
  const opacity = get("opacity");
  // Glisse regular multiplies its supplied tint by 86%. Keep the user's
  // opacity for the lens and add a separate readability veil only when needed.
  const {
    veil,
    color: safeColor,
    percentage: previewOpacity,
  } = readableSurface(
    tint,
    strongestBackdrop(theme, appearance, ink),
    ink,
    opacity * 0.0086,
  );
  return {
    ...common,
    "--tile-glass": `color-mix(in srgb,${tint} ${opacity}%,transparent)`,
    "--tile-glass-preview": `color-mix(in srgb,${tint} ${previewOpacity}%,transparent)`,
    "--tile-reading-veil": veil
      ? `color-mix(in srgb,${tint} ${Math.round(veil * 100)}%,transparent)`
      : "transparent",
    "--tile-glass-blur": `${get("blur")}px`,
    "--tile-glass-bend": get("bend") / 100,
    "--tile-glass-dispersion": get("dispersion") / 100,
    "--tile-glass-shine": get("shine") / 100,
    "--tile-muted": readable(mixColor(ink, safeColor, 0.81), safeColor, ink),
    "--tile-accent": readable(accent, safeColor, ink),
  } as CSSProperties;
}
