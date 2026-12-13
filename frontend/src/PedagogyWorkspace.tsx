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
  sortedLessons,
  statusLabel,
  withSharedLessons,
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
  { id: "classes", title: "Suivi des classes", Icon: School },
  { id: "frise", title: "Frise", Icon: CalendarDays },
  { id: "programme", title: "Programme", Icon: BookOpen },
  { id: "bilan", title: "Bilan", Icon: Printer },
] as const;

type Dialog =
  | {
      kind: "new" | "addClass" | "attach" | "promote" | "unlink" | "edit" | "duplicate" | "remove" | "settings" | "competency";
    }
  | { kind: "lesson"; lesson?: LessonDraft }
  | { kind: "follow"; lesson: Lesson }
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
  const levels = workspace?.progressions ?? [];
  const records = [...levels, ...classRows];
  const years = [...new Set(records.map(item=>item.school_year))].sort((a,b)=>b-a);
  const selectedRecord = records.find(item=>item.id===activeId) ??
    records.find(item=>item.school_year===(schoolYear??years[0]));
  const sharedPlan = levels.find(item=>item.id===selectedRecord?.progression_id);
  const active = selectedRecord && withSharedLessons(selectedRecord,sharedPlan);
  const year = active?.school_year ?? schoolYear ?? years[0];
  const currentProgram =
    active && program?.id === active.program_id ? program : undefined;
  const activeProgram = workspace?.programs.find(item=>item.id===active?.program_id);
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

  useEffect(() => {
    if (active && (view === "classes" && !active.is_progression || view === "bilan" && active.is_progression))
      setView("progression");
  }, [active?.id,active?.is_progression,view]);

  function selectClass(next?: Classroom) {
    setActiveId(next?.id ?? "");
    setSchoolYear(next?.school_year);
    if (view === "classes" && !next?.is_progression || view === "bilan" && next?.is_progression) setView("progression");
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
    const key = classroom.is_progression ? "progressions" : "classes";
    setWorkspace((previous) => {
      if (!previous) return previous;
      const collection = previous[key] ?? [];
      return {...previous, [key]:collection.some(item=>item.id===classroom.id)
        ? collection.map(item=>item.id===classroom.id?classroom:item) : [...collection,classroom]};
    });
    if (select) selectClass(classroom);
  }
  function markClass(classroom:Classroom, lesson:Pick<Lesson,"id"|"status"> & Partial<Pick<Lesson,"date"|"notes">>, notice: string) {
    void change(async () => {
      const result = await api<{class:Classroom}>("pedagogy_save_session", {class_id:classroom.id,revision:classroom.revision,session:lesson});
      applyClass(result.class);
    },notice);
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
      desc.kind === "addClass" ||
      desc.kind === "edit" ||
      desc.kind === "duplicate"
    ) {
      if (desc.kind !== "new" && !active) return;
      const duplicate = desc.kind === "duplicate";
      const levelPlan = desc.kind === "new" || (Boolean(active?.is_progression) && desc.kind !== "addClass");
      const creating = desc.kind === "new" || desc.kind === "addClass";
      return {
        title: duplicate
          ? "Dupliquer la progression"
          : desc.kind === "edit"
            ? levelPlan ? "Modifier la progression" : "Modifier la classe"
            : levelPlan ? "Nouvelle progression de niveau" : "Nouvelle classe",
        content: (
          <ClassForm
            {...common}
            value={creating ? undefined : selectedRecord}
            levelPlan={levelPlan}
            parent={desc.kind === "addClass" ? active : undefined}
            duplicate={duplicate}
            programs={workspace?.programs ?? []}
            onSubmit={(data) => {
              void change(
                async () => {
                  const identity =
                    active && !creating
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
                    { ...data, ...identity, is_progression:levelPlan, ...(desc.kind==="addClass"?{progression_id:active?.id}:{}) },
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
                  : creating
                    ? levelPlan ? "Progression de niveau créée." : "Classe ajoutée."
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
    if (desc.kind === "attach") {
      const available = classRows.filter(item => !item.progression_id && item.school_year===active.school_year && item.program_id===active.program_id);
      return {title:"Rattacher un suivi existant", content:<form className="ped-form" onSubmit={(event)=>{
        event.preventDefault();
        const match = available.find(item=>item.id===new FormData(event.currentTarget).get("class_id"));
        if (!match) return;
        void change(async () => {
          const result = await api<{class:Classroom}>("pedagogy_attach_class",{class_id:match.id,revision:match.revision,progression_id:active.id});
          applyClass(result.class,true);
        }, "Classe rattachée.");
      }}>
        <label>Classe<select name="class_id" data-ped-focus required><option value="">Choisir…</option>
          {available.map(item=><option key={item.id} value={item.id}>{summaryName(item)}</option>)}
        </select></label>
        <p>Les séances déjà saisies restent dans le suivi de la classe.</p>
        <FormError message={actionError}/><footer><button className="ped-button ped-primary" disabled={pending || !available.length}>Rattacher</button></footer>
      </form>};
    }
    if (desc.kind === "promote") return {title:"Créer une progression depuis cette classe",content:<form className="ped-form" onSubmit={event=>{
      event.preventDefault();
      const label = new FormData(event.currentTarget).get("label");
      void change(async()=>{
        const result = await api<{progression:Classroom;class:Classroom}>("pedagogy_promote_class",{id:active.id,revision:active.revision,label});
        applyClass(result.progression,true);
        applyClass(result.class);
      },"Progression créée et classe rattachée.");
    }}>
      <p>Les ressources et compétences deviennent communes au niveau. Les états de la classe restent dans son suivi.</p>
      <label>Nom de la progression<input name="label" required maxLength={100} data-ped-focus defaultValue={activeProgram?.label}/></label>
      <FormError message={actionError}/><footer><button className="ped-button ped-primary" disabled={pending}>Créer la progression</button></footer>
    </form>};
    if (desc.kind === "unlink") return {title:"Dissocier cette classe",content:<div className="ped-form">
      <p>La classe garde ses séances, ses ressources et ses états dans un suivi indépendant.</p>
      <FormError message={actionError}/><footer><button className="ped-button ped-primary" disabled={pending} onClick={()=>void change(async()=>{
        const result = await api<{class:Classroom}>("pedagogy_unlink_class",{id:active.id,revision:active.revision});
        applyClass(result.class);
      },"Classe dissociée.")}>Dissocier la classe</button></footer>
    </div>};
    if (desc.kind === "follow") return {title:"Adapter la séance pour cette classe",content:<form className="ped-form" onSubmit={event=>{
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      markClass(active,{id:desc.lesson.id,status:values.get("status") as Status,date:String(values.get("date")||"") || null,notes:String(values.get("notes")||"")},"Suivi de la séance enregistré.");
    }}>
      <strong>{desc.lesson.title}</strong>
      <label>État<select name="status" defaultValue={desc.lesson.status} data-ped-focus>{Object.entries(statusLabel).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
      <label>Date pour cette classe<input name="date" type="date" defaultValue={desc.lesson.date ?? ""}/></label>
      <label>Notes pour cette classe<textarea name="notes" rows={3} maxLength={5000} defaultValue={desc.lesson.notes}/></label>
      <FormError message={actionError}/><footer><button className="ped-button ped-primary" disabled={pending}>Enregistrer</button></footer>
    </form>};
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
                      classes: previous.classes.filter(item=>item.id!==active.id),
                      progressions: previous.progressions.filter(item=>item.id!==active.id),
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
  const done =
    active?.sessions.filter((item) => item.status === "completed").length ?? 0;
  const newLesson = () => open({ kind: "lesson" });
  const onEdit = (lesson: Lesson) => open({ kind: lesson.shared ? "follow" : "lesson", lesson });
  const linkedClasses = active?.is_progression ? classRows.filter(item=>item.progression_id===active.id) : [];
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
            <aside className="ped-classes" aria-label="Progressions et classes">
              <div className="ped-classes-title"><h2><School size={18}/> Progressions</h2>
                <button className="ped-icon" aria-label="Nouvelle progression" title="Nouvelle progression" type="button" onClick={()=>open({kind:"new"})}><Plus size={20}/></button>
              </div>
              {year !== undefined && years.length > 0 && <label className="ped-year-select"><span>Année scolaire</span>
                <select value={year} onChange={(event)=>selectClass(records.find(item=>item.school_year===Number(event.target.value)))}>
                  {years.map(item=><option key={item} value={item}>{schoolYearLabel(item)}</option>)}
                </select>
              </label>}
              <div className="ped-class-list">
                {levels.filter(item=>item.school_year===year).map(level=><div key={level.id} className="ped-level-group">
                  <button type="button" aria-pressed={active?.id===level.id} onClick={()=>selectClass(level)}>
                    <strong>{level.label}</strong><span>{workspace.programs.find(entry=>entry.id===level.program_id)?.label}</span>
                  </button>
                  <div className="ped-level-classes">
                    {classRows.filter(item=>item.progression_id===level.id).map(item=><ClassChoice key={item.id} item={withSharedLessons(item,level)} active={active?.id===item.id} onSelect={()=>selectClass(item)}/>)}
                  </div>
                </div>)}
                {classRows.some(item=>!item.progression_id&&item.school_year===year) && <h3 className="ped-independent-label">Suivis indépendants</h3>}
                {classRows.filter(item=>!item.progression_id&&item.school_year===year).map(item=><ClassChoice key={item.id} item={item} active={active?.id===item.id} onSelect={()=>selectClass(item)}/>)}
              </div>
            </aside>
            <div className="ped-content">
              {active ? (
                <>
                  <div className="ped-class-heading">
                    <div>
                      <h2>{summaryName(active)}</h2>
                      <p>
                        {active.is_progression ? labelPlural(active.sessions.length,"séance commune","séances communes") : `${labelPlural(done,"séance faite","séances faites")} sur ${active.sessions.length}`}
                      </p>
                    </div>
                    <details className="ped-menu" key={active.id}>
                      <summary
                        className="ped-button"
                        aria-label={active.is_progression ? "Actions de la progression" : "Actions de la classe"}
                      >
                        {active.is_progression ? "Gérer la progression" : "Gérer la classe"} <ChevronDown size={16} />
                      </summary>
                      <div>
                        {active.is_progression && <>
                          <button type="button" onClick={()=>open({kind:"addClass"})}><Plus size={15}/> Ajouter une classe</button>
                          {classRows.some(item=>!item.progression_id && item.school_year===active.school_year && item.program_id===active.program_id) &&
                            <button type="button" onClick={()=>open({kind:"attach"})}>Rattacher une classe existante</button>}
                        </>}
                        {!active.is_progression && !active.progression_id && <button type="button" onClick={()=>open({kind:"promote"})}><School size={15}/> Créer une progression depuis cette classe</button>}
                        {active.progression_id && <button type="button" onClick={()=>open({kind:"unlink"})}>Dissocier de la progression</button>}
                        <button
                          type="button"
                          onClick={() => open({ kind: "edit" })}
                        >
                          <Pencil size={15} /> {active.is_progression ? "Renommer la progression" : "Modifier la classe"}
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
                    {views.filter(({id})=>active.is_progression ? id!=="bilan" : id!=="classes").map(({ id, title, Icon }) => (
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
                    {view === "classes" && active.is_progression && <section className="ped-section">
                      <header className="ped-section-heading"><div><h2>Où en sont les classes ?</h2><p>Modifie l’état d’une séance pour la classe concernée.</p></div>
                        <button className="ped-button" type="button" onClick={()=>open({kind:"addClass"})}><Plus size={17}/> Ajouter une classe</button>
                      </header>
                      {linkedClasses.length && active.sessions.length ? <div className="ped-matrix" tabIndex={0} role="region" aria-label="Avancement des classes">
                        <table><thead><tr><th scope="col">Séance</th>{linkedClasses.map(item=><th key={item.id} scope="col"><button type="button" className="ped-button" onClick={()=>selectClass(item)}>{item.label}</button>{item.school && <small>{item.school}</small>}</th>)}</tr></thead>
                        <tbody>{sortedLessons(active.sessions).map(lesson=><tr key={lesson.id}><th scope="row">{lesson.title}</th>
                          {linkedClasses.map(item=><td key={item.id}><select disabled={pending} data-state={item.progress?.[lesson.id]?.status ?? "planned"}
                            aria-label={`${item.label} · ${lesson.title}`} value={item.progress?.[lesson.id]?.status ?? "planned"}
                            onChange={event=>markClass(item,{id:lesson.id,status:event.target.value as Status},"État de la classe mis à jour.")}>
                            {Object.entries(statusLabel).map(([id,label])=><option key={id} value={id}>{label}</option>)}
                          </select></td>)}
                        </tr>)}</tbody></table>
                      </div> : <p className="ped-help">{linkedClasses.length ? "Ajoute une séance commune pour commencer le suivi." : "Ajoute une classe pour suivre son avancement."}</p>}
                    </section>}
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
                  <h2>Quelle progression veux-tu préparer ?</h2>
                  <p>
                    Choisis le niveau et son programme, puis ajoute les classes qui suivront la progression.
                  </p>
                  <button
                    className="ped-button ped-primary"
                    type="button"
                    onClick={() => open({ kind: "new" })}
                  >
                    <Plus size={18} /> Créer une progression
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


function ClassChoice({item,active,onSelect}: {item:Classroom;active:boolean;onSelect:()=>void}) {
  const count = item.sessions.length;
  const done = item.sessions.filter(lesson=>lesson.status==="completed").length;
  return <button type="button" aria-pressed={active} onClick={onSelect}>
    <strong>{item.label}</strong>{item.school && <small>{item.school}</small>}
    {count > 0 && <span className="ped-class-progress">{done}/{count}<i aria-hidden="true"><b style={{width:`${done*100/count}%`}}/></i></span>}
  </button>;
}
