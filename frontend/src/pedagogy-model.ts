export type Status = "planned" | "in_progress" | "completed" | "revisit";
export type View = "progression" | "frise" | "programme" | "bilan" | "classes";

export type Competency = { id: string; label: string; description?: string };
export type Section = { id: string; label: string; items: Competency[] };
export type SectionDraft = {
  id?: string;
  label: string;
  items: (Competency | { label: string })[];
};
export type ProgramSummary = {
  id: string;
  label: string;
  track: string;
  level: string;
  subject: string;
  source_url: string;
  source_label: string;
  resource_url?: string;
  effective_from?: number | null;
  effective_to?: number | null;
  coverage?: "structured" | "reference";
  detail_level?: "competencies" | "domains";
  notes?: string;
};
export type Program = ProgramSummary & { sections: Section[] };
export type Lesson = {
  id: string;
  title: string;
  date: string | null;
  notes: string;
  status: Status;
  page_ids: string[];
  competency_ids: string[];
  completed_at: string | null;
  shared?: boolean;
};
export type LessonDraft = Omit<Lesson, "id" | "completed_at"> & { id?: string };
export type Classroom = {
  id: string;
  revision: number;
  label: string;
  school: string;
  school_year: number;
  program_id: string;
  sessions: Lesson[];
  custom_sections: Section[];
  is_progression: boolean;
  progression_id: string | null;
  progress: Record<string, Partial<Pick<Lesson,"status"|"completed_at"|"date"|"notes">>>;
};
export type Resource = {
  id: string;
  title: string;
  slug: string;
  space_id: string;
  location?: string;
};
export type Workspace = {
  enabled: boolean;
  classes: Classroom[];
  progressions: Classroom[];
  programs: ProgramSummary[];
  pages: Resource[];
};

export const statusLabel: Record<Status, string> = {
  planned: "Prévue",
  in_progress: "En cours",
  completed: "Faite",
  revisit: "À reprendre",
};
export const coverageLabel = {
  completed: "Travaillé",
  revisit: "À reprendre",
  planned: "Prévu",
  in_progress: "En cours",
  uncovered: "À inscrire",
};
export const trackLabels: Record<string, string> = {
  college: "Collège",
  "lycee-general": "Lycée général",
  sti2d: "STI2D",
  stmg: "STMG",
  but: "BUT",
  bts: "BTS",
};

export function currentSchoolYear(now = new Date()) {
  return now.getFullYear() - Number(now.getMonth() < 8);
}

export function schoolYearLabel(year: number) {
  return `${year}–${year + 1}`;
}

export function dateLabel(date: string, short = false) {
  const calendarOnly = date.length === 10;
  return new Intl.DateTimeFormat("fr-FR", {
    ...(short ? { day: "numeric", month: "short" } : { dateStyle: "long" }),
    timeZone: calendarOnly ? "UTC" : "Europe/Paris",
  }).format(new Date(calendarOnly ? `${date}T12:00:00Z` : date));
}

export function normalized(value: string) {
  return value
    .toLocaleLowerCase("fr-FR")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function applicable(program: ProgramSummary, year: number) {
  return (
    (program.effective_from == null || year >= program.effective_from) &&
    (program.effective_to == null || year <= program.effective_to)
  );
}

export function sortedLessons(lessons: Lesson[]) {
  return [...lessons].sort((a, b) => {
    if (a.date === b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    return a.date.localeCompare(b.date);
  });
}

export function lessonCoverage(sections: Section[], lessons: Lesson[]) {
  const states = new Map<string, Status>();
  const rank: Record<Status, number> = { planned: 1, in_progress: 2, completed: 3, revisit: 4 };
  for (const lesson of lessons) {
    for (const id of lesson.competency_ids) {
      const previous = states.get(id);
      if (!previous || rank[lesson.status] > rank[previous])
        states.set(id, lesson.status);
    }
  }
  const counts = {
    completed: 0,
    revisit: 0,
    planned: 0,
    in_progress: 0,
    uncovered: 0,
    total: 0,
  };
  for (const item of sections.flatMap((section) => section.items)) {
    counts[states.get(item.id) ?? "uncovered"] += 1;
    counts.total += 1;
  }
  return { states, counts };
}

export function emptyLesson(): LessonDraft {
  return {
    title: "",
    date: null,
    notes: "",
    status: "planned",
    page_ids: [],
    competency_ids: [],
  };
}

export function resourceTitle(resource: Resource | undefined) {
  return resource?.title.trim() || "Sans titre";
}


export function withSharedLessons(classroom: Classroom, progression?: Classroom): Classroom {
  if (!progression) return classroom;
  const known = new Set(progression.custom_sections.flatMap(section => section.items.map(item => item.id)));
  const sections = classroom.custom_sections.map(section => ({
    ...section, items:section.items.filter(item=>!known.has(item.id)),
  })).filter(section=>section.items.length);
  return {
    ...classroom,
    custom_sections: [...progression.custom_sections,...sections],
    sessions: [
      ...progression.sessions.map(lesson=>({...lesson,...classroom.progress?.[lesson.id],shared:true})),
      ...classroom.sessions,
    ],
  };
}
