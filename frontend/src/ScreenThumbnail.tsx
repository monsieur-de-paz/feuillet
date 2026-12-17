import type { CSSProperties } from "react";
import {
  bentoBottom,
  bentoFromWidgets,
  withoutEmptyBentoRows,
} from "./bento-layout";
import {
  screenStyle,
  tileStyle,
  cardMaterial,
  type ScreenAppearance,
  type ScreenTheme,
} from "./screen-appearance";
import { widgetTypes, type ScreenWidget } from "./ScreenWidgets";
import { ScreenBackdrop } from "./ScreenBackdrop";
import { thumbUrl } from "./types";

export type PreviewTile = Pick<
  ScreenWidget,
  "id" | "kind" | "title" | "wide" | "grid" | "appearance"
> & {
  sample?: string;
  file?: string;
  shape?: string;
  fit?: string;
  size?: number;
  completed?: number;
  remaining?: number;
};

export function previewTiles(widgets: ScreenWidget[]): PreviewTile[] {
  return widgets.map((widget) => {
    const { id, kind, title, wide, grid, appearance } = widget;
    const base = { id, kind, title, wide, grid, appearance };
    switch (widget.kind) {
      case "text":
        return { ...base, sample: widget.text.trim().slice(0, 90) };
      case "list":
        return { ...base, sample: widget.items[0]?.text.slice(0, 90) };
      case "agenda":
        return { ...base, sample: widget.events[0]?.label.slice(0, 90) };
      case "video":
        return {
          ...base,
          sample: (widget.online?.title || widget.fileName).slice(0, 90),
        };
      case "image":
        return {
          ...base,
          file: widget.file,
          shape: widget.shape,
          fit: widget.fit,
          size: widget.size,
        };
      case "sessions":
        return widget.classId
          ? base
          : {
              ...base,
              completed: widget.completed ?? 0,
              remaining: widget.remaining,
            };
      default:
        return base;
    }
  });
}

export function ScreenThumbnail({
  tiles,
  theme,
  columns,
  appearance,
}: {
  tiles: PreviewTile[];
  theme: ScreenTheme;
  columns: number;
  appearance?: ScreenAppearance;
}) {
  const geometry = withoutEmptyBentoRows(bentoFromWidgets(tiles, columns));
  return (
    <span
      className="screen-library-thumbnail"
      aria-hidden="true"
      data-font={appearance?.font}
      style={
        {
          ...screenStyle(theme, appearance),
          "--mini-rows": Math.max(1, bentoBottom(geometry)),
        } as CSSProperties
      }
    >
      <ScreenBackdrop theme={theme} appearance={appearance} small />
      {geometry.map((layout) => {
        const tile = tiles.find((item) => item.id === layout.id)!;
        const { icon: Icon, label } = widgetTypes[tile.kind];
        return (
          <span
            className="screen-mini-card"
            key={tile.id}
            data-kind={tile.kind}
            data-font={tile.appearance?.font}
            data-material={cardMaterial(appearance,tile.appearance)}
            style={{
              gridArea: `${layout.y + 1} / ${layout.x + 1} / span ${layout.h} / span ${layout.w}`,
              ...tileStyle(theme, appearance, tile.appearance),
            }}
          >
            <span className="screen-mini-title">
              <Icon size={9} />
              {tile.title || label}
            </span>
            {tile.kind === "clock" ? (
              <span className="screen-mini-clock">08:45</span>
            ) : tile.kind === "sessions" ? (
              <span className="screen-mini-clock">
                {tile.completed ?? "—"} <small>/</small> {tile.remaining ?? "—"}
              </span>
            ) : tile.kind === "image" && tile.file ? (
              <img
                alt=""
                draggable={false}
                loading="lazy"
                src={thumbUrl(tile.file, 96)}
                data-shape={tile.shape}
                data-fit={tile.fit}
                style={{ maxWidth: `${tile.size ?? 100}%` }}
              />
            ) : tile.sample ? (
              <span className="screen-mini-text">{tile.sample}</span>
            ) : (
              <span className="screen-mini-symbol">
                <Icon size={16} />
              </span>
            )}
          </span>
        );
      })}
      {!tiles.length && <span className="screen-mini-empty">Écran vierge</span>}
    </span>
  );
}
