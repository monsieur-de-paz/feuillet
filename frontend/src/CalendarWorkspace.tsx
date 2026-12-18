import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type CSSProperties,
} from "react";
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
  Repeat2,
  CalendarRange,
  Calendar,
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
  shiftDay,
  eventTime,
  type CalendarEvent,
  type EventDraft,
  type CalendarCatalog,
  type CalendarType,
} from "./calendar-dates";
import { CalendarTimeGrid } from "./CalendarTimeGrid";
import {
  calendarInstances,
  weekDays,
  moveCalendarEvent,
  type CalendarInstance,
  type CalendarDrop,
} from "./calendar-recurrence";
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
  onDrag,
  onDragEnd,
}: {
  event: CalendarInstance;
  catalog: CalendarCatalog;
  onClick: () => void;
  onDrag: (event: DragEvent) => void;
  onDragEnd: () => void;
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
      draggable
      onDragStart={onDrag}
      onDragEnd={onDragEnd}
    >
      <span className="calendar-event-stripe" aria-hidden="true" />
      <span className="calendar-event-text">
        <span className="calendar-event-type">
          {type.label}
          {event.recurrence && <Repeat2 size={12} />}
        </span>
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
  const [view, setView] = useState<"month" | "week" | "day" | "agenda">(
    "month",
  );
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
    | {
        type: "event";
        event?: CalendarEvent;
        day: string;
        minutes?: number;
        occurrenceDay?: string;
      }
    | { type: "types" | "search" }
    | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [lastChanges, setLastChanges] = useState<Record<string, string>>({});
  const drag = useRef<{ event: CalendarInstance; anchor: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [dropDay, setDropDay] = useState<string | null>(null);
  const days = useMemo(() => monthGrid(month), [month]);
  const monthFirst = dayKey(
    new Date(month.getFullYear(), month.getMonth(), 1, 12),
  );
  const monthLast = dayKey(
    new Date(month.getFullYear(), month.getMonth() + 1, 0, 12),
  );
  const timelineDays = view === "week" ? weekDays(selected) : [selected];
  const range =
    view === "month"
      ? days
      : view === "agenda"
        ? [monthFirst, monthLast]
        : timelineDays;
  const instances = useMemo(
    () => calendarInstances(events, range[0], range[range.length - 1]),
    [events, range[0], range[range.length - 1]],
  );
  const filtered = instances.filter(
    (event) => filter === "all" || event.kind === filter,
  );
  const selectedEvents = filtered.filter((event) => onDay(event, selected));
  const agenda = filtered.filter((event) => {
    const [start, end] = eventDays(event);
    return start <= monthLast && end >= monthFirst;
  });
  const agendaGroups = new Map<string, CalendarInstance[]>();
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
  function navigate(amount: number) {
    if (view === "week" || view === "day") {
      select(shiftDay(selected, amount * (view === "week" ? 7 : 1)));
      return;
    }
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
  function open(event: CalendarEvent | CalendarInstance) {
    setError("");
    const occurrenceDay =
      "occurrenceDay" in event ? event.occurrenceDay : undefined;
    setDialog({
      type: "event",
      event,
      day: eventDays(event)[0],
      occurrenceDay,
    });
  }
  function create(day = selected, minutes?: number) {
    setError("");
    setDialog({ type: "event", day, minutes });
  }
  function editSeries() {
    if (dialog?.type !== "event" || !dialog.event) return;
    const event = events.find((item) => item.id === dialog.event?.id);
    if (event) setDialog({ type: "event", event, day: eventDays(event)[0] });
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
  function note(day: string, stamp?: string) {
    setLastChanges((old) => ({
      ...old,
      [day]: stamp ?? new Date().toISOString(),
    }));
  }
  function lastModified(day: string) {
    const stamps = instances
      .filter((event) => onDay(event, day))
      .flatMap((event) => (event.updatedAt ? [event.updatedAt] : []));
    if (lastChanges[day]) stamps.push(lastChanges[day]);
    const latest = stamps.sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    return latest ? (
      <small className="cal-last-modified" role="status">
        Dernière modif. le{" "}
        {new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" }).format(
          new Date(latest),
        )}{" "}
        à{" "}
        {new Intl.DateTimeFormat("fr-FR", { timeStyle: "short" }).format(
          new Date(latest),
        )}
      </small>
    ) : null;
  }
  async function persist(draft: EventDraft, occurrenceDay?: string) {
    const result = await api<{ event: CalendarEvent; series?: CalendarEvent }>(
      occurrenceDay ? "calendar_occurrence_save" : "calendar_save",
      { ...draft, occurrenceDay },
    );
    const { event, series } = result;
    setCatalog((previous) => ({
      ...previous,
      events: [
        ...previous.events.filter(
          (item) => item.id !== event.id && item.id !== series?.id,
        ),
        ...(series ? [series] : []),
        event,
      ],
    }));
    if (filter !== "all" && filter !== event.kind) setFilter("all");
    const first = eventDays(event)[0];
    select(first);
    note(first, event.updatedAt);
    setDialog(null);
  }
  function save(draft: EventDraft) {
    void action(() =>
      persist(
        draft,
        dialog?.type === "event" ? dialog.occurrenceDay : undefined,
      ),
    );
  }
  function remove(event: CalendarEvent) {
    void action(async () => {
      const occurrenceDay =
        dialog?.type === "event" ? dialog.occurrenceDay : undefined;
      const result = await api<{ series?: CalendarEvent }>(
        occurrenceDay ? "calendar_occurrence_delete" : "calendar_delete",
        { id: event.id, revision: event.revision, occurrenceDay },
      );
      setCatalog((previous) => ({
        ...previous,
        events: [
          ...previous.events.filter((item) => item.id !== event.id),
          ...(result.series ? [result.series] : []),
        ],
      }));
      note(eventDays(event)[0], result.series?.updatedAt);
      setDialog(null);
    });
  }
  function beginDrag(e: DragEvent, event: CalendarInstance, anchor: string) {
    if (busy) {
      e.preventDefault();
      return;
    }
    drag.current = { event, anchor };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", event.title);
    setDragging(true);
  }
  function endDrag() {
    drag.current = null;
    setDragging(false);
    setDropDay(null);
  }
  function drop(e: DragEvent, target: CalendarDrop) {
    if (!drag.current) return;
    e.preventDefault();
    e.stopPropagation();
    const { event, anchor } = drag.current;
    endDrag();
    void action(async () => {
      const changes = moveCalendarEvent(event, anchor, target);
      if (
        changes.start === event.start &&
        changes.end === event.end &&
        changes.allDay === event.allDay
      )
        return;
      await persist(
        {
          ...event,
          ...changes,
          recurrence: event.occurrenceDay ? null : event.recurrence,
        },
        event.occurrenceDay,
      );
      note(anchor);
    });
  }
  const rangeName =
    view === "week"
      ? `${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(localDay(timelineDays[0]))} – ${new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(localDay(timelineDays[6]))}`
      : view === "day"
        ? dayName.format(localDay(selected))
        : monthName.format(month);
  const periodName =
    view === "week" ? "Semaine" : view === "day" ? "Jour" : "Mois";
  function dayPanel() {
    return (
      <aside className="calendar-day-panel">
        <header>
          <div>
            <h3>{dayName.format(localDay(selected))}</h3>
            <span>
              {selectedEvents.length} événement
              {selectedEvents.length !== 1 ? "s" : ""}
            </span>
          </div>
          <button
            className="cal-icon"
            type="button"
            aria-label="Ajouter un événement ce jour"
            onClick={() => create()}
          >
            <Plus size={21} />
          </button>
        </header>
        {selectedEvents.length ? (
          selectedEvents.map((event) => (
            <EventCard
              key={event.instanceKey}
              event={event}
              catalog={catalog}
              onClick={() => open(event)}
              onDrag={(e) => beginDrag(e, event, selected)}
              onDragEnd={endDrag}
            />
          ))
        ) : (
          <div className="calendar-empty">
            <CalendarDays size={24} />
            <p>Aucun événement ce jour.</p>
          </div>
        )}
        {lastModified(selected)}
      </aside>
    );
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
      {!dialog && error && (
        <p className="calendar-error" role="alert">
          {error}
        </p>
      )}
      <section className="calendar-board" aria-label="Calendrier">
        <div className="calendar-toolbar">
          <div className="calendar-month-navigation">
            <button
              className="cal-icon"
              type="button"
              aria-label={`${periodName} ${view === "week" ? "précédente" : "précédent"}`}
              onClick={() => navigate(-1)}
            >
              <ChevronLeft size={20} />
            </button>
            <h2 title={rangeName}>{rangeName}</h2>
            <button
              className="cal-icon"
              type="button"
              aria-label={`${periodName} ${view === "week" ? "suivante" : "suivant"}`}
              onClick={() => navigate(1)}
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
                aria-pressed={view === "week"}
                onClick={() => setView("week")}
              >
                <CalendarRange size={17} /> Semaine
              </button>
              <button
                type="button"
                aria-pressed={view === "day"}
                onClick={() => setView("day")}
              >
                <Calendar size={17} /> Jour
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
                      data-drop={dropDay === day}
                      data-day={day}
                      onDragOver={(e) => {
                        if (drag.current) {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setDropDay(day);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node))
                          setDropDay(null);
                      }}
                      onDrop={(e) => drop(e, { day })}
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
                            key={event.instanceKey}
                            draggable
                            onDragStart={(e) => beginDrag(e, event, day)}
                            onDragEnd={endDrag}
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
                            {event.recurrence && <Repeat2 size={12} />}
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
            {dayPanel()}
          </div>
        ) : view === "week" || view === "day" ? (
          <div className="calendar-main cal-timeline-main">
            <CalendarTimeGrid
              days={timelineDays}
              selected={selected}
              events={filtered}
              types={types}
              dragging={dragging}
              onSelect={select}
              onCreate={create}
              onOpen={open}
              onDrag={beginDrag}
              onDragEnd={endDrag}
              onDrop={drop}
            />
            {dayPanel()}
          </div>
        ) : (
          <div className="calendar-agenda">
            {agendaGroups.size ? (
              [...agendaGroups]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([day, items]) => (
                  <section
                    key={day}
                    data-day={day}
                    data-drop={dropDay === day}
                    onDragOver={(e) => {
                      if (drag.current) {
                        e.preventDefault();
                        setDropDay(day);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node))
                        setDropDay(null);
                    }}
                    onDrop={(e) => drop(e, { day })}
                  >
                    <h3>{dayName.format(localDay(day))}</h3>
                    <div>
                      {items.map((event) => (
                        <EventCard
                          key={event.instanceKey}
                          event={event}
                          catalog={catalog}
                          onClick={() => open(event)}
                          onDrag={(e) => beginDrag(e, event, day)}
                          onDragEnd={endDrag}
                        />
                      ))}
                    </div>
                    {lastModified(day)}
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
            key={
              (dialog.event?.id ?? dialog.day) +
              ":" +
              (dialog.occurrenceDay ?? "series")
            }
            event={dialog.event}
            day={dialog.day}
            minutes={dialog.minutes}
            occurrence={!!dialog.occurrenceDay}
            onEditSeries={editSeries}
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
