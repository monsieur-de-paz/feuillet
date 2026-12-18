import { Repeat2 } from "lucide-react";
import { Select } from "./Select";
import { type CalendarRecurrence } from "./calendar-dates";
const days = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const weekDay = (day: string) =>
  ((new Date(day + "T12:00:00").getDay() + 6) % 7) + 1;
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
export function CalendarRecurrenceEditor({
  value,
  start,
  onChange,
}: {
  value: CalendarRecurrence | null;
  start: string;
  onChange: (value: CalendarRecurrence | null) => void;
}) {
  const first = weekDay(start) || 1;
  return (
    <section className="cal-recurrence-editor">
      <label className="cal-recurrence-select">
        <span>
          <Repeat2 size={16} /> Répéter
        </span>
        <Select
          aria-label="Répéter"
          value={value?.frequency ?? "never"}
          onChange={(event) => {
            const frequency = event.target.value as
              CalendarRecurrence["frequency"] | "never";
            if (frequency === "never") onChange(null);
            else
              onChange({
                ...value,
                frequency,
                interval: value?.interval ?? 1,
                weekdays:
                  frequency === "weekly"
                    ? value?.weekdays.length
                      ? value.weekdays
                      : [first]
                    : [],
                until: value?.until ?? null,
                count: value?.count ?? null,
                timeZone: value?.timeZone ?? zone(),
              });
          }}
        >
          <option value="never">Jamais</option>
          <option value="daily">Tous les jours</option>
          <option value="weekly">Toutes les semaines</option>
          <option value="monthly">Tous les mois</option>
          <option value="yearly">Tous les ans</option>
        </Select>
      </label>
      {value && (
        <div className="cal-recurrence-options">
          <label className="cal-repeat-interval">
            Tous les{" "}
            <input
              type="number"
              aria-label="Intervalle de répétition"
              required
              min={1}
              max={365}
              value={value.interval}
              onChange={(event) =>
                onChange({ ...value, interval: Number(event.target.value) })
              }
            />
            <span>
              {
                {
                  daily: "jour(s)",
                  weekly: "semaine(s)",
                  monthly: "mois",
                  yearly: "an(s)",
                }[value.frequency]
              }
            </span>
          </label>
          {value.frequency === "weekly" && (
            <div className="cal-repeat-days" aria-label="Jours de répétition">
              {days.map((day, index) => {
                const number = index + 1;
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={day}
                    aria-pressed={
                      number === first || value.weekdays.includes(number)
                    }
                    disabled={number === first}
                    onClick={() =>
                      onChange({
                        ...value,
                        weekdays: value.weekdays.includes(number)
                          ? value.weekdays.filter((item) => item !== number)
                          : [...value.weekdays, number],
                      })
                    }
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          )}
          <label>
            Fin de la répétition
            <Select
              aria-label="Fin de la répétition"
              value={
                value.until !== null
                  ? "date"
                  : value.count !== null
                    ? "count"
                    : "never"
              }
              onChange={(event) =>
                onChange({
                  ...value,
                  until: event.target.value === "date" ? start : null,
                  count: event.target.value === "count" ? 10 : null,
                })
              }
            >
              <option value="never">Jamais</option>
              <option value="date">À une date précise</option>
              <option value="count">Après un nombre de répétitions</option>
            </Select>
          </label>
          {value.until !== null && (
            <label>
              Date de fin
              <input
                required
                type="date"
                min={start}
                value={value.until}
                onChange={(event) =>
                  onChange({ ...value, until: event.target.value })
                }
              />
            </label>
          )}
          {value.count !== null && (
            <label>
              Nombre d’occurrences
              <input
                required
                type="number"
                min={1}
                max={10000}
                value={value.count}
                onChange={(event) =>
                  onChange({ ...value, count: Number(event.target.value) })
                }
              />
            </label>
          )}
          {(value.frequency === "monthly" || value.frequency === "yearly") && (
            <small>
              Les dates inexistantes dans un mois ou une année sont ignorées.
            </small>
          )}
        </div>
      )}
    </section>
  );
}
