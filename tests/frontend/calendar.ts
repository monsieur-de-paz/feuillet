import assert from "node:assert/strict";
import {
  dayKey,
  shiftDay,
  monthGrid,
  eventDays,
  onDay,
  dateTimeLocal,
  type CalendarEvent,
} from "../../frontend/src/calendar-dates";
process.env.TZ = "Europe/Paris";
assert.equal(dateTimeLocal("2027-01-19", "08:30"), "2027-01-19T07:30:00Z");
assert.equal(dateTimeLocal("2027-07-19", "08:30"), "2027-07-19T06:30:00Z");
assert.throws(() => dateTimeLocal("2027-03-28", "02:30"));
assert.equal(shiftDay("2028-02-28", 1), "2028-02-29");
assert.equal(shiftDay("2028-02-29", 1), "2028-03-01");
const cells = monthGrid(new Date(2028, 1, 1));
assert.equal(cells.length, 35);
assert.equal(cells[0], "2028-01-31");
assert.equal(dayKey(new Date(2028, 1, 29)), cells[29]);
const allDay: CalendarEvent = {
  id: "a",
  revision: 1,
  title: "Épreuve",
  allDay: true,
  start: "2027-01-19",
  end: "2027-01-21",
  kind: "assessment",
  location: "",
  description: "",
  public: true,
  pageIds: [], classIds: [], fileIds: [], links: [],
};
assert.ok(onDay(allDay, "2027-01-20"));
assert.ok(!onDay(allDay, "2027-01-21"));
const timed = {
  ...allDay,
  allDay: false,
  start: "2027-01-19T23:00:00Z",
  end: "2027-01-20T23:00:00Z",
};
assert.deepEqual(eventDays(timed), ["2027-01-20", "2027-01-20"]);
console.log(
  "Calendar: Monday-first month grid, leap dates, DST, local time and exclusive end dates passed.",
);
