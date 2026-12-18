import {
  dayKey,
  eventDays,
  localDay,
  localTime,
  dateTimeLocal,
  shiftDay,
  type CalendarEvent,
  type CalendarRecurrence,
} from "./calendar-dates";

export type CalendarInstance = CalendarEvent & {
  occurrenceDay?: string;
  instanceKey: string;
};
export type CalendarDrop = { day: string; minutes?: number; allDay?: boolean };
const DAY = 86400000;
const numberOfDay = (day: string) => Date.parse(day + "T00:00:00Z") / DAY;
const dayOfNumber = (number: number) =>
  new Date(number * DAY).toISOString().slice(0, 10);
export const dayDifference = (from: string, to: string) =>
  numberOfDay(to) - numberOfDay(from);
const weekday = (day: string) =>
  ((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;
export function weekDays(day: string) {
  const monday = shiftDay(day, 1 - weekday(day));
  return Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
}
const zoneFormatters = new Map<string, Intl.DateTimeFormat>();
function zoneParts(date: Date, zone: string) {
  let formatter = zoneFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    zoneFormatters.set(zone, formatter);
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value]),
  );
  return {
    day: `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
}
function zoneDate(day: string, time: string, zone: string) {
  const wall = Date.parse(`${day}T${time}Z`);
  let value = wall;
  for (let i = 0; i < 4; i++) {
    const converted = zoneParts(new Date(value), zone);
    const delta = wall - Date.parse(`${converted.day}T${converted.time}Z`);
    if (!delta) {
      for (const offset of [7200000, 3600000, 1800000]) {
        const earlier = zoneParts(new Date(value - offset), zone);
        if (earlier.day === day && earlier.time === time)
          return new Date(value - offset);
      }
      return new Date(value);
    }
    value += delta;
  }
  return null; // Nonexistent local time during a daylight-saving transition.
}
function validMonth(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.getUTCDate() === day && date.getUTCFullYear() <= 9999
    ? date.toISOString().slice(0, 10)
    : null;
}
function* ruleDays(
  start: string,
  last: string,
  rule: CalendarRecurrence,
  earliest: string,
) {
  const origin = numberOfDay(start),
    end = numberOfDay(last),
    first = numberOfDay(earliest);
  const [year, month, date] = start.split("-").map(Number);
  const monday = origin - weekday(start) + 1;
  // Without a count limit, jump directly near the visible range.
  let index = 0;
  if (rule.count === null) {
    if (rule.frequency === "daily")
      index = Math.max(0, Math.floor((first - origin) / rule.interval));
    if (rule.frequency === "weekly")
      index = Math.max(0, Math.floor((first - monday) / (7 * rule.interval)));
    if (rule.frequency === "monthly") {
      const [y, m] = earliest.split("-").map(Number);
      index = Math.max(
        0,
        Math.floor(((y - year) * 12 + m - month) / rule.interval),
      );
    }
    if (rule.frequency === "yearly")
      index = Math.max(
        0,
        Math.floor((Number(earliest.slice(0, 4)) - year) / rule.interval),
      );
  }
  for (; ; index++) {
    const step = index * rule.interval;
    if (rule.frequency === "daily") {
      const next = origin + step;
      if (next > end) return;
      yield dayOfNumber(next);
    } else if (rule.frequency === "weekly") {
      const next = monday + step * 7;
      if (next > end) return;
      for (const day of rule.weekdays) {
        const value = next + day - 1;
        if (value >= origin && value <= end) yield dayOfNumber(value);
      }
    } else if (rule.frequency === "monthly") {
      const total = month - 1 + step,
        y = year + Math.floor(total / 12),
        m = total % 12;
      if (
        y > 9999 ||
        `${String(y).padStart(4, "0")}-${String(m + 1).padStart(2, "0")}-01` >
          last
      )
        return;
      const candidate = validMonth(y, m, date);
      if (candidate && candidate <= last) yield candidate;
    } else {
      const y = year + step;
      if (y > Number(last.slice(0, 4))) return;
      const candidate = validMonth(y, month - 1, date);
      if (candidate && candidate <= last) yield candidate;
    }
  }
}
export function calendarInstances(
  events: CalendarEvent[],
  first: string,
  last: string,
): CalendarInstance[] {
  const result: CalendarInstance[] = [];
  for (const event of events) {
    const rule = event.recurrence;
    if (!rule) {
      const [start, end] = eventDays(event);
      if (start <= last && end >= first)
        result.push({ ...event, instanceKey: event.id });
      continue;
    }
    const wall = event.allDay
      ? { day: event.start, time: "00:00:00" }
      : zoneParts(new Date(event.start), rule.timeZone);
    const duration = event.allDay
      ? dayDifference(event.start, event.end)
      : new Date(event.end).getTime() - new Date(event.start).getTime();
    const padding = event.allDay ? duration : Math.ceil(duration / DAY) + 2;
    const earliest = shiftDay(first, -padding),
      limit = shiftDay(last, 2);
    const excluded = new Set(event.excluded ?? []);
    let count = 0;
    for (const day of ruleDays(
      wall.day,
      rule.until && rule.until < limit ? rule.until : limit,
      rule,
      earliest,
    )) {
      const start = event.allDay
        ? day
        : day === wall.day
          ? event.start
          : zoneDate(day, wall.time, rule.timeZone)
              ?.toISOString()
              .replace(".000Z", "Z");
      if (!start) continue;
      count++;
      if (rule.count !== null && count > rule.count) break;
      if (day < earliest || excluded.has(day)) continue;
      const end = event.allDay
        ? shiftDay(day, duration)
        : new Date(Date.parse(start) + duration)
            .toISOString()
            .replace(".000Z", "Z");
      const instance = {
        ...event,
        start,
        end,
        occurrenceDay: day,
        instanceKey: event.id + "@" + day,
      };
      const [a, b] = eventDays(instance);
      if (a <= last && b >= first) result.push(instance);
    }
  }
  return result.sort(
    (a, b) =>
      a.start.localeCompare(b.start) || a.title.localeCompare(b.title, "fr"),
  );
}
export function moveCalendarEvent(
  event: CalendarEvent,
  anchor: string,
  target: CalendarDrop,
) {
  const [first, last] = eventDays(event);
  const date = shiftDay(first, dayDifference(anchor, target.day));
  if (
    target.allDay === true ||
    (event.allDay && target.minutes === undefined)
  ) {
    const length = event.allDay
      ? dayDifference(event.start, event.end)
      : dayDifference(first, last) + 1;
    return { start: date, end: shiftDay(date, length), allDay: true };
  }
  let time = event.allDay ? "09:00" : localTime(new Date(event.start));
  const duration = event.allDay
    ? 60 * 60000
    : Date.parse(event.end) - Date.parse(event.start);
  if (target.minutes !== undefined)
    time = `${String(Math.floor(target.minutes / 60)).padStart(2, "0")}:${String(target.minutes % 60).padStart(2, "0")}`;
  const start = dateTimeLocal(date, time);
  return {
    start,
    end: new Date(Date.parse(start) + duration)
      .toISOString()
      .replace(".000Z", "Z"),
    allDay: false,
  };
}
export function calendarRepeatLabel(rule?: CalendarRecurrence | null) {
  if (!rule) return "";
  const words = {
    daily: ["jour", "jours"],
    weekly: ["semaine", "semaines"],
    monthly: ["mois", "mois"],
    yearly: ["an", "ans"],
  };
  return rule.interval === 1
    ? {
        daily: "Chaque jour",
        weekly: "Chaque semaine",
        monthly: "Chaque mois",
        yearly: "Chaque année",
      }[rule.frequency]
    : `Tous les ${rule.interval} ${words[rule.frequency][1]}`;
}
