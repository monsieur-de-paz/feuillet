import { makeWidget, type ScreenWidget } from "./ScreenWidgets";
import type { BentoRect } from "./bento-layout";
import type { ScreenAppearance, ScreenTheme } from "./screen-appearance";

export type ScreenContent = {
  name: string;
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  columns: 1 | 2;
  fitProjection?: boolean;
  widgets: ScreenWidget[];
};
export const emptyScreen: ScreenContent = {
  name: "Écran sans titre",
  theme: "nuit",
  columns: 2,
  widgets: [],
};

type PresetCard = {
  kind: ScreenWidget["kind"];
  grid: BentoRect;
  title?: string;
  text?: string;
  tint?: string;
};
type Preset = {
  id: string;
  name: string;
  note: string;
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  cards: PresetCard[];
  adminOnly?: boolean;
};
const card = (
  kind: PresetCard["kind"],
  x: number,
  y: number,
  w: number,
  h: number,
  title?: string,
  text?: string,
) => ({ kind, grid: { x, y, w, h }, title, text });

const glassCards = (cards: PresetCard[], colors: string[]) =>
  cards.map((tile, index) => ({ ...tile, tint: colors[index] }));

export const screenPresets: Preset[] = [
  {
    id: "blank",
    name: "Écran vierge",
    note: "Une grille à composer librement.",
    theme: "nuit",
    cards: [],
  },
  {
    id: "aurora",
    name: "Aurore boréale",
    note: "Un accueil sur fond bleu nuit et vert boréal.",
    theme: "nuit",
    appearance: {
      material: "glass",
      font: "nunito",
      accent: "#a8f4dc",
      backdrop: {
        kind: "radial",
        colors: ["#439781", "#2e4bb9", "#111631"],
        x: 21,
        y: 30,
        grain: 12,
      },
    },
    cards: glassCards(
      [
        card("clock", 0, 0, 5, 4),
        card("text", 5, 0, 7, 4, "Bienvenue", "À l’ordre du jour"),
        card("agenda", 0, 4, 7, 3, "À venir"),
        card("list", 7, 4, 5, 3, "Points à suivre"),
      ],
      ["#224766", "#234077", "#193b4f", "#223762"],
    ),
  },
  {
    id: "prism",
    name: "Prisme pastel",
    note: "Un verre clair sur un dégradé pêche et lavande.",
    theme: "papier",
    appearance: {
      material: "glass",
      font: "quicksand",
      accent: "#544689",
      backdrop: {
        kind: "conic",
        colors: ["#ffd9ba", "#b9d1f6", "#dbbfef"],
        angle: 213,
        x: 56,
        y: 39,
        grain: 9,
      },
    },
    cards: glassCards(
      [
        card("text", 0, 0, 7, 4, "Aujourd’hui", "Programme de la journée"),
        card("clock", 7, 0, 5, 4),
        card("list", 0, 4, 4, 3, "À faire"),
        card("table", 4, 4, 8, 3, "Planning"),
      ],
      ["#fff1e0", "#e7effe", "#eee6fc", "#f5e5ee"],
    ),
  },
  {
    id: "class",
    name: "Séance de classe",
    note: "Les consignes, le déroulé et le suivi de la classe.",
    theme: "lagon",
    cards: [
      card("clock", 0, 0, 5, 4),
      card("text", 5, 0, 7, 4, "Consignes"),
      card("agenda", 0, 4, 8, 3),
      card("sessions", 8, 4, 4, 3),
    ],
  },
  {
    id: "exam",
    name: "Épreuve",
    note: "Une grande horloge et des consignes lisibles de loin.",
    theme: "nuit",
    cards: [card("clock", 0, 0, 12, 5), card("text", 0, 5, 12, 3, "Consignes")],
  },
  {
    id: "project",
    name: "Atelier projet",
    note: "Un objectif, des étapes et un tableau de suivi.",
    theme: "prune",
    appearance: {
      backdrop: {
        kind: "linear",
        colors: ["#563852", "#322749", "#201d3d"],
        angle: 140,
      },
    },
    cards: [
      card("text", 0, 0, 8, 3, "Objectif"),
      card("clock", 8, 0, 4, 3),
      card("list", 0, 3, 5, 4, "Étapes du projet"),
      card("table", 5, 3, 7, 4, "Suivi"),
    ],
  },
  {
    id: "meeting",
    name: "Réunion",
    note: "L’ordre du jour et les décisions au même endroit.",
    theme: "papier",
    cards: [
      card("agenda", 0, 0, 7, 4, "Ordre du jour"),
      card("clock", 7, 0, 5, 4),
      card("text", 0, 4, 7, 3, "Décisions"),
      card("list", 7, 4, 5, 3, "Prochaines actions"),
    ],
  },
  {
    id: "weekly",
    name: "Planning de la semaine",
    note: "Des dates, un agenda et les priorités.",
    theme: "sable",
    cards: [
      card("table", 0, 0, 8, 5, "Vue de la semaine"),
      card("agenda", 8, 0, 4, 5, "Rendez-vous"),
      card("list", 0, 5, 12, 3, "Priorités"),
    ],
  },
  {
    id: "brief",
    name: "Brief du matin",
    note: "Les priorités de l’équipe avec l’heure en repère.",
    theme: "lagon",
    cards: [
      card("clock", 0, 0, 4, 3),
      card("text", 4, 0, 8, 3, "Le point du jour"),
      card("list", 0, 3, 6, 4, "Priorités"),
      card("agenda", 6, 3, 6, 4, "À l’agenda"),
    ],
  },
  {
    id: "focus",
    name: "Session de concentration",
    note: "L’heure et une liste à cocher.",
    theme: "nuit",
    appearance: {
      font: "mono",
      accent: "#a1deb6",
      backdrop: {
        kind: "radial",
        colors: ["#263b3b", "#112323", "#101a20"],
        x: 71,
        y: 27,
      },
    },
    cards: [card("clock", 0, 0, 7, 5), card("list", 7, 0, 5, 5, "À terminer")],
  },
  {
    id: "showcase",
    name: "Vitrine multimédia",
    note: "Un écran d’accueil pour images et vidéos.",
    theme: "prune",
    adminOnly: true,
    cards: [
      card("image", 0, 0, 5, 4, "Visuel"),
      card("video", 5, 0, 7, 4, "Vidéo"),
      card("text", 0, 4, 8, 3, "À découvrir"),
      card("clock", 8, 4, 4, 3),
    ],
  },
];

export function contentFromPreset(preset: Preset): ScreenContent {
  const { name, theme, appearance, cards } = preset;
  if (!cards.length) return { ...emptyScreen };
  const widgets = cards.map(({ kind, grid, title, text, tint }) => {
    const widget = makeWidget(kind);
    if (widget.kind === "clock") widget.seconds = false;
    if (widget.kind === "list") widget.format = "check";
    if (widget.kind === "text" && text) widget.text = text;
    return {
      ...widget,
      grid,
      title: title ?? widget.title,
      wide: grid.w === 12,
      appearance: tint ? { background: tint } : undefined,
    };
  });
  return { name, theme, appearance, widgets, columns: 2, fitProjection: true };
}
