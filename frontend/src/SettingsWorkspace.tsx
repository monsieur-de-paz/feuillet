import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Download,
  Globe,
  HardDrive,
  Keyboard,
  LayoutPanelLeft,
  MessageSquare,
  NotebookPen,
  Palette,
  RefreshCcw,
  Search,
  SearchX,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import "./settings-workspace.css";

type Panel = {
  id: string;
  title: string;
  description: string;
  content: ReactNode;
  deferred?: boolean;
};

const categories = [
  {
    id: "space",
    name: "Espace et publication",
    short: "Espace",
    icon: NotebookPen,
    panels: ["notebook", "navigation", "shortcuts", "public"],
  },
  {
    id: "display",
    name: "Apparence",
    short: "Apparence",
    icon: Palette,
    panels: ["appearance"],
  },
  { id: "calendar", name: "Calendrier", short: "Calendrier", icon: CalendarDays, panels: ["calendar"] },
  {
    id: "manage",
    name: "Données et maintenance",
    short: "Données",
    icon: HardDrive,
    panels: ["backup", "backups", "updates"],
  },
  {
    id: "access",
    name: "Outils et accès",
    short: "Outils et accès",
    icon: ShieldCheck,
    panels: ["identity", "visitor-tools", "pedagogy", "feedback", "accounts", "tools"],
  },
];

const panelIcons = {
  calendar: CalendarDays,
  notebook: NotebookPen,
  navigation: LayoutPanelLeft,
  shortcuts: Keyboard,
  public: Globe,
  appearance: Palette,
  backup: Download,
  backups: HardDrive,
  updates: RefreshCcw,
  "visitor-tools": Globe,
  pedagogy: Boxes,
  feedback: MessageSquare,
  identity: ShieldCheck,
  accounts: ShieldCheck,
  tools: Settings2,
};

const keywords: Record<string, string> = {
  calendar: "ical abonnement lien qr code qrcode apple calendrier google agenda événement synchroniser synchronisation export ics",
  notebook:
    "logo site nom fichier taille limite publication synchronisation sous-pages raccourci clavier",
  navigation: "menu latéral masquer sélecteur couleurs carnet catégorie",
  shortcuts: "lien modèles actions barre latérale raccourci",
  public: "site visiteurs page racine publique",
  appearance:
    "police couleur thème sombre clair oled fond largeur compacte large bouton contraste",
  backup: "notion HTML ZIP markdown TXT RTF",
  backups: "restauration export archive",
  updates: "github version installation serveur PHP base de données stockage",
  "visitor-tools": "public accès visiteur horloge géante roue du destin cartes mentales masque menu",
  pedagogy: "cours progression scolaire niveau classe programme",
  feedback: "retours signalements tickets bug orthographe idées",
  identity: "identifiant connexion administrateur mot de passe clé accès passkeys webauthn touch id",
  accounts: "connexion administrateur utilisateurs droits agent jeton",
  tools: "déconnexion session supprimer corbeille",
};

type SearchTarget = { id: string; title: string; terms: string };
const searchTargets: Record<string, SearchTarget[]> = {
  notebook: [
    {
      id: "publication",
      title: "Publication automatique",
      terms: "publication synchronisation publiques sous-pages",
    },
    {
      id: "upload",
      title: "Taille maximale d’un fichier",
      terms: "fichiers poids limite mo envoi upload",
    },
  ],
  appearance: [
    {
      id: "theme",
      title: "Thème et couleurs",
      terms: "sombre clair oled fond palette contraste accent",
    },
    {
      id: "reading",
      title: "Texte et lecture",
      terms: "police typographie largeur compacte large plein écran",
    },
  ],
};

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

function panelIcon(id: string) {
  return panelIcons[id as keyof typeof panelIcons] || Settings2;
}

