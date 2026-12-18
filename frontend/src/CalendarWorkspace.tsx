import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  Globe,
  List,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { api, ApiError, setCsrf } from "./types";
import {
  calendarKinds,
  dayKey,
  localDay,
  shiftDay,
  monthGrid,
  eventDays,
  onDay,
  dateTimeLocal,
  localTime,
  eventTime,
  type CalendarEvent,
  type CalendarKind,
} from "./calendar-dates";
import "./calendar-workspace.css";
type Subscription = { token: string; scope: "public" | "all" };
type Catalog = { events: CalendarEvent[]; subscription?: Subscription | null };
type EventDraft = Omit<CalendarEvent, "id" | "revision"> & {
  id?: string;
  revision?: number;
};
const todayKey = () => dayKey(new Date());
const monthName = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
});
const dayName = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const weekdays = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

function CalendarDialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement;
    dialog.showModal();
    if (matchMedia("(pointer:fine)").matches)
      dialog
        .querySelector<HTMLElement>("[data-calendar-autofocus]")
        ?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className="calendar-dialog"
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close.current();
      }}
    >
      <div className="calendar-dialog-content">
        <header>
          <h2>{title}</h2>
          <button
            type="button"
            className="cal-icon"
            aria-label="Fermer"
            onClick={() => close.current()}
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

