import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  Check,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  applicable,
  currentSchoolYear,
  emptyLesson,
  normalized,
  resourceTitle,
  schoolYearLabel,
  trackLabels,
  type Classroom,
  type LessonDraft,
  type ProgramSummary,
  type Resource,
  type Section,
  type SectionDraft,
} from "./pedagogy-model";

export function PedDialog({
  title,
  children,
  onClose,
  pending,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  pending: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog
      .querySelector<HTMLElement>("[data-ped-focus]")
      ?.focus({ preventScroll: true });
  }, []);
  return (
    <dialog
      ref={ref}
      className="ped-dialog"
      aria-labelledby="ped-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) onClose();
      }}
    >
      <div className="ped-dialog-inner">
        <header>
          <h2 id="ped-dialog-title">{title}</h2>
          <button
            className="ped-icon"
            aria-label="Fermer"
            type="button"
            disabled={pending}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function FormError({ message }: { message: string }) {
  return message ? (
    <p className="ped-error" role="alert">
      {message}
    </p>
  ) : null;
}

type ClassInput = {
  label: string;
  school: string;
  school_year: number;
  program_id: string;
};
export function ClassForm({
  value,
  duplicate,
  levelPlan = false,
  parent,
  programs,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  value?: Classroom;
  duplicate?: boolean;
  levelPlan?: boolean;
  parent?: Classroom;
  programs: ProgramSummary[];
  pending: boolean;
  error: string;
  onSubmit: (data: ClassInput) => void;
  onClose: () => void;
}) {
  const original = programs.find((program) => program.id === value?.program_id);
  const [label, setLabel] = useState(duplicate ? "" : (value?.label ?? ""));
  const [school, setSchool] = useState(value?.school ?? "");
  const [year, setYear] = useState(value?.school_year ?? parent?.school_year ?? currentSchoolYear());
  const [track, setTrack] = useState(original?.track ?? "college");
  const [level, setLevel] = useState(original?.level ?? "");
  const [programId, setProgramId] = useState(value?.program_id ?? parent?.program_id ?? "");
  const [programSearch, setProgramSearch] = useState("");
  const editingYearLocked = Boolean(parent || (value && (value.sessions.length || value.is_progression || value.progression_id) && !duplicate));
  const matchingTrack = programs.filter(
    (item) => item.track === track && applicable(item, year),
  );
  const levels = [...new Set(matchingTrack.map((item) => item.level))];
  const collator = new Intl.Collator("fr", { numeric: true });
  levels.sort(
    track === "college" ? (a, b) => collator.compare(b, a) : collator.compare,
  );
  const matchingLevel = matchingTrack
    .filter((item) => item.level === level)
    .sort((a, b) => collator.compare(a.label, b.label));
  const successor =
    duplicate && original && !applicable(original, year)
      ? matchingLevel
          .filter((item) => item.subject === original.subject)
          .sort((a, b) => (b.effective_from ?? 0) - (a.effective_from ?? 0))[0]
      : undefined;
  const selectedProgram =
    successor ?? programs.find((program) => program.id === programId);
  const chosenYearSupported =
    !original || applicable(original, year) || !!successor;
  const filteredPrograms = matchingLevel.filter(
    (item) =>
      item.id === programId ||
      normalized(item.label).includes(normalized(programSearch.trim())),
  );
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!programId || !label.trim() || pending) return;
    onSubmit({
      label: label.trim(),
      school: school.trim(),
      school_year: year,
      program_id: programId,
    });
  }
  return (
    <form className="ped-form" onSubmit={submit}>
      {duplicate && (
        <p className="ped-help ped-callout">
          Le plan, les pages et les compétences seront copiés dans un nouveau
          suivi. Les séances seront à refaire. Les dates seront à reprogrammer
          si l’année change.
        </p>
      )}
      <div className="ped-form-grid">
        <label>
          {levelPlan ? "Nom de la progression" : "Classe"}
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            data-ped-focus
            required
            maxLength={100}
            placeholder={levelPlan ? "Par exemple Technologie 4e" : "Par exemple 4e3"}
          />
        </label>
        {!levelPlan && <label>
          Établissement <small>facultatif</small>
          <input
            value={school}
            onChange={(event) => setSchool(event.target.value)}
            maxLength={160}
            placeholder="Nom de l’établissement"
          />
        </label>}
        <label>
          Année scolaire
          <input
            type="number"
            min="1980"
            readOnly={editingYearLocked}
            max="2100"
            required
            value={year || ""}
            onChange={(event) => {
              setYear(Number(event.target.value));
              if (!value) {
                setLevel("");
                setProgramId("");
              }
            }}
            aria-describedby="ped-year-label"
          />
          <small id="ped-year-label">
            {editingYearLocked
              ? "Pour changer d’année, duplique le suivi."
              : year >= 1980 && year <= 2100
                ? schoolYearLabel(year)
                : "Saisis l’année de rentrée, par exemple 2026."}
          </small>
        </label>
        <label>
          Pays
          <input value="France" readOnly />
        </label>
      </div>
      {!value && !parent ? (
        <>
          <div className="ped-form-grid">
            <label>
              Cursus
              <select
                value={track}
                onChange={(event) => {
                  setTrack(event.target.value);
                  setLevel("");
                  setProgramId("");
                  setProgramSearch("");
                }}
              >
                {Object.entries(trackLabels).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Niveau ou parcours
              <select
                value={level}
                required
                onChange={(event) => {
                  setLevel(event.target.value);
                  setProgramId("");
                  setProgramSearch("");
                }}
              >
                <option value="">
                  {levels.length ? "Choisir…" : "Aucun profil pour cette année"}
                </option>
                {levels.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {matchingLevel.length > 18 && (
            <label>
              Rechercher un programme
              <input
                type="search"
                value={programSearch}
                onChange={(event) => setProgramSearch(event.target.value)}
                placeholder="Par exemple informatique"
              />
            </label>
          )}
          <label>
            Référentiel
            <select
              value={programId}
              required
              disabled={!level}
              onChange={(event) => setProgramId(event.target.value)}
            >
              <option value="">Choisir un programme…</option>
              {filteredPrograms.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <p className="ped-help">
          Référentiel de départ · {original?.label ?? value?.program_id ?? parent?.program_id}
        </p>
      )}
      {selectedProgram && (
        <p className="ped-help">
          <a href={selectedProgram.source_url} target="_blank" rel="noreferrer">
            {selectedProgram.source_label} <ArrowUpRight size={14} />
          </a>
          {selectedProgram.coverage === "reference" &&
            " · Compétences à saisir depuis la source."}
        </p>
      )}
      {selectedProgram?.notes && (
        <p className="ped-help">{selectedProgram.notes}</p>
      )}
      {successor && (
        <p className="ped-help ped-callout">
          Le suivi utilisera le référentiel applicable à la nouvelle année. Les
          liens vers des compétences absentes du programme seront à revoir.
        </p>
      )}
      {!chosenYearSupported && (
        <p className="ped-error" role="status">
          Cette version du programme ne s’applique pas à l’année choisie. Crée
          un nouveau suivi avec le référentiel applicable.
        </p>
      )}
      <FormError message={error} />
      <footer>
        <button
          className="ped-button"
          type="button"
          disabled={pending}
          onClick={onClose}
        >
          Annuler
        </button>
        <button
          className="ped-button ped-primary"
          disabled={pending || !programId || !chosenYearSupported}
        >
          {duplicate ? "Dupliquer" : value ? "Enregistrer" : levelPlan ? "Créer la progression" : "Créer la classe"}
        </button>
      </footer>
    </form>
  );
}

export function LessonForm({
  lesson,
  sections,
  resources,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  lesson?: LessonDraft;
  sections: Section[];
  resources: Resource[];
  pending: boolean;
  error: string;
  onSubmit: (value: LessonDraft) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(lesson ?? emptyLesson());
  const [which, setWhich] = useState<"pages" | "items">("pages");
  const [pageFilter, setPageFilter] = useState("");
  const [itemFilter, setItemFilter] = useState("");
  const pageMatches = resources.filter((page) =>
    normalized([resourceTitle(page), page.location].join(" ")).includes(
      normalized(pageFilter.trim()),
    ),
  );
  const matchingSections = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) =>
        normalized(
          [item.label, item.description, section.label].join(" "),
        ).includes(normalized(itemFilter.trim())),
      ),
    }))
    .filter((section) => section.items.length);
  function toggle(key: "page_ids" | "competency_ids", id: string) {
    setDraft((old) => ({
      ...old,
      [key]: old[key].includes(id)
        ? old[key].filter((value) => value !== id)
        : [...old[key], id],
    }));
  }
  return (
    <form
      className="ped-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending && draft.title.trim())
          onSubmit({ ...draft, title: draft.title.trim() });
      }}
    >
      <div className="ped-form-grid ped-form-grid-title">
        <label>
          Intitulé de la séance
          <input
            required
            maxLength={180}
            value={draft.title}
            data-ped-focus
            onChange={(event) =>
              setDraft({ ...draft, title: event.target.value })
            }
          />
        </label>
        <label>
          Date <small>facultative</small>
          <input
            type="date"
            value={draft.date ?? ""}
            onChange={(event) =>
              setDraft({ ...draft, date: event.target.value || null })
            }
          />
        </label>
      </div>
      <div className="ped-toggle-group" aria-label="Éléments liés">
        <button
          type="button"
          aria-pressed={which === "pages"}
          onClick={() => setWhich("pages")}
        >
          Pages Feuillet<span>{draft.page_ids.length}</span>
        </button>
        <button
          type="button"
          aria-pressed={which === "items"}
          onClick={() => setWhich("items")}
        >
          Compétences<span>{draft.competency_ids.length}</span>
        </button>
      </div>
      {which === "pages" ? (
        <div className="ped-link-picker">
          {draft.page_ids.length > 0 && (
            <div className="ped-tags">
              {draft.page_ids.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="ped-tag"
                  onClick={() => toggle("page_ids", id)}
                  aria-label={`Retirer ${resources.find((item) => item.id === id)?.title || "la page indisponible"}`}
                >
                  {resources.find((item) => item.id === id)?.title ||
                    "Page indisponible"}
                  <X size={13} />
                </button>
              ))}
            </div>
          )}
          <label className="ped-search">
            <Search size={16} />
            <input
              type="search"
              value={pageFilter}
              onChange={(event) => setPageFilter(event.target.value)}
              placeholder="Chercher une page…"
              aria-label="Chercher une page"
            />
          </label>
          <div className="ped-picker-list">
            {pageMatches.slice(0, 60).map((page) => (
              <label key={page.id} className="ped-check-row">
                <input
                  type="checkbox"
                  checked={draft.page_ids.includes(page.id)}
                  onChange={() => toggle("page_ids", page.id)}
                />
                <FileText size={16} />
                <span>
                  {resourceTitle(page)}
                  {page.location && (
                    <small className="ped-competency-description">
                      {page.location}
                    </small>
                  )}
                </span>
              </label>
            ))}
            {!pageMatches.length && (
              <p className="ped-help">
                {resources.length
                  ? "Aucune page ne correspond."
                  : "Aucune page disponible."}
              </p>
            )}
            {pageMatches.length > 60 && (
              <p className="ped-help">
                Affiner la recherche pour afficher les autres pages.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="ped-link-picker">
          <label className="ped-search">
            <Search size={16} />
            <input
              type="search"
              value={itemFilter}
              onChange={(event) => setItemFilter(event.target.value)}
              placeholder="Chercher une compétence…"
              aria-label="Chercher une compétence"
            />
          </label>
          <div className="ped-picker-list">
            {matchingSections.map((section) => (
              <section key={section.id}>
                <h4>{section.label}</h4>
                {section.items.map((item) => (
                  <label key={item.id} className="ped-check-row">
                    <input
                      type="checkbox"
                      checked={draft.competency_ids.includes(item.id)}
                      onChange={() => toggle("competency_ids", item.id)}
                    />
                    <span>
                      {item.label}
                      {item.description && (
                        <small className="ped-competency-description">
                          {item.description}
                        </small>
                      )}
                    </span>
                  </label>
                ))}
              </section>
            ))}
            {!matchingSections.length && (
              <p className="ped-help">
                {sections.length
                  ? "Aucune compétence ne correspond."
                  : "Ajoute les compétences depuis la vue Programme."}
              </p>
            )}
          </div>
        </div>
      )}
      <label>
        Notes de la séance <small>facultatives</small>
        <textarea
          maxLength={5000}
          rows={3}
          value={draft.notes}
          onChange={(event) =>
            setDraft({ ...draft, notes: event.target.value })
          }
          placeholder="Préparation, traces ou points à reprendre"
        />
      </label>
      <FormError message={error} />
      <footer>
        <button
          type="button"
          className="ped-button"
          disabled={pending}
          onClick={onClose}
        >
          Annuler
        </button>
        <button className="ped-button ped-primary" disabled={pending}>
          <Check size={17} /> {lesson?.id ? "Enregistrer" : "Ajouter la séance"}
        </button>
      </footer>
    </form>
  );
}

