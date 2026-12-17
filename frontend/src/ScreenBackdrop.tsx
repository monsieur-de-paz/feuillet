import { useState, type CSSProperties } from "react";
import { ImagePlus, X } from "lucide-react";
import { ScreenLibraryPicker, ScreenUpload } from "./ScreenWidgets";
import { ScreenSlider } from "./ScreenAppearanceControls";
import { ScreenWallpaper } from "./ScreenWallpaper";
import { mixColor } from "./theme-colors";
import { thumbUrl } from "./types";
import {
  backdropColors,
  backdropGradient,
  backdropNumber,
  backdropMotion,
  motionColors,
  screenMotionNames,
  paletteFor,
  type ScreenAppearance,
  type ScreenBackdrop as Backdrop,
  type ScreenBackdropStyle,
  type ScreenMotion,
  type ScreenTheme,
} from "./screen-appearance";

const styles: [ScreenBackdropStyle, string][] = [
  ["solid", "Uni"],
  ["linear", "Linéaire"],
  ["radial", "Radial"],
  ["conic", "Conique"],
  ["image", "Image"],
  ["animated", "Animé"],
];
const gradients = [
  { title: "Aurore", colors: ["#436fcd", "#263888", "#101632"] },
  { title: "Lagon", colors: ["#408877", "#174655", "#102442"] },
  { title: "Prisme", colors: ["#ffe4d0", "#b9d1f6", "#d7c6f5"] },
  { title: "Grenadine", colors: ["#ae576c", "#763b64", "#231d40"] },
];

function imageSource(backdrop: Backdrop | undefined, small: boolean) {
  if (backdrop?.kind !== "image") return "";
  if (
    backdrop.imageId &&
    /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(backdrop.imageId)
  ) {
    return thumbUrl(backdrop.imageId, small ? 320 : 1280);
  }
  const image = backdrop.localImage;
  return typeof image === "string" &&
    image.length <= 600000 &&
    /^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(image)
    ? image
    : "";
}

export function ScreenBackdrop({
  theme,
  appearance,
  small = false,
  paused = false,
}: {
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  small?: boolean;
  paused?: boolean;
}) {
  const backdrop = appearance?.backdrop;
  const image = imageSource(backdrop, small);
  const grain = backdropNumber(backdrop?.grain, 0, 50, 0);
  const style = {
    "--screen-backdrop-paint": backdropGradient(theme, appearance),
    "--screen-backdrop-base": paletteFor(theme, appearance).background,
    "--screen-grain-opacity": grain / 100,
    "--screen-wallpaper-scrim": backdropNumber(backdrop?.shade, 0, 100, 52),
    "--screen-wallpaper-position": `${backdropNumber(backdrop?.x, 0, 100, 50)}% ${backdropNumber(backdrop?.y, 0, 100, 50)}%`,
  } as CSSProperties;
  return (
    <span className="screen-backdrop" style={style} aria-hidden="true">
      <span
        className="screen-backdrop-art"
        data-glisse-backdrop={small ? undefined : ""}
      >
        {backdrop?.kind === "animated" && (
          <ScreenWallpaper
            motif={backdropMotion(backdrop.motion)}
            colors={motionColors(theme, appearance)}
            pace={backdropNumber(backdrop.pace, 0, 100, 46)}
            still={small}
            paused={paused}
          />
        )}
        {image && (
          <>
            <img
              src={image}
              alt=""
              draggable={false}
              loading={small ? "lazy" : undefined}
            />
            <span className="screen-backdrop-shade" />
          </>
        )}
      </span>
      {grain > 0 && <span className="screen-backdrop-grain" />}
    </span>
  );
}

async function prepareLocalBackground(file: File) {
  if (!file.type.startsWith("image/") || file.size > 24 * 1024 * 1024)
    throw new Error("Choisis une image de 24 Mo maximum.");
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !image.naturalWidth || !image.naturalHeight)
      throw new Error("Cette image ne peut pas être ouverte.");
    for (const limit of [1600, 1150, 720]) {
      const ratio = Math.min(
        1,
        limit / Math.max(image.naturalWidth, image.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const webp = canvas.toDataURL("image/webp", 0.81);
      const data = webp.startsWith("data:image/webp")
        ? webp
        : canvas.toDataURL("image/jpeg", 0.79);
      if (data.length <= 600000) return data;
    }
    throw new Error("Cette image est trop volumineuse.");
  } finally {
    URL.revokeObjectURL(source);
  }
}

