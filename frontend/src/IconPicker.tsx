import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import manifest from "../../public/icons.json";
import { FeuilletLogo } from "./FeuilletLogo";
import { thumbUrl } from "./types";
import type { EmojiEntry } from "./emoji-data";
import {
  iconFrenchLabel,
  rankIconCatalog,
  readRecentIcons,
  rememberIcon,
  type WebEntry,
} from "./icon-search";
import { emojiSvg } from "./emoji-svg";
import "./IconPicker.css";

export type IconValue = {
  emoji: string;
  webIcon: string | null;
  iconId: string | null;
};
export type IconImageAction = "upload" | "library" | "internet" | "paste";
export type IconPickerProps = {
  value: IconValue;
  onEmoji: (emoji: string) => void;
  onWebIcon: (icon: string) => void;
  onImage?: (action: IconImageAction, file?: File) => void;
  onRemove?: () => void;
  busy?: boolean;
  defaultTab?: "emoji" | "web" | "image";
};
const spriteUrl = new URL("../../public/icons.svg", import.meta.url).href;
const iconNames = new Set(manifest.names);
export function parseWebIcon(
  icon: string,
): { slug: string; color: string | null } | null {
  const match =
    /^lucide:([a-z0-9]+(?:-[a-z0-9]+)*)(?::(#[a-fA-F0-9]{6}))?$/.exec(icon);
  return match && iconNames.has(match[1])
    ? {
        slug: match[1],
        color:
          !match[2] || match[2].toLowerCase() === "#37352f" ? null : match[2],
      }
    : null;
}
export function webIconValue(slug: string, color = ""): string {
  if (!iconNames.has(slug)) return "lucide:file";
  const base = `lucide:${slug}`;
  const value = /^#[0-9a-f]{6}$/i.test(color)
    ? `${base}:${color.toUpperCase()}`
    : base;
  return value.length <= 64 ? value : base;
}
export function FeuilletIcon({
  icon = "lucide:file-text",
  iconId,
  value,
  size = 24,
  className = "",
  label,
}: {
  icon?: string;
  iconId?: string | null;
  value?: IconValue;
  size?: number;
  className?: string;
  label?: string;
}) {
  const stored = value ? value.webIcon || value.emoji : icon;
  const imageId = value ? value.iconId : iconId;
  const parsed =
    parseWebIcon(stored) ||
    (stored.startsWith("lucide:") || !stored
      ? { slug: "file-text", color: null }
      : null);
  const artwork = !imageId && !parsed ? emojiSvg(stored) : "";
  const style = {
    "--fi-size": `${Math.max(10, Math.min(128, size))}px`,
  } as CSSProperties;
  return (
    <span
      className={`feuillet-icon ${className}`}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {imageId ? (
        <img src={thumbUrl(imageId, 96)} alt="" loading="lazy" />
      ) : parsed ? (
        <svg
          className="feuillet-web-icon"
          style={parsed.color ? { color: parsed.color } : undefined}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          <use href={`${spriteUrl}#${parsed.slug}`} />
        </svg>
      ) : artwork ? (
        <svg
          viewBox="0 0 36 36"
          className="feuillet-emoji-svg"
          focusable="false"
        >
          <use href={artwork} />
        </svg>
      ) : stored === "f." || stored === "feuillet" ? (
        <FeuilletLogo size={size} />
      ) : (
        <span className="feuillet-icon-emoji">{stored}</span>
      )}
    </span>
  );
}

type Catalog = typeof import("./emoji-data");
const tones = ["👋", "👋🏻", "👋🏼", "👋🏽", "👋🏾", "👋🏿"];
const colors = [
  "#000000",
  "#787774",
  "#9F6B53",
  "#D9730D",
  "#CB912F",
  "#448361",
  "#337EA9",
  "#9065B0",
  "#C14C8A",
  "#D44C47",
];
function recentStorageKey() {
  return `feuillet:recent-icons:${new URL(".", location.href).pathname}`;
}
function savedRecents() {
  try {
    return readRecentIcons(localStorage.getItem(recentStorageKey()));
  } catch {
    return { web: [], emoji: [] };
  }
}
const webGroups: [string, string, string[]][] = [
  ["", "Toutes", []],
  [
    "study",
    "Documents et notes",
    [
      "book",
      "file",
      "notebook",
      "school",
      "graduation",
      "clipboard",
      "pencil",
      "list",
    ],
  ],
  [
    "media",
    "Médias",
    ["audio", "music", "video", "image", "camera", "film", "headphone"],
  ],
  [
    "people",
    "Personnes",
    ["user", "person", "contact", "baby", "accessibility"],
  ],
  [
    "nature",
    "Nature",
    [
      "tree",
      "flower",
      "leaf",
      "sun",
      "moon",
      "cloud",
      "earth",
      "bird",
      "fish",
      "cat",
      "dog",
    ],
  ],
  [
    "tools",
    "Outils",
    [
      "settings",
      "wrench",
      "hammer",
      "cpu",
      "cog",
      "flask",
      "atom",
      "calculator",
    ],
  ],
  [
    "navigation",
    "Navigation",
    ["arrow", "chevron", "move", "map", "compass", "globe"],
  ],
];

export function IconPicker({
  value,
  onEmoji,
  onWebIcon,
  onImage,
  onRemove,
  busy = false,
  defaultTab = "web",
}: IconPickerProps) {
  const tabId = useId();
  const availableTabs: (readonly ["emoji" | "web" | "image", string])[] = [
    ["web", "Icônes SVG"],
    ["emoji", "Émojis"],
    ...(onImage ? [["image", "Image"] as const] : []),
  ];
  const [tab, setTab] = useState(
    onImage || defaultTab !== "image" ? defaultTab : "web",
  );
  const [recent, setRecent] = useState(savedRecents);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === recentStorageKey() || event.key === null)
        setRecent(savedRecents());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function pick(type: "web" | "emoji", item: string) {
    try {
      const next = rememberIcon(savedRecents(), type, item);
      localStorage.setItem(recentStorageKey(), JSON.stringify(next));
      setRecent(next);
    } catch {
      setRecent((items) => rememberIcon(items, type, item));
    }
    if (type === "web") onWebIcon(item);
    else onEmoji(item);
  }
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [webGroup, setWebGroup] = useState("");
  const [tone, setTone] = useState(0);
  const [allVariants, setAllVariants] = useState(false);
  const [limit, setLimit] = useState(144);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [webEntries, setWebEntries] = useState<WebEntry[]>([]);
  const [loadError, setLoadError] = useState("");
  const [color, setColor] = useState(
    parseWebIcon(value.webIcon || "")?.color || "",
  );
  const [previewSize, setPreviewSize] = useState(28);
  const [hint, setHint] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    if (tab === "emoji" && !catalog)
      import("./emoji-data")
        .then((module) => {
          if (active) setCatalog(module);
        })
        .catch(() => {
          if (active)
            setLoadError(
              "Le catalogue ne peut pas être chargé. Rechargez la page.",
            );
        });
    if (tab === "web" && !webEntries.length)
      import("./web-icon-data.json")
        .then((module) => {
          if (active) setWebEntries(module.default);
        })
        .catch(() => {
          if (active)
            setLoadError(
              "Le catalogue ne peut pas être chargé. Rechargez la page.",
            );
        });
    return () => {
      active = false;
    };
  }, [tab, catalog, webEntries.length]);
  useEffect(() => {
    setLimit(144);
  }, [query, group, webGroup, tone, allVariants, tab]);
  const emojiResults: EmojiEntry[] = useMemo(
    () => catalog?.selectEmojis(query, group, tone, allVariants) || [],
    [catalog, query, group, tone, allVariants],
  );
  const webResults = useMemo(() => {
    const terms = webGroups.find((item) => item[0] === webGroup)?.[2] || [];
    return rankIconCatalog(webEntries, query, terms);
  }, [webEntries, query, webGroup]);
  const canShowRecent = !query.trim() && (tab === "emoji" ? !group : !webGroup);
  const recentWeb = canShowRecent
    ? recent.web.filter((item) => parseWebIcon(item))
    : [];
  const recentEmoji = canShowRecent ? recent.emoji : [];
  const shownEmoji = emojiResults.filter(
    (entry) => !recentEmoji.includes(entry.e),
  );
  const recentSlugs = new Set(
    recentWeb.map((item) => parseWebIcon(item)?.slug),
  );
  const shownWeb = webResults.filter((entry) => !recentSlugs.has(entry.slug));
  const results = tab === "emoji" ? shownEmoji : shownWeb;
  function changeTab(next: typeof tab) {
    setTab(next);
    setQuery("");
    setHint("");
  }
  function acceptFile(file: File, action: IconImageAction) {
    if (!file.type.startsWith("image/") && !/\.svg$/i.test(file.name)) {
      setHint("Choisissez un fichier image.");
      return;
    }
    setHint("");
    onImage?.(action, file);
  }
  async function pasteImage() {
    if (!navigator.clipboard?.read) {
      setHint("Collez votre image ici avec ⌘V ou Ctrl+V.");
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) {
          const blob = await item.getType(type);
          acceptFile(
            new File([blob], `icone-collee.${type.split("/")[1] || "png"}`, {
              type,
            }),
            "paste",
          );
          return;
        }
      }
      setHint(
        "Aucune image dans le presse-papiers. Copiez une image, puis collez-la ici.",
      );
    } catch {
      setHint("Collez votre image ici avec ⌘V ou Ctrl+V.");
    }
  }
  return (
    <div
      className="icon-picker"
      aria-label="Choisir une icône"
      onPaste={(event) => {
        if (tab !== "image" || busy) return;
        const file = Array.from(event.clipboardData.files).find((item) =>
          item.type.startsWith("image/"),
        );
        if (file) {
          event.preventDefault();
          acceptFile(file, "paste");
        }
      }}
    >
      <div className="icon-picker-current">
        <FeuilletIcon value={value} size={32} />
        <span>Icône actuelle</span>
        {onRemove && (
          <button type="button" disabled={busy} onClick={onRemove}>
            Retirer
          </button>
        )}
      </div>
      <div
        className="icon-picker-tabs"
        role="tablist"
        aria-label="Type d’icône"
      >
        {availableTabs.map(([id, name]) => (
          <button
            type="button"
            key={id}
            role="tab"
            id={`icon-tab-${tabId}-${id}`}
            aria-controls={`icon-panel-${tabId}-${id}`}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => changeTab(id)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                return;
              event.preventDefault();
              const tabs = availableTabs.map(([id]) => id);
              const next =
                tabs[
                  (tabs.indexOf(tab) +
                    (event.key === "ArrowRight" ? 1 : tabs.length - 1)) %
                    tabs.length
                ];
              changeTab(next);
              requestAnimationFrame(() =>
                document.getElementById(`icon-tab-${tabId}-${next}`)?.focus(),
              );
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div
        className="icon-picker-panel"
        id={`icon-panel-${tabId}-${tab}`}
        role="tabpanel"
        aria-labelledby={`icon-tab-${tabId}-${tab}`}
      >
        {tab !== "image" ? (
          <>
            <label className="icon-picker-search">
              <span>Rechercher en français ou en anglais</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={
                  tab === "emoji"
                    ? "Sourire, livre, drapeau…"
                    : "Robot, roue dentée, fichier PDF…"
                }
              />
            </label>
            {tab === "emoji" ? (
              <>
                <div
                  className="icon-picker-groups"
                  aria-label="Catégories d’émojis"
                >
                  <button
                    type="button"
                    aria-pressed={!group}
                    onClick={() => setGroup("")}
                  >
                    Tous
                  </button>
                  {catalog?.emojiGroups.map(([id, name, emoji]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={group === id}
                      title={name}
                      onClick={() => setGroup(id)}
                    >
                      <FeuilletIcon icon={emoji} size={16} /> {name}
                    </button>
                  ))}
                </div>
                <div className="icon-picker-variants">
                  <fieldset>
                    <legend>Teint de peau</legend>
                    {tones.map((emoji, index) => (
                      <button
                        type="button"
                        key={index}
                        aria-label={
                          index
                            ? `Teint ${index} sur 5`
                            : "Sans variante de teint"
                        }
                        aria-pressed={tone === index}
                        disabled={allVariants}
                        onClick={() => setTone(index)}
                      >
                        <FeuilletIcon icon={emoji} size={20} />
                      </button>
                    ))}
                  </fieldset>
                  <label>
                    <input
                      type="checkbox"
                      checked={allVariants}
                      onChange={(event) => setAllVariants(event.target.checked)}
                    />
                    Toutes les variantes
                  </label>
                </div>
              </>
            ) : (
              <>
                <div
                  className="icon-picker-groups"
                  aria-label="Catégories d’icônes"
                >
                  {webGroups.map(([id, name]) => (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={webGroup === id}
                      onClick={() => setWebGroup(id)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <div className="icon-picker-web-options">
                  <label>
                    Couleur{" "}
                    <input
                      aria-label="Couleur de l’icône"
                      type="color"
                      value={color || "#000000"}
                      onChange={(event) => setColor(event.target.value)}
                    />
                  </label>
                  <div className="icon-picker-swatches">
                    <button
                      type="button"
                      className="icon-color-auto"
                      title="Couleur du thème"
                      aria-label="Couleur du thème"
                      aria-pressed={!color}
                      onClick={() => setColor("")}
                    >
                      A
                    </button>
                    {colors.map((hex) => (
                      <button
                        type="button"
                        key={hex}
                        style={{ backgroundColor: hex }}
                        title={hex}
                        aria-label={`Couleur ${hex}`}
                        aria-pressed={color.toLowerCase() === hex.toLowerCase()}
                        onClick={() => setColor(hex)}
                      />
                    ))}
                  </div>
                  <label>
                    Aperçu : {previewSize} px
                    <input
                      type="range"
                      min="20"
                      max="44"
                      value={previewSize}
                      onChange={(event) =>
                        setPreviewSize(Number(event.target.value))
                      }
                    />
                  </label>
                </div>
              </>
            )}
            {((tab === "web" && recentWeb.length > 0) ||
              (tab === "emoji" && recentEmoji.length > 0)) && (
              <section
                className="icon-picker-recent"
                aria-label={
                  tab === "web" ? "Icônes récentes" : "Émojis récents"
                }
              >
                <h3>Récents</h3>
                <div
                  className="icon-picker-grid"
                  style={
                    { "--preview-size": `${previewSize}px` } as CSSProperties
                  }
                >
                  {tab === "web"
                    ? recentWeb.map((item) => {
                        const slug = parseWebIcon(item)!.slug;
                        const entry = webEntries.find(
                          (candidate) => candidate.slug === slug,
                        );
                        const label = entry
                          ? iconFrenchLabel(entry)
                          : slug.replace(/-/g, " ");
                        return (
                          <button
                            key={slug}
                            type="button"
                            disabled={busy}
                            title={label}
                            aria-label={label}
                            onClick={() => pick("web", item)}
                          >
                            <FeuilletIcon icon={item} size={previewSize} />
                          </button>
                        );
                      })
                    : recentEmoji.map((item) => {
                        const label =
                          catalog?.emojis.find((entry) => entry.e === item)
                            ?.fr || item;
                        return (
                          <button
                            key={item}
                            type="button"
                            disabled={busy}
                            title={label}
                            aria-label={label}
                            onClick={() => pick("emoji", item)}
                          >
                            <FeuilletIcon icon={item} size={previewSize} />
                          </button>
                        );
                      })}
                </div>
              </section>
            )}
            <div className="icon-picker-count" role="status">
              {loadError ||
                (!(tab === "emoji" ? catalog : webEntries.length)
                  ? "Chargement du catalogue…"
                  : `${results.length.toLocaleString("fr-FR")} ${tab === "emoji" ? "émojis" : "icônes"} disponibles`)}
            </div>
            <div
              className="icon-picker-grid"
              style={{ "--preview-size": `${previewSize}px` } as CSSProperties}
            >
              {tab === "emoji"
                ? shownEmoji.slice(0, limit).map((entry) => (
                    <button
                      type="button"
                      disabled={busy}
                      key={entry.e}
                      title={`${entry.fr} · ${entry.en}`}
                      aria-label={entry.fr}
                      aria-pressed={
                        !value.iconId &&
                        !value.webIcon &&
                        value.emoji === entry.e
                      }
                      onClick={() => pick("emoji", entry.e)}
                    >
                      <FeuilletIcon icon={entry.e} size={previewSize} />
                    </button>
                  ))
                : shownWeb.slice(0, limit).map((entry) => (
                    <button
                      type="button"
                      disabled={busy}
                      key={entry.slug}
                      title={iconFrenchLabel(entry)}
                      aria-label={iconFrenchLabel(entry)}
                      aria-pressed={
                        !value.iconId &&
                        parseWebIcon(value.webIcon || "")?.slug === entry.slug
                      }
                      onClick={() =>
                        pick("web", webIconValue(entry.slug, color))
                      }
                    >
                      <FeuilletIcon
                        icon={webIconValue(entry.slug, color)}
                        size={previewSize}
                      />
                    </button>
                  ))}
            </div>
            {!!results.length && results.length > limit && (
              <button
                type="button"
                className="icon-picker-more"
                onClick={() => setLimit((current) => current + 144)}
              >
                Afficher davantage ({Math.min(144, results.length - limit)})
              </button>
            )}
            {results.length === 0 &&
              (tab === "emoji" ? catalog : webEntries.length > 0) && (
                <p className="icon-picker-empty">
                  Aucun résultat. Essayez un autre mot.
                </p>
              )}
            {tab === "emoji" && (
              <p className="icon-picker-footnote">
                Dessins{" "}
                <a
                  href="https://github.com/jdecked/twemoji"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Twemoji
                </a>{" "}
                ·{" "}
                <a
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  CC BY 4.0
                </a>
              </p>
            )}
          </>
        ) : (
          <div className="icon-picker-image">
            {value.iconId && (
              <img
                className="icon-picker-image-preview"
                src={thumbUrl(value.iconId, 96)}
                alt="Icône actuelle"
              />
            )}
            <p>Importez une image ou choisissez un fichier de votre carnet.</p>
            <input
              ref={uploadRef}
              hidden
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) acceptFile(file, "upload");
                event.target.value = "";
              }}
            />
            <div className="icon-picker-image-actions">
              <button
                type="button"
                disabled={busy || !onImage}
                onClick={() => uploadRef.current?.click()}
              >
                Importer une image
              </button>
              <button
                type="button"
                disabled={busy || !onImage}
                onClick={() => onImage?.("library")}
              >
                Bibliothèque
              </button>
              <button
                type="button"
                disabled={busy || !onImage}
                onClick={() => onImage?.("internet")}
              >
                Chercher sur Internet
              </button>
              <button
                type="button"
                disabled={busy || !onImage}
                onClick={pasteImage}
              >
                Coller une image
              </button>
            </div>
            <p className="icon-picker-footnote">
              Vous pouvez aussi coller une image ici avec ⌘V ou Ctrl+V. Les
              crédits des images Internet restent attachés au fichier.
            </p>
            {hint && <p role="status">{hint}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
