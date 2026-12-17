export const bentoColumns = 12;
export const bentoRows = 256;
export const bentoMinWidth = 3;
export const bentoMinHeight = 2;
export const bentoMaxHeight = 8;

export type BentoRect = { x: number; y: number; w: number; h: number };
export type BentoTile = BentoRect & { id: string };

export function snapBento(rect: BentoRect): BentoRect {
  const within = (value: number, min: number, max: number) =>
    Math.min(
      max,
      Math.max(min, Number.isFinite(value) ? Math.round(value) : min),
    );
  const w = within(rect.w, bentoMinWidth, bentoColumns);
  const h = within(rect.h, bentoMinHeight, bentoMaxHeight);
  return {
    x: within(rect.x, 0, bentoColumns - w),
    y: within(rect.y, 0, bentoRows - h),
    w,
    h,
  };
}

export function sameBento(a: BentoRect, b: BentoRect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

export function sortBento<T extends BentoRect>(layout: T[]): T[] {
  return [...layout].sort((a, b) => a.y - b.y || a.x - b.x);
}

function overlaps(a: BentoRect, b: BentoRect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

function available(layout: BentoRect[], candidate: BentoRect): boolean {
  return !layout.some((tile) => overlaps(tile, candidate));
}

function pack(
  layout: BentoRect[],
  size: BentoRect,
  fixedX: boolean,
): BentoRect {
  const target = snapBento(size);
  const rows = bentoRows - target.h;
  for (let y = target.y; y <= rows; y++) {
    const first = fixedX ? target.x : 0;
    const last = fixedX ? first : bentoColumns - target.w;
    for (let x = first; x <= last; x++) {
      const proposed = { ...target, x, y };
      if (available(layout, proposed)) return proposed;
    }
  }
  // Fixed columns may run out of space near the bottom. Search the whole board.
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= bentoColumns - target.w; x++) {
      const proposed = { ...target, x, y };
      if (available(layout, proposed)) return proposed;
    }
  }
  throw new RangeError("No space left in the Bento grid.");
}

export function bentoFromWidgets(
  widgets: { id: string; grid?: BentoRect; wide: boolean; kind: string }[],
  columns: number,
): BentoTile[] {
  const explicit = widgets.filter((widget) => widget.grid);
  const layout: BentoTile[] = [];
  for (const widget of explicit) {
    layout.push({ id: widget.id, ...pack(layout, widget.grid!, true) });
  }
  let readingRow = 0;
  for (const widget of widgets.filter((item) => !item.grid)) {
    const rect = pack(
      layout,
      {
        x: 0,
        y: readingRow,
        w: widget.wide || columns === 1 ? 12 : 6,
        h: ["image", "table", "video", "embed", "clock"].includes(widget.kind)
          ? 4
          : 3,
      },
      false,
    );
    layout.push({ id: widget.id, ...rect });
    readingRow = rect.y;
  }
  return sortBento(layout);
}

export function moveBento(
  layout: BentoTile[],
  id: string,
  requested: BentoRect,
): BentoTile[] {
  const active = { id, ...snapBento(requested) };
  const still = layout.filter(
    (tile) => tile.id !== id && !overlaps(tile, active),
  );
  const displaced = sortBento(
    layout.filter((tile) => tile.id !== id && overlaps(tile, active)),
  );
  for (const tile of displaced) {
    const y = Math.max(tile.y, active.y + active.h);
    const space =
      y <= bentoRows - tile.h
        ? pack([...still, active], { ...tile, y }, true)
        : pack([...still, active], { ...tile, y: 0 }, false);
    still.push({ id: tile.id, ...space });
  }
  return sortBento([...still, active]);
}

function groupFrame(tiles: BentoRect[]): BentoRect {
  const x = Math.min(...tiles.map((tile) => tile.x));
  const y = Math.min(...tiles.map((tile) => tile.y));
  return {
    x,
    y,
    w: Math.max(...tiles.map((tile) => tile.x + tile.w)) - x,
    h: bentoBottom(tiles) - y,
  };
}

export function snapBentoGroup(
  tiles: BentoTile[],
  dx: number,
  dy: number,
  bottomLimit = bentoRows,
) {
  const bounds = groupFrame(tiles);
  return {
    dx: Math.min(
      bentoColumns - bounds.x - bounds.w,
      Math.max(-bounds.x, Math.round(dx)),
    ),
    dy: Math.min(
      bottomLimit - bounds.y - bounds.h,
      Math.max(-bounds.y, Math.round(dy)),
    ),
  };
}

