import { useEffect, useRef, useState } from "react";
import { Disc3, LayoutGrid, List, Play, Plus, Trash2 } from "lucide-react";
import { DestinyWheel } from "./DestinyWheel";
import type { WheelEntry } from "./destiny-wheel-model";

type EntryLayout = "cards" | "list";
const maxEntries = 100;
const maxLabelLength = 120;
const layoutKey = "feuillet:visitor-wheel-layout";

function readLayout(): EntryLayout {
  try {
    return localStorage.getItem(layoutKey) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

export function VisitorWheel() {
  const [layout, setLayout] = useState(readLayout);
  const [cards, setCards] = useState<WheelEntry[]>([{ id: "1", label: "" }]);
  const [text, setText] = useState("");
  const [entries, setEntries] = useState<WheelEntry[] | null>(null);
  const [focusCard, setFocusCard] = useState<string | null>(null);
  const cardInputs = useRef(new Map<string, HTMLInputElement>());
  const addButton = useRef<HTMLButtonElement>(null);
  const wheelScreen = useRef<HTMLDivElement>(null);
  const nextId = useRef(2);
  const lines = text.split(/\r?\n/).filter(line => line.trim());
  const candidates = layout === "cards" ? cards.filter(card => card.label.trim()) : lines;
  const count = candidates.length;

  useEffect(() => {
    if (focusCard === null) return;
    if (focusCard === "") addButton.current?.focus();
    else cardInputs.current.get(focusCard)?.focus();
    setFocusCard(null);
  }, [focusCard]);

  function changeLayout(next: EntryLayout) {
    if (next === layout) return;
    if (next === "list") {
      setText(cards.map(card => card.label).join("\n"));
    } else {
      const converted = lines.map(label => ({ id: String(nextId.current++), label }));
      setCards(converted.length ? converted : [{ id: String(nextId.current++), label: "" }]);
    }
    setLayout(next);
    try { localStorage.setItem(layoutKey, next); } catch {}
  }

  function addCard(index = cards.length) {
    if (cards.length >= maxEntries) return;
    const card = { id: String(nextId.current++), label: "" };
    setCards(current => [...current.slice(0, index), card, ...current.slice(index)]);
    setFocusCard(card.id);
  }

  function removeCard(index: number) {
    const next = cards.filter((_, position) => position !== index);
    setCards(next);
    setFocusCard(next[index]?.id ?? next.at(-1)?.id ?? "");
  }

  return <main className="utility-workspace visitor-wheel-workspace">
    <span className="utility-emblem"><Disc3 aria-hidden="true" /></span>
    <h1>Roue du destin</h1>
    <p>Compose ta roue dans cet onglet, puis lance le tirage.</p>
    <form className="utility-fields utility-panel" onSubmit={event => {
      event.preventDefault();
      if (!count || count > maxEntries) return;
      const source = layout === "cards" ? cards : lines.map((label, index) => ({ id: String(index), label }));
      setEntries(source.filter(card => card.label.trim()).map(card => ({
        ...card, label: card.label.trim().slice(0, maxLabelLength),
      })));
    }}>
      <div className="visitor-wheel-heading">
        <h2>Entrées de la roue</h2>
        <div className="utility-switch" role="group" aria-label="Affichage des entrées">
          <button type="button" aria-pressed={layout === "cards"} disabled={layout === "list" && count > maxEntries}
            onClick={() => changeLayout("cards")}><LayoutGrid size={17} aria-hidden="true" /> Cartes</button>
          <button type="button" aria-pressed={layout === "list"} onClick={() => changeLayout("list")}>
            <List size={17} aria-hidden="true" /> Liste de texte
          </button>
        </div>
      </div>
      {layout === "cards" ? <div className="wheel-entry-list wheel-entry-cards visitor-wheel-cards">
        {cards.map((card, index) => <div className="wheel-entry" key={card.id}>
          <div className="wheel-entry-title">Entrée {index + 1}</div>
          <input aria-label={`Entrée ${index + 1}`} placeholder="Nom ou idée" value={card.label} maxLength={maxLabelLength}
            ref={input => { if (input) cardInputs.current.set(card.id, input); else cardInputs.current.delete(card.id); }}
            onChange={event => {
              const label = event.target.value;
              setCards(current => current.map(item => item.id === card.id ? { ...item, label } : item));
            }}
            onKeyDown={event => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              if (card.label.trim()) addCard(index + 1);
            }} />
          <button type="button" className="visitor-wheel-remove" aria-label={`Retirer l’entrée ${index + 1}`}
            onClick={() => removeCard(index)}><Trash2 size={16} aria-hidden="true" /></button>
        </div>)}
        {cards.length < maxEntries && <button className="visitor-wheel-add" type="button" ref={addButton} onClick={() => addCard()}>
          <Plus size={18} aria-hidden="true" /> Ajouter une carte
        </button>}
      </div> : <label>Un nom ou une idée par ligne
        <textarea value={text} onChange={event => setText(event.target.value)} rows={8} maxLength={12100} />
      </label>}
      <div className="visitor-wheel-actions">
        <button className="utility-primary" disabled={!count || count > maxEntries}>
          <Play size={16} aria-hidden="true" /> Ouvrir la roue
        </button>
        <p className="utility-caption" role="status">{count > maxEntries ? "Limite de 100 entrées dépassée." : `${count} / ${maxEntries} entrées`}</p>
      </div>
    </form>
    {entries && <DestinyWheel id="visitor" source="" title="Roue du destin" localEntries={entries}
      properties={[]} initialGroup="" screenRef={wheelScreen} onClose={() => setEntries(null)} />}
  </main>;
}
