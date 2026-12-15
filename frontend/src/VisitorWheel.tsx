import { useRef, useState } from "react";
import { Disc3, Play } from "lucide-react";
import { DestinyWheel } from "./DestinyWheel";
import type { WheelEntry } from "./destiny-wheel-model";

export function VisitorWheel() {
  const [values, setValues] = useState("");
  const [entries, setEntries] = useState<WheelEntry[] | null>(null);
  const wheelScreen = useRef<HTMLDivElement>(null);
  const labels = values.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return <main className="utility-workspace">
    <span className="utility-emblem"><Disc3 aria-hidden="true" /></span>
    <h1>Roue du destin</h1>
    <p>Écris un nom par ligne. La liste reste dans cet onglet.</p>
    <form className="utility-fields utility-panel" onSubmit={event => {
      event.preventDefault();
      if (labels.length && labels.length <= 100)
        setEntries(labels.map((label, index) => ({ id: String(index), label: label.slice(0, 120) })));
    }}>
      <label>Entrées de la roue
        <textarea value={values} onChange={event => setValues(event.target.value)} rows={8} maxLength={12100} />
      </label>
      <p className="utility-caption" role="status">{labels.length > 100 ? "Limite de 100 entrées dépassée." : `${labels.length} / 100 entrées`}</p>
      <button className="utility-primary" disabled={!labels.length || labels.length > 100}>
        <Play size={16} aria-hidden="true" /> Ouvrir la roue
      </button>
    </form>
    {entries && <DestinyWheel id="visitor" source="" title="Roue du destin" localEntries={entries}
      properties={[]} initialGroup="" screenRef={wheelScreen} onClose={() => setEntries(null)} />}
  </main>;
}