export function moveBentoGroup(
  layout: BentoTile[],
  selected: BentoTile[],
  dx: number,
  dy: number,
) {
  if (!selected.length) return layout;
  const delta = snapBentoGroup(selected, dx, dy);
  if (!delta.dx && !delta.dy) return layout;
  const ids = new Set(selected.map((tile) => tile.id));
  const moved = selected.map((tile) => ({
    ...tile,
    x: tile.x + delta.dx,
    y: tile.y + delta.dy,
  }));
  const idle = layout.filter((tile) => !ids.has(tile.id));
  const still = [...moved, ...idle.filter((tile) => available(moved, tile))];
  for (const tile of idle.filter((tile) => !available(moved, tile))) {
    const nextRow = bentoBottom(
      moved.filter((target) => overlaps(target, tile)),
    );
    still.push({ id: tile.id, ...pack(still, { ...tile, y: nextRow }, true) });
  }
  return sortBento(still);
}

export function insertBentoGroup(
  layout: BentoTile[],
  incoming: BentoTile[],
  slot?: BentoRect,
) {
  if (
    !incoming.length ||
    incoming.some(
      (tile, i) =>
        !sameBento(tile, snapBento(tile)) ||
        !available(incoming.slice(0, i), tile),
    )
  )
    return null;
  const bounds = groupFrame(incoming);
  const local = incoming.map((tile) => ({
    ...tile,
    x: tile.x - bounds.x,
    y: tile.y - bounds.y,
  }));
  const place = (x: number, y: number) => {
    if (x + bounds.w > bentoColumns || y + bounds.h > bentoRows) return null;
    const moved = local.map((tile) => ({
      ...tile,
      x: x + tile.x,
      y: y + tile.y,
    }));
    return moved.every((tile) => available(layout, tile))
      ? sortBento([...layout, ...moved])
      : null;
  };
  if (slot) {
    const atCursor = place(Math.min(slot.x, bentoColumns - bounds.w), slot.y);
    if (atCursor) return atCursor;
  }
  const after = place(bounds.x, bentoBottom(layout));
  if (after) return after;
  for (let y = 0; y <= bentoRows - bounds.h; y++) {
    for (let x = 0; x <= bentoColumns - bounds.w; x++) {
      const result = place(x, y);
      if (result) return result;
    }
  }
  return null;
}

export function compactBento(layout: BentoTile[]): BentoTile[] {
  const result: BentoTile[] = [];
  let row = 0;
  for (const tile of layout) {
    const position = pack(result, { ...tile, y: row }, false);
    result.push({ id: tile.id, ...position });
    row = position.y;
  }
  return result;
}

export function reorderBento(
  layout: BentoTile[],
  id: string,
  index: number,
): BentoTile[] {
  const from = layout.findIndex((tile) => tile.id === id);
  if (from < 0 || from === index || index < 0 || index >= layout.length)
    return layout;
  const tiles = [...layout];
  const [tile] = tiles.splice(from, 1);
  tiles.splice(index, 0, tile);
  return compactBento(tiles);
}

export function reorderBentoGroup(
  layout: BentoTile[],
  selected: BentoTile[],
  anchor: string,
  index: number,
) {
  const target = layout[index];
  if (!target || selected.some((tile) => tile.id === target.id)) return layout;
  const rest = layout.filter(
    (tile) => !selected.some((item) => item.id === tile.id),
  );
  const insertion =
    rest.indexOf(target) +
    Number(index > layout.findIndex((tile) => tile.id === anchor));
  return compactBento([
    ...rest.slice(0, insertion),
    ...selected,
    ...rest.slice(insertion),
  ]);
}

export function bentoBottom(layout: BentoRect[]): number {
  return layout.reduce((end, tile) => Math.max(end, tile.y + tile.h), 0);
}

export function freeBentoSlot(
  layout: BentoRect[],
  column: number,
  row: number,
  rowLimit = bentoRows,
): BentoRect | null {
  for (let y = row; y > row - bentoMinHeight; y--) {
    for (let x = column; x > column - bentoMinWidth; x--) {
      const rect = { x, y, w: bentoMinWidth, h: bentoMinHeight };
      if (
        y + bentoMinHeight <= rowLimit &&
        sameBento(rect, snapBento(rect)) &&
        available(layout, rect)
      )
        return rect;
    }
  }
  return null;
}

