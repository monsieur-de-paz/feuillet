import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Layers2,
  Palette,
  Replace,
  Trash2,
} from "lucide-react";
import { widgetTypes, type ScreenWidget } from "./ScreenWidgets";

type Kind = ScreenWidget["kind"];

export function ScreenCardMenu({
  widget,
  count,
  kinds,
  canAdd,
  canDuplicate,
  onStyle,
  onCopy,
  onPaste,
  onDuplicate,
  onKind,
  onRemove,
}: {
  widget?: ScreenWidget;
  count: number;
  kinds: Kind[];
  canAdd: boolean;
  canDuplicate: boolean;
  onStyle: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDuplicate: () => void;
  onKind: (kind: Kind) => void;
  onRemove: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [types, setTypes] = useState(false);
  const controls = () =>
    Array.from(
      box.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ) || [],
    );
  useLayoutEffect(() => {
    controls()[0]?.focus({ preventScroll: true });
  }, [types]);
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const { key } = event;
    if (!["ArrowUp", "ArrowDown", "Home", "End", "ArrowLeft"].includes(key))
      return;
    if (key === "ArrowLeft") {
      if (types) {
        event.preventDefault();
        setTypes(false);
      }
      return;
    }
    const items = controls();
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      key === "Home"
        ? 0
        : key === "End"
          ? items.length - 1
          : (current + (key === "ArrowUp" ? -1 : 1) + items.length) %
            items.length;
    items[next]?.focus();
  }
  return (
    <div ref={box} className="screen-card-menu-items" onKeyDown={navigate}>
      {types ? (
        <>
          <button type="button" role="menuitem" onClick={() => setTypes(false)}>
            <ArrowLeft size={16} /> Changer de type
          </button>
          {kinds
            .filter((kind) => kind !== widget?.kind)
            .map((kind) => {
              const { label, icon: Icon } = widgetTypes[kind];
              return (
                <button
                  type="button"
                  role="menuitem"
                  key={kind}
                  onClick={() => onKind(kind)}
                >
                  <Icon size={16} /> {label}
                </button>
              );
            })}
        </>
      ) : (
        <>
          {widget && count <= 1 && (
            <>
              <button type="button" role="menuitem" onClick={onStyle}>
                <Palette size={16} /> Style et taille
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => setTypes(true)}
              >
                <Replace size={16} /> Changer de type{" "}
                <ChevronRight className="screen-menu-arrow" size={14} />
              </button>
            </>
          )}
          {widget && (
            <button type="button" role="menuitem" onClick={onCopy}>
              <Copy size={16} />{" "}
              {count > 1 ? `Copier les ${count} cartes` : "Copier la carte"}
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            disabled={!canAdd}
            onClick={onPaste}
          >
            <ClipboardPaste size={16} /> Coller
          </button>
          {widget && (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={!canDuplicate}
                onClick={onDuplicate}
              >
                <Layers2 size={16} />{" "}
                {count > 1 ? `Dupliquer les ${count} cartes` : "Dupliquer"}
              </button>
              {count <= 1 && (
                <button
                  type="button"
                  role="menuitem"
                  className="screen-card-remove"
                  onClick={onRemove}
                >
                  <Trash2 size={16} /> Retirer la carte
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
