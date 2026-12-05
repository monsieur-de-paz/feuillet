import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Clock3, Maximize, Minimize, Settings2, X } from "lucide-react";

type ClockSettings = { source: "device" | "custom"; time: string; seconds: boolean; date: boolean; format: "24" | "12" };
const storageKey = "feuillet.session-clock";
const defaults: ClockSettings = { source: "device", time: "08:00", seconds: true, date: true, format: "24" };

function readSettings(): ClockSettings {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || "null");
    return {
      source: value?.source === "custom" ? "custom" : "device",
      time: /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value?.time) ? value.time : defaults.time,
      seconds: value?.seconds !== false,
      date: value?.date !== false,
      format: value?.format === "12" ? "12" : "24",
    };
  } catch { return defaults; }
}
function clockTime(settings: ClockSettings): number {
  const now = new Date();
  if (settings.source === "device") return now.getTime();
  const [hour, minute] = settings.time.split(":").map(Number);
  return now.setHours(hour, minute, 0, 0);
}

export function SessionClock({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);
  const [settings, setSettings] = useState(readSettings);
  const [config, setConfig] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState("");
  const [time, setTime] = useState(() => clockTime(settings));
  const baseline = useRef({ device: Date.now(), chosen: time });
  const date = new Date(time);
  const display = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit", minute: "2-digit", second: settings.seconds ? "2-digit" : undefined,
    hourCycle: settings.format === "12" ? "h12" : "h23",
  }).formatToParts(date);
  const numbers = display.filter((part) => ["hour", "minute", "second"].includes(part.type));
  const period = display.find((part) => part.type === "dayPeriod")?.value.toUpperCase();
  const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
  const readable = numbers.map(({ value }) => value).join(":") + (period ? " " + period : "");

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch {}
  }, [settings]);
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      const current = settings.source === "device" ? now : baseline.current.chosen + now - baseline.current.device;
      setTime(Math.floor(current / 1000) * 1000);
    };
    const timer = window.setInterval(tick, 125);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [settings.source]);
  useEffect(() => {
    const listener = () => setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", listener);
    return () => document.removeEventListener("fullscreenchange", listener);
  }, []);

  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  function update(patch: Partial<ClockSettings>) {
    const next = { ...settings, ...patch };
    if (patch.source || patch.time) {
      baseline.current = { device: Date.now(), chosen: clockTime(next) };
      setTime(baseline.current.chosen);
    }
    setSettings(next);
  }
  async function toggleFullscreen() {
    try {
      setError("");
      if (document.fullscreenElement === stage.current) await document.exitFullscreen();
      else if (stage.current?.requestFullscreen) await stage.current.requestFullscreen();
      else setError("Le plein écran natif est indisponible dans ce navigateur.");
    } catch { setError("Le navigateur n’a pas activé le plein écran natif."); }
  }

  return <dialog ref={dialog} className="session-clock-dialog" aria-label="Horloge de session"
    onCancel={(event) => { event.preventDefault(); if (!fullscreen) onClose(); }}>
    <section className="session-clock" ref={stage}>
    <header>
      <span><Clock3 size={19} /> Horloge</span>
      <div>
        <button className="icon-button" autoFocus aria-label="Options de l’horloge" aria-expanded={config} onClick={() => setConfig(!config)}><Settings2 size={20} /></button>
        <button className="icon-button" aria-label={fullscreen ? "Quitter le plein écran" : "Plein écran navigateur"} onClick={() => void toggleFullscreen()}>{fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}</button>
        <button className="icon-button" aria-label="Fermer l’horloge" onClick={onClose}><X size={21} /></button>
      </div>
    </header>
    <div className="clock-stage">
      <div className="clock-glow" aria-hidden="true" />
      {settings.date && <p className="clock-date">{day}</p>}
      <time className="clock-digits" aria-label={readable}>
        {numbers.map(({ type, value }, index) => <span className="clock-group" key={type} aria-hidden="true">
          {index > 0 && <span className="clock-colon">:</span>}
          {[...value].map((digit, position) => <span className="clock-digit" key={position}><span key={digit}>{digit}</span></span>)}
        </span>)}
        {period && <span className="clock-period" aria-hidden="true">{period}</span>}
      </time>
    </div>
    {config && <form className="clock-settings" aria-label="Options d’affichage de l’horloge" onSubmit={(event) => event.preventDefault()}>
      <h2>Affichage</h2>
      <label>Source de l’heure<select value={settings.source} onChange={(event) => update({ source: event.target.value as ClockSettings["source"] })}>
        <option value="device">Heure de l’appareil</option><option value="custom">Heure de départ personnalisée</option>
      </select></label>
      {settings.source === "custom" && <label>Heure de départ<input type="time" defaultValue={settings.time}
        onInput={(event) => { if (event.currentTarget.validity.valid && event.currentTarget.value) update({ time: event.currentTarget.value }); }} /></label>}
      <label>Format<select value={settings.format} onChange={(event) => update({ format: event.target.value as ClockSettings["format"] })}><option value="24">24 heures</option><option value="12">12 heures · AM/PM</option></select></label>
      <label className="clock-check"><input type="checkbox" checked={settings.date} onChange={(event) => update({ date: event.target.checked })} /> Afficher la date</label>
      <label className="clock-check"><input type="checkbox" checked={settings.seconds} onChange={(event) => update({ seconds: event.target.checked })} /> Afficher les secondes</label>
      <button type="button" className="small-button" onClick={() => setConfig(false)}>Terminer <ArrowUpRight size={14} /></button>
    </form>}
    {error && <p className="clock-error" role="status">{error}</p>}
    </section>
  </dialog>;
}
