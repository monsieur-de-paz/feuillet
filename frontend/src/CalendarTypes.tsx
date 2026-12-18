import { useState } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { contrast } from "./theme-colors";
import type { CalendarType } from "./calendar-dates";

export type SaveCalendarType = (
  type: Omit<CalendarType, "id" | "revision"> & {
    id?: string;
    revision?: number;
  },
) => Promise<CalendarType>;
const colors = [
  "#638ddb",
  "#3979d4",
  "#37a98d",
  "#26915e",
  "#da667c",
  "#e34d59",
  "#e18b46",
  "#e5b233",
  "#a07be0",
  "#aa4fd1",
  "#797e87",
  "#252d3b",
];

export function CalendarTypeEditor({
  type,
  onSave,
  onClose,
}: {
  type?: CalendarType;
  onSave: SaveCalendarType;
  onClose: (saved?: CalendarType) => void;
}) {
  const [label, setLabel] = useState(type?.label ?? "");
  const [color, setColor] = useState(type?.color ?? colors[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!label.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      onClose(
        await onSave({
          id: type?.id,
          revision: type?.revision,
          label: label.trim(),
          color,
        }),
      );
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="cal-type-editor">
      <label>
        Nom du type
        <input
          autoFocus
          maxLength={60}
          value={label}
          placeholder="Ex. Sortie scolaire"
          onChange={(event) => setLabel(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void save();
            }
          }}
        />
      </label>
      <div className="cal-color-palette" aria-label="Couleurs proposées">
        {colors.map((swatch) => (
          <button
            key={swatch}
            type="button"
            aria-label={`Couleur ${swatch}`}
            aria-pressed={color === swatch}
            style={{ backgroundColor: swatch }}
            onClick={() => setColor(swatch)}
          >
            {color === swatch && (
              <Check
                size={16}
                color={
                  contrast(swatch, "#ffffff") >= contrast(swatch, "#000000")
                    ? "#ffffff"
                    : "#000000"
                }
              />
            )}
          </button>
        ))}
        <label className="cal-custom-color" title="Couleur personnalisée">
          <input
            type="color"
            aria-label="Couleur personnalisée"
            value={color}
            onChange={(event) => setColor(event.target.value)}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="calendar-error">
          {error}
        </p>
      )}
      <div className="calendar-dialog-actions">
        <button type="button" onClick={() => onClose()} disabled={busy}>
          <X size={15} /> Annuler
        </button>
        <button
          type="button"
          className="cal-primary"
          onClick={() => void save()}
          disabled={busy || !label.trim()}
        >
          <Check size={16} /> {busy ? "Enregistrement…" : "Enregistrer le type"}
        </button>
      </div>
    </section>
  );
}

export function CalendarTypes({
  types,
  onSave,
}: {
  types: CalendarType[];
  onSave: SaveCalendarType;
}) {
  const [editing, setEditing] = useState<CalendarType | "new" | null>(null);
  return (
    <div className="calendar-form">
      <p>
        Les couleurs et les noms sont appliqués à tous les événements du même
        type.
      </p>
      {types.map((type) => (
        <div key={type.id} className="cal-type-entry">
          <i style={{ background: type.color }} />
          <strong>{type.label}</strong>
          <button
            className="cal-icon"
            type="button"
            aria-label={`Modifier ${type.label}`}
            onClick={() => setEditing(type)}
          >
            <Pencil size={16} />
          </button>
        </div>
      ))}
      {editing ? (
        <CalendarTypeEditor
          key={editing === "new" ? "new" : editing.id}
          type={editing === "new" ? undefined : editing}
          onSave={onSave}
          onClose={() => setEditing(null)}
        />
      ) : (
        <button
          type="button"
          className="cal-primary"
          onClick={() => setEditing("new")}
        >
          <Plus size={17} /> Nouveau type
        </button>
      )}
    </div>
  );
}
