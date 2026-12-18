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

import { calendarInstances, moveCalendarEvent, weekDays } from "../../frontend/src/calendar-recurrence";
const weekly: CalendarEvent={...timed,start:"2027-03-19T08:00:00Z",end:"2027-03-19T09:00:00Z", recurrence:{frequency:"weekly",interval:1,weekdays:[5],count:4,until:null,timeZone:"Europe/Paris"}};
const march=calendarInstances([weekly],"2027-03-19","2027-04-30");
assert.deepEqual(march.map(item=>item.start),["2027-03-19T08:00:00Z","2027-03-26T08:00:00Z","2027-04-02T07:00:00Z","2027-04-09T07:00:00Z"]);
assert.equal(calendarInstances([{...weekly,excluded:["2027-03-26"]}],"2027-03-19","2027-04-30").length,3);
const monthly:CalendarEvent={...allDay,start:"2027-01-31",end:"2027-02-01",recurrence:{frequency:"monthly",interval:1,weekdays:[],until:null,count:3,timeZone:"Europe/Paris"}};
assert.deepEqual(calendarInstances([monthly],"2027-01-01","2027-06-30").map(item=>item.start),["2027-01-31","2027-03-31","2027-05-31"]);
const everyOther:CalendarEvent={...allDay,recurrence:{frequency:"weekly",interval:2,weekdays:[2,4],until:"2027-02-28",count:null,timeZone:"Europe/Paris"}};
assert.deepEqual(calendarInstances([everyOther],"2027-02-01","2027-02-28").map(item=>item.start),["2027-02-02","2027-02-04","2027-02-16","2027-02-18"]);
assert.deepEqual(weekDays("2027-01-19"),["2027-01-18","2027-01-19","2027-01-20","2027-01-21","2027-01-22","2027-01-23","2027-01-24"]);
assert.deepEqual(moveCalendarEvent(allDay,"2027-01-20",{day:"2027-01-25"}),{start:"2027-01-24",end:"2027-01-26",allDay:true});
assert.deepEqual(moveCalendarEvent(weekly,"2027-03-19",{day:"2027-03-30",minutes:600}),{start:"2027-03-30T08:00:00Z",end:"2027-03-30T09:00:00Z",allDay:false});
console.log("Calendar recurrence: local DST, skipped dates, custom weekdays/intervals, exceptions, week and drag duration passed.");
