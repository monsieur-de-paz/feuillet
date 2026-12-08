import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  GraduationCap,
  ListChecks,
  Pencil,
  Plus,
  Printer,
  School,
  Settings2,
  Trash2,
} from "lucide-react";
import { ApiError, api, setCsrf, type Session } from "./types";
import {
  ClassForm,
  ConfirmRemove,
  CustomItemForm,
  FormError,
  LessonForm,
  PedDialog,
} from "./PedagogyForms";
import { Curriculum, Lessons, Report, Timeline } from "./PedagogyViews";
import {
  emptyLesson,
  schoolYearLabel,
  type Classroom,
  type Lesson,
  type LessonDraft,
  type Program,
  type Status,
  type View,
  type Workspace,
} from "./pedagogy-model";
import "./pedagogy.css";

const views = [
  { id: "progression", title: "Progression", Icon: ListChecks },
  { id: "frise", title: "Frise", Icon: CalendarDays },
  { id: "programme", title: "Programme", Icon: BookOpen },
  { id: "bilan", title: "Bilan", Icon: Printer },
] as const;

type Dialog =
  | {
      kind: "new" | "edit" | "duplicate" | "remove" | "settings" | "competency";
    }
  | { kind: "lesson"; lesson?: LessonDraft }
  | { kind: "removeLesson"; lesson: Lesson };
const labelPlural = (number: number, singular: string, plural: string) =>
  `${number} ${number === 1 ? singular : plural}`;
const summaryName = (classroom: Classroom) =>
  `${classroom.label}${classroom.school ? ` · ${classroom.school}` : ""}`;
const initialView = new URLSearchParams(location.search).get("vue");

