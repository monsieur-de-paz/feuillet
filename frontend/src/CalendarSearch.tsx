import { useMemo, useRef, useState, type CSSProperties } from "react";
import { CalendarDays, ChevronRight, Search, SearchX, X } from "lucide-react";
import {
  calendarNormalize,
  calendarType,
  classLabel,
  eventDays,
  eventTime,
  localDay,
  type CalendarCatalog,
  type CalendarEvent,
} from "./calendar-dates";
import { calendarRepeatLabel } from "./calendar-recurrence";
import type { FileRecord, Page, Space } from "./types";
import { calendarPagePath } from "./CalendarResources";

type Group = "none" | "date" | "type" | "color" | "class";
const dateFormatter = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });

export function CalendarSearch({
  catalog,
  pages,
  spaces,
  files,
  libraryStatus,
  onOpen,
}: {
  catalog: CalendarCatalog;
  pages: Page[];
  spaces: Space[];
  files: FileRecord[];
  libraryStatus: "loading" | "ready" | "error";
  onOpen: (event: CalendarEvent) => void;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [color, setColor] = useState("all");
  const [classId, setClassId] = useState("all");
  const [sort, setSort] = useState("date-asc");
  const [group, setGroup] = useState<Group>("none");
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const colors = [...new Set(catalog.types.map((item) => item.color))];
  const terms = calendarNormalize(query).trim().split(/\s+/).filter(Boolean);
  const index = useMemo(
    () =>
      catalog.events.map((event) => {
        const kind = calendarType(catalog.types, event.kind);
        const associatedPages = pages.filter((item) =>
          event.pageIds.includes(item.id),
        );
        const associatedClasses = catalog.classes.filter((item) =>
          event.classIds.includes(item.id),
        );
        const associatedFiles = files.filter((item) =>
          event.fileIds.includes(item.id),
        );
        const text = calendarNormalize(
          [
            event.title,
            event.description,
            event.location,
            kind.label,
            kind.color,
            event.recurrence
              ? `Récurrent ${calendarRepeatLabel(event.recurrence)}`
              : "",
            ...eventDays(event),
            ...event.links.flatMap((link) => [link.label, link.url]),
            ...associatedPages.map(
              (page) =>
                `${page.title} ${calendarPagePath(page, pages, spaces)}`,
            ),
            ...associatedClasses.map(classLabel),
            ...associatedFiles.map(
              (file) => `${file.name} ${file.description ?? ""}`,
            ),
          ].join(" "),
        );
        return { event, kind, text, associatedClasses };
      }),
    [catalog, pages, spaces, files],
  );
  const visible = index
    .filter(
      (row) =>
        (type === "all" || row.event.kind === type) &&
        (color === "all" || row.kind.color === color) &&
        (classId === "all" ||
          (classId === "none"
            ? !row.associatedClasses.length
            : row.event.classIds.includes(classId))) &&
        terms.every((term) => row.text.includes(term)),
    )
    .sort((a, b) => {
      const byDate =
        eventDays(a.event)[0].localeCompare(eventDays(b.event)[0]) ||
        a.event.start.localeCompare(b.event.start);
      const byName = a.event.title.localeCompare(b.event.title, "fr");
      return sort === "name-asc"
        ? byName || byDate
        : sort === "name-desc"
          ? -byName || byDate
          : sort === "date-desc"
            ? -byDate || byName
            : byDate || byName;
    });
  const groups = new Map<
    string,
    { label: string; color?: string; rows: typeof visible }
  >();
  for (const row of visible) {
    let keys: { id: string; label: string; color?: string }[];
    if (group === "type")
      keys = [
        { id: row.kind.id, label: row.kind.label, color: row.kind.color },
      ];
    else if (group === "color")
      keys = [
        {
          id: row.kind.color,
          label: row.kind.color.toUpperCase(),
          color: row.kind.color,
        },
      ];
    else if (group === "date") {
      const day = eventDays(row.event)[0];
      keys = [{ id: day, label: dateFormatter.format(localDay(day)) }];
    } else if (group === "class")
      keys = row.associatedClasses.length
        ? row.associatedClasses.map((item) => ({
            id: item.id,
            label: classLabel(item),
          }))
        : [{ id: "none", label: "Sans classe" }];
    else keys = [{ id: "all", label: "" }];
    for (const key of keys) {
      let section = groups.get(key.id);
      if (!section) {
        section = { label: key.label, color: key.color, rows: [] };
        groups.set(key.id, section);
      }
      section.rows.push(row);
    }
  }
  function navigation(event: React.KeyboardEvent) {
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    const buttons = Array.from(
      resultsRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      index < 0
        ? event.key === "ArrowDown"
          ? 0
          : buttons.length - 1
        : index + (event.key === "ArrowDown" ? 1 : -1);
    event.preventDefault();
    (buttons[next] ?? inputRef.current)?.focus();
  }
  return (
    <div className="cal-spotlight">
      <div className="cal-spotlight-field" role="search">
        <Search size={25} />
        <input
          ref={inputRef}
          data-calendar-autofocus
          aria-label="Rechercher dans les événements"
          placeholder="Rechercher un événement…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && visible.length) {
              event.preventDefault();
              onOpen(visible[0].event);
            } else navigation(event);
          }}
        />
        {query && (
          <button
            className="cal-icon"
            aria-label="Effacer la recherche"
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
      </div>
      <div className="cal-search-controls">
        <label>
          Type
          <select
            aria-label="Type"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="all">Tous les types</option>
            {catalog.types.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Couleur
          <select
            aria-label="Couleur"
            value={color}
            onChange={(event) => setColor(event.target.value)}
          >
            <option value="all">Toutes les couleurs</option>
            {colors.map((item) => (
              <option key={item} value={item}>
                {catalog.types
                  .filter((type) => type.color === item)
                  .map((type) => type.label)
                  .join(", ")}{" "}
                · {item.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        {catalog.schoolEnabled && (
          <label>
            Classe
            <select
              aria-label="Classe"
              value={classId}
              onChange={(event) => setClassId(event.target.value)}
            >
              <option value="all">Toutes les classes</option>
              <option value="none">Sans classe</option>
              {catalog.classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {classLabel(item)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Trier
          <select
            aria-label="Trier"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="date-asc">Date croissante</option>
            <option value="date-desc">Date décroissante</option>
            <option value="name-asc">Nom de A à Z</option>
            <option value="name-desc">Nom de Z à A</option>
          </select>
        </label>
        <label>
          Grouper
          <select
            aria-label="Grouper"
            value={group}
            onChange={(event) => setGroup(event.target.value as Group)}
          >
            <option value="none">Sans groupe</option>
            <option value="date">Date</option>
            <option value="type">Type</option>
            <option value="color">Couleur</option>
            {catalog.schoolEnabled && <option value="class">Classe</option>}
          </select>
        </label>
      </div>
      <div className="cal-search-count" role="status">
        {visible.length} événement{visible.length !== 1 ? "s" : ""}
        {terms.length > 0 &&
          libraryStatus === "loading" &&
          " · Recherche dans les fichiers…"}
        {terms.length > 0 &&
          libraryStatus === "error" &&
          " · Bibliothèque indisponible"}
      </div>
      <div
        className="cal-search-results"
        ref={resultsRef}
        onKeyDown={navigation}
      >
        {visible.length ? (
          [...groups.entries()].map(([id, section]) => (
            <section key={id}>
              {section.label && (
                <h3>
                  {section.color && (
                    <i style={{ backgroundColor: section.color }} />
                  )}{" "}
                  {section.label}
                </h3>
              )}
              {section.rows.map(({ event, kind, associatedClasses }) => (
                <button
                  key={event.id}
                  type="button"
                  className="cal-search-result"
                  style={{ "--cal-kind": kind.color } as CSSProperties}
                  onClick={() => onOpen(event)}
                >
                  <span className="cal-search-icon">
                    <CalendarDays size={21} />
                  </span>
                  <span className="cal-search-text">
                    <strong>{event.title}</strong>
                    <small>
                      {dateFormatter.format(localDay(eventDays(event)[0]))} ·{" "}
                      {eventTime(event)} · {kind.label}
                      {event.recurrence
                        ? ` · ${calendarRepeatLabel(event.recurrence)}`
                        : ""}
                      {associatedClasses.length
                        ? ` · ${associatedClasses.map((item) => item.label).join(", ")}`
                        : ""}
                      {event.location ? ` · ${event.location}` : ""}
                    </small>
                  </span>
                  <ChevronRight size={19} />
                </button>
              ))}
            </section>
          ))
        ) : (
          <div className="calendar-empty">
            <SearchX size={28} />
            <p>Aucun événement ne correspond à la recherche.</p>
          </div>
        )}
      </div>
    </div>
  );
}
