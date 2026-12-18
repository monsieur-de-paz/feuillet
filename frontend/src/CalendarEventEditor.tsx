import { useState } from "react";
import { Check, ChevronDown, Plus, Repeat2, Trash2, X } from "lucide-react";
import {
  CalendarFiles,
  CalendarLinks,
  CalendarPages,
} from "./CalendarResources";
import { CalendarRecurrenceEditor } from "./CalendarRecurrenceEditor";
import { CalendarTypeEditor, type SaveCalendarType } from "./CalendarTypes";
import {
  calendarType,
  classLabel,
  dayKey,
  shiftDay,
  dateTimeLocal,
  localTime,
  type CalendarEvent,
  type CalendarRecurrence,
  type EventDraft,
  type CalendarCatalog,
} from "./calendar-dates";
import type { FileRecord, Page, Space } from "./types";
export function EventForm({
  event,
  day,
  minutes,
  occurrence,
  onEditSeries,
  catalog,
  pages,
  spaces,
  files,
  libraryStatus,
  onUpload,
  onUploading,
  onSaveType,
  busy,
  error,
  onSave,
  onDelete,
  onClose,
}: {
  event?: CalendarEvent;
  day: string;
  minutes?: number;
  occurrence?: boolean;
  onEditSeries?: () => void;
  catalog: CalendarCatalog;
  pages: Page[];
  spaces: Space[];
  files: FileRecord[];
  libraryStatus: "loading" | "ready" | "error";
  onUpload: (files: FileRecord[]) => void;
  onUploading: (busy: boolean) => void;
  onSaveType: SaveCalendarType;
  busy: boolean;
  error: string;
  onSave: (draft: EventDraft) => void;
  onDelete: (event: CalendarEvent) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(event?.title ?? "");
  const [kind, setKind] = useState<string>(event?.kind ?? "event");
  const [allDay, setAllDay] = useState(event?.allDay ?? minutes === undefined);
  const [startDate, setStartDate] = useState(
    event ? (event.allDay ? event.start : dayKey(new Date(event.start))) : day,
  );
  const [endDate, setEndDate] = useState(
    event
      ? event.allDay
        ? shiftDay(event.end, -1)
        : dayKey(new Date(event.end))
      : minutes !== undefined && minutes >= 1380
        ? shiftDay(day, 1)
        : day,
  );
  const timeAt = (value: number) =>
    `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  const [startTime, setStartTime] = useState(
    event && !event.allDay
      ? localTime(new Date(event.start))
      : timeAt(minutes ?? 540),
  );
  const [endTime, setEndTime] = useState(
    event && !event.allDay
      ? localTime(new Date(event.end))
      : timeAt(((minutes ?? 540) + 60) % 1440),
  );
  const [place, setPlace] = useState(event?.location ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [published, setPublished] = useState(event?.public ?? false);
  const [invalid, setInvalid] = useState("");
  const [removing, setRemoving] = useState(false);
  const [pageIds, setPageIds] = useState(event?.pageIds ?? []);
  const [classIds, setClassIds] = useState(event?.classIds ?? []);
  const [fileIds, setFileIds] = useState(event?.fileIds ?? []);
  const [links, setLinks] = useState(event?.links ?? []);
  const [newType, setNewType] = useState(false);
  const [recurrence, setRecurrence] = useState<CalendarRecurrence | null>(
    occurrence ? null : (event?.recurrence ?? null),
  );
  const eventType = calendarType(catalog.types, kind);
  return (
    <form
      className="calendar-form"
      onInvalid={(event) => {
        const details = (event.target as HTMLElement).closest("details");
        if (details) details.open = true;
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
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
            pageIds,
            classIds,
            fileIds,
            links,
            recurrence,
          });
        } catch (error) {
          setInvalid((error as Error).message);
        }
      }}
    >
      {occurrence && (
        <div className="cal-series-scope">
          <span>
            <Repeat2 size={16} /> Cette occurrence
          </span>
          <button type="button" onClick={onEditSeries}>
            Modifier toute la série
          </button>
        </div>
      )}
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
      <div className="cal-type-control">
        <label>
          Type{" "}
          <select
            aria-label="Type"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            {catalog.types.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <i
          className="cal-current-color"
          style={{ backgroundColor: eventType.color }}
        />
        <button
          type="button"
          className="cal-icon"
          aria-label="Créer un type d’événement"
          onClick={() => setNewType(!newType)}
        >
          <Plus size={19} />
        </button>
      </div>
      {newType && (
        <CalendarTypeEditor
          onSave={onSaveType}
          onClose={(saved) => {
            if (saved) setKind(saved.id);
            setNewType(false);
          }}
        />
      )}
      {catalog.schoolEnabled && (
        <div className="cal-resource-group">
          <strong>Classes</strong>
          {catalog.classes.length ? (
            <div className="cal-class-picker">
              {catalog.classes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={classIds.includes(item.id)}
                  className="cal-class-chip"
                  onClick={() =>
                    setClassIds((old) =>
                      old.includes(item.id)
                        ? old.filter((id) => id !== item.id)
                        : [...old, item.id],
                    )
                  }
                  title={classLabel(item)}
                >
                  {classIds.includes(item.id) && <Check size={15} />}
                  <span>
                    {item.label}
                    <small>
                      {[item.school, item.school_year]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p>Aucune classe configurée dans le module pédagogique.</p>
          )}
          {classIds
            .filter((id) => !catalog.classes.some((item) => item.id === id))
            .map((id) => (
              <button
                key={id}
                type="button"
                className="cal-add-resource"
                onClick={() =>
                  setClassIds((old) => old.filter((item) => item !== id))
                }
              >
                Classe indisponible <X size={15} />
              </button>
            ))}
        </div>
      )}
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
      {!occurrence && (
        <CalendarRecurrenceEditor
          value={recurrence}
          start={startDate}
          onChange={setRecurrence}
        />
      )}
      <label>
        Description
        <textarea
          value={description}
          maxLength={4000}
          rows={3}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <details className="cal-event-details">
        <summary>
          <ChevronDown size={18} />
          <span>Adresse et options supplémentaires</span>
          {(place ||
            pageIds.length ||
            fileIds.length ||
            links.length ||
            published) && <small>Renseignées</small>}
        </summary>
        <div className="cal-event-details-body">
          <label>
            Adresse ou lieu
            <input
              value={place}
              maxLength={240}
              placeholder="Ex. Salle 12, 4 rue des Écoles"
              onChange={(e) => setPlace(e.target.value)}
            />
          </label>
          <div className="cal-event-resources">
            <CalendarPages
              pages={pages}
              spaces={spaces}
              ids={pageIds}
              onChange={setPageIds}
            />
            <CalendarLinks links={links} onChange={setLinks} />
            <CalendarFiles
              files={files}
              libraryStatus={libraryStatus}
              ids={fileIds}
              onChange={setFileIds}
              onUpload={onUpload}
              onBusy={onUploading}
            />
          </div>
          <label className="calendar-publish">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
            />
            <span>
              <strong>Inclure dans le flux iCal limité</strong>
              <small>
                Utilisé si l’abonnement iCal est limité aux événements
                sélectionnés.
              </small>
            </span>
          </label>
        </div>
      </details>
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