export function SettingsWorkspace({
  panels,
  error,
  preferredGroup,
  onGroupChange,
}: {
  panels: Panel[];
  error: string;
  preferredGroup: string;
  onGroupChange: (id: string) => void;
}) {
  const groups = categories
    .map((category) => ({
      ...category,
      entries: category.panels.flatMap((id) =>
        panels.filter((panel) => panel.id === id),
      ),
    }))
    .filter((group) => group.entries.length);
  const currentGroup =
    groups.find((group) => group.id === preferredGroup) ?? groups[0];
  const active = currentGroup?.id;
  const [visited, setVisited] = useState(() => new Set([active]));
  const [query, setQuery] = useState("");
  const [compact, setCompact] = useState(
    () => matchMedia("(max-width: 720px)").matches,
  );
  const search = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLOListElement>(null);
  const directory = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  const containsTerms = (text: string) => {
    const corpus = normalize(text);
    return terms.every((term) => corpus.includes(term));
  };
  const matches = searching
    ? groups.flatMap((group) =>
        group.entries.flatMap((panel) => {
          const targets = (searchTargets[panel.id] || []).filter((target) =>
            containsTerms(`${target.title} ${target.terms}`),
          );
          const panelMatches = containsTerms(
            [
              group.name,
              panel.title,
              panel.description,
              keywords[panel.id],
            ].join(" "),
          );
          const destinations = targets.length
            ? targets
            : panelMatches
              ? [undefined]
              : [];
          return destinations.map((target) => ({ group, panel, target }));
        }),
      )
    : [];

  useEffect(() => {
    const media = matchMedia("(max-width: 720px)");
    const sync = () => setCompact(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  function activate(id: string) {
    onGroupChange(id);
    setQuery("");
    setVisited((previous) =>
      previous.has(id) ? previous : new Set([...previous, id]),
    );
  }

  function focusPanel(groupId: string, panelId: string, targetId?: string) {
    activate(groupId);
    requestAnimationFrame(() => {
      const field = targetId
        ? directory.current?.querySelector<HTMLElement>(
            `[data-settings-search-target="${targetId}"]`,
          )
        : null;
      const target =
        field || document.getElementById(`${prefix}-settings-${panelId}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const forward = ["ArrowDown", "ArrowRight"].includes(event.key);
    const backward = ["ArrowUp", "ArrowLeft"].includes(event.key);
    if (!forward && !backward && !["Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let next = (index + (forward ? 1 : -1) + groups.length) % groups.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = groups.length - 1;
    activate(groups[next].id);
    document.getElementById(`${prefix}-tab-${groups[next].id}`)?.focus();
  }

  function clearSearch() {
    setQuery("");
    search.current?.focus();
  }

  function searchKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && searching) {
      event.preventDefault();
      event.stopPropagation();
      clearSearch();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(
      results.current?.querySelectorAll<HTMLButtonElement>("button") || [],
    );
    if (!buttons.length) return;
    event.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      index < 0
        ? event.key === "ArrowDown"
          ? 0
          : buttons.length - 1
        : index + (event.key === "ArrowDown" ? 1 : -1);
    (buttons[next] || search.current)?.focus();
  }

  return (
    <div className="settings-directory" ref={directory}>
      <form
        className="settings-search"
        role="search"
        aria-label="Recherche dans les réglages"
        onKeyDown={searchKeys}
        onSubmit={(event) => {
          event.preventDefault();
          if (searching && matches.length)
            focusPanel(
              matches[0].group.id,
              matches[0].panel.id,
              matches[0].target?.id,
            );
        }}
      >
        <div className="settings-search-field">
          <Search size={19} aria-hidden="true" />
          <input
            ref={search}
            type="search"
            aria-label="Rechercher un réglage"
            placeholder="Rechercher un réglage…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              className="icon-button"
              type="button"
              aria-label="Effacer la recherche"
              onClick={clearSearch}
            >
              <X size={17} />
            </button>
          )}
        </div>
      </form>

      <aside
        className="settings-rail"
        aria-label="Navigation dans les réglages"
      >
        <div
          className="settings-tabs"
          role="tablist"
          aria-label="Rubriques des réglages"
          aria-orientation={compact ? "horizontal" : "vertical"}
        >
          {groups.map((group, index) => {
            const Icon = group.icon;
            const selected = !searching && group.id === active;
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                id={`${prefix}-tab-${group.id}`}
                aria-label={group.name}
                aria-controls={`${prefix}-panel-${group.id}`}
                aria-selected={selected}
                tabIndex={group.id === active ? 0 : -1}
                onClick={() => activate(group.id)}
                onKeyDown={(event) => navigate(event, index)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{compact ? group.short : group.name}</span>
                <ChevronRight
                  className="settings-tab-chevron"
                  size={15}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
        {!compact &&
          !searching &&
          currentGroup &&
          currentGroup.entries.length > 1 && (
            <nav className="settings-jumps" aria-label="Dans cette rubrique">
              <p>Dans cette rubrique</p>
              {currentGroup.entries.map((panel) => (
                <button
                  type="button"
                  key={panel.id}
                  onClick={() => focusPanel(currentGroup.id, panel.id)}
                >
                  <span>{panel.title}</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              ))}
            </nav>
          )}
      </aside>

      {searching && (
        <section
          className="settings-results"
          aria-label="Résultats de recherche"
          onKeyDown={searchKeys}
        >
          <div className="settings-panel-heading">
            <span className="settings-heading-icon">
              <Search size={21} aria-hidden="true" />
            </span>
            <div>
              <h3>Résultats de recherche</h3>
              <p role="status">
                {matches.length}{" "}
                {matches.length === 1 ? "réglage trouvé" : "réglages trouvés"}
              </p>
            </div>
          </div>
          {matches.length ? (
            <ol ref={results} className="settings-results-list">
              {matches.map(({ group, panel, target }) => {
                const Icon = panelIcon(panel.id);
                return (
                  <li key={target?.id || panel.id}>
                    <button
                      type="button"
                      onClick={() => focusPanel(group.id, panel.id, target?.id)}
                    >
                      <span className="settings-result-icon">
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span>
                        <strong>{target?.title || panel.title}</strong>
                        <small>
                          {target ? panel.title : panel.description}
                        </small>
                      </span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="settings-empty">
              <SearchX size={19} aria-hidden="true" /> Essaie un autre mot, par
              exemple « police » ou « sauvegarde ».
            </p>
          )}
        </section>
      )}

      {groups.map((group) => {
        const Icon = group.icon;
        const single = group.entries.length === 1 ? group.entries[0] : null;
        return (
          <section
            className="settings-pane"
            key={group.id}
            hidden={searching || active !== group.id}
            role="tabpanel"
            id={`${prefix}-panel-${group.id}`}
            aria-labelledby={`${prefix}-tab-${group.id}`}
            tabIndex={0}
          >
            <div className="settings-panel-heading">
              <span className="settings-heading-icon">
                <Icon size={21} aria-hidden="true" />
              </span>
              <div>
                <h3
                  id={single ? `${prefix}-settings-${single.id}` : undefined}
                  tabIndex={single ? -1 : undefined}
                >
                  {group.name}
                </h3>
                {single && <p>{single.description}</p>}
              </div>
            </div>
            <div className="settings-sections">
              {group.entries.map((panel) => (
                <section key={panel.id} className="settings-section">
                  {!single && (
                    <header className="settings-section-heading">
                      <h4 id={`${prefix}-settings-${panel.id}`} tabIndex={-1}>
                        {panel.title}
                      </h4>
                      <p>{panel.description}</p>
                    </header>
                  )}
                  <div className="settings-section-body">
                    {(!panel.deferred ||
                      group.id === active ||
                      visited.has(group.id)) &&
                      panel.content}
                  </div>
                </section>
              ))}
            </div>
          </section>
        );
      })}
      <footer className="settings-status">
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : (
          <p>
            <CircleCheck size={16} aria-hidden="true" /> Enregistrement
            automatique
          </p>
        )}
      </footer>
    </div>
  );
}