export function insertBento(
  layout: BentoTile[],
  id: string,
  w: number,
  h: number,
  slot?: BentoRect,
): BentoTile[] {
  if (slot && available(layout, slot)) {
    const choices: BentoRect[] = [];
    for (let width = w; width >= bentoMinWidth; width--) {
      for (let height = h; height >= bentoMinHeight; height--) {
        const rect = { ...slot, w: width, h: height };
        if (sameBento(rect, snapBento(rect)) && available(layout, rect))
          choices.push(rect);
      }
    }
    const best = choices.sort((a, b) => b.w * b.h - a.w * a.h)[0] || slot;
    return sortBento([...layout, { id, ...best }]);
  }
  const lastRow = layout.at(-1)?.y ?? 0;
  return sortBento([
    ...layout,
    { id, ...pack(layout, { x: 0, y: lastRow, w, h }, false) },
  ]);
}

export type BentoSizeHint = Pick<BentoTile, "id" | "w" | "h"> & {
  minWidth: number;
};

export function automaticBento(hints: BentoSizeHint[]): BentoTile[] {
  type Row = { next: number; height: number; widths: number[]; score: number };
  const rows: Row[] = [];
  const count = hints.length;
  rows[count] = { next: count, height: 0, widths: [], score: 0 };

  // Compare possible rows in reading order. Width helps content; equal row
  // heights and full rows keep the result aligned with the rest of the board.
  for (let start = count - 1; start >= 0; start--) {
    let minimum = 0;
    for (let end = start; end < count; end++) {
      minimum += hints[end].minWidth;
      if (minimum > bentoColumns) break;
      const group = hints.slice(start, end + 1);
      const widths = group.map((item) => item.minWidth);
      for (let remaining = bentoColumns - minimum; remaining > 0; remaining--) {
        const widestNeed = group.reduce(
          (best, item, index) =>
            item.w / (widths[index] + 1) > group[best].w / (widths[best] + 1)
              ? index
              : best,
          0,
        );
        widths[widestNeed]++;
      }
      const height = Math.max(...group.map((item) => item.h));
      const sizeCost = group.reduce((cost, item, index) => {
        const difference = item.w - widths[index];
        const widthCost =
          difference > 0 ? difference ** 2 * 1.05 : -difference * 0.12;
        return cost + widthCost + (height - item.h) * widths[index] * 0.045;
      }, 0);
      const score = height * 1.25 + 2.4 + sizeCost + rows[end + 1].score;
      if (!rows[start] || score < rows[start].score)
        rows[start] = { next: end + 1, height, widths, score };
    }
  }

  const result: BentoTile[] = [];
  for (
    let start = 0, y = 0;
    start < count;
    y += rows[start].height, start = rows[start].next
  ) {
    const row = rows[start];
    let x = 0;
    row.widths.forEach((w, index) => {
      result.push({ id: hints[start + index].id, x, y, w, h: row.height });
      x += w;
    });
  }
  return result;
}

/** Omit wholly empty rows in a scaled view without touching the saved coordinates. */
export function withoutEmptyBentoRows(layout: BentoTile[]): BentoTile[] {
  const rows = Array.from({ length: bentoBottom(layout) }, (_, row) =>
    layout.some((tile) => row >= tile.y && row < tile.y + tile.h),
  );
  let used = 0;
  const offsets = rows.map((full) => {
    const offset = used;
    if (full) used++;
    return offset;
  });
  return layout.map((tile) => ({ ...tile, y: offsets[tile.y] ?? 0 }));
}

export function fitBento(
  layout: BentoTile[],
  hints: BentoSizeHint[],
  width: number,
  height: number,
): BentoTile[] {
  const original = withoutEmptyBentoRows(layout);
  if (!width || !height || !layout.length || hints.length !== layout.length)
    return original;
  const balanced = automaticBento(hints);
  const desired = new Map(hints.map((hint) => [hint.id, hint]));
  const score = (tiles: BentoTile[]) => {
    const unit = height / Math.max(1, bentoBottom(tiles));
    return Math.min(
      ...tiles.map((tile) => {
        const hint = desired.get(tile.id);
        const readableHeight = Math.max(100, (hint?.h ?? 3) * 38);
        const readableWidth = Math.max(128, (hint?.minWidth ?? 4) * 36);
        return Math.min(
          (tile.h * unit) / readableHeight,
          (tile.w * width) / bentoColumns / readableWidth,
        );
      }),
    );
  };
  const existing = score(original);
  return existing < 1 && score(balanced) > existing * 1.12
    ? balanced
    : original;
}
