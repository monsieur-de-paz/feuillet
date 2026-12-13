export const calloutColors = [
  ["gray", "Gris"],
  ["brown", "Marron"],
  ["crimson", "Rouge"],
  ["orange", "Orange"],
  ["amber", "Jaune"],
  ["green", "Vert"],
  ["teal", "Turquoise"],
  ["blue", "Bleu"],
  ["violet", "Violet"],
  ["red", "Rose"],
] as const;

export const calloutSwatches = Object.fromEntries(
  calloutColors.map(([tone]) => [tone, `var(--callout-color-${tone})`]),
);

export function normalizeCalloutTone(value: unknown) {
  return calloutColors.find(([tone]) => tone === value)?.[0] ?? "gray";
}