function EventForm({
  event,
  day,
  admin,
  busy,
  error,
  onSave,
  onDelete,
  onClose,
}: {
  event?: CalendarEvent;
  day: string;
  admin: boolean;
  busy: boolean;
  error: string;
  onSave: (draft: EventDraft) => void;
  onDelete: (event: CalendarEvent) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(event?.title ?? "");
  const [kind, setKind] = useState<CalendarKind>(event?.kind ?? "event");
  const [allDay, setAllDay] = useState(event?.allDay ?? true);
  const [startDate, setStartDate] = useState(
    event ? (event.allDay ? event.start : dayKey(new Date(event.start))) : day,
  );
  const [endDate, setEndDate] = useState(
    event
      ? event.allDay
        ? shiftDay(event.end, -1)
        : dayKey(new Date(event.end))
      : day,
  );
  const [startTime, setStartTime] = useState(
    event && !event.allDay ? localTime(new Date(event.start)) : "09:00",
  );
  const [endTime, setEndTime] = useState(
    event && !event.allDay ? localTime(new Date(event.end)) : "10:00",
  );
  const [place, setPlace] = useState(event?.location ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [published, setPublished] = useState(event?.public ?? false);
  const [invalid, setInvalid] = useState("");
  const [removing, setRemoving] = useState(false);
  if (!admin && event)
    return (
      <div className="calendar-event-detail">
        <span className="cal-kind-tag" data-kind={event.kind}>
          {calendarKinds[event.kind]}
        </span>
        <p>
          <Clock3 size={17} /> {dayName.format(localDay(eventDays(event)[0]))}
          {eventDays(event)[0] !== eventDays(event)[1] &&
            " – " + dayName.format(localDay(eventDays(event)[1]))}{" "}
          · {eventTime(event)}
        </p>
        {event.location && (
          <p>
            <MapPin size={17} />
            {event.location}
          </p>
        )}
        {event.description && (
          <div className="calendar-description">{event.description}</div>
        )}
        <button className="cal-primary" type="button" onClick={onClose}>
          Fermer
        </button>
      </div>
    );
  return (
    <form
      className="calendar-form"
      onSubmit={(e) => {
        e.preventDefault();
        setInvalid("");
        try {
          const start = allDay
            ? startDate
            : dateTimeLocal(startDate, startTime);
          const end = allDay
            ? shiftDay(endDate, 1)
            : dateTimeLocal(endDate, endTime);
          if (!startDate || !endDate || end <= start || !title.trim())
            throw new Error("Vérifie le titre et les dates de l’événement.");
          onSave({
            id: event?.id,
            revision: event?.revision,
            title: title.trim(),
            kind,
            allDay,
            start,
            end,
            location: place,
            description,
            public: published,
          });
        } catch (error) {
          setInvalid((error as Error).message);
        }
      }}
    >
      <label>
        Titre
        <input
          data-calendar-autofocus
          required
          maxLength={180}
          value={title}
          placeholder="Ex. Contrôle de technologie"
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        Type
        <select
          aria-label="Type"
          value={kind}
          onChange={(e) => setKind(e.target.value as CalendarKind)}
        >
          {Object.entries(calendarKinds).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="calendar-check">
        <input
          type="checkbox"
          checked={allDay}
          onChange={(e) => setAllDay(e.target.checked)}
        />
        Toute la journée
      </label>
      <div className="calendar-form-pair">
        <label>
          Début
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (endDate < e.target.value || endDate === startDate)
                setEndDate(e.target.value);
            }}
          />
        </label>
        <label>
          {allDay ? "Dernier jour" : "Fin"}
          <input
            type="date"
            required
            min={startDate}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
      </div>
      {!allDay && (
        <div className="calendar-form-pair">
          <label>
            Heure de début
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </label>
          <label>
            Heure de fin
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </label>
        </div>
      )}
      <label>
        Lieu
        <input
          value={place}
          maxLength={240}
          placeholder="Facultatif"
          onChange={(e) => setPlace(e.target.value)}
        />
      </label>
      <label>
        Description
        <textarea
          value={description}
          maxLength={4000}
          rows={3}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <label className="calendar-publish">
        <input
          type="checkbox"
          checked={published}
          onChange={(e) => setPublished(e.target.checked)}
        />
        <span>
          <strong>Publier cet événement</strong>
          <small>
            Visible dans le calendrier visiteur lorsqu’il est activé.
          </small>
        </span>
      </label>
      {(error || invalid) && (
        <p role="alert" className="calendar-error">
          {invalid || error}
        </p>
      )}
      {removing && event ? (
        <div className="calendar-delete-confirm">
          <p>Supprimer cet événement ?</p>
          <button
            type="button"
            onClick={() => setRemoving(false)}
            disabled={busy}
          >
            Annuler
          </button>
          <button
            type="button"
            className="cal-danger"
            onClick={() => onDelete(event)}
            disabled={busy}
          >
            Supprimer
          </button>
        </div>
      ) : (
        <div className="calendar-dialog-actions">
          {event && (
            <button
              type="button"
              className="cal-delete"
              onClick={() => setRemoving(true)}
              disabled={busy}
            >
              <Trash2 size={16} /> Supprimer
            </button>
          )}
          <button type="button" onClick={onClose} disabled={busy}>
            Annuler
          </button>
          <button className="cal-primary" type="submit" disabled={busy}>
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      )}
    </form>
  );
}

function SubscriptionForm({
  subscription,
  busy,
  error,
  onChange,
}: {
  subscription: Subscription | null;
  busy: boolean;
  error: string;
  onChange: (enabled: boolean, scope: "public" | "all") => void;
}) {
  const [scope, setScope] = useState<"public" | "all">(
    subscription?.scope ?? "all",
  );
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const url = subscription
    ? new URL("calendar-ical.php?token=" + subscription.token, location.href)
        .href
    : "";
  return (
    <div className="calendar-form">
      <p>
        Consulte ton calendrier Feuillet dans Apple Calendrier ou Google Agenda.
        L’abonnement est en lecture seule. La fréquence d’actualisation dépend
        de l’application.
      </p>
      <label>
        Événements synchronisés
        <select
          aria-label="Événements synchronisés"
          value={scope}
          onChange={(event) => {
            setScope(event.target.value as "public" | "all");
            setCopied(false);
          }}
        >
          <option value="all">Tous mes événements, y compris privés</option>
          <option value="public">Uniquement les événements publiés</option>
        </select>
      </label>
      <small>
        Toute personne possédant le lien pourra lire les événements
        sélectionnés. Garde-le privé.
      </small>
      {subscription && (
        <div className="calendar-subscription-link">
          <label>
            Lien d’abonnement actif (
            {subscription.scope === "all"
              ? "tous les événements"
              : "événements publiés"}
            )
            <input
              ref={input}
              value={url}
              readOnly
              onFocus={(event) => event.target.select()}
            />
          </label>
          <button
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
            <Copy size={17} /> {copied ? "Lien copié" : "Copier le lien"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="calendar-error">
          {error}
        </p>
      )}
      <div className="calendar-dialog-actions">
        {subscription && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onChange(false, scope)}
          >
            Révoquer le lien
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          className="cal-primary"
          onClick={() => {
            setCopied(false);
            onChange(true, scope);
          }}
        >
          {subscription ? (
            <>
              <RefreshCw size={16} />{" "}
              {scope === subscription.scope
                ? "Renouveler le lien"
                : "Créer un lien avec cette portée"}
            </>
          ) : (
            "Activer l’abonnement"
          )}
        </button>
      </div>
      {subscription && <small>Créer un nouveau lien désactive l’ancien.</small>}
      <div className="calendar-subscription-help">
        <a href="calendar-ical.php?download=1">
          <Download size={17} /> Télécharger une copie .ics
        </a>
        <a
          href="https://support.apple.com/fr-fr/guide/calendar/icl1022/mac"
          target="_blank"
          rel="noopener noreferrer"
        >
          S’abonner avec Apple
        </a>
        <a
          href="https://support.google.com/calendar/answer/37100?hl=fr"
          target="_blank"
          rel="noopener noreferrer"
        >
          S’abonner avec Google Agenda
        </a>
      </div>
    </div>
  );
}

function EventCard({
  event,
  admin,
  onClick,
}: {
  event: CalendarEvent;
  admin: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="calendar-event-card"
      data-kind={event.kind}
      onClick={onClick}
    >
      <span className="calendar-event-stripe" aria-hidden="true" />
      <span className="calendar-event-text">
        <span className="calendar-event-type">{calendarKinds[event.kind]}</span>
        <strong>{event.title}</strong>
        <small>
          {eventTime(event)}
          {event.location && " · " + event.location}
        </small>
      </span>
      {admin &&
        (event.public ? (
          <Globe size={15} aria-label="Publié" />
        ) : (
          <Lock size={15} aria-label="Privé" />
        ))}
    </button>
  );
}

export function CalendarWorkspace() {
  const admin = document.body.dataset.toolAdmin === "1";
  const [month, setMonth] = useState(() => new Date());
  const [selected, setSelected] = useState(todayKey);
  const [view, setView] = useState<"month" | "agenda">("month");
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [filter, setFilter] = useState<CalendarKind | "all">("all");
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<
    | { type: "event"; event?: CalendarEvent; day: string }
    | { type: "subscription" }
    | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const days = useMemo(() => monthGrid(month), [month]);
  const filtered = useMemo(
    () =>
      events
        .filter((event) => filter === "all" || event.kind === filter)
        .sort(
          (a, b) =>
            a.start.localeCompare(b.start) ||
            a.title.localeCompare(b.title, "fr"),
        ),
    [events, filter],
  );
  const selectedEvents = filtered.filter((event) => onDay(event, selected));
  const monthFirst = dayKey(
    new Date(month.getFullYear(), month.getMonth(), 1, 12),
  );
  const monthLast = dayKey(
    new Date(month.getFullYear(), month.getMonth() + 1, 0, 12),
  );
  const agenda = filtered.filter((event) => {
    const [start, end] = eventDays(event);
    return start <= monthLast && end >= monthFirst;
  });
  const agendaGroups = new Map<string, CalendarEvent[]>();
  for (const event of agenda) {
    const first = eventDays(event)[0];
    const day = first < monthFirst ? monthFirst : first;
    agendaGroups.set(day, [...(agendaGroups.get(day) ?? []), event]);
  }
  async function load(signal?: AbortSignal) {
    if (admin) {
      const session = await api<{ csrf: string }>(
        "session",
        undefined,
        {},
        signal,
      );
      setCsrf(session.csrf);
    }
    const next = await api<Catalog>("calendar_list", undefined, {}, signal);
    if (!signal?.aborted) {
      setEvents(next.events);
      setSubscription(next.subscription ?? null);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal)
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  function moveMonth(amount: number) {
    const next = new Date(
      month.getFullYear(),
      month.getMonth() + amount,
      1,
      12,
    );
    setMonth(next);
    setSelected(dayKey(next));
  }
  function select(day: string) {
    setSelected(day);
    if (!day.startsWith(monthFirst.slice(0, 7))) setMonth(localDay(day));
  }
  function open(event: CalendarEvent) {
    setError("");
    setDialog({ type: "event", event, day: eventDays(event)[0] });
  }
  function create(day = selected) {
    setError("");
    setDialog({ type: "event", day });
  }
  function close() {
    if (!busy) {
      setDialog(null);
      setError("");
    }
  }
  async function action(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
    } catch (error) {
      setError((error as Error).message);
      if (
        error instanceof ApiError &&
        ["conflict", "not_found"].includes(error.code)
      )
        void load().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  function save(draft: EventDraft) {
    void action(async () => {
      const { event } = await api<{ event: CalendarEvent }>(
        "calendar_save",
        draft,
      );
      setEvents((previous) => [
        ...previous.filter((item) => item.id !== event.id),
        event,
      ]);
      const first = eventDays(event)[0];
      select(first);
      setDialog(null);
      setNotice("Événement enregistré.");
    });
  }
  function remove(event: CalendarEvent) {
    void action(async () => {
      await api("calendar_delete", { id: event.id, revision: event.revision });
      setEvents((previous) => previous.filter((item) => item.id !== event.id));
      setDialog(null);
      setNotice("Événement supprimé.");
    });
  }
  return (
    <main className="calendar-workspace">
      <header className="calendar-heading">
        <div>
          <h1>Calendrier</h1>
          {!admin && <p>Événements publiés</p>}
        </div>
        {admin && (
          <div className="calendar-heading-actions">
            <button
              type="button"
              onClick={() => {
                setError("");
                setDialog({ type: "subscription" });
              }}
            >
              <CalendarDays size={18} /> Synchroniser
            </button>
            <button
              className="cal-primary"
              type="button"
              onClick={() => create()}
            >
              <Plus size={19} /> Nouvel événement
            </button>
          </div>
        )}
      </header>
      {notice && (
        <p className="calendar-notice" role="status">
          {notice}
        </p>
      )}
      {!dialog && error && (
        <p className="calendar-error" role="alert">
          {error}
        </p>
      )}
      <section className="calendar-board" aria-label="Calendrier mensuel">
        <div className="calendar-toolbar">
          <div className="calendar-month-navigation">
            <button
              className="cal-icon"
              type="button"
              aria-label="Mois précédent"
              onClick={() => moveMonth(-1)}
            >
              <ChevronLeft size={20} />
            </button>
            <h2>{monthName.format(month)}</h2>
            <button
              className="cal-icon"
              type="button"
              aria-label="Mois suivant"
              onClick={() => moveMonth(1)}
            >
              <ChevronRight size={20} />
            </button>
            <button
              type="button"
              onClick={() => {
                setMonth(new Date());
                setSelected(todayKey());
              }}
            >
              Aujourd’hui
            </button>
          </div>
          <div className="calendar-toolbar-controls">
            <label>
              <select
                aria-label="Type d’événement"
                value={filter}
                onChange={(e) =>
                  setFilter(e.target.value as CalendarKind | "all")
                }
              >
                <option value="all">Tous les types</option>
                {Object.entries(calendarKinds).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="calendar-view-switch" aria-label="Présentation">
              <button
                type="button"
                aria-pressed={view === "month"}
                onClick={() => setView("month")}
              >
                <CalendarDays size={17} /> Mois
              </button>
              <button
                type="button"
                aria-pressed={view === "agenda"}
                onClick={() => setView("agenda")}
              >
                <List size={17} /> Agenda
              </button>
            </div>
          </div>
        </div>
        {loading ? (
          <div className="calendar-loading" aria-busy="true" role="status">
            Ouverture du calendrier…
          </div>
        ) : view === "month" ? (
          <div className="calendar-main">
            <div className="calendar-grid-wrap">
              <div className="calendar-weekdays">
                {weekdays.map((name) => (
                  <span key={name}>{name}</span>
                ))}
              </div>
              <div className="calendar-grid" key={monthFirst}>
                {days.map((day) => {
                  const items = filtered.filter((event) => onDay(event, day));
                  return (
                    <div
                      className="calendar-day"
                      key={day}
                      data-other-month={!day.startsWith(monthFirst.slice(0, 7))}
                      data-selected={day === selected}
                      onClick={() => select(day)}
                    >
                      <button
                        type="button"
                        className="calendar-date-number"
                        aria-label={
                          dayName.format(localDay(day)) +
                          " · " +
                          items.length +
                          " événement" +
                          (items.length !== 1 ? "s" : "")
                        }
                        aria-pressed={day === selected}
                        aria-current={day === todayKey() ? "date" : undefined}
                        onClick={(e) => {
                          e.stopPropagation();
                          select(day);
                        }}
                      >
                        {Number(day.slice(-2))}
                      </button>
                      <div className="calendar-day-events">
                        {items.slice(0, 3).map((event) => (
                          <button
                            type="button"
                            key={event.id}
                            data-kind={event.kind}
                            title={event.title}
                            className="calendar-event-chip"
                            onClick={(e) => {
                              e.stopPropagation();
                              open(event);
                            }}
                          >
                            <i aria-hidden="true" />
                            <span>{event.title}</span>
                          </button>
                        ))}
                        {items.length > 3 && (
                          <button
                            className="calendar-more"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              select(day);
                            }}
                          >
                            +{items.length - 3}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <aside className="calendar-day-panel">
              <header>
                <div>
                  <h3>{dayName.format(localDay(selected))}</h3>
                  <span>
                    {selectedEvents.length} événement
                    {selectedEvents.length !== 1 ? "s" : ""}
                  </span>
                </div>
                {admin && (
                  <button
                    className="cal-icon"
                    type="button"
                    aria-label="Ajouter un événement ce jour"
                    onClick={() => create()}
                  >
                    <Plus size={21} />
                  </button>
                )}
              </header>
              {selectedEvents.length ? (
                selectedEvents.map((event) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    admin={admin}
                    onClick={() => open(event)}
                  />
                ))
              ) : (
                <div className="calendar-empty">
                  <CalendarDays size={24} />
                  <p>Aucun événement ce jour.</p>
                </div>
              )}
            </aside>
          </div>
        ) : (
          <div className="calendar-agenda">
            {agendaGroups.size ? (
              [...agendaGroups]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([day, items]) => (
                  <section key={day}>
                    <h3>{dayName.format(localDay(day))}</h3>
                    <div>
                      {items.map((event) => (
                        <EventCard
                          key={event.id}
                          event={event}
                          admin={admin}
                          onClick={() => open(event)}
                        />
                      ))}
                    </div>
                  </section>
                ))
            ) : (
              <div className="calendar-empty">
                <CalendarDays size={27} />
                <p>Aucun événement ce mois-ci.</p>
              </div>
            )}
          </div>
        )}
      </section>
      {dialog?.type === "event" && (
        <CalendarDialog
          title={
            dialog.event
              ? admin
                ? "Modifier l’événement"
                : dialog.event.title
              : "Nouvel événement"
          }
          onClose={close}
        >
          <EventForm
            key={dialog.event?.id ?? dialog.day}
            event={dialog.event}
            day={dialog.day}
            admin={admin}
            busy={busy}
            error={error}
            onSave={save}
            onDelete={remove}
            onClose={close}
          />
        </CalendarDialog>
      )}
      {dialog?.type === "subscription" && (
        <CalendarDialog title="Synchronisation iCal" onClose={close}>
          <SubscriptionForm
            subscription={subscription}
            busy={busy}
            error={error}
            onChange={(enabled, scope) =>
              void action(async () => {
                const result = await api<{ subscription: Subscription | null }>(
                  "calendar_subscription",
                  { enabled, scope },
                );
                setSubscription(result.subscription);
              })
            }
          />
        </CalendarDialog>
      )}
    </main>
  );
}
