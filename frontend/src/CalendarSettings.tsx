import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  Copy,
  Download,
  ExternalLink,
  Link2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { api } from "./types";
import { LinkQRCode } from "./LinkQRCode";

type Subscription = { token: string; scope: "public" | "all" };

export function CalendarSettings() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [scope, setScope] = useState<"public" | "all">("all");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const url = subscription
    ? new URL("calendar-ical.php?token=" + subscription.token, location.href)
        .href
    : "";
  useEffect(() => {
    const controller = new AbortController();
    void api<{ subscription: Subscription | null }>(
      "calendar_subscription_status",
      undefined,
      {},
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setSubscription(result.subscription);
          setScope(result.subscription?.scope ?? "all");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  async function change(enabled: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const result = await api<{ subscription: Subscription | null }>(
        "calendar_subscription",
        { enabled, scope },
      );
      setSubscription(result.subscription);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="calendar-settings">
      <div className="cal-sync-summary">
        <span className="cal-sync-icon">
          <CalendarDays size={24} />
        </span>
        <div>
          <strong>Abonnement iCal</strong>
          <p>
            Consulte ton calendrier dans Apple Calendrier, Google Agenda ou
            toute application compatible iCal. Le flux est en lecture seule et
            s’actualise au rythme de ton application.
          </p>
        </div>
      </div>
      {subscription && (
        <section className="cal-sync-share">
          <div className="cal-sync-link">
            <strong>Lien actif</strong>
            <p>
              {subscription.scope === "all"
                ? "Tous les événements"
                : "Événements sélectionnés"}
            </p>
            <label>
              URL d’abonnement
              <input
                readOnly
                value={url}
                ref={input}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <div className="cal-sync-actions">
              <button
                className="small-button"
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                  } catch {
                    input.current?.select();
                  }
                }}
              >
                <Copy size={16} /> {copied ? "Lien copié" : "Copier le lien"}
              </button>
              <a
                className="small-button"
                href={url.replace(/^https?:/, "webcal:")}
              >
                <CalendarDays size={16} /> Ouvrir dans le calendrier
              </a>
            </div>
          </div>
          <LinkQRCode
            key={url}
            url={url}
            label="QR code du lien d’abonnement iCal"
            filename="calendrier-feuillet.svg"
          />
        </section>
      )}
      <div className="cal-sync-controls">
        <label>
          Événements synchronisés
          <select
            aria-label="Événements synchronisés"
            value={scope}
            onChange={(event) =>
              setScope(event.target.value as "all" | "public")
            }
            disabled={busy || loading}
          >
            <option value="all">Tous mes événements</option>
            <option value="public">Événements sélectionnés uniquement</option>
          </select>
        </label>
        <div className="cal-sync-actions">
          <button
            className="primary-button"
            type="button"
            disabled={busy || loading}
            onClick={() => void change(true)}
          >
            {subscription ? <RefreshCw size={17} /> : <Link2 size={17} />}{" "}
            {loading
              ? "Chargement…"
              : subscription
                ? scope === subscription.scope
                  ? "Renouveler le lien"
                  : "Modifier le périmètre"
                : "Générer le lien et le QR code"}
          </button>
          {subscription && (
            <button
              className="small-button"
              type="button"
              disabled={busy}
              onClick={() => void change(false)}
            >
              Révoquer
            </button>
          )}
        </div>
        <small>
          <ShieldCheck size={16} /> Toute personne ayant le lien ou le QR code
          peut lire les événements sélectionnés. Renouveler le lien désactive
          l’ancien.
        </small>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="cal-sync-help">
        <a className="small-button" href="calendar-ical.php?download=1">
          <Download size={16} /> Exporter le fichier .ics
        </a>
        <a
          href="https://support.apple.com/fr-fr/102301"
          target="_blank"
          rel="noopener noreferrer"
        >
          Apple Calendrier <ExternalLink size={14} />
        </a>
        <a
          href="https://support.google.com/calendar/answer/37100?hl=fr"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google Agenda <ExternalLink size={14} />
        </a>
      </div>
    </div>
  );
}
