export type CalendarKind = string;
export type CalendarType = {
  id: string;
  label: string;
  color: string;
  revision: number;
};
export type CalendarClass = {
  id: string;
  label: string;
  school: string;
  school_year: number;
};
export type CalendarLink = { label: string; url: string };
export type CalendarRecurrence = {
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  weekdays: number[];
  until: string | null;
  count: number | null;
  timeZone: string;
};
export type CalendarEvent = {
  id: string;
  revision: number;
  title: string;
  kind: CalendarKind;
  start: string;
  end: string;
  allDay: boolean;
  location: string;
  description: string;
  public: boolean;
  pageIds: string[];
  classIds: string[];
  fileIds: string[];
  links: CalendarLink[];
  recurrence?: CalendarRecurrence | null;
  excluded?: string[];
  updatedAt?: string;
};
export type EventDraft = Omit<CalendarEvent, "id" | "revision"> & {
  id?: string;
  revision?: number;
};
export type CalendarCatalog = {
  events: CalendarEvent[];
  types: CalendarType[];
  schoolEnabled: boolean;
  classes: CalendarClass[];
};
export const defaultCalendarType: CalendarType = {
  id: "event",
  label: "Événement",
  color: "#638ddb",
  revision: 0,
};
export function calendarType(types: CalendarType[], id: string) {
  return types.find((type) => type.id === id) ?? defaultCalendarType;
}
export function calendarNormalize(text: string) {
  return text
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}
export function classLabel(item: CalendarClass) {
  return [
    item.label,
    item.school,
    item.school_year ? `${item.school_year}–${item.school_year + 1}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function dayKey(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export const localDay = (key: string) => new Date(key + "T12:00:00");
export function shiftDay(key: string, days: number) {
  const local = localDay(key);
  local.setDate(local.getDate() + days);
  return dayKey(local);
}
export function monthGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const leading = (first.getDay() + 6) % 7;
  const beginning = shiftDay(dayKey(first), -leading);
  const length = new Date(
    month.getFullYear(),
    month.getMonth() + 1,
    0,
  ).getDate();
  const cells = Math.ceil((leading + length) / 7) * 7;
  return Array.from({ length: cells }, (_, index) =>
    shiftDay(beginning, index),
  );
}
export function eventDays(event: CalendarEvent) {
  return event.allDay
    ? [event.start, shiftDay(event.end, -1)]
    : [
        dayKey(new Date(event.start)),
        dayKey(new Date(new Date(event.end).getTime() - 1)),
      ];
}
export function onDay(event: CalendarEvent, day: string) {
  const [first, last] = eventDays(event);
  return first <= day && day <= last;
}
export function dateTimeLocal(day: string, time: string) {
  const date = new Date(day + "T" + time + ":00");
  if (!Number.isFinite(date.getTime()))
    throw new Error("Date ou heure invalide.");
  if (dayKey(date) !== day || localTime(date) !== time)
    throw new Error(
      "Cette heure n’existe pas ce jour-là dans le fuseau horaire de ton appareil.",
    );
  return date.toISOString().replace(".000Z", "Z");
}
export function localTime(date: Date) {
  return (
    String(date.getHours()).padStart(2, "0") +
    ":" +
    String(date.getMinutes()).padStart(2, "0")
  );
}
export function eventTime(event: CalendarEvent) {
  if (event.allDay) return "Toute la journée";
  const start = new Date(event.start),
    end = new Date(event.end);
  return dayKey(start) === dayKey(end)
    ? localTime(start) + " – " + localTime(end)
    : new Intl.DateTimeFormat("fr-FR", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }).format(start) +
        " → " +
        new Intl.DateTimeFormat("fr-FR", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }).format(end);
}
