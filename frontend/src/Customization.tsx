import { createPortal } from "react-dom";
import {
  coverZoom,
  coverOverflow,
  coverImageStyle,
  type CoverPosition,
} from "./cover-position";
import { Select } from "./Select";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from "react";
import {
  ArrowUp,
  ArrowDown,
  Plus,
  RotateCcw,
  Trash2,
  Check,
  Move,
  X,
  ZoomIn,
  Sun,
  Moon,
  Circle,
} from "lucide-react";
import {
  api,
  type Appearance,
  type Category,
  type Notebook,
  fileUrl,
  sizeLabel,
} from "./types";
import {
  adaptiveAccent,
  resolveAccent,
  accentForeground,
  accentHover,
} from "./theme-colors";
export const accentColors = [
  "#38795d",
  "#2563eb",
  "#0891b2",
  "#7c3aed",
  "#db2777",
  "#dc2626",
  "#ea580c",
  "#ca8a04",
  "#65a30d",
  "#0d9488",
  "#475569",
  "#a16207",
  "#6366f1",
  "#be185d",
  "#9333ea",
  "#16a34a",
];
const fonts: Record<string, string> = {
  sans: 'system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
  serif: "Georgia,serif",
  mono: "ui-monospace,monospace",
  quicksand: "Quicksand,system-ui,sans-serif",
  fraunces: "Fraunces,Georgia,serif",
  nunito: "Nunito,system-ui,sans-serif",
  lexend: "Lexend,system-ui,sans-serif",
  lora: "Lora,Georgia,serif",
  "source-serif": '"Source Serif 4",Georgia,serif',
};
export function themeStyle(a: Appearance): CSSProperties {
  const mode = a.mode || "light";
  const dark = mode !== "light";
  const surface = mode === "oled" ? "#000000" : dark ? "#17191d" : "#ffffff";
  const accent = resolveAccent(a, mode, a.background);
  return {
    "--ui-font": fonts[a.font] || fonts.sans,
    "--surface": surface,
    "--surface-muted":
      mode === "oled" ? "#080808" : dark ? "#202329" : "#f7f7f5",
    "--surface-soft":
      mode === "oled" ? "#121212" : dark ? "#2a2e35" : "#eeefed",
    "--ink": a.text,
    "--heading-ink": dark ? "#f3f4f6" : "#272727",
    "--muted": dark ? "#afb3bd" : "#6f716d",
    "--line": dark ? "#373a42" : "#e4e5e2",
    "--green": accent,
    "--accent": accent,
    "--accent-base": a.accent,
    "--accent-mode": a.accentMode || "auto",
    "--accent-dark": a.accentDark || "",
    "--accent-oled": a.accentOled || "",
    "--page-accent": accent,
    "--accent-hover": accentHover(accent),
    "--accent-soft": `color-mix(in srgb, ${accent} ${dark ? "22" : "11"}%, ${surface})`,
    "--accent-contrast": accentForeground(accent),
    "--shadow": dark ? "0 14px 50px #0009" : "0 14px 50px #0002",
    colorScheme: dark ? "dark" : "light",
  } as CSSProperties;
}
export function ColorControl({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="appearance-color-control">
      <span>{label}</span>
      <span className="appearance-color-field">
        <input
          type="color"
          aria-label={`Couleur ${label.toLowerCase()}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <code>{value.toUpperCase()}</code>
      </span>
    </label>
  );
}
export function ThemeControls({
  value,
  onChange,
  onReset,
  modeCards = false,
}: {
  value: Appearance;
  onChange: (value: Partial<Appearance>) => void;
  onReset: () => void;
  modeCards?: boolean;
}) {
  function chooseMode(mode: Appearance["mode"]) {
    onChange({
      mode,
      background: mode === "oled" ? "#000000" : mode === "dark" ? "#17191d" : "#ffffff",
      text: mode === "light" ? "#37352f" : "#eeeef0",
    });
  }
  return (
    <>
      {modeCards ? <fieldset className="settings-theme-modes">
        <legend>Mode d’affichage</legend>
        <div>
          {([
            ["light", "Clair", Sun],
            ["dark", "Sombre", Moon],
            ["oled", "Noir OLED", Circle],
          ] as const).map(([mode, label, Icon]) => (
            <label key={mode} className="settings-theme-option" data-mode={mode}>
              <input name="settings-theme-mode" type="radio" checked={(value.mode || "light") === mode}
                onChange={() => chooseMode(mode)} />
              <span className="settings-theme-art" aria-hidden="true"><Icon size={20} /><i /></span>
              <span className="settings-theme-label">{label}<Check size={15} aria-hidden="true" /></span>
            </label>
          ))}
        </div>
      </fieldset> : <label>
        Mode d’affichage
        <Select
          aria-label="Mode d’affichage"
          value={value.mode || "light"}
          onChange={(e) => chooseMode(e.target.value as Appearance["mode"])}
        >
          <option value="light">Blanc</option>
          <option value="dark">Sombre</option>
          <option value="oled">Noir OLED</option>
        </Select>
      </label>}
      <label>
        Style de l’accent
        <Select
          aria-label="Style de l’accent"
          value={value.accentMode || "auto"}
          onChange={(event) => {
            const accentMode = event.target.value as Appearance["accentMode"];
            onChange(
              accentMode === "custom"
                ? {
                    accentMode,
                    accentDark:
                      value.accentDark ||
                      adaptiveAccent(value.accent, "dark", "#17191D"),
                    accentOled:
                      value.accentOled ||
                      adaptiveAccent(
                        value.accentDark || value.accent,
                        "oled",
                        "#000000",
                      ),
                  }
                : { accentMode },
            );
          }}
        >
          <option value="auto">Couleur adaptative</option>
          <option value="monochrome">Monochrome</option>
          <option value="custom">Personnalisé par thème</option>
        </Select>
      </label>
      {value.accentMode === "custom" && (
        <div className="accent-custom-colors">
          <ColorControl
            label="Accent clair"
            value={value.accent}
            onChange={(accent) => onChange({ accent })}
          />
          <ColorControl
            label="Accent sombre"
            value={value.accentDark || value.accent}
            onChange={(accentDark) => onChange({ accentDark })}
          />
          <ColorControl
            label="Accent OLED"
            value={value.accentOled || value.accentDark || value.accent}
            onChange={(accentOled) => onChange({ accentOled })}
          />
        </div>
      )}
      <div
        className="accent-variants"
        aria-label="Variantes automatiques de l’accent"
      >
        {(["light", "dark", "oled"] as const).map((mode) => {
          const accent = resolveAccent(
            value,
            mode,
            mode === "light"
              ? "#FFFFFF"
              : mode === "dark"
                ? "#17191D"
                : "#000000",
          );
          return (
            <span key={mode}>
              <i style={{ background: accent }} />
              {mode === "light" ? "Clair" : mode === "dark" ? "Sombre" : "OLED"}
            </span>
          );
        })}
      </div>
      <p className="muted">
        Le mode monochrome utilise du gris foncé en clair et du gris très clair
        en sombre et OLED. En mode personnalisé, choisis chaque variante ; les
        couleurs sombres sont ajustées si nécessaire pour rester lisibles.
      </p>
      <div
        className="theme-palette"
        role="group"
        aria-label="Couleurs du thème"
      >
        <button
          type="button"
          className="monochrome-preset"
          title="Monochrome adaptatif"
          aria-label="Accent monochrome"
          aria-pressed={value.accentMode === "monochrome"}
          onClick={() => onChange({ accentMode: "monochrome" })}
        >
          <span className="theme-color-swatch monochrome-swatch">
            {value.accentMode === "monochrome" && (
              <Check size={16} aria-hidden="true" />
            )}
          </span>
          <span>Monochrome adaptatif</span>
        </button>
        {accentColors.map((color) => (
          <button
            key={color}
            type="button"
            title={color}
            aria-label={`Accent ${color}`}
            aria-pressed={
              value.accentMode !== "monochrome" &&
              value.accent.toLowerCase() === color
            }
            onClick={() => onChange({ accent: color, accentMode: "auto" })}
          >
            <span className="theme-color-swatch" style={{ background: color }}>
              {value.accentMode !== "monochrome" &&
                value.accent.toLowerCase() === color && (
                  <Check
                    size={16}
                    color={accentForeground(color)}
                    aria-hidden="true"
                  />
                )}
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="small-button" onClick={onReset}>
        <RotateCcw size={15} /> Rétablir les couleurs de base
      </button>
    </>
  );
}
export function CategoriesEditor({
  categories,
  spaceId,
  spaceName,
  onRefresh,
}: {
  categories: Category[];
  spaceId: string;
  spaceName: string;
  onRefresh: () => Promise<any>;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scoped = categories.filter((c) => String(c.space_id || "") === spaceId);
  const active = scoped.filter((c) => !c.deleted_at);
  const archived = scoped.filter((c) => c.deleted_at);
  async function change(action: string, body: any) {
    setError("");
    setBusy(true);
    try {
      await api(action, body);
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function reorder(index: number, delta: number) {
    const other = active[index + delta];
    if (!other) return;
    setBusy(true);
    setError("");
    try {
      for (const [c, order] of [
        [active[index], other.sort_order],
        [other, active[index].sort_order],
      ] as [Category, number][]) {
        await api("save_category", {
          id: c.id,
          name: c.name,
          space_id: c.space_id,
          sort_order: order,
        });
      }
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="categories-editor">
      <p>
        Ces catégories appartiennent à <strong>{spaceName}</strong>. Les pages
        d’un autre carnet peuvent utiliser leurs propres catégories.
      </p>
      {active.map((c, i) => (
        <div className="category-edit-row" key={c.id}>
          <input
            aria-label={`Nom de la catégorie ${c.name}`}
            key={c.id + c.name}
            defaultValue={c.name}
            maxLength={60}
            onBlur={(e) => {
              if (e.target.value.trim() !== c.name)
                void change("save_category", { ...c, name: e.target.value });
            }}
          />
          <button
            aria-label={`Monter ${c.name}`}
            disabled={busy || i === 0}
            onClick={() => void reorder(i, -1)}
          >
            <ArrowUp size={15} />
          </button>
          <button
            aria-label={`Descendre ${c.name}`}
            disabled={busy || i === active.length - 1}
            onClick={() => void reorder(i, 1)}
          >
            <ArrowDown size={15} />
          </button>
          <button
            aria-label={`Retirer ${c.name}`}
            disabled={busy}
            onClick={() => void change("delete_category", { id: c.id })}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <form
        className="category-add"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await change("save_category", {
            name,
            space_id: spaceId || null,
            sort_order: Math.max(-1, ...active.map((c) => c.sort_order)) + 1,
          });
          setName("");
        }}
      >
        <input
          aria-label="Nouvelle catégorie"
          placeholder="Notes, projets, idées…"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="small-button" disabled={busy || !name.trim()}>
          <Plus size={16} /> Ajouter
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="muted">
        Choisis la catégorie d’une page dans ses propriétés. Retirer une
        catégorie ne supprime aucune page.
      </p>
      {archived.length > 0 && (
        <details>
          <summary>Catégories retirées</summary>
          {archived.map((c) => (
            <div className="category-archived" key={c.id}>
              <span>{c.name}</span>
              <button
                className="small-button"
                disabled={busy}
                onClick={() => void change("restore_category", { id: c.id })}
              >
                Réactiver
              </button>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
export function NotebookControls({
  value,
  serverLimit,
  onSave,
  saveRef,
}: {
  value: Notebook;
  serverLimit: number;
  onSave: (v: Notebook) => Promise<void>;
  saveRef?: MutableRefObject<(() => Promise<void>) | null>;
}) {
  const [draft, setDraftState] = useState(value);
  const draftRef = useRef(value), saved = useRef(value), queue = useRef(Promise.resolve());
  const form = useRef<HTMLFormElement>(null), alive = useRef(true), saveHandler = useRef(onSave);
  saveHandler.current = onSave;
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  function setDraft(next: Notebook) { draftRef.current = next; setDraftState(next); }
  useEffect(()=>{ if(JSON.stringify(draftRef.current)===JSON.stringify(saved.current)) setDraft(value); saved.current=value; },[value]);
  async function flush() {
    const job=queue.current.catch(()=>{}).then(async()=>{
      const next=draftRef.current;
      if(JSON.stringify(next)===JSON.stringify(saved.current)) return;
      if(!next.title.trim() || !Number.isFinite(next.max_upload) || next.max_upload<1048576 || next.max_upload>1073741824) {
        const message="Vérifie le titre du carnet et la taille maximale des fichiers (1 à 1024 Mo).";
        if(alive.current)setError(message);throw new Error(message);
      }
      if(alive.current){setBusy(true);setError("");}
      try { await saveHandler.current(next); saved.current=next; }
      catch(cause){if(alive.current)setError((cause as Error).message);throw cause;}
      finally {if(alive.current)setBusy(false);}
    });
    queue.current=job;return job;
  }
  useEffect(()=>{alive.current=true;if(saveRef)saveRef.current=flush;return()=>{alive.current=false;if(saveRef)saveRef.current=null;};},[saveRef]);
  return (
    <form ref={form} className="modal-form notebook-controls" onSubmit={e=>{e.preventDefault();void flush().catch(()=>{});}}
      onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))void flush().catch(()=>{});}}>
      <div className="settings-field-grid">
        <label>Titre du carnet
          <input value={draft.title} required maxLength={80}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        </label>
        <label>Sous-titre du carnet
          <input value={draft.subtitle} maxLength={120}
            onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })} />
        </label>
      </div>
      <fieldset className="settings-publication">
        <legend tabIndex={-1} data-settings-search-target="publication">Publication automatique</legend>
        <label className="settings-toggle">
          <span><strong id="settings-sync-label">Synchroniser les pages publiques</strong>
            <small id="settings-sync-help">Les modifications deviennent visibles dès leur enregistrement.</small></span>
          <input type="checkbox" aria-labelledby="settings-sync-label" aria-describedby="settings-sync-help" checked={draft.auto_publish !== false}
            onChange={(event) => setDraft({ ...draft, auto_publish: event.target.checked })} />
        </label>
        <label className="settings-toggle">
          <span><strong id="settings-subpages-label">Publier les sous-pages automatiquement</strong>
            <small id="settings-subpages-help">Les sous-pages existantes et futures héritent de l’accès public de leur parent.</small></span>
          <input type="checkbox" aria-labelledby="settings-subpages-label" aria-describedby="settings-subpages-help" checked={!!draft.auto_publish_children}
            onChange={(event) => setDraft({ ...draft, auto_publish_children: event.target.checked })} />
        </label>
      </fieldset>
      <div className="settings-field-grid">
        <label>
          Raccourci de navigation
          <span className="shortcut-settings">
            <kbd>Ctrl/⌘ + Maj</kbd>
            <Select aria-label="Touche du raccourci de navigation"
              value={draft.sidebar_shortcut === "" ? "" : (draft.sidebar_shortcut || "Mod+Shift+L").split("+").at(-1)}
              onChange={(event) => setDraft({
                ...draft,
                sidebar_shortcut: event.target.value ? "Mod+Shift+" + event.target.value : "",
              })}>
              <option value="">Désactivé</option>
              {"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("").map((key) => (
                <option key={key} value={key}>{key}</option>
              ))}
            </Select>
          </span>
        </label>
        <label>
          Taille maximale d’un fichier (Mo)
          <input type="number" min="1" max="1024" step="1" data-settings-search-target="upload"
            aria-label="Taille maximale d’un fichier (Mo)" aria-describedby="settings-upload-help"
            value={Math.round(draft.max_upload / 1048576)}
            onChange={(event) => setDraft({ ...draft, max_upload: Number(event.target.value) * 1048576 })} />
          <small id="settings-upload-help">Limite effective de {sizeLabel(Math.min(serverLimit, draft.max_upload))}. Le serveur autorise {sizeLabel(serverLimit)}.</small>
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="settings-save-status" role="status">{busy ? "Enregistrement…" : ""}</p>
    </form>
  );
}
export function CoverTools({
  id,
  alt = "Couverture de la page",
  position,
  admin,
  onPosition,
  onChoose,
  onRemove,
  onZoom,
  onDone,
}: {
  id: string;
  alt?: string;
  position: CoverPosition;
  admin: boolean;
  onPosition: (p: CoverPosition) => void;
  onChoose: () => void;
  onRemove: () => void;
  onZoom: () => void;
  onDone?: (position?: CoverPosition) => void;
}) {
  const img = useRef<HTMLImageElement>(null),
    toolbar = useRef<HTMLDivElement>(null),
    initial = useRef(position);
  const [editing, setEditing] = useState(false),
    [bounds, setBounds] = useState<DOMRect | null>(null),
    [toolbarHeight, setToolbarHeight] = useState(36);
  const [overflow, setOverflow] = useState({ x: 0, y: 0, ready: false });
  const zoom = coverZoom(position);
  const drag = useRef<{
    x: number;
    y: number;
    position: CoverPosition;
    overflowX: number;
    overflowY: number;
  } | null>(null);
  const measure = () => {
    const image = img.current,
      rect = image?.parentElement?.getBoundingClientRect();
    if (!image || !rect) return;
    setBounds(rect);
    setOverflow(
      coverOverflow(
        image.naturalWidth,
        image.naturalHeight,
        rect.width,
        rect.height,
        zoom,
      ),
    );
  };
  useEffect(() => {
    setEditing(false);
    drag.current = null;
    initial.current = position;
  }, [id]);
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (img.current?.parentElement) observer.observe(img.current.parentElement);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [id, zoom]);
  useLayoutEffect(() => {
    if (!toolbar.current) return;
    const update = () => setToolbarHeight(toolbar.current?.offsetHeight || 36);
    const observer = new ResizeObserver(update);
    observer.observe(toolbar.current);
    update();
    return () => observer.disconnect();
  }, [editing, !!bounds]);
  useEffect(() => {
    if (!admin) return;
    const start = () => {
      initial.current = position;
      setEditing(true);
    };
    document.addEventListener("feuillet-reposition-cover", start);
    return () =>
      document.removeEventListener("feuillet-reposition-cover", start);
  }, [admin, position]);
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  const visible =
    admin &&
    bounds &&
    bounds.bottom > 85 &&
    bounds.top < innerHeight &&
    bounds.width > 0;
  return (
    <>
      <img
        ref={img}
        src={fileUrl(id)}
        alt={alt}
        draggable={false}
        style={{
          ...coverImageStyle(position),
          cursor: editing ? "grab" : "zoom-in",
          touchAction: editing ? "none" : "auto",
        }}
        onLoad={measure}
        onClick={() => {
          if (!editing) onZoom();
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerDown={(e) => {
          if (!editing || !overflow.ready || e.button !== 0) return;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            position,
            overflowX: overflow.x,
            overflowY: overflow.y,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          e.preventDefault();
          e.stopPropagation();
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          onPosition({
            ...d.position,
            x:
              d.overflowX > 1
                ? clamp(d.position.x - ((e.clientX - d.x) / d.overflowX) * 100)
                : d.position.x,
            y:
              d.overflowY > 1
                ? clamp(d.position.y - ((e.clientY - d.y) / d.overflowY) * 100)
                : d.position.y,
          });
        }}
        onPointerUp={(e) => {
          drag.current = null;
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        tabIndex={editing ? 0 : undefined}
        onKeyDown={event=>{
          if(!editing)return;
          const step=event.shiftKey?10:2;
          if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) {
            event.preventDefault();onPosition({...position,x:clamp(position.x+(event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0)),y:clamp(position.y+(event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0))});
          }
          if(event.key==='Escape'){onPosition(initial.current);setEditing(false);onDone?.(initial.current);}
          if(event.key==='Enter'){setEditing(false);onDone?.(position);}
        }}
        onPointerCancel={() => (drag.current = null)}
      />
      {editing && bounds && createPortal(<div className="crop-guides" aria-hidden="true" style={{left:bounds.left,top:bounds.top,width:bounds.width,height:bounds.height}}><i/><i/><i/><i/></div>,document.body)}
      {visible &&
        createPortal(
          <div
            ref={toolbar}
            className={`cover-actions cover-actions-portal ${editing ? "cover-reposition-tools" : ""}`}
            style={{
              left: Math.max(8, bounds!.left + 12),
              top: Math.max(64, bounds!.bottom - toolbarHeight - 12),
              width: Math.min(bounds!.width - 24, innerWidth - 16),
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {editing ? (
              <>
                <span className="crop-hint"><Move size={15} /> Glisser pour cadrer</span>
                <label className="crop-zoom">
                  <ZoomIn size={15} /> Zoom
                  <input
                    type="range"
                    aria-label="Zoom de la couverture"
                    min="1"
                    max="3"
                    step="0.05"
                    value={zoom}
                    onChange={(e) =>
                      onPosition({ ...position, zoom: Number(e.target.value) })
                    }
                  />
                  <output>{Math.round(zoom * 100)} %</output>
                </label>
                <button
                  type="button"
                  onClick={() => onPosition({ x: 50, y: 50, zoom: 1 })}
                >
                  <RotateCcw size={15} /> Centrer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onPosition(initial.current);
                    setEditing(false);
                    onDone?.(initial.current);
                  }}
                >
                  <X size={15} /> Annuler
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    onDone?.(position);
                  }}
                >
                  <Check size={15} /> Terminer
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={onChoose}>
                  Changer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    initial.current = position;
                    setEditing(true);
                  }}
                >
                  <Move size={14} />
                  Repositionner
                </button>
                <button type="button" onClick={onRemove}>
                  Retirer
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

export function GlobalAppearanceControls({
  value, onChange,
}: { value: Appearance; onChange: (patch: Partial<Appearance>) => void }) {
  return (
    <div className="settings-appearance">
      <section className="settings-appearance-group" aria-labelledby="settings-appearance-theme">
        <h4 id="settings-appearance-theme" tabIndex={-1} data-settings-search-target="theme">Thème et couleurs</h4>
        <ThemeControls value={value} onChange={onChange} modeCards
          onReset={() => onChange({
            mode: "light", background: "#ffffff", text: "#37352f", accent: "#38795d",
            accentMode: "auto", accentDark: "", accentOled: "",
          })} />
        <div className="appearance-colors">
          <ColorControl label="Fond" value={value.background} onChange={(background) => onChange({ background })} />
          <ColorControl label="Texte" value={value.text} onChange={(text) => onChange({ text })} />
          {(!value.accentMode || value.accentMode === "auto") && (
            <ColorControl label="Accent" value={value.accent} onChange={(accent) => onChange({ accent })} />
          )}
        </div>
      </section>
      <section className="settings-appearance-group" aria-labelledby="settings-appearance-reading">
        <h4 id="settings-appearance-reading" tabIndex={-1} data-settings-search-target="reading">Texte et lecture</h4>
        <div className="settings-field-grid">
          <label>
            Police
            <Select aria-label="Police" optionFonts={fonts} value={value.font}
              onChange={(event) => onChange({ font: event.target.value as Appearance["font"] })}>
              <option value="sans">Système (par défaut)</option>
              <optgroup label="Rondes et sans empattements">
                <option value="nunito">Nunito</option>
                <option value="quicksand">Quicksand</option>
                <option value="lexend">Lexend</option>
              </optgroup>
              <optgroup label="Avec empattements">
                <option value="fraunces">Fraunces</option>
                <option value="lora">Lora</option>
                <option value="source-serif">Source Serif 4</option>
                <option value="serif">Serif du système</option>
              </optgroup>
              <option value="mono">Monospace du système</option>
            </Select>
          </label>
          <label>
            Largeur de lecture
            <Select aria-label="Largeur de lecture" value={value.width}
              onChange={(event) => onChange({ width: event.target.value as Appearance["width"] })}>
              <option value="normal">Confortable</option>
              <option value="wide">Large</option>
            </Select>
          </label>
        </div>
        <p className="font-specimen" aria-label="Aperçu de la police"
          style={{ fontFamily: fonts[value.font] || fonts.sans }}>Écrire, créer et transmettre.</p>
        <label className="settings-toggle">
          <span><strong id="settings-focus-label">Mode plein écran</strong><small id="settings-focus-help">Ouvrir les pages avec la navigation repliée.</small></span>
          <input type="checkbox" aria-labelledby="settings-focus-label" aria-describedby="settings-focus-help"
            checked={value.focus} onChange={(event) => onChange({ focus: event.target.checked })} />
        </label>
      </section>
    </div>
  );
}