export function CustomItemForm({
  sections,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  sections: Section[];
  pending: boolean;
  error: string;
  onSubmit: (value: SectionDraft[]) => void;
  onClose: () => void;
}) {
  const [group, setGroup] = useState(sections[0]?.id ?? "new");
  const [name, setName] = useState("");
  const [item, setItem] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !item.trim() || (group === "new" && !name.trim())) return;
    const node = { label: item.trim() };
    onSubmit(
      group === "new"
        ? [...sections, { label: name.trim(), items: [node] }]
        : sections.map((section) =>
            section.id === group
              ? { ...section, items: [...section.items, node] }
              : section,
          ),
    );
  }
  return (
    <form className="ped-form" onSubmit={submit}>
      <p className="ped-help">
        Cette compétence sera conservée dans le programme de la classe et pourra
        être liée à ses séances.
      </p>
      <label>
        Partie du programme
        <select
          value={group}
          onChange={(event) => setGroup(event.target.value)}
        >
          {sections.map((section) => (
            <option value={section.id} key={section.id}>
              {section.label}
            </option>
          ))}
          <option value="new">Nouvelle partie…</option>
        </select>
      </label>
      {group === "new" && (
        <label>
          Intitulé de la partie
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={180}
          />
        </label>
      )}
      <label>
        Libellé de la compétence
        <textarea
          data-ped-focus
          required
          rows={3}
          maxLength={450}
          value={item}
          onChange={(event) => setItem(event.target.value)}
        />
      </label>
      <FormError message={error} />
      <footer>
        <button
          className="ped-button"
          type="button"
          disabled={pending}
          onClick={onClose}
        >
          Annuler
        </button>
        <button className="ped-button ped-primary" disabled={pending}>
          <Plus size={16} /> Ajouter
        </button>
      </footer>
    </form>
  );
}

export function ConfirmRemove({
  text,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  text: string;
  pending: boolean;
  error: string;
  onSubmit: () => void;
  onClose: () => void;
}) {
  return (
    <div className="ped-form">
      <p>{text}</p>
      <FormError message={error} />
      <footer>
        <button
          type="button"
          className="ped-button"
          disabled={pending}
          onClick={onClose}
        >
          Annuler
        </button>
        <button
          type="button"
          className="ped-button ped-danger"
          disabled={pending}
          onClick={onSubmit}
        >
          <Trash2 size={16} /> Supprimer
        </button>
      </footer>
    </div>
  );
}
