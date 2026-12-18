import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from "react";
import { Repeat2 } from "lucide-react";
import {
  calendarType,
  dayKey,
  eventTime,
  localDay,
  localTime,
  onDay,
  shiftDay,
  type CalendarType,
} from "./calendar-dates";
import type { CalendarDrop, CalendarInstance } from "./calendar-recurrence";
const hourHeight = 64;
const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
});
const timeMinutes = (date: Date) =>
  date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
function eventBounds(event: CalendarInstance, day: string) {
  const start = new Date(event.start),
    end = new Date(event.end);
  return {
    start: dayKey(start) < day ? 0 : timeMinutes(start),
    end: dayKey(end) > day ? 1440 : timeMinutes(end),
  };
}
function timedLayout(events: CalendarInstance[], day: string) {
  const rows = events
    .filter((event) => !event.allDay && onDay(event, day))
    .map((event) => ({ event, ...eventBounds(event, day), lane: 0, lanes: 1 }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let cluster: typeof rows = [],
    ends: number[] = [],
    lastEnd = 0;
  function flush() {
    for (const item of cluster) item.lanes = ends.length;
    cluster = [];
    ends = [];
    lastEnd = 0;
  }
  for (const row of rows) {
    if (row.start >= lastEnd && cluster.length) flush();
    let lane = ends.findIndex((end) => end <= row.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = Math.max(row.start + 15, row.end);
    row.lane = lane;
    cluster.push(row);
    lastEnd = Math.max(lastEnd, ends[lane]);
  }
  flush();
  return rows;
}
export function CalendarTimeGrid({
  days,
  selected,
  events,
  types,
  dragging,
  onSelect,
  onCreate,
  onOpen,
  onDrag,
  onDragEnd,
  onDrop,
}: {
  days: string[];
  selected: string;
  events: CalendarInstance[];
  types: CalendarType[];
  dragging: boolean;
  onSelect: (day: string) => void;
  onCreate: (day: string, minutes?: number) => void;
  onOpen: (event: CalendarInstance) => void;
  onDrag: (
    event: DragEvent,
    instance: CalendarInstance,
    anchor: string,
  ) => void;
  onDragEnd: () => void;
  onDrop: (event: DragEvent, target: CalendarDrop) => void;
}) {
  const timeline = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<CalendarDrop | null>(null);
  useEffect(() => {
    if (timeline.current) timeline.current.scrollTop = hourHeight * 7;
  }, [days.length]);
  useEffect(() => {
    if (!dragging) setHover(null);
  }, [dragging]);
  const minutesAt = (event: { clientY: number; currentTarget: HTMLElement }) =>
    clamp(
      Math.round(
        ((event.clientY - event.currentTarget.getBoundingClientRect().top) /
          hourHeight) *
          4,
      ) * 15,
      0,
      1425,
    );
  return (
    <div className="cal-time-scroll" ref={timeline} data-days={days.length}>
      <div
        className="cal-time-inner"
        style={
          {
            "--cal-days": days.length,
            "--cal-hour-height": hourHeight + "px",
          } as CSSProperties
        }
      >
        <div className="cal-time-top">
          <div className="cal-time-head">
            <span />{" "}
            {days.map((day) => (
              <button
                type="button"
                key={day}
                aria-pressed={selected === day}
                aria-current={day === dayKey(new Date()) ? "date" : undefined}
                onClick={() => onSelect(day)}
              >
                {dayFormat.format(localDay(day))}
              </button>
            ))}
          </div>
          <div className="cal-all-day">
            <span>Journée</span>
            {days.map((day) => (
              <div
                key={day}
                className="cal-all-day-cell"
                data-day={day}
                data-drop={hover?.day === day && hover.allDay === true}
                onClick={() => onCreate(day)}
                onDragOver={(event) => {
                  if (dragging) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setHover({ day, allDay: true });
                  }
                }}
                onDragLeave={(event) => {
                  if (
                    !event.currentTarget.contains(event.relatedTarget as Node)
                  )
                    setHover(null);
                }}
                onDrop={(event) => {
                  setHover(null);
                  onDrop(event, { day, allDay: true });
                }}
              >
                {events
                  .filter((event) => event.allDay && onDay(event, day))
                  .map((event) => (
                    <button
                      type="button"
                      key={event.instanceKey}
                      className="calendar-event-chip"
                      draggable
                      onDragStart={(e) => onDrag(e, event, day)}
                      onDragEnd={onDragEnd}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(event);
                      }}
                      style={
                        {
                          "--cal-kind": calendarType(types, event.kind).color,
                        } as CSSProperties
                      }
                      title={event.title}
                    >
                      <i />
                      <span>{event.title}</span>
                      {event.recurrence && <Repeat2 size={12} />}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </div>
        <div className="cal-time-body">
          <div className="cal-time-hours">
            {Array.from({ length: 24 }, (_, hour) => (
              <span key={hour}>{String(hour).padStart(2, "0")}:00</span>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={day}
              className="cal-time-column"
              data-day={day}
              aria-label={`Horaires du ${day}`}
              onClick={(event) => onCreate(day, minutesAt(event))}
              onDragOver={(event) => {
                if (dragging) {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  const minutes = minutesAt(event);
                  setHover((old) =>
                    old?.day === day && old.minutes === minutes
                      ? old
                      : { day, minutes },
                  );
                }
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node))
                  setHover(null);
              }}
              onDrop={(event) => {
                const minutes = minutesAt(event);
                setHover(null);
                onDrop(event, { day, minutes });
              }}
            >
              {timedLayout(events, day).map(
                ({ event, start, end, lane, lanes }) => (
                  <button
                    type="button"
                    key={event.instanceKey}
                    className="cal-time-event"
                    draggable
                    onDragStart={(e) => onDrag(e, event, day)}
                    onDragEnd={onDragEnd}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(event);
                    }}
                    style={
                      {
                        "--cal-kind": calendarType(types, event.kind).color,
                        top: `${(start / 1440) * 100}%`,
                        height: `${(Math.max(15, end - start) / 1440) * 100}%`,
                        left: `${(lane / lanes) * 100}%`,
                        width: `${100 / lanes}%`,
                      } as CSSProperties
                    }
                    title={`${event.title} · ${eventTime(event)}`}
                  >
                    <span>{event.title}</span>
                    {end - start >= 30 && <small>{eventTime(event)}</small>}
                    {event.recurrence && <Repeat2 size={13} />}
                  </button>
                ),
              )}
              {hover?.day === day && hover.minutes !== undefined && (
                <div
                  className="cal-time-drop"
                  style={{ top: `${(hover.minutes / 1440) * 100}%` }}
                >
                  <span>
                    {String(Math.floor(hover.minutes / 60)).padStart(2, "0")}:
                    {String(hover.minutes % 60).padStart(2, "0")}
                  </span>
                </div>
              )}
              {day === dayKey(new Date()) && (
                <div
                  className="cal-time-now"
                  style={{ top: `${(timeMinutes(new Date()) / 1440) * 100}%` }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
