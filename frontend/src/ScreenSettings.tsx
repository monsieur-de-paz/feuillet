import { useId, useLayoutEffect, useRef } from "react";
import {
  Check,
  Grid2X2,
  Image,
  Layers3,
  Palette,
  Scan,
  SlidersHorizontal,
  WandSparkles,
  X,
} from "lucide-react";
import {
  ColorControl,
  FontControl,
  ScreenGlassFields,
  ScreenOpaqueFields,
} from "./ScreenAppearanceControls";
import { ScreenBackdrop, ScreenBackdropFields } from "./ScreenBackdrop";
import { ScreenDialog } from "./ScreenInspector";
import {
  cardMaterial,
  paletteFor,
  screenPalettes,
  tileStyle,
  type ScreenAppearance,
  type ScreenBackdrop as Backdrop,
  type ScreenTheme,
} from "./screen-appearance";

const sections = [
  { id: "ambiance", label: "Ambiance", icon: Palette },
  { id: "fond", label: "Fond", icon: Image },
  { id: "cartes", label: "Cartes", icon: Layers3 },
  { id: "grille", label: "Grille", icon: Grid2X2 },
] as const;
export type ScreenSettingsSection = (typeof sections)[number]["id"];

export function ScreenSettings({
  id,
  section,
  sheet,
  theme,
  appearance,
  admin,
  canCompact,
  canArrange,
  fitProjection,
  onSection,
  onClose,
  onTheme,
  onStyle,
  onBackdrop,
  onCompact,
  onArrange,
  onFit,
}: {
  id: string;
  section: ScreenSettingsSection;
  sheet: boolean;
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  admin: boolean;
  canCompact: boolean;
  canArrange: boolean;
  fitProjection: boolean;
  onSection: (section: ScreenSettingsSection) => void;
  onClose: () => void;
  onTheme: (theme: ScreenTheme) => void;
  onStyle: (patch: Partial<ScreenAppearance>) => void;
  onBackdrop: (patch: Partial<Backdrop>) => void;
  onCompact: () => void;
  onArrange: () => void;
  onFit: () => void;
}) {
  const prefix = useId();
  const root = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const palette = paletteFor(theme);
  const material = cardMaterial(appearance);
  const sampleStyle = tileStyle(theme, appearance);

  useLayoutEffect(() => {
    root.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus({ preventScroll: true });
  }, [sheet]);
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [section]);

  const body = (
    <div
      id={sheet ? id : undefined}
      className="screen-settings-content"
      ref={root}
      data-font="sans"
    >
      <div
        className="screen-settings-tabs"
        role="tablist"
        aria-label="Rubriques des réglages"
      >
        {sections.map(({ id, label, icon: Icon }, index) => (
          <button
            type="button"
            key={id}
            role="tab"
            id={`${prefix}-tab-${id}`}
            aria-selected={section === id}
            aria-controls={`${prefix}-pane-${id}`}
            tabIndex={section === id ? 0 : -1}
            onClick={() => onSection(id)}
            onKeyDown={(event) => {
              const next = {
                ArrowLeft: (index + sections.length - 1) % sections.length,
                ArrowRight: (index + 1) % sections.length,
                Home: 0,
                End: sections.length - 1,
              }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              const target = sections[next].id;
              onSection(target);
              document.getElementById(`${prefix}-tab-${target}`)?.focus();
            }}
          >
            <Icon size={17} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <div className="screen-settings-scroll" ref={scroll}>
        {sections.map(({ id }) => (
          <div
            className="screen-settings-pane screen-widget-fields"
            role="tabpanel"
            key={id}
            id={`${prefix}-pane-${id}`}
            aria-labelledby={`${prefix}-tab-${id}`}
            hidden={section !== id}
          >
            {section === id && id === "ambiance" && (
              <>
                <fieldset className="screen-palette-list">
                  <legend>Palettes</legend>
                  {Object.entries(screenPalettes).map(([key, color]) => {
                    const active =
                      theme === key &&
                      !appearance?.background &&
                      !appearance?.accent;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onTheme(key as ScreenTheme)}
                      >
                        <span
                          className="screen-palette-preview"
                          aria-hidden="true"
                          style={{
                            backgroundColor: color.background,
                            color: color.accent,
                          }}
                        >
                          <i style={{ backgroundColor: color.card }} />
                          <i />
                          <i style={{ backgroundColor: color.card }} />
                        </span>
                        <span>{color.label}</span>
                        {active && (
                          <Check
                            className="screen-palette-check"
                            size={12}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </fieldset>
                <div className="screen-settings-group">
                  <h3>Couleurs personnalisées</h3>
                  <div className="screen-control-pair">
                    <ColorControl
                      label="Couleur de base"
                      value={appearance?.background}
                      fallback={palette.background}
                      onChange={(background) => onStyle({ background })}
                    />
                    <ColorControl
                      label="Couleur d’accent"
                      value={appearance?.accent}
                      fallback={palette.accent}
                      onChange={(accent) => onStyle({ accent })}
                    />
                  </div>
                </div>
                <div className="screen-settings-group">
                  <FontControl
                    value={appearance?.font}
                    onChange={(font) => onStyle({ font })}
                  />
                </div>
              </>
            )}
            {section === id && id === "fond" && (
              <>
                <div className="screen-backdrop-sample" aria-hidden="true">
                  <ScreenBackdrop theme={theme} appearance={appearance} small />
                  <span data-material={material} style={sampleStyle} />
                  <span data-material={material} style={sampleStyle} />
                </div>
                <ScreenBackdropFields
                  theme={theme}
                  appearance={appearance}
                  admin={admin}
                  onChange={onBackdrop}
                />
              </>
            )}
            {section === id && id === "cartes" && (
              <>
                <fieldset className="screen-settings-material">
                  <legend>Matière par défaut</legend>
                  <div className="screen-settings-material-options">
                    {(["solid", "glass"] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={material === value}
                        onClick={() => onStyle({ material: value })}
                      >
                        <span
                          className="screen-material-swatch"
                          aria-hidden="true"
                          data-material={value}
                          style={tileStyle(theme, {
                            ...appearance,
                            material: value,
                          })}
                        >
                          <i />
                        </span>
                        {value === "solid" ? "Opaque" : "Verre"}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {material === "glass" ? (
                  <ScreenGlassFields
                    value={appearance?.glass}
                    onChange={(glass) => onStyle({ glass })}
                  />
                ) : (
                  <ScreenOpaqueFields
                    value={appearance?.opaque}
                    onChange={(opaque) => onStyle({ opaque })}
                  />
                )}
              </>
            )}
            {section === id && id === "grille" && (
              <>
                <div className="screen-settings-group">
                  <h3>Disposition</h3>
                  <button
                    className="screen-settings-action"
                    type="button"
                    disabled={!canArrange}
                    onClick={onArrange}
                  >
                    <WandSparkles size={18} aria-hidden="true" />
                    <span>
                      <strong>Disposition auto</strong>
                      <small>
                        Recalcule la taille et la position selon le contenu.
                      </small>
                    </span>
                  </button>
                  <button
                    className="screen-settings-action"
                    type="button"
                    disabled={!canCompact}
                    onClick={onCompact}
                  >
                    <Grid2X2 size={18} aria-hidden="true" />
                    <span>
                      <strong>Resserrer les cartes</strong>
                      <small>
                        Comble les espaces libres en conservant les tailles.
                      </small>
                    </span>
                  </button>
                </div>
                <div className="screen-settings-group">
                  <h3>Projection</h3>
                  <button
                    className="screen-settings-action"
                    type="button"
                    role="switch"
                    aria-checked={fitProjection}
                    onClick={onFit}
                  >
                    <Scan size={18} aria-hidden="true" />
                    <span>
                      <strong>Adapter à l’écran</strong>
                      <small>
                        Affiche toutes les cartes sans défilement en projection.
                      </small>
                    </span>
                    <i className="screen-settings-switch" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
  if (sheet)
    return (
      <ScreenDialog
        className="screen-settings-dialog"
        title="Réglages de l’écran"
        sheet
        onClose={onClose}
      >
        {body}
      </ScreenDialog>
    );

  return (
    <aside
      id={id}
      className="screen-settings"
      aria-label="Réglages de l’écran"
      data-font="sans"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <header className="screen-settings-head">
        <span className="screen-settings-icon">
          <SlidersHorizontal size={19} aria-hidden="true" />
        </span>
        <h2>Réglages de l’écran</h2>
        <button
          type="button"
          aria-label="Fermer les réglages"
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {body}
    </aside>
  );
}
