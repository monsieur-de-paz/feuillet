import type { CellValue } from "./database-types";
export type WheelEntry = { id: string; label: string };
export type WheelDraw = WheelEntry & {
  drawId: string;
  at: string;
  decision?: string;
};
export type WheelData = {
  warning?: string | null;
  state: {
    revision: number;
    excluded: string[];
    history: WheelDraw[];
    pending: WheelDraw | null;
  };
  entries: WheelEntry[];
  total: number;
  groups: { key: string; label: string; value: CellValue }[];
};
export function localWheelState(manual: WheelEntry[], state: WheelData["state"] = {
  revision: 0, excluded: [], history: [], pending: null,
}): WheelData {
  return { entries: manual.filter(entry => !state.excluded.includes(entry.id)), total: manual.length, state, groups: [] };
}

export function localWheelAction(manual: WheelEntry[], current: WheelData, action: string,
    extra: Record<string, unknown>): WheelData {
  const state = { ...current.state, revision: current.state.revision + 1 };
  if (action === "wheel_reset") return localWheelState(manual);
  if (action === "wheel_spin" && current.entries.length && !state.pending) {
    const chosen = current.entries[Math.floor(Math.random() * current.entries.length)];
    state.pending = { ...chosen, drawId: String(state.revision), at: new Date().toISOString() };
  } else if (action === "wheel_decide" && state.pending && state.pending.drawId === extra.drawId) {
    if (extra.decision === "remove") state.excluded = [...state.excluded, state.pending.id];
    state.history = [{ ...state.pending, decision: String(extra.decision) }, ...state.history].slice(0, 100);
    state.pending = null;
  }
  return localWheelState(manual, state);
}

export function wheelTarget(rotation: number, index: number, count: number) {
  const target = (360 - ((index + 0.5) * 360) / count) % 360;
  return rotation + ((360 - (rotation % 360)) % 360) + 360 * 5 + target;
}
export function columnText(
  rows: { values: Record<string, CellValue> }[],
  property: string,
) {
  return rows
    .map((r) => r.values[property])
    .filter(
      (v) =>
        v !== null &&
        v !== undefined &&
        v !== "" &&
        (!Array.isArray(v) || v.length),
    )
    .map((v) =>
      (Array.isArray(v)
        ? v.join(", ")
        : typeof v === "boolean"
          ? v
            ? "Oui"
            : "Non"
          : String(v)
      ).replace(/[\r\n]+/g, " "),
    )
    .join("\n");
}
export function wheelLabel(label: string, count: number): string[] {
  const limit = count > 30 ? 16 : 22,
    max = count > 16 ? 1 : 2,
    lines = [""];
  for (const word of label.trim().split(/\s+/)) {
    for (const part of word.match(new RegExp(".{1," + limit + "}", "gu")) || [
      "",
    ]) {
      if (lines.at(-1) && lines.at(-1)!.length + part.length + 1 > limit)
        lines.push("");
      lines[lines.length - 1] += (lines.at(-1) ? " " : "") + part;
    }
  }
  const shown = lines.slice(0, max);
  if (lines.length > max)
    shown[max - 1] = shown[max - 1].slice(0, limit - 1) + "…";
  return shown;
}
