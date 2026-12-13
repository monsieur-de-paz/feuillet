import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  FileText,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { pageUrl } from "./types";
import {
  coverageLabel,
  dateLabel,
  lessonCoverage,
  normalized,
  resourceTitle,
  schoolYearLabel,
  sortedLessons,
  statusLabel,
  type Classroom,
  type Lesson,
  type Program,
  type Resource,
  type Section,
  type Status,
} from "./pedagogy-model";

function ResourceLinks({
  ids,
  resources,
}: {
  ids: string[];
  resources: Map<string, Resource>;
}) {
  return (
    <div className="ped-tags">
      {ids.map((id) => {
        const page = resources.get(id);
        return page ? (
          <a
            key={id}
            href={pageUrl(page.slug || page.id)}
            className="ped-tag"
            target="_blank"
            rel="noopener"
          >
            <FileText size={14} /> {resourceTitle(page)}{" "}
            <ArrowUpRight size={13} />
          </a>
        ) : (
          <span className="ped-tag" key={id}>
            Page indisponible
          </span>
        );
      })}
    </div>
  );
}

export function Coverage({
  sections,
  lessons,
  planning = false,
}: {
  sections: Section[];
  lessons: Lesson[];
  planning?: boolean;
}) {
  const { counts } = lessonCoverage(sections, lessons);
  const states = (Object.keys(coverageLabel) as (keyof typeof coverageLabel)[])
    .filter((state) => !planning || state === "planned" || state === "uncovered");
  return counts.total > 0 ? (
    <section className="ped-coverage" aria-label="Couverture du programme">
      <div>
        <h2>Couverture du programme</h2>
        <p>
          {planning ? counts.planned : counts.completed} sur {counts.total}{" "}
          {planning
            ? (counts.total === 1 ? "repère planifié" : "repères planifiés")
            : (counts.total === 1 ? "repère travaillé" : "repères travaillés")}
        </p>
      </div>
      <div className="ped-meter" aria-hidden="true">
        {states.map(
          (state) =>
            counts[state] > 0 && (
              <span
                key={state}
                data-state={state}
                style={{ flex: counts[state] }}
              />
            ),
        )}
      </div>
      <ul className="ped-legend">
        {states.map(
          (state) => (
            <li key={state} data-state={state}>
              <i />
              <strong>{counts[state]}</strong> {coverageLabel[state]}
            </li>
          ),
        )}
      </ul>
    </section>
  ) : null;
}

function LessonCard({
  lesson,
  resources,
  competencyCount,
  busy,
  onEdit,
  onState,
  onDelete,
  plan,
}: {
  lesson: Lesson;
  resources: Map<string, Resource>;
  competencyCount: number;
  busy: boolean;
  onEdit: () => void;
  onState: (status: Status) => void;
  onDelete: () => void;
  plan: boolean;
}) {
  return (
    <li className="ped-lesson" data-state={lesson.status}>
      <div className="ped-lesson-main">
        <div className="ped-lesson-title">
          {!plan && <span className="ped-badge" data-state={lesson.status}>{statusLabel[lesson.status]}</span>}
          {lesson.shared && <span className="ped-badge">Du niveau</span>}
          <h3>{lesson.title}</h3>
        </div>
        <div className="ped-lesson-meta">
          <span>
            <CalendarDays size={15} />
            {lesson.date ? (
              <time dateTime={lesson.date}>{dateLabel(lesson.date)}</time>
            ) : (
              "Date à définir"
            )}
          </span>
          <span>
            <BookOpen size={15} />
            {competencyCount}{" "}
            {competencyCount === 1 ? "compétence" : "compétences"}
          </span>
          {lesson.completed_at && lesson.status === "completed" && (
            <span>Validée le {dateLabel(lesson.completed_at)}</span>
          )}
        </div>
        {lesson.notes.trim() && (
          <p className="ped-lesson-notes">{lesson.notes}</p>
        )}
        {lesson.page_ids.length > 0 && (
          <ResourceLinks ids={lesson.page_ids} resources={resources} />
        )}
      </div>
      <div className="ped-lesson-actions">
        {!plan && lesson.status !== "completed" && (
          <button
            className="ped-button ped-quiet"
            type="button"
            disabled={busy}
            onClick={() => onState("completed")}
            aria-label={`Séance faite · ${lesson.title}`}
          >
            <Check size={17} /> Séance faite
          </button>
        )}
        <details className="ped-menu">
          <summary
            className="ped-icon"
            aria-label={`Actions pour ${lesson.title}`}
          >
            <ChevronDown size={18} />
          </summary>
          <div>
            <button type="button" disabled={busy} onClick={onEdit}>
              <Pencil size={15} /> {lesson.shared ? "Adapter pour la classe" : "Modifier"}
            </button>
            {!plan && lesson.status !== "in_progress" && <button type="button" disabled={busy} onClick={() => onState("in_progress")}>Marquer en cours</button>}
            {!plan && lesson.status !== "revisit" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onState("revisit")}
              >
                <RotateCcw size={15} /> Marquer à reprendre
              </button>
            )}
            {!plan && lesson.status !== "planned" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onState("planned")}
              >
                <CalendarDays size={15} /> Revenir à prévue
              </button>
            )}
            {!lesson.shared && <button
              className="ped-text-danger"
              type="button"
              disabled={busy}
              onClick={onDelete}
            >
              <Trash2 size={15} /> Supprimer
            </button>}
          </div>
        </details>
      </div>
    </li>
  );
}