export function PedagogyWorkspace() {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [loading, setLoading] = useState(true);
  const [program, setProgram] = useState<Program>();
  const [programError, setProgramError] = useState("");
  const [activeId, setActiveId] = useState(
    new URLSearchParams(location.search).get("classe") ?? "",
  );
  const [schoolYear, setSchoolYear] = useState<number>();
  const [view, setView] = useState<View>(
    views.find(({ id }) => id === initialView)?.id ?? "progression",
  );
  const [dialog, setDialog] = useState<Dialog>();
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [message, setMessage] = useState("");
  const [programAttempt, setProgramAttempt] = useState(0);
  const classRows = workspace?.classes ?? [];
  const years = [...new Set(classRows.map((item) => item.school_year))].sort(
    (a, b) => b - a,
  );
  const active =
    classRows.find((item) => item.id === activeId) ??
    classRows.find((item) => item.school_year === (schoolYear ?? years[0]));
  const year = active?.school_year ?? schoolYear ?? years[0];
  const currentProgram =
    active && program?.id === active.program_id ? program : undefined;
  const resources = new Map(
    (workspace?.pages ?? []).map((page) => [page.id, page]),
  );
  const sections = [
    ...(currentProgram?.sections ?? []),
    ...(active?.custom_sections ?? []),
  ];

  async function load(signal?: AbortSignal) {
    setLoadError("");
    try {
      const session = await api<Session>("session", undefined, {}, signal);
      setCsrf(session.csrf);
      const next = await api<Workspace>(
        "pedagogy_workspace",
        undefined,
        {},
        signal,
      );
      if (signal?.aborted) return false;
      setWorkspace(next);
      return true;
    } catch (failure) {
      if (!signal?.aborted) setLoadError((failure as Error).message);
      return false;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!active?.program_id || !workspace?.enabled) return;
    const controller = new AbortController();
    setProgramError("");
    void api<{ program: Program }>(
      "pedagogy_program",
      undefined,
      { id: active.program_id },
      controller.signal,
    )
      .then(({ program }) => setProgram(program))
      .catch((failure) => {
        if (!controller.signal.aborted)
          setProgramError((failure as Error).message);
      });
    return () => controller.abort();
  }, [active?.program_id, workspace?.enabled, programAttempt]);
  useEffect(() => {
    if (!workspace?.enabled) return;
    const next = new URL(location.href);
    if (active) next.searchParams.set("classe", active.id);
    else next.searchParams.delete("classe");
    if (view === "progression") next.searchParams.delete("vue");
    else next.searchParams.set("vue", view);
    if (next.href !== location.href) history.replaceState(null, "", next);
  }, [workspace?.enabled, active?.id, view]);

  function selectClass(next?: Classroom) {
    setActiveId(next?.id ?? "");
    setSchoolYear(next?.school_year);
    setMessage("");
    setActionError("");
    setConflict(false);
  }
  function open(next: Dialog) {
    setActionError("");
    setConflict(false);
    setMessage("");
    setDialog(next);
  }
  function close() {
    setDialog(undefined);
    setActionError("");
    setConflict(false);
  }
  function applyClass(classroom: Classroom, select = false) {
    setWorkspace((previous) =>
      previous
        ? {
            ...previous,
            classes: previous.classes.some((item) => item.id === classroom.id)
              ? previous.classes.map((item) =>
                  item.id === classroom.id ? classroom : item,
                )
              : [...previous.classes, classroom],
          }
        : previous,
    );
    if (select) selectClass(classroom);
  }
  async function change(
    operation: () => Promise<void | string>,
    notification?: string,
  ) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setActionError("");
    setConflict(false);
    setMessage("");
    try {
      const result = await operation();
      setDialog(undefined);
      setMessage(result ?? notification ?? "");
    } catch (failure) {
      setActionError((failure as Error).message);
      setConflict(failure instanceof ApiError && failure.status === 409);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }
  async function toggle(enabled: boolean) {
    const next = await api<{ enabled: boolean }>("pedagogy_toggle", {
      enabled,
    });
    setWorkspace((previous) =>
      previous ? { ...previous, enabled: next.enabled } : previous,
    );
    await load();
    try {
      localStorage.setItem("feuillet.pedagogy.changed", String(Date.now()));
    } catch {
      /* disabled browser storage */
    }
  }
  function saveLesson(
    lesson: LessonDraft | Pick<Lesson, "id" | "status">,
    notice = "Séance enregistrée.",
  ) {
    if (!active) return;
    void change(async () => {
      const result = await api<{ class: Classroom }>("pedagogy_save_session", {
        class_id: active.id,
        revision: active.revision,
        session: lesson,
      });
      applyClass(result.class);
    }, notice);
  }

  function dialogContent(
    desc: Dialog,
  ): { title: string; content: ReactNode } | undefined {
    const common = { pending, error: actionError, onClose: close };
    if (
      desc.kind === "new" ||
      desc.kind === "edit" ||
      desc.kind === "duplicate"
    ) {
      if (desc.kind !== "new" && !active) return;
      const duplicate = desc.kind === "duplicate";
      return {
        title: duplicate
          ? "Dupliquer la progression"
          : desc.kind === "edit"
            ? "Modifier la classe"
            : "Nouvelle classe",
        content: (
          <ClassForm
            {...common}
            value={desc.kind === "new" ? undefined : active}
            duplicate={duplicate}
            programs={workspace?.programs ?? []}
            onSubmit={(data) => {
              void change(
                async () => {
                  const identity =
                    active && desc.kind !== "new"
                      ? { id: active.id, revision: active.revision }
                      : {};
                  const response = await api<{
                    class: Classroom;
                    program_changed?: boolean;
                    removed_competency_links?: number;
                    cleared_dates?: number;
                  }>(
                    duplicate
                      ? "pedagogy_duplicate_class"
                      : "pedagogy_save_class",
                    { ...data, ...identity },
                  );
                  applyClass(response.class, true);
                  if (desc.kind !== "edit") setView("progression");
                  if (duplicate) {
                    const summary = ["Progression dupliquée."];
                    if (response.program_changed)
                      summary.push(
                        "L’édition applicable du programme a été sélectionnée.",
                      );
                    if (response.removed_competency_links)
                      summary.push(
                        `${labelPlural(response.removed_competency_links, "lien de compétence à revoir", "liens de compétences à revoir")}.`,
                      );
                    if (response.cleared_dates)
                      summary.push(
                        `${labelPlural(response.cleared_dates, "séance à redater", "séances à redater")}.`,
                      );
                    return summary.join(" ");
                  }
                },
                duplicate
                  ? "Progression dupliquée."
                  : desc.kind === "new"
                    ? "Classe créée."
                    : "Classe mise à jour.",
              );
            }}
          />
        ),
      };
    }
    if (desc.kind === "settings")
      return {
        title: "Réglages du module",
        content: (
          <div className="ped-form">
            <p>
              La désactivation masque les outils d’édition du module. Tu
              retrouveras tes progressions en le réactivant.
            </p>
            <FormError message={actionError} />
            <footer>
              <button
                className="ped-button"
                type="button"
                disabled={pending}
                onClick={close}
              >
                Annuler
              </button>
              <button
                className="ped-button ped-danger"
                type="button"
                disabled={pending}
                onClick={() =>
                  void change(() => toggle(false), "Module désactivé.")
                }
              >
                Désactiver le module
              </button>
            </footer>
          </div>
        ),
      };
    if (!active) return;
    if (desc.kind === "lesson")
      return {
        title: desc.lesson?.id ? "Modifier la séance" : "Ajouter une séance",
        content: (
          <LessonForm
            {...common}
            lesson={desc.lesson}
            resources={workspace?.pages ?? []}
            sections={sections}
            onSubmit={saveLesson}
          />
        ),
      };
    if (desc.kind === "competency")
      return {
        title: "Ajouter une compétence",
        content: (
          <CustomItemForm
            {...common}
            sections={active.custom_sections ?? []}
            onSubmit={(custom_sections) => {
              void change(async () => {
                const { id, revision, label, school, school_year, program_id } =
                  active;
                const result = await api<{ class: Classroom }>(
                  "pedagogy_save_class",
                  {
                    id,
                    revision,
                    label,
                    school,
                    school_year,
                    program_id,
                    custom_sections,
                  },
                );
                applyClass(result.class);
              }, "Compétence ajoutée.");
            }}
          />
        ),
      };
    if (desc.kind === "removeLesson")
      return {
        title: "Supprimer la séance ?",
        content: (
          <ConfirmRemove
            {...common}
            text={`« ${desc.lesson.title} » sera retirée du suivi de ${active.label}. Les pages Feuillet associées resteront disponibles.`}
            onSubmit={() =>
              void change(async () => {
                const result = await api<{ class: Classroom }>(
                  "pedagogy_delete_session",
                  {
                    class_id: active.id,
                    revision: active.revision,
                    id: desc.lesson.id,
                  },
                );
                applyClass(result.class);
              }, "Séance supprimée.")
            }
          />
        ),
      };
    return {
      title: "Supprimer le suivi ?",
      content: (
        <ConfirmRemove
          {...common}
          text={`Le suivi de ${summaryName(active)} et ses séances seront supprimés. Les pages Feuillet associées resteront disponibles.`}
          onSubmit={() =>
            void change(async () => {
              await api("pedagogy_delete_class", {
                id: active.id,
                revision: active.revision,
              });
              setWorkspace((previous) =>
                previous
                  ? {
                      ...previous,
                      classes: previous.classes.filter(
                        (item) => item.id !== active.id,
                      ),
                    }
                  : previous,
              );
              selectClass();
            }, "Suivi supprimé.")
          }
        />
      ),
    };
  }

  const panel = dialog && dialogContent(dialog);
  const showError = loadError || (!dialog ? actionError : "");
  const activeProgram = workspace?.programs.find(
    (item) => item.id === active?.program_id,
  );
  const done =
    active?.sessions.filter((item) => item.status === "completed").length ?? 0;
  const newLesson = () => open({ kind: "lesson" });
  const onEdit = (lesson: Lesson) => open({ kind: "lesson", lesson });
  return (
    <main
      className="pedagogy"
      data-ped-print={
        view === "bilan" && Boolean(currentProgram) ? "true" : undefined
      }
    >
      <header className={`ped-hero${active ? " ped-hero-class" : ""}`}>
        <div className="ped-hero-icon">
          <GraduationCap size={26} strokeWidth={1.6} />
        </div>
        <div className="ped-hero-copy">
          <span className="ped-hero-label">
            Outils <ArrowDownRight size={13} /> Module pédagogique
          </span>
          <h1>
            {active && workspace?.enabled
              ? active.label
              : "Progression pédagogique"}
          </h1>
          <p>
            {active && workspace?.enabled
              ? [
                  active.school,
                  activeProgram?.label,
                  schoolYearLabel(active.school_year),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "Planifier l’année, relier les cours au programme et suivre le travail de chaque classe."}
          </p>
        </div>
        {workspace?.enabled && (
          <div className="ped-hero-actions">
            {active && (
              <button
                className="ped-button ped-primary"
                type="button"
                onClick={newLesson}
              >
                <Plus size={18} /> Ajouter une séance
              </button>
            )}
            <button
              className="ped-icon ped-module-settings"
              type="button"
              onClick={() => open({ kind: "settings" })}
              aria-label="Réglages du module"
              title="Réglages du module"
            >
              <Settings2 size={20} />
            </button>
          </div>
        )}
      </header>
      <p className="ped-announcement" role="status">
        {message}
      </p>
      {showError && (
        <div className="ped-notice">
          <FormError message={showError} />
          {(conflict || loadError) && (
            <button
              className="ped-button"
              type="button"
              onClick={() =>
                void load().then((ok) => {
                  if (ok) {
                    setActionError("");
                    setConflict(false);
                  }
                })
              }
            >
              Actualiser le suivi
            </button>
          )}
        </div>
      )}
      {loading && (
        <div
          className="ped-skeleton"
          role="status"
          aria-label="Chargement du module"
        >
          <i />
          <i />
          <i />
        </div>
      )}
      {!loading &&
        workspace &&
        (workspace.enabled ? (
          <div className="ped-layout">
            <aside className="ped-classes" aria-label="Classes suivies">
              <div className="ped-classes-title">
                <h2>
                  <School size={18} /> Mes classes
                </h2>
                <button
                  className="ped-icon"
                  aria-label="Nouvelle classe"
                  title="Nouvelle classe"
                  type="button"
                  onClick={() => open({ kind: "new" })}
                >
                  <Plus size={20} />
                </button>
              </div>
              {year !== undefined && years.length > 0 && (
                <label className="ped-year-select">
                  <span>Année scolaire</span>
                  <select
                    value={year}
                    onChange={(event) =>
                      selectClass(
                        classRows.find(
                          (item) =>
                            item.school_year === Number(event.target.value),
                        ),
                      )
                    }
                  >
                    {years.map((item) => (
                      <option value={item} key={item}>
                        {schoolYearLabel(item)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="ped-class-list">
                {classRows
                  .filter((item) => item.school_year === year)
                  .sort((a, b) =>
                    a.label.localeCompare(b.label, "fr", { numeric: true }),
                  )
                  .map((item) => {
                    const detail = [
                      item.school,
                      workspace.programs.find(
                        (entry) => entry.id === item.program_id,
                      )?.subject,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    const total = item.sessions.length;
                    const completed = item.sessions.filter(
                      (lesson) => lesson.status === "completed",
                    ).length;
                    return (
                      <button
                        type="button"
                        aria-pressed={item.id === active?.id}
                        key={item.id}
                        onClick={() => selectClass(item)}
                      >
                        <strong>{item.label}</strong>
                        <span>{detail}</span>
                        {total > 0 && (
                          <span className="ped-class-progress">
                            {completed}/{total}
                            <i aria-hidden="true">
                              <b
                                style={{
                                  width: `${(completed * 100) / total}%`,
                                }}
                              />
                            </i>
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
              {!classRows.length && (
                <p>Ajoute les classes que tu veux suivre cette année.</p>
              )}
            </aside>
            <div className="ped-content">
              {active ? (
                <>
                  <div className="ped-class-heading">
                    <div>
                      <h2>{summaryName(active)}</h2>
                      <p>
                        {labelPlural(done, "séance faite", "séances faites")}{" "}
                        sur {active.sessions.length}
                      </p>
                    </div>
                    <details className="ped-menu" key={active.id}>
                      <summary
                        className="ped-button"
                        aria-label="Actions de la classe"
                      >
                        Gérer la classe <ChevronDown size={16} />
                      </summary>
                      <div>
                        <button
                          type="button"
                          onClick={() => open({ kind: "edit" })}
                        >
                          <Pencil size={15} /> Modifier la classe
                        </button>
                        <button
                          type="button"
                          onClick={() => open({ kind: "duplicate" })}
                        >
                          <Copy size={15} /> Dupliquer la progression
                        </button>
                        <button
                          type="button"
                          className="ped-text-danger"
                          onClick={() => open({ kind: "remove" })}
                        >
                          <Trash2 size={15} /> Supprimer le suivi
                        </button>
                      </div>
                    </details>
                  </div>
                  <nav className="ped-tabs" aria-label="Vues du suivi">
                    {views.map(({ id, title, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={view === id}
                        onClick={() => setView(id)}
                      >
                        <Icon size={17} />
                        {title}
                      </button>
                    ))}
                  </nav>
                  <div className="ped-view" key={`${active.id}:${view}`}>
                    {view === "progression" && (
                      <Lessons
                        classroom={active}
                        sections={sections}
                        resources={resources}
                        busy={pending}
                        onNew={newLesson}
                        actions={{
                          onEdit,
                          onState: (lesson, status: Status) =>
                            saveLesson(
                              { id: lesson.id, status },
                              status === "completed"
                                ? "Séance marquée comme faite."
                                : "État de la séance mis à jour.",
                            ),
                          onDelete: (lesson) =>
                            open({ kind: "removeLesson", lesson }),
                        }}
                      />
                    )}
                    {view === "frise" && (
                      <Timeline classroom={active} onEdit={onEdit} />
                    )}
                    {view === "programme" && currentProgram && (
                      <Curriculum
                        program={currentProgram}
                        sections={sections}
                        lessons={active.sessions}
                        onAdd={() => open({ kind: "competency" })}
                        onPlan={(id) =>
                          open({
                            kind: "lesson",
                            lesson: { ...emptyLesson(), competency_ids: [id] },
                          })
                        }
                      />
                    )}
                    {view === "bilan" && currentProgram && (
                      <Report
                        classroom={active}
                        program={currentProgram}
                        sections={sections}
                        resources={resources}
                      />
                    )}
                    {!currentProgram &&
                      (view === "programme" || view === "bilan") &&
                      (programError ? (
                        <div className="ped-notice">
                          <FormError message={programError} />
                          <button
                            className="ped-button"
                            type="button"
                            onClick={() =>
                              setProgramAttempt((attempt) => attempt + 1)
                            }
                          >
                            Réessayer
                          </button>
                        </div>
                      ) : (
                        <div
                          className="ped-skeleton"
                          role="status"
                          aria-label="Chargement du programme"
                        >
                          <i />
                          <i />
                        </div>
                      ))}
                  </div>
                </>
              ) : (
                <div className="ped-empty-inline ped-first-class">
                  <School size={32} />
                  <h2>Quelle classe veux-tu suivre ?</h2>
                  <p>
                    Choisis le cursus, le niveau et le programme. Plusieurs
                    classes peuvent suivre une même progression et avancer à
                    leur rythme.
                  </p>
                  <button
                    className="ped-button ped-primary"
                    type="button"
                    onClick={() => open({ kind: "new" })}
                  >
                    <Plus size={18} /> Créer une classe
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <section className="ped-onboarding">
            <div>
              <h2>Activer le module pédagogique</h2>
              <p>
                Les référentiels sont classés par cursus, niveau et année
                scolaire pour l’enseignement en France.
              </p>
              <button
                className="ped-button ped-primary"
                type="button"
                disabled={pending}
                onClick={() =>
                  void change(() => toggle(true), "Module pédagogique activé.")
                }
              >
                Activer le module <ArrowUpRight size={18} />
              </button>
            </div>
            <ul>
              <li>
                <BookOpen size={22} />
                <div>
                  <strong>Le programme à portée de main</strong>
                  <span>
                    Relie les compétences et les pages Feuillet à tes séances.
                  </span>
                </div>
              </li>
              <li>
                <Check size={23} />
                <div>
                  <strong>Un suivi pour chaque classe</strong>
                  <span>
                    Marque une séance comme faite et repère les points à
                    reprendre.
                  </span>
                </div>
              </li>
              <li>
                <Printer size={22} />
                <div>
                  <strong>Un bilan prêt à partager</strong>
                  <span>
                    Retrouve les séances, les compétences et les ressources au
                    même endroit.
                  </span>
                </div>
              </li>
            </ul>
          </section>
        ))}
      {panel && (
        <PedDialog title={panel.title} pending={pending} onClose={close}>
          {panel.content}
          {conflict && (
            <button
              className="ped-button ped-conflict"
              type="button"
              onClick={() =>
                void load().then((ok) => {
                  if (ok) close();
                })
              }
            >
              Recharger le suivi et fermer la modification
            </button>
          )}
        </PedDialog>
      )}
    </main>
  );
}
