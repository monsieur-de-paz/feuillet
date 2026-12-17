import { insertBentoGroup, snapBento } from "./bento-layout";
import { makeWidget, widgetKinds, type ScreenWidget } from "./ScreenWidgets";
import { newScreenListItem } from "./ScreenList";
import {
  glassControls,
  opaqueControls,
  screenFonts,
} from "./screen-appearance";
import { safeVideoPlayback } from "./ExternalEmbed";

export const screenCardClipboardPrefix = "FEUILLET_BENTO_CARD_V1\n";
const groupPrefix = "FEUILLET_BENTO_CARDS_V2\n";
export const maxCardClipboardSize = 1000000;
export const isScreenCardClipboard = (text: string) =>
  text.startsWith(screenCardClipboardPrefix) || text.startsWith(groupPrefix);
const key = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/;
const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" &&
  (value.length <= max || [...value].length <= max);
const isCount = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= 999;
const isFile = (value: unknown) =>
  typeof value === "string" && (!value || key.test(value));
const isAlignment = (value: unknown) =>
  value === undefined || ["start", "center", "end"].includes(String(value));

function validMaterialSettings(
  value: unknown,
  controls: Readonly<Record<string, { max: number }>>,
) {
  return (
    value === undefined ||
    (!!value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.entries(value).every(
        ([key, amount]) =>
          Object.hasOwn(controls, key) &&
          Number.isInteger(amount) &&
          amount >= 0 &&
          amount <= controls[key].max,
      ))
  );
}

export function isCardTextTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('input,textarea,select,[contenteditable="true"]'))
  );
}

export function encodeScreenCard(widget: ScreenWidget, scope: string) {
  return screenCardClipboardPrefix + JSON.stringify({ scope, widget });
}

export function decodeScreenCard(
  text: string,
  scope: string,
): ScreenWidget | null {
  if (!text.startsWith(screenCardClipboardPrefix) || text.length > 200000)
    return null;
  try {
    const { scope: owner, widget } = JSON.parse(
      text.slice(screenCardClipboardPrefix.length),
    );
    return owner === scope ? readCard(widget) : null;
  } catch {
    return null;
  }
}

export function encodeScreenCards(widgets: ScreenWidget[], scope: string) {
  return widgets.length === 1
    ? encodeScreenCard(widgets[0], scope)
    : groupPrefix + JSON.stringify({ scope, widgets });
}

export function decodeScreenCards(
  text: string,
  scope: string,
): ScreenWidget[] | null {
  if (text.startsWith(screenCardClipboardPrefix)) {
    const card = decodeScreenCard(text, scope);
    return card ? [card] : null;
  }
  if (!text.startsWith(groupPrefix) || text.length > maxCardClipboardSize)
    return null;
  try {
    const { scope: owner, widgets } = JSON.parse(
      text.slice(groupPrefix.length),
    );
    if (
      owner !== scope ||
      !Array.isArray(widgets) ||
      widgets.length < 2 ||
      widgets.length > 16
    )
      return null;
    const cards = [];
    for (const widget of widgets) {
      const card = readCard(widget);
      if (!card?.grid) return null;
      cards.push({ ...card, grid: card.grid });
    }
    if (
      new Set(cards.map(({ id }) => id)).size !== cards.length ||
      !insertBentoGroup(
        [],
        cards.map(({ id, grid }) => ({ id, ...grid })),
      )
    )
      return null;
    return cards;
  } catch {
    return null;
  }
}

