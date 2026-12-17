import { useLayoutEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

const formats = {
  bullet: "Puces",
  number: "Numéros",
  letter: "Lettres",
  check: "Cases à cocher",
} as const;
export type ListFormat = keyof typeof formats;
export type ScreenListItem = { id: string; text: string; checked: boolean };
export function newScreenListItem(): ScreenListItem {
  return { id: crypto.randomUUID(), text: "", checked: false };
}

type ListProps = {
  format: ListFormat;
  items: ScreenListItem[];
  onItems?: (items: ScreenListItem[]) => void;
};

export function ScreenList({ format, items, onItems }: ListProps) {
  const populated = items.filter((item) => item.text.trim());
  if (!populated.length)
    return (
      <p className="screen-placeholder">Ajoute des éléments à la liste.</p>
    );

  const rows = populated.map((item) => (
    <li key={item.id}>
      {format === "check" ? (
        <label>
          <input
            type="checkbox"
            checked={item.checked}
            disabled={!onItems}
            onChange={(event) =>
              onItems?.(
                items.map((entry) =>
                  entry.id === item.id
                    ? { ...entry, checked: event.target.checked }
                    : entry,
                ),
              )
            }
          />
          <span>{item.text}</span>
        </label>
      ) : (
        item.text
      )}
    </li>
  ));
  return format === "letter" || format === "number" ? (
    <ol
      className="screen-list"
      data-spacious={populated.length <= 4}
      type={format === "letter" ? "a" : "1"}
    >
      {rows}
    </ol>
  ) : (
    <ul
      className="screen-list"
      data-spacious={populated.length <= 4}
      data-check={format === "check"}
    >
      {rows}
    </ul>
  );
}

export function ScreenListFields({
  format,
  items,
  onItems,
  onFormat,
}: Required<ListProps> & { onFormat: (format: ListFormat) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState("");
  useLayoutEffect(() => {
    if (!focus) return;
    root.current
      ?.querySelector<HTMLInputElement>(
        `[data-list-entry="${CSS.escape(focus)}"]`,
      )
      ?.focus();
    setFocus("");
  }, [items, focus]);

  function add(after = items.length - 1) {
    if (items.length >= 30) return;
    const entry = newScreenListItem();
    setFocus(entry.id);
    onItems([...items.slice(0, after + 1), entry, ...items.slice(after + 1)]);
  }
  return (
    <div className="screen-list-fields" ref={root}>
      <label>
        Type de liste
        <select
          value={format}
          onChange={(event) => onFormat(event.target.value as ListFormat)}
        >
          {Object.entries(formats).map(([id, label]) => (
            <option value={id} key={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {items.map((item, index) => (
        <div className="screen-list-entry" key={item.id}>
          {format === "check" && (
            <input
              type="checkbox"
              className="screen-list-edit-check"
              aria-label={
                item.text
                  ? `Cocher ${item.text}`
                  : `Cocher l’élément ${index + 1}`
              }
              checked={item.checked}
              onChange={(event) =>
                onItems(
                  items.map((entry) =>
                    entry.id === item.id
                      ? { ...entry, checked: event.target.checked }
                      : entry,
                  ),
                )
              }
            />
          )}
          <input
            data-list-entry={item.id}
            aria-label={`Élément ${index + 1}`}
            placeholder={`Élément ${index + 1}`}
            maxLength={240}
            value={item.text}
            onChange={(event) =>
              onItems(
                items.map((entry) =>
                  entry.id === item.id
                    ? { ...entry, text: event.target.value }
                    : entry,
                ),
              )
            }
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                add(index);
              }
            }}
          />
          <button
            type="button"
            aria-label={`Retirer l’élément ${index + 1}`}
            onClick={() =>
              onItems(items.filter((entry) => entry.id !== item.id))
            }
          >
            <X size={15} />
          </button>
        </div>
      ))}
      <button type="button" disabled={items.length >= 30} onClick={() => add()}>
        <Plus size={16} /> Élément
      </button>
    </div>
  );
}
