import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  LayoutDashboard,
  Palette,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  bentoColumns,
  bentoMaxHeight,
  bentoMinHeight,
  bentoMinWidth,
  type BentoTile,
} from "./bento-layout";
import {
  paletteFor,
  screenFonts,
  screenPalettes,
  tileSwatches,
  type ScreenAppearance,
  type ScreenTheme,
  type TileAppearance,
} from "./screen-appearance";
import {
  WidgetFields,
  widgetTypes,
  type ClassCount,
  type ScreenWidget,
} from "./ScreenWidgets";

export type WidgetKind = ScreenWidget["kind"];

function FontControl({
  value,
  inherit,
  onChange,
}: {
  value?: ScreenAppearance["font"];
  inherit?: boolean;
  onChange: (font: ScreenAppearance["font"]) => void;
}) {
  return (
    <label>
      Police d’écriture
      <select
        value={value || (inherit ? "" : "sans")}
        data-font={value}
        onChange={(event) => {
          onChange(
            (event.target.value || undefined) as ScreenAppearance["font"],
          );
        }}
      >
        {inherit && <option value="">Police de l’écran</option>}
        {screenFonts.map(({ id, label }) => (
          <option data-font={id} value={id} key={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ColorControl({
  label,
  value,
  fallback,
  onChange,
}: {
  label: string;
  value?: string;
  fallback: string;
  onChange: (hex?: string) => void;
}) {
  const id = useId();
  return (
    <div className="screen-color-control">
      <label htmlFor={id}>{label}</label>
      <div>
        <input
          id={id}
          type="color"
          value={value || fallback}
          onChange={(event) => onChange(event.target.value)}
        />
        <span>{(value || fallback).toUpperCase()}</span>
        {value && (
          <button
            type="button"
            aria-label={`Rétablir ${label.toLocaleLowerCase()}`}
            onClick={() => onChange()}
          >
            Par défaut
          </button>
        )}
      </div>
    </div>
  );
}

export function ScreenAppearanceFields({
  theme,
  appearance,
  onTheme,
  onStyle,
  onCompact,
  canCompact,
}: {
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  onTheme: (theme: ScreenTheme) => void;
  onStyle: (appearance: ScreenAppearance) => void;
  onCompact: () => void;
  canCompact: boolean;
}) {
  const palette = screenPalettes[theme] ?? screenPalettes.nuit;
  return (
    <div className="screen-widget-fields">
      <fieldset className="screen-palette-list">
        <legend>Ambiance</legend>
        {Object.entries(screenPalettes).map(([id, color]) => (
          <button
            key={id}
            type="button"
            aria-pressed={
              theme === id && !appearance?.background && !appearance?.accent
            }
            onClick={() => onTheme(id as ScreenTheme)}
          >
            <span
              className="screen-palette-preview"
              style={{ backgroundColor: color.background, color: color.accent }}
            >
              <i style={{ backgroundColor: color.card }} />
              <i />
              <i style={{ backgroundColor: color.card }} />
            </span>
            {color.label}
          </button>
        ))}
      </fieldset>
      <div className="screen-control-pair">
        <ColorControl
          label="Fond de l’écran"
          value={appearance?.background}
          fallback={palette.background}
          onChange={(background) => onStyle({ ...appearance, background })}
        />
        <ColorControl
          label="Couleur d’accent"
          value={appearance?.accent}
          fallback={palette.accent}
          onChange={(accent) => onStyle({ ...appearance, accent })}
        />
      </div>
      <FontControl
        value={appearance?.font}
        onChange={(font) => onStyle({ ...appearance, font })}
      />
      <button
        className="screen-compact-action"
        type="button"
        disabled={!canCompact}
        onClick={onCompact}
      >
        <LayoutDashboard size={16} /> Resserrer les cartes
      </button>
    </div>
  );
}

export function ScreenCardFields({
  widget,
  tile,
  theme,
  appearance,
  classes,
  canMoveUp,
  canMoveDown,
  onChange,
  onSize,
  onReorder,
  onRemove,
  onDone,
}: {
  widget: ScreenWidget;
  tile: BentoTile;
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  classes: ClassCount[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onChange: (widget: ScreenWidget) => void;
  onSize: (w: number, h: number) => void;
  onReorder: (delta: number) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const [section, setSection] = useState<"content" | "style">("content");
  const label = widgetTypes[widget.kind].label;
  const setStyle = (patch: TileAppearance) =>
    onChange({ ...widget, appearance: { ...widget.appearance, ...patch } });
  return (
    <>
      <div className="screen-segmented" aria-label="Réglages de la carte">
        <button
          type="button"
          aria-pressed={section === "content"}
          onClick={() => setSection("content")}
        >
          Contenu
        </button>
        <button
          type="button"
          aria-pressed={section === "style"}
          onClick={() => setSection("style")}
        >
          <Palette size={15} /> Style et taille
        </button>
      </div>
      <div className="screen-widget-fields screen-panel-section" key={section}>
        {section === "content" ? (
          <>
            <label>
              Titre de la carte
              <input
                maxLength={100}
                value={widget.title}
                placeholder={label}
                onChange={(event) =>
                  onChange({ ...widget, title: event.target.value })
                }
              />
            </label>
            <WidgetFields widget={widget} change={onChange} classes={classes} />
          </>
        ) : (
          <>
            <div className="screen-control-pair">
              <label>
                Largeur
                <select
                  value={tile.w}
                  onChange={(event) =>
                    onSize(Number(event.target.value), tile.h)
                  }
                >
                  {Array.from(
                    { length: bentoColumns - bentoMinWidth + 1 },
                    (_, index) => {
                      const width = index + bentoMinWidth;
                      return (
                        <option key={width} value={width}>
                          {width} colonnes
                        </option>
                      );
                    },
                  )}
                </select>
              </label>
              <label>
                Hauteur
                <select
                  value={tile.h}
                  onChange={(event) =>
                    onSize(tile.w, Number(event.target.value))
                  }
                >
                  {Array.from(
                    { length: bentoMaxHeight - bentoMinHeight + 1 },
                    (_, index) => {
                      const height = index + bentoMinHeight;
                      return (
                        <option key={height} value={height}>
                          {height} rangées
                        </option>
                      );
                    },
                  )}
                </select>
              </label>
            </div>
            <fieldset className="screen-tile-swatches">
              <legend>Couleur de la carte</legend>
              {tileSwatches.map((background, index) => (
                <button
                  key={background}
                  type="button"
                  style={{ backgroundColor: background }}
                  aria-label={`Couleur ${index + 1} · ${background}`}
                  aria-pressed={widget.appearance?.background === background}
                  onClick={() => setStyle({ background })}
                >
                  {widget.appearance?.background === background && (
                    <Check size={16} aria-hidden="true" />
                  )}
                </button>
              ))}
            </fieldset>
            <ColorControl
              label="Fond personnalisé"
              value={widget.appearance?.background}
              fallback={paletteFor(theme, appearance).card}
              onChange={(background) => setStyle({ background })}
            />
            <FontControl
              inherit
              value={widget.appearance?.font}
              onChange={(font) => setStyle({ font })}
            />
            <label>
              Taille du texte
              <select
                value={widget.appearance?.textSize || "normal"}
                onChange={(event) =>
                  setStyle({
                    textSize: event.target.value as TileAppearance["textSize"],
                  })
                }
              >
                <option value="small">Compacte</option>
                <option value="normal">Normale</option>
                <option value="large">Grande</option>
              </select>
            </label>
            <div className="screen-fields-inline screen-order-actions">
              <button
                type="button"
                disabled={!canMoveUp}
                onClick={() => onReorder(-1)}
              >
                <ArrowUp size={16} /> Avancer
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={() => onReorder(1)}
              >
                <ArrowDown size={16} /> Reculer
              </button>
            </div>
          </>
        )}
      </div>
      <footer className="screen-inspector-actions">
        <button
          type="button"
          className="screen-danger"
          onClick={onRemove}
          aria-label="Retirer la carte"
        >
          <Trash2 size={17} />
        </button>
        <button type="button" className="screen-primary" onClick={onDone}>
          <Check size={17} /> Terminer
        </button>
      </footer>
    </>
  );
}

function screenPickerLabel(kind: WidgetKind, admin: boolean) {
  return kind === "sessions" && !admin
    ? "Compteur manuel"
    : widgetTypes[kind].detail;
}

export function WidgetPalette({
  kinds,
  admin,
  disabled,
  onPick,
  compact = false,
}: {
  kinds: WidgetKind[];
  admin: boolean;
  disabled?: boolean;
  onPick: (kind: WidgetKind) => void;
  compact?: boolean;
}) {
  return (
    <div className="screen-picker-grid" data-compact={compact}>
      {kinds.map((kind) => {
        const { label, icon: Icon, tone } = widgetTypes[kind];
        return (
          <button
            className="screen-picker-item"
            type="button"
            disabled={disabled}
            key={kind}
            aria-label={`Ajouter · ${label}`}
            onClick={() => onPick(kind)}
          >
            <span className="screen-picker-icon" data-tone={tone}>
              <Icon size={22} aria-hidden="true" />
            </span>
            <span className="screen-picker-text">
              <strong>{label}</strong>
              <small>{screenPickerLabel(kind, admin)}</small>
            </span>
            <ArrowRight
              className="screen-picker-arrow"
              size={16}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </div>
  );
}

export function ScreenDialog({
  title,
  children,
  onClose,
  anchor,
  sheet = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  anchor?: { x: number; y: number };
  sheet?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement;
    node.showModal();
    if (anchor) {
      const width = node.offsetWidth,
        height = node.offsetHeight;
      node.style.left = `${Math.max(12, Math.min(innerWidth - width - 12, anchor.x - width / 2))}px`;
      const y =
        anchor.y + height < innerHeight - 12
          ? anchor.y
          : anchor.y - height - 46;
      node.style.top = `${Math.max(12, Math.min(innerHeight - height - 12, y))}px`;
    }
    if (!sheet && matchMedia("(pointer:fine)").matches)
      node
        .querySelector<HTMLInputElement>("input[type=search]")
        ?.focus({ preventScroll: true });
    const root = document.documentElement;
    root.classList.add("screen-dialog-open");
    return () => {
      root.classList.remove("screen-dialog-open");
      node.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, [anchor, sheet]);

  return (
    <dialog
      ref={dialog}
      className="screen-dialog"
      data-sheet={sheet}
      data-anchor={Boolean(anchor)}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="screen-dialog-interior">
        <div className="screen-dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="screen-close"
            aria-label="Fermer"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function ScreenWidgetChooser({
  kinds,
  admin,
  onPick,
}: {
  kinds: WidgetKind[];
  admin: boolean;
  onPick: (kind: WidgetKind) => void;
}) {
  const [search, setSearch] = useState("");
  const normalize = (value: string) =>
    value
      .toLocaleLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "");
  const filtered = kinds.filter((kind) =>
    normalize(
      widgetTypes[kind].label + " " + screenPickerLabel(kind, admin),
    ).includes(normalize(search.trim())),
  );
  return (
    <div className="screen-widget-chooser">
      <label className="screen-chooser-search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          autoFocus
          aria-label="Rechercher une carte"
          placeholder="Rechercher une carte…"
          value={search}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              filtered.length &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              onPick(filtered[0]);
            }
          }}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      {filtered.length ? (
        <WidgetPalette kinds={filtered} admin={admin} onPick={onPick} />
      ) : (
        <p className="screen-placeholder" role="status">
          Aucune carte trouvée.
        </p>
      )}
    </div>
  );
}

export function ScreenAddButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="screen-add-action" type="button" onClick={onClick}>
      <Plus size={18} /> Ajouter une carte
    </button>
  );
}