function readCard(widget: ScreenWidget): ScreenWidget | null {
  if (
    !widget ||
    !widgetKinds.includes(widget.kind) ||
    typeof widget.id !== "string" ||
    !key.test(widget.id) ||
    !isText(widget.title, 100) ||
    typeof widget.wide !== "boolean"
  )
    return null;
  const { appearance } = widget;
  if (
    appearance &&
    (typeof appearance !== "object" ||
      Array.isArray(appearance) ||
      (appearance.background !== undefined &&
        !/^#[a-f\d]{6}$/i.test(appearance.background)) ||
      (appearance.font !== undefined &&
        !screenFonts.some(({ id }) => id === appearance.font)) ||
      (appearance.textSize !== undefined &&
        !["small", "normal", "large"].includes(appearance.textSize)))
  )
    return null;
  if (
    appearance?.material !== undefined &&
    !["glass", "solid"].includes(appearance.material)
  )
    return null;
  if (
    !validMaterialSettings(appearance?.glass, glassControls) ||
    !validMaterialSettings(appearance?.opaque, opaqueControls)
  )
    return null;
  if (!validateContent(widget)) return null;
  return widget.grid ? { ...widget, grid: snapBento(widget.grid) } : widget;
}

function validateContent(widget: ScreenWidget): boolean {
  switch (widget.kind) {
    case "text":
      return isText(widget.text, 4000);
    case "clock":
      return (
        typeof widget.date === "boolean" && typeof widget.seconds === "boolean"
      );
    case "table":
      return (
        Array.isArray(widget.rows) &&
        widget.rows.length <= 10 &&
        widget.rows.every(
          (row) =>
            Array.isArray(row) &&
            row.length > 0 &&
            row.length <= 6 &&
            row.length === widget.rows[0].length &&
            row.every((cell) => isText(cell, 160)),
        )
      );
    case "list":
      return (
        ["bullet", "number", "letter", "check"].includes(widget.format) &&
        Array.isArray(widget.items) &&
        widget.items.length <= 30 &&
        new Set(widget.items.map((item) => item?.id)).size ===
          widget.items.length &&
        widget.items.every(
          (item) =>
            item &&
            typeof item.id === "string" &&
            key.test(item.id) &&
            isText(item.text, 240) &&
            typeof item.checked === "boolean",
        )
      );
    case "agenda":
      return (
        Array.isArray(widget.events) &&
        widget.events.length <= 12 &&
        widget.events.every(
          (event) =>
            event &&
            isText(event.label, 160) &&
            isText(event.date, 10) &&
            (!event.date ||
              (/^\d{4}-\d{2}-\d{2}$/.test(event.date) &&
                Number.isFinite(Date.parse(event.date + "T12:00:00Z")) &&
                new Date(event.date + "T12:00:00Z")
                  .toISOString()
                  .slice(0, 10) === event.date)) &&
            isText(event.time, 5) &&
            (!event.time || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.time)),
        )
      );
    case "sessions":
      return (
        isFile(widget.classId) &&
        isCount(widget.remaining) &&
        (widget.completed === undefined || isCount(widget.completed)) &&
        isAlignment(widget.alignX) &&
        isAlignment(widget.alignY)
      );
    case "image":
      return (
        isFile(widget.file) &&
        isText(widget.alt, 160) &&
        (widget.shape === undefined ||
          ["original", "circle", "app", "square"].includes(widget.shape)) &&
        (widget.fit === undefined ||
          ["contain", "cover"].includes(widget.fit)) &&
        (widget.size === undefined ||
          (isCount(widget.size) && widget.size >= 25 && widget.size <= 100))
      );
    case "embed":
      return (
        isText(widget.code, 32000) &&
        new TextEncoder().encode(widget.code).length <= 32000 &&
        typeof widget.auto === "boolean"
      );
    case "video":
      return (
        isFile(widget.file) &&
        isText(widget.fileName, 240) &&
        ["online", "file"].includes(widget.source) &&
        (widget.online === null ||
          (isText(widget.online.label, 80) &&
            typeof widget.online.portrait === "boolean" &&
            (widget.online.title === undefined ||
              isText(widget.online.title, 300)) &&
            ["player", "media"].includes(widget.online.kind) &&
            validVideo(widget.online)))
      );
  }
}

function validVideo({
  url,
  src,
  kind,
}: NonNullable<Extract<ScreenWidget, { kind: "video" }>["online"]>) {
  const playback = safeVideoPlayback(url, src, kind);
  return Boolean(playback.link && playback.src);
}

export function duplicateScreenCard(widget: ScreenWidget): ScreenWidget {
  const copy = { ...structuredClone(widget), id: crypto.randomUUID() };
  if (copy.kind === "list")
    copy.items = copy.items.map((item) => ({
      ...item,
      id: crypto.randomUUID(),
    }));
  return copy;
}

export function changeScreenCardKind(
  widget: ScreenWidget,
  kind: ScreenWidget["kind"],
): ScreenWidget {
  const base = {
    ...makeWidget(kind),
    id: widget.id,
    title: widget.title,
    wide: widget.wide,
    grid: widget.grid,
    appearance: widget.appearance,
  };
  const lines =
    widget.kind === "text"
      ? widget.text.split("\n")
      : widget.kind === "list"
        ? widget.items.map((item) => item.text)
        : widget.kind === "table"
          ? widget.rows.map((row) => row.join("\t"))
          : widget.kind === "agenda"
            ? widget.events.map((event) => event.label)
            : [];
  if (base.kind === "text") base.text = lines.join("\n").slice(0, 4000);
  if (base.kind === "list" && lines.some((line) => line.trim()))
    base.items = lines
      .filter((line) => line.trim())
      .slice(0, 30)
      .map((line) => ({ ...newScreenListItem(), text: line.slice(0, 240) }));
  if (base.kind === "table" && lines.some((line) => line.trim())) {
    const rows = lines.slice(0, 10).map((line) =>
      line
        .split("\t")
        .slice(0, 6)
        .map((cell) => cell.slice(0, 160)),
    );
    const columns = Math.max(...rows.map((row) => row.length));
    base.rows = rows.map((row) => [
      ...row,
      ...Array<string>(columns - row.length).fill(""),
    ]);
  }
  if (base.kind === "agenda" && lines.some((line) => line.trim()))
    base.events = lines
      .filter((line) => line.trim())
      .slice(0, 12)
      .map((line) => ({ date: "", time: "", label: line.slice(0, 160) }));
  return base;
}
