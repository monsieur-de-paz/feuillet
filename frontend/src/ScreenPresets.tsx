import { ArrowUpRight, Layers3, Plus } from "lucide-react";
import { ScreenThumbnail } from "./ScreenThumbnail";
import {
  contentFromPreset,
  screenPresets,
  type ScreenContent,
} from "./screen-presets";

export function ScreenPresets({
  admin,
  busy,
  onPick,
}: {
  admin: boolean;
  busy?: boolean;
  onPick: (screen: ScreenContent) => void;
}) {
  return (
    <div className="screen-template-grid">
      {screenPresets
        .filter((preset) => admin || !preset.adminOnly)
        .map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="screen-preset"
            disabled={busy}
            onClick={() => onPick(contentFromPreset(preset))}
          >
            {preset.cards.length ? (
              <ScreenThumbnail
                columns={2}
                theme={preset.theme}
                appearance={preset.appearance}
                tiles={preset.cards.map(
                  ({ kind, grid, title, text, tint }, i) => ({
                    id: String(i),
                    kind,
                    grid,
                    title: title ?? "",
                    wide: grid.w === 12,
                    sample: text,
                    appearance: tint ? { background: tint } : undefined,
                  }),
                )}
              />
            ) : (
              <span className="screen-template-empty" aria-hidden="true">
                <Plus size={27} />
              </span>
            )}
            <span className="screen-template-name">
              <strong>{preset.name}</strong>
              {preset.appearance?.material === "glass" && (
                <span className="screen-template-material">
                  <Layers3 size={12} /> Liquid Glass
                </span>
              )}
              <ArrowUpRight size={16} aria-hidden="true" />
            </span>
            <small>{preset.note}</small>
          </button>
        ))}
    </div>
  );
}
