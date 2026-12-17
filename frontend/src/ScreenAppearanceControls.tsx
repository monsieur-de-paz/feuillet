import {
  glassControls,
  glassValue,
  type GlassControl,
  type GlassSettings,
} from "./screen-appearance";

export function ScreenSlider({
  label,
  value,
  max = 100,
  unit = "%",
  onChange,
  valueLabel,
}: {
  label: string;
  value: number;
  max?: number;
  unit?: string;
  onChange: (value: number) => void;
  valueLabel?: string;
}) {
  return (
    <label className="screen-backdrop-slider">
      <span>
        {label}{" "}
        <span className="screen-backdrop-value" aria-hidden="true">
          {valueLabel || value + unit}
        </span>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={valueLabel || `${value} ${unit.trim()}`}
        min={0}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function ScreenGlassFields({
  value,
  inherited,
  onChange,
  inCard = false,
}: {
  value?: GlassSettings;
  inherited?: GlassSettings;
  onChange: (settings?: GlassSettings) => void;
  inCard?: boolean;
}) {
  return (
    <fieldset className="screen-glass-fields">
      <legend>{inCard ? "Verre de cette carte" : "Verre des cartes"}</legend>
      {Object.entries(glassControls).map(([name, { label, unit, max }]) => {
        const key = name as GlassControl;
        return (
          <ScreenSlider
            key={key}
            label={label}
            value={glassValue(key, value, inherited)}
            unit={unit}
            max={max}
            onChange={(amount) => onChange({ ...value, [key]: amount })}
          />
        );
      })}
      {!!value && (
        <button
          className="screen-glass-reset"
          type="button"
          onClick={() => onChange()}
        >
          {inCard
            ? "Reprendre les réglages de l’écran"
            : "Rétablir le verre par défaut"}
        </button>
      )}
    </fieldset>
  );
}