export function ScreenBackdropFields({
  theme,
  appearance,
  admin,
  onChange,
}: {
  theme: ScreenTheme;
  appearance?: ScreenAppearance;
  admin: boolean;
  onChange: (patch: Partial<Backdrop>) => void;
}) {
  const backdrop = appearance?.backdrop;
  const kind = backdrop?.kind ?? "solid";
  const colors =
    kind === "animated"
      ? [...motionColors(theme, appearance)]
      : backdropColors(theme, appearance);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gradient = kind === "linear" || kind === "radial" || kind === "conic";
  async function loadLocal(file: File) {
    setBusy(true);
    setError("");
    try {
      onChange({
        localImage: await prepareLocalBackground(file),
        imageId: undefined,
      });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset className="screen-backdrop-fields">
      <legend>Fond de l’écran</legend>
      <div className="screen-backdrop-picker" aria-label="Type de fond">
        {styles.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={kind === id}
            onClick={() => onChange({ kind: id })}
          >
            {label}
          </button>
        ))}
      </div>
      {kind === "animated" && (
        <>
          <div className="screen-wallpaper-picker" aria-label="Motifs animés">
            {Object.entries(screenMotionNames).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={backdropMotion(backdrop?.motion) === id}
                onClick={() => onChange({ motion: id as ScreenMotion })}
              >
                <span className="screen-wallpaper-preview">
                  <ScreenWallpaper
                    motif={id as ScreenMotion}
                    colors={motionColors(theme, appearance)}
                    still
                  />
                </span>
                {label}
              </button>
            ))}
          </div>
          <ScreenSlider
            label="Vitesse du fond"
            value={backdropNumber(backdrop?.pace, 0, 100, 46)}
            valueLabel={backdrop?.pace === 0 ? "En pause" : undefined}
            onChange={(pace) => onChange({ pace })}
          />
        </>
      )}
      {(gradient || kind === "animated") && (
        <>
          <div
            className="screen-gradient-swatches"
            aria-label="Palettes de dégradés"
          >
            {gradients.map(({ title, ...preset }) => (
              <button
                key={title}
                type="button"
                aria-label={`Dégradé ${title}`}
                title={title}
                style={
                  {
                    "--swatch": backdropGradient(theme, {
                      ...appearance,
                      backdrop: {
                        ...backdrop,
                        kind: kind === "animated" ? "linear" : kind,
                        colors: preset.colors,
                      },
                    }),
                  } as CSSProperties
                }
                onClick={() => onChange({ colors: preset.colors })}
              />
            ))}
          </div>
          <div className="screen-gradient-colors">
            {colors.map((color, index) => (
              <label key={index}>
                {index === 0
                  ? "Début"
                  : index === colors.length - 1
                    ? "Fin"
                    : "Milieu"}
                <input
                  type="color"
                  value={color}
                  onChange={(event) => {
                    const next = [...colors];
                    next[index] = event.target.value;
                    onChange({ colors: next });
                  }}
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            className="screen-gradient-stops"
            onClick={() =>
              onChange({
                colors:
                  colors.length === 3
                    ? [colors[0], colors[2]]
                    : [
                        colors[0],
                        mixColor(colors[0], colors[1], 0.5),
                        colors[1],
                      ],
              })
            }
          >
            {colors.length === 3
              ? "Utiliser deux couleurs"
              : "Ajouter une couleur intermédiaire"}
          </button>
          {gradient && kind !== "radial" && (
            <ScreenSlider
              label="Angle du dégradé"
              value={backdropNumber(backdrop?.angle, 0, 360, 138)}
              onChange={(angle) => onChange({ angle })}
              max={360}
              unit="°"
            />
          )}
        </>
      )}
      {kind === "image" && (
        <>
          {imageSource(backdrop, true) && (
            <div className="screen-wallpaper-current">
              <img
                src={imageSource(backdrop, true)}
                alt="Fond de l’écran actuel"
              />
              <button
                type="button"
                aria-label="Retirer l’image de fond"
                onClick={() =>
                  onChange({ imageId: undefined, localImage: undefined })
                }
              >
                <X size={15} />
              </button>
            </div>
          )}
          {admin ? (
            <>
              <ScreenLibraryPicker
                kind="image"
                selected={backdrop?.imageId || ""}
                onSelect={(imageId) => onChange({ imageId })}
              />
              <ScreenUpload
                kind="image"
                onFile={(file) => onChange({ imageId: file.id })}
              />
            </>
          ) : (
            <label className="screen-file-button">
              <ImagePlus size={16} />{" "}
              {busy ? "Préparation de l’image…" : "Choisir sur cet appareil"}
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void loadLocal(file);
                }}
              />
            </label>
          )}
          {error && <small role="alert">{error}</small>}
          <ScreenSlider
            label="Voile de contraste"
            value={backdropNumber(backdrop?.shade, 0, 100, 52)}
            onChange={(shade) => onChange({ shade })}
          />
        </>
      )}
      {["radial", "conic", "image"].includes(kind) && (
        <div className="screen-control-pair">
          <ScreenSlider
            label={
              kind === "image" ? "Cadrage horizontal" : "Centre horizontal"
            }
            value={backdropNumber(
              backdrop?.x,
              0,
              100,
              kind === "image" ? 50 : 42,
            )}
            onChange={(x) => onChange({ x })}
          />
          <ScreenSlider
            label={kind === "image" ? "Cadrage vertical" : "Centre vertical"}
            value={backdropNumber(
              backdrop?.y,
              0,
              100,
              kind === "image" ? 50 : 38,
            )}
            onChange={(y) => onChange({ y })}
          />
        </div>
      )}
      <ScreenSlider
        label="Grain"
        value={backdropNumber(backdrop?.grain, 0, 50, 0)}
        onChange={(grain) => onChange({ grain })}
        max={50}
      />
    </fieldset>
  );
}
