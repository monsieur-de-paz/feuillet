import { useId } from "react";
import {
  glassControls,
  glassValue,
  opaqueControls,
  opaqueValue,
  screenFonts,
  type GlassControl,
  type GlassSettings,
  type OpaqueControl,
  type OpaqueSettings,
  type ScreenAppearance,
} from "./screen-appearance";

export function FontControl({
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
        onChange={(event) =>
          onChange(
            (event.target.value || undefined) as ScreenAppearance["font"],
          )
        }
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

export function ColorControl({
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

export function ScreenOpaqueFields({
  value,
  inherited,
  onChange,
  inCard = false,
}: {
  value?: OpaqueSettings;
  inherited?: OpaqueSettings;
  onChange: (settings?: OpaqueSettings) => void;
  inCard?: boolean;
}) {
  return (
    <fieldset className="screen-glass-fields">
      <legend>{inCard ? "Fond de cette carte" : "Fond des cartes"}</legend>
      {Object.entries(opaqueControls).map(([name, { label, unit, max }]) => {
        const key = name as OpaqueControl;
        return (
          <ScreenSlider
            key={key}
            label={label}
            value={opaqueValue(key, value, inherited)}
            unit={unit}
            max={max}
            onChange={(amount) => onChange({ ...value, [key]: amount })}
          />
        );
      })}
      {opaqueValue("opacity", value, inherited) === 100 && (
        <small className="screen-opaque-hint">
          Baisse l’opacité pour voir le flou du fond.
        </small>
      )}
      {!!value && (
        <button
          className="screen-glass-reset"
          type="button"
          onClick={() => onChange()}
        >
          {inCard
            ? "Reprendre les réglages de l’écran"
            : "Rétablir le fond par défaut"}
        </button>
      )}
    </fieldset>
  );
}
