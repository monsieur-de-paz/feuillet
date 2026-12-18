import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  Search,
  Tags,
  Link2,
  Users,
} from "lucide-react";
import { api, ApiError, type FileRecord, type Page, type Space } from "./types";
import {
  calendarType,
  defaultCalendarType,
  dayKey,
  localDay,
  monthGrid,
  eventDays,
  onDay,
  eventTime,
  type CalendarEvent,
  type EventDraft,
  type CalendarCatalog,
  type CalendarType,
} from "./calendar-dates";
import { CalendarDialog } from "./CalendarDialog";
import { EventForm } from "./CalendarEventEditor";
import { CalendarSearch } from "./CalendarSearch";
import { CalendarTypes, type SaveCalendarType } from "./CalendarTypes";
import "./calendar-workspace.css";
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
function EventCard({
  event,
  catalog,
  onClick,
}: {
  event: CalendarEvent;
  catalog: CalendarCatalog;
  onClick: () => void;
}) {
  const type = calendarType(catalog.types, event.kind);
  const classes = catalog.classes.filter((item) =>
    event.classIds.includes(item.id),
  );
  const resources =
    event.pageIds.length + event.fileIds.length + event.links.length;
  return (
    <button
      type="button"
      className="calendar-event-card"
      style={{ "--cal-kind": type.color } as CSSProperties}
      onClick={onClick}
    >
      <span className="calendar-event-stripe" aria-hidden="true" />
      <span className="calendar-event-text">
        <span className="calendar-event-type">{type.label}</span>
        <strong>{event.title}</strong>
        <small>
          {eventTime(event)}
          {event.location && " · " + event.location}
        </small>
      </span>
      <span className="cal-card-meta">
        {classes.length > 0 && (
          <span title={classes.map((item) => item.label).join(", ")}>
            <Users size={14} />
            {classes.map((item) => item.label).join(", ")}
          </span>
        )}
        {resources > 0 && (
          <span>
            <Link2 size={14} />
            {resources}
          </span>
        )}
      </span>
    </button>
  );
}

export function CalendarWorkspace({
  pages,
  spaces,
}: {
  pages: Page[];
  spaces: Space[];
}) {
  const [month, setMonth] = useState(() => new Date());
  const [selected, setSelected] = useState(todayKey);
  const [view, setView] = useState<"month" | "agenda">("month");
  const [catalog, setCatalog] = useState<CalendarCatalog>({
    events: [],
    types: [defaultCalendarType],
    classes: [],
    schoolEnabled: false,
  });
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [libraryStatus, setLibraryStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const { events, types } = catalog;
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<
    | { type: "event"; event?: CalendarEvent; day: string }
    | { type: "types" | "search" }
    | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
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
    const next = await api<CalendarCatalog>(
      "calendar_list",
      undefined,
      {},
      signal,
    );
    if (!signal?.aborted) setCatalog(next);
  }
  const saveType: SaveCalendarType = async (draft) => {
    const { type } = await api<{ type: CalendarType }>(
      "calendar_type_save",
      draft,
    );
    setCatalog((previous) => ({
      ...previous,
      types: previous.types.some((item) => item.id === type.id)
        ? previous.types.map((item) => (item.id === type.id ? type : item))
        : [...previous.types, type],
    }));
    return type;
  };
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal)
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    void api<{ files: FileRecord[] }>("files", undefined, {}, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setFiles((old) =>
          Array.from(
            new Map(
              [...result.files, ...old].map((file) => [file.id, file]),
            ).values(),
          ),
        );
        setLibraryStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setLibraryStatus("error");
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
    if (!busy && !uploading) {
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
      setCatalog((previous) => ({
        ...previous,
        events: [
          ...previous.events.filter((item) => item.id !== event.id),
          event,
        ],
      }));
      if (filter !== "all" && filter !== event.kind) setFilter("all");
      const first = eventDays(event)[0];
      select(first);
      setDialog(null);
      setNotice("Événement enregistré.");
    });
  }
  function remove(event: CalendarEvent) {
    void action(async () => {
      await api("calendar_delete", { id: event.id, revision: event.revision });
      setCatalog((previous) => ({
        ...previous,
        events: previous.events.filter((item) => item.id !== event.id),
      }));
      setDialog(null);
      setNotice("Événement supprimé.");
    });
  }
  return (
    <main className="calendar-workspace">
      <header className="calendar-heading">
        <div className="calendar-heading-actions">
          <button
            type="button"
            className="cal-search-trigger"
            disabled={loading}
            onClick={() => setDialog({ type: "search" })}
          >
            <Search size={19} /> Rechercher
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => setDialog({ type: "types" })}
          >
            <Tags size={18} /> Types d’événements
          </button>
        </div>
        <button
          type="button"
          className="cal-primary"
          onClick={() => create()}
          disabled={loading}
        >
          <Plus size={19} /> Nouvel événement
        </button>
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
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">Tous les types</option>
                {types.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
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
                            style={
                              {
                                "--cal-kind": calendarType(types, event.kind)
                                  .color,
                              } as CSSProperties
                            }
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
                {
                  <button
                    className="cal-icon"
                    type="button"
                    aria-label="Ajouter un événement ce jour"
                    onClick={() => create()}
                  >
                    <Plus size={21} />
                  </button>
                }
              </header>
              {selectedEvents.length ? (
                selectedEvents.map((event) => (
                  <EventCard
                    key={event.id}
                    event={event}
                    catalog={catalog}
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
                          catalog={catalog}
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
          key="event"
          title={dialog.event ? "Modifier l’événement" : "Nouvel événement"}
          onClose={close}
        >
          <EventForm
            key={dialog.event?.id ?? dialog.day}
            event={dialog.event}
            day={dialog.day}
            catalog={catalog}
            pages={pages}
            spaces={spaces}
            files={files}
            libraryStatus={libraryStatus}
            onUpload={(added) => setFiles((old) => [...added, ...old])}
            onUploading={setUploading}
            onSaveType={saveType}
            busy={busy || uploading}
            error={error}
            onSave={save}
            onDelete={remove}
            onClose={close}
          />
        </CalendarDialog>
      )}
      {dialog?.type === "search" && (
        <CalendarDialog
          key="search"
          title="Recherche d’événements"
          onClose={close}
          search
        >
          <CalendarSearch
            catalog={catalog}
            pages={pages}
            spaces={spaces}
            files={files}
            libraryStatus={libraryStatus}
            onOpen={(event) => {
              select(eventDays(event)[0]);
              open(event);
            }}
          />
        </CalendarDialog>
      )}
      {dialog?.type === "types" && (
        <CalendarDialog key="types" title="Types d’événements" onClose={close}>
          <CalendarTypes types={types} onSave={saveType} />
        </CalendarDialog>
      )}
    </main>
  );
}