type LessonActions = {
  onEdit: (lesson: Lesson) => void;
  onState: (lesson: Lesson, state: Status) => void;
  onDelete: (lesson: Lesson) => void;
};

export function Lessons({
  classroom,
  sections,
  resources,
  busy,
  onNew,
  actions,
}: {
  classroom: Classroom;
  sections: Section[];
  resources: Map<string, Resource>;
  busy: boolean;
  onNew: () => void;
  actions: LessonActions;
}) {
  const [filter, setFilter] = useState<Status | "all">("all");
  const lessons = sortedLessons(classroom.sessions).filter(
    (lesson) => filter === "all" || lesson.status === filter,
  );
  return (
    <>
      <Coverage sections={sections} lessons={classroom.sessions} planning={classroom.is_progression} />
      <section className="ped-section">
        <header className="ped-section-heading">
          <div>
            <h2>{classroom.is_progression ? "Séances du niveau" : "Séances de la classe"}</h2>
            <p>{classroom.is_progression ? "Associe les pages et les compétences communes à toutes les classes de cette progression." : "Indique où en est cette classe."}</p>
          </div>
          {!classroom.is_progression && <label className="ped-filter">
            Afficher
            <select
              value={filter}
              onChange={(event) =>
                setFilter(event.target.value as Status | "all")
              }
            >
              <option value="all">Toutes les séances</option>
              <option value="planned">Prévues</option>
              <option value="in_progress">En cours</option>
              <option value="completed">Faites</option>
              <option value="revisit">À reprendre</option>
            </select>
          </label>}
        </header>
        {lessons.length ? (
          <ul className="ped-lessons">
            {lessons.map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                plan={classroom.is_progression}
                resources={resources}
                busy={busy}
                competencyCount={lesson.competency_ids.length}
                onEdit={() => actions.onEdit(lesson)}
                onState={(state) => actions.onState(lesson, state)}
                onDelete={() => actions.onDelete(lesson)}
              />
            ))}
          </ul>
        ) : (
          <div className="ped-empty-inline">
            <ClipboardList size={28} />
            <h3>
              {classroom.sessions.length
                ? "Aucune séance dans ce filtre"
                : "Préparer la première séance"}
            </h3>
            {!classroom.sessions.length && (
              <>
                <p>
                  Indique ce que tu prévois de travailler et associe les pages
                  de cours, d’exercices ou de TP.
                </p>
                <button
                  className="ped-button ped-primary"
                  type="button"
                  onClick={onNew}
                >
                  <Plus size={17} /> Ajouter une séance
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}

export function Timeline({
  classroom,
  onEdit,
}: {
  classroom: Classroom;
  onEdit: (lesson: Lesson) => void;
}) {
  const groups = new Map<string, Lesson[]>();
  for (const lesson of sortedLessons(classroom.sessions)) {
    const key = lesson.date?.slice(0, 7) ?? "undated";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(lesson);
  }
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = new Date(Date.UTC(classroom.school_year, index + 8, 1));
    return {
      key: month.toISOString().slice(0, 7),
      title: new Intl.DateTimeFormat("fr-FR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(month),
      short: new Intl.DateTimeFormat("fr-FR", {
        month: "short",
        timeZone: "UTC",
      }).format(month),
    };
  });
  const monthKeys = new Set(months.map((month) => month.key));
  const outside = [...groups.keys()].filter(
    (key) => key !== "undated" && !monthKeys.has(key),
  );
  const datedGroups = [
    ...months,
    ...outside.map((key) => ({
      key,
      title: new Intl.DateTimeFormat("fr-FR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${key}-01T12:00:00Z`)),
    })),
  ].filter(({ key }) => groups.has(key));
  const timeline = [
    ...datedGroups,
    ...(groups.has("undated") ? [{ key: "undated", title: "À dater" }] : []),
  ];
  return (
    <section className="ped-section">
      <header className="ped-section-heading">
        <div>
          <h2>Frise de l’année</h2>
          <p>De septembre à août · {schoolYearLabel(classroom.school_year)}</p>
        </div>
      </header>
      <nav className="ped-year-grid" aria-label="Mois de l’année scolaire">
        {months.map(({ key, title, short }) => {
          const entries = groups.get(key) ?? [];
          const caption = (
            <>
              <span>{short}</span>
              <strong>{entries.length || "–"}</strong>
            </>
          );
          return entries.length ? (
            <a
              key={key}
              href={`#ped-month-${key}`}
              aria-label={`${title} · ${entries.length} ${entries.length === 1 ? "séance" : "séances"}`}
            >
              {caption}
            </a>
          ) : (
            <span aria-label={`${title} · aucune séance`} key={key}>
              {caption}
            </span>
          );
        })}
      </nav>
      <div className="ped-timeline">
        {timeline.map(({ key, title }) => (
          <section id={`ped-month-${key}`} key={key}>
            <h3>{title}</h3>
            <ul>
              {groups.get(key)?.map((lesson) => (
                <li key={lesson.id} data-state={lesson.status}>
                  {lesson.date && (
                    <time dateTime={lesson.date}>
                      {dateLabel(lesson.date, true)}
                    </time>
                  )}
                  <button type="button" onClick={() => onEdit(lesson)}>
                    {lesson.title}
                  </button>
                  <span className="ped-badge" data-state={lesson.status}>
                    {statusLabel[lesson.status]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {!timeline.length && (
        <div className="ped-empty-inline">
          <CalendarDays size={28} />
          <h3>La frise se remplit avec tes séances</h3>
        </div>
      )}
    </section>
  );
}

export function Curriculum({
  program,
  sections,
  lessons,
  onAdd,
  onPlan,
}: {
  program: Program;
  sections: Section[];
  lessons: Lesson[];
  onAdd: () => void;
  onPlan: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const { states } = lessonCoverage(sections, lessons);
  const visible = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        normalized(
          [section.label, item.label, item.description].join(" "),
        ).includes(normalized(query.trim())),
      ),
    }))
    .filter((section) => section.items.length);
  return (
    <section className="ped-section">
      <header className="ped-section-heading">
        <div>
          <h2>Programme de la classe</h2>
          <p>{program.label}</p>
        </div>
        <button className="ped-button" type="button" onClick={onAdd}>
          <Plus size={17} /> Ajouter une compétence
        </button>
      </header>
      <div className="ped-source">
        <BookOpen size={20} />
        <div>
          <strong>Source officielle</strong>
          <a href={program.source_url} target="_blank" rel="noreferrer">
            {program.source_label} <ArrowUpRight size={14} />
          </a>
        </div>
        {program.resource_url &&
          program.resource_url !== program.source_url && (
            <a
              className="ped-button"
              href={program.resource_url}
              target="_blank"
              rel="noreferrer"
            >
              Ressources <ArrowUpRight size={14} />
            </a>
          )}
      </div>
      {program.notes && <p className="ped-help">{program.notes}</p>}
      {program.coverage === "reference" && (
        <p className="ped-help ped-callout">
          Le référentiel officiel est accessible ci-dessus. Ajoute les
          compétences dont ta classe a besoin depuis ce document.
        </p>
      )}
      {program.detail_level === "domains" && (
        <p className="ped-help ped-callout">
          Le catalogue reprend les grands domaines. Tu peux ajouter les
          compétences plus fines utiles à ta progression.
        </p>
      )}
      {sections.length > 0 && (
        <label className="ped-search ped-curriculum-search">
          <Search size={16} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Chercher dans le programme"
            placeholder="Chercher dans le programme…"
          />
        </label>
      )}
      <div className="ped-programme-list">
        {visible.map((section) => (
          <details className="ped-program-group" key={section.id} open>
            <summary>
              <ChevronDown size={17} />
              <strong>{section.label}</strong>
              <span>{section.items.length}</span>
            </summary>
            <ul>
              {section.items.map((item) => (
                <li key={item.id}>
                  <span>
                    {item.label}
                    {item.description && (
                      <small className="ped-competency-description">
                        {item.description}
                      </small>
                    )}
                  </span>
                  <span
                    className="ped-badge"
                    data-state={states.get(item.id) ?? "uncovered"}
                  >
                    {coverageLabel[states.get(item.id) ?? "uncovered"]}
                  </span>
                  <button
                    type="button"
                    className="ped-icon"
                    aria-label={`Planifier une séance pour ${item.label}`}
                    onClick={() => onPlan(item.id)}
                    title="Planifier une séance"
                  >
                    <Plus size={17} />
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      {!visible.length && query && (
        <p className="ped-help">
          Aucune compétence ne correspond à cette recherche.
        </p>
      )}
    </section>
  );
}

export function Report({
  classroom,
  program,
  sections,
  resources,
}: {
  classroom: Classroom;
  program: Program;
  sections: Section[];
  resources: Map<string, Resource>;
}) {
  const lessons = sortedLessons(classroom.sessions);
  const { states } = lessonCoverage(sections, lessons);
  const lessonCounts = (Object.keys(statusLabel) as Status[]).map(state => ({
    count: lessons.filter(lesson=>lesson.status===state).length,
    label: statusLabel[state], state,
  }));
  const items = new Map(
    sections.flatMap((section) =>
      section.items.map((item) => [item.id, item.label] as const),
    ),
  );
  const stamp = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(
    new Date(),
  );
  return (
    <section
      className="ped-section ped-report"
      aria-labelledby="ped-report-title"
    >
      <div className="ped-section-heading ped-report-toolbar">
        <p>Le mode impression permet aussi d’enregistrer le bilan en PDF.</p>
        <button
          className="ped-button ped-primary"
          type="button"
          onClick={() => window.print()}
        >
          <Printer size={17} /> Imprimer ou exporter en PDF
        </button>
      </div>
      <article className="ped-report-paper">
        <header>
          <span>
            Suivi pédagogique · {schoolYearLabel(classroom.school_year)}
          </span>
          <h2 id="ped-report-title">
            Bilan de progression · {classroom.label}
          </h2>
          <p>
            {classroom.school ? `${classroom.school} · ` : ""}
            {program.label}
          </p>
          <small>Édité le {stamp}</small>
        </header>
        <section>
          <h3>Séances</h3>
          <ul className="ped-report-totals">
            {lessonCounts.map(({ count, state, label }) => (
              <li key={state} data-state={state}>
                <strong>{count}</strong> {label}
              </li>
            ))}
          </ul>
        </section>
        <Coverage sections={sections} lessons={lessons} />
        {sections.length > 0 && (
          <section>
            <h3>Repères du programme</h3>
            {sections.map((section) => (
              <div key={section.id} className="ped-report-group">
                <h4>{section.label}</h4>
                <ul>
                  {section.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.label}
                        {item.description && (
                          <small className="ped-competency-description">
                            {item.description}
                          </small>
                        )}
                      </span>
                      <small>
                        {coverageLabel[states.get(item.id) ?? "uncovered"]}
                      </small>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
        <section>
          <h3>Journal des séances</h3>
          {lessons.length ? (
            <ol className="ped-report-log">
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <strong>{lesson.title}</strong>
                  <small>
                    {lesson.date ? dateLabel(lesson.date) : "Date à définir"} ·{" "}
                    {statusLabel[lesson.status]}
                    {lesson.status === "completed" && lesson.completed_at
                      ? ` · Validée le ${dateLabel(lesson.completed_at)}`
                      : ""}
                  </small>
                  {lesson.notes.trim() && (
                    <p className="ped-lesson-notes">{lesson.notes}</p>
                  )}
                  {lesson.competency_ids.some((id) => items.has(id)) && (
                    <ul>
                      {lesson.competency_ids
                        .filter((id) => items.has(id))
                        .map((id) => (
                          <li key={id}>{items.get(id)}</li>
                        ))}
                    </ul>
                  )}
                  {lesson.page_ids.length > 0 && (
                    <ResourceLinks
                      ids={lesson.page_ids}
                      resources={resources}
                    />
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p>Aucune séance pour ce suivi.</p>
          )}
        </section>
        <footer>
          <strong>Référentiel</strong>
          <a href={program.source_url} target="_blank" rel="noreferrer">
            {program.source_label}
          </a>
          <span className="ped-print-source">{program.source_url}</span>
        </footer>
      </article>
    </section>
  );
}
