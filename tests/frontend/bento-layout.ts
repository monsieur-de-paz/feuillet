import assert from "node:assert/strict";
import {
  automaticBento,
  fitBento,
  withoutEmptyBentoRows,
  bentoColumns,
  bentoRows,
  bentoBottom,
  bentoFromWidgets,
  compactBento,
  freeBentoSlot,
  insertBento,
  insertBentoGroup,
  moveBento,
  moveBentoGroup,
  reorderBento,
  sameBento,
  snapBento,
  type BentoTile,
} from "../../frontend/src/bento-layout";
import {
  paletteFor,
  screenStyle,
  tileStyle,
} from "../../frontend/src/screen-appearance";
import { contrast } from "../../frontend/src/theme-colors";

function verify(layout: BentoTile[]) {
  const occupied = new Set<number>();
  const ids = new Set();
  for (const tile of layout) {
    assert(!ids.has(tile.id));
    ids.add(tile.id);
    assert(sameBento(tile, snapBento(tile)));
    for (let y = tile.y; y < tile.y + tile.h; y++)
      for (let x = tile.x; x < tile.x + tile.w; x++) {
        const cell = y * bentoColumns + x;
        assert(
          !occupied.has(cell),
          `Deux cartes se chevauchent sur la case ${cell}`,
        );
        occupied.add(cell);
      }
  }
}

const legacy = [
  { id: "clock", kind: "clock", wide: false },
  { id: "note", kind: "text", wide: false },
  { id: "table", kind: "table", wide: true },
];
const grid = bentoFromWidgets(legacy, 2);
assert.deepEqual(
  grid.map(({ x, y, w }) => [x, y, w]),
  [
    [0, 0, 6],
    [6, 0, 6],
    [0, 4, 12],
  ],
);
assert(bentoFromWidgets(legacy, 1).every((tile) => tile.w === 12));
const moved = moveBento(grid, "note", { x: 0, y: 0, w: 6, h: 3 });
assert.deepEqual(
  moved.find((tile) => tile.id === "note"),
  { id: "note", x: 0, y: 0, w: 6, h: 3 },
);
verify(moved);

const initial = [{ id: "fixed", x: 0, y: 0, w: 7, h: 4 }];
assert.equal(freeBentoSlot(initial, 3, 2), null);
assert.deepEqual(freeBentoSlot([], 3, 3, 4), { x: 3, y: 2, w: 3, h: 2 });
const slot = freeBentoSlot(initial, 9, 1)!;
const added = insertBento(initial, "image", 8, 5, slot);
assert.deepEqual(added[0], initial[0]);
assert.equal(added[1].x, slot.x);
assert.equal(added[1].y, slot.y);
verify(added);
const reordered = reorderBento(added, "image", 0);
assert.equal(reordered[0].id, "image");
verify(reordered);

let seed = 17;
const random = (bound: number) => {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed % bound;
};
let tiles: BentoTile[] = Array.from({ length: 16 }, (_, i) => ({
  id: String(i),
  x: 0,
  y: i * 16,
  w: 12,
  h: 8,
}));
for (let i = 0; i < 450; i++) {
  const current = tiles[random(tiles.length)];
  tiles = moveBento(tiles, current.id, {
    x: random(29) - 7,
    y: random(bentoRows + 24) - 12,
    w: random(16),
    h: random(13),
  });
  assert.equal(tiles.length, 16);
  verify(tiles);
}
assert(bentoBottom(compactBento(tiles)) <= bentoBottom(tiles));

const palette = paletteFor("lagon", {
  background: "#fefefe",
  accent: "#ffffff",
});
assert.equal(palette.ink, "#000000");
const colors = screenStyle("nuit", {
  background: "#777777",
  accent: "#777777",
}) as Record<string, string>;
assert(contrast(colors["--screen-accent"], colors["--screen-bg"]) >= 4.5);
const card = tileStyle(
  "papier",
  { accent: "#ffffff" },
  { background: "#777777" },
) as Record<string, string>;
for (const name of ["--tile-ink", "--tile-muted", "--tile-accent"])
  assert(contrast(card[name], card["--tile-fill"]) >= 4.5);
console.log(
  "Bento: migration, snapping, collision handling, precise insertion, ordering, and contrast passed.",
);

const hints = [
  { id: "hour", w: 5, h: 3, minWidth: 4 },
  { id: "course", w: 9, h: 5, minWidth: 6 },
  { id: "portrait", w: 4, h: 6, minWidth: 3 },
  { id: "table", w: 12, h: 6, minWidth: 10 },
  { id: "count", w: 4, h: 3, minWidth: 3 },
  { id: "short", w: 6, h: 3, minWidth: 4 },
];
const automatic = automaticBento(hints);
verify(automatic);
assert.deepEqual(
  automatic.map((tile) => tile.id),
  hints.map((hint) => hint.id),
);
assert.deepEqual(automaticBento([]), []);
const groups = new Map<number, BentoTile[]>();
for (const tile of automatic) {
  const hint = hints.find((item) => item.id === tile.id)!;
  assert(tile.w >= hint.minWidth && tile.h >= hint.h);
  groups.set(tile.y, [...(groups.get(tile.y) ?? []), tile]);
}
for (const row of groups.values()) {
  assert.equal(
    row.reduce((total, tile) => total + tile.w, 0),
    12,
  );
  assert(row.every((tile) => tile.h === row[0].h));
}
console.log(
  "Automatic Bento: rooms allocated by content, full rows, and minimum sizes passed.",
);

const tall = hints.map((item, index) => ({
  id: item.id,
  x: 0,
  y: index * 11,
  w: 12,
  h: item.h,
}));
assert(bentoBottom(withoutEmptyBentoRows(tall)) < bentoBottom(tall));
assert.deepEqual(fitBento(grid, [], 1200, 680), grid);
const fitted = fitBento(tall, hints, 1280, 520);
verify(fitted);
assert.equal(fitted.length, tall.length);
assert(bentoBottom(fitted) < bentoBottom(withoutEmptyBentoRows(tall)));

const shape = [
  { id: "a", x: 0, y: 0, w: 4, h: 3 },
  { id: "b", x: 6, y: 1, w: 4, h: 2 },
];
const keep = { id: "c", x: 11, y: 7, w: 1, h: 3 };
const obstacle = { id: "d", x: 8, y: 4, w: 4, h: 3 };
const source = [...shape, obstacle];
const movedGroup = moveBentoGroup(source, shape, 10, 3);
assert.deepEqual(
  movedGroup.find((tile) => tile.id === "a"),
  { ...shape[0], x: 2, y: 3 },
);
assert.deepEqual(
  movedGroup.find((tile) => tile.id === "b"),
  { ...shape[1], x: 8, y: 4 },
);
assert.ok(movedGroup.find((tile) => tile.id === "d")!.y >= 6);
assert.deepEqual(source[0], shape[0]);
const pasted = insertBentoGroup([{ ...keep, x: 9, w: 3 }], shape, {
  x: 2,
  y: 3,
  w: 3,
  h: 2,
})!;
assert.deepEqual(
  pasted.filter((tile) => tile.id !== "c"),
  movedGroup.filter((tile) => tile.id !== "d"),
);
assert.equal(
  insertBentoGroup([], [{ ...shape[0] }, { ...shape[1], x: 1 }]),
  null,
);
console.log(
  "Bento groups: common grid limits, non-overlapping moves and paste preserve group geometry.",
);
