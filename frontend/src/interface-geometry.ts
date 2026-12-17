export function fitPopover({
  x,
  y,
  width,
  height,
  viewportWidth,
  viewportHeight,
  anchorTop,
  stayBesideAnchor = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  anchorTop?: number;
  stayBesideAnchor?: boolean;
}) {
  const gap = 8;
  let maxHeight = Math.max(40, viewportHeight - gap * 2);
  let top = y + 4;
  const below = viewportHeight - top - gap;
  const above = (anchorTop ?? 0) - gap * 2;
  if (stayBesideAnchor && anchorTop !== undefined && height > below && Math.max(above, below) >= 136) {
    maxHeight = Math.max(above, below);
    if (above > below) top = anchorTop - Math.min(height, maxHeight) - gap;
  }
  const h = Math.min(height, maxHeight);
  if (
    !stayBesideAnchor &&
    top + h > viewportHeight - gap &&
    anchorTop !== undefined &&
    anchorTop - h - gap >= gap
  )
    top = anchorTop - h - gap;
  return {
    left: Math.max(
      gap,
      Math.min(
        x,
        viewportWidth - Math.min(width, viewportWidth - 2 * gap) - gap,
      ),
    ),
    top: Math.max(gap, Math.min(top, viewportHeight - h - gap)),
    maxHeight,
  };
}
export function searchLabel(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr");
}

/** Keep list markers/checkboxes inside the row, and the block rail outside it. */
export function blockRailLeft(
  blockLeft: number,
  blockRight: number,
  baseLeft: number,
  listLeft: number | undefined,
  compact: boolean,
) {
  return compact
    ? Math.max(0, blockRight - baseLeft - 44)
    : Math.min(blockLeft, listLeft ?? blockLeft) - baseLeft - 52 - 8;
}
