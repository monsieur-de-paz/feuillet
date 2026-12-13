import { useId, useState, type ReactNode, type KeyboardEvent } from "react";
import {
  NotebookPen,
  Palette,
  ShieldCheck,
  Wrench,
  Search,
  ArrowUpRight,
  X,
} from "lucide-react";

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
    icon: NotebookPen,
    panels: ["notebook", "navigation", "shortcuts", "public"],
  },
  { id: "display", name: "Apparence", icon: Palette, panels: ["appearance"] },
  {
    id: "manage",
    name: "Données et maintenance",
    icon: Wrench,
    panels: ["backup", "backups", "updates"],
  },
  {
    id: "access",
    name: "Outils et accès",
    icon: ShieldCheck,
    panels: ["pedagogy", "feedback", "accounts", "tools"],
  },
];
const keywords: Record<string, string> = {
  notebook:
    "logo site nom fichier taille limite publication synchronisation sous-pages raccourci clavier",
  navigation: "menu latéral masquer sélecteur couleurs carnet catégorie",
  shortcuts: "lien modèles actions barre latérale raccourci",
  public: "site visiteurs page racine publique",
  appearance:
    "police couleur thème sombre clair fond largeur compacte large bouton",
  backup: "notion HTML ZIP markdown TXT RTF",
  backups: "restauration export archive",
  updates: "github version installation serveur PHP base de données stockage",
  pedagogy: "cours progression scolaire niveau classe programme",
  feedback: "retours signalements tickets bug orthographe idées",
  accounts: "connexion administrateur utilisateurs droits agent jeton",
  tools: "déconnexion session supprimer corbeille",
};

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function SettingsWorkspace({ panels }: { panels: Panel[] }) {
  const groups = categories
    .map((category) => ({
      ...category,
      entries: category.panels.flatMap((id) =>
        panels.filter((panel) => panel.id === id),
      ),
    }))
    .filter((group) => group.entries.length);
  const [active, setActive] = useState(groups[0]?.id);
  const [visited, setVisited] = useState(() => new Set([groups[0]?.id]));
  const [query, setQuery] = useState("");
  const prefix = useId();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const matches = groups
    .flatMap((group) => group.entries.map((panel) => ({ group, panel })))
    .filter(({ group, panel }) => {
      const search = normalize(
        [group.name, panel.title, panel.description, keywords[panel.id]].join(
          " ",
        ),
      );
      return terms.every((term) => search.includes(term));
    });
  const groupedResults = terms.length > 0;

  function activate(id: string) {
    setActive(id);
    setVisited((previous) =>
      previous.has(id) ? previous : new Set([...previous, id]),
    );
  }

  function focusPanel(groupId: string, panelId: string) {
    activate(groupId);
    setQuery("");
    requestAnimationFrame(() => {
      const target = document.getElementById(`${prefix}-settings-${panelId}`);
      target?.scrollIntoView({ block: "start" });
      target?.focus({ preventScroll: true });
    });
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const forward = ["ArrowDown", "ArrowRight"].includes(event.key);
    const backward = ["ArrowUp", "ArrowLeft"].includes(event.key);
    if (!forward && !backward && !["Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? groups.length - 1
          : (index + (forward ? 1 : -1) + groups.length) % groups.length;
    activate(groups[next].id);
    document.getElementById(`${prefix}-tab-${groups[next].id}`)?.focus();
  }

  return (
    <div className="settings-directory">
      <div className="settings-search-bar">
        <Search size={17} aria-hidden="true" />
        <input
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
            onClick={() => setQuery("")}
          >
            <X size={15} />
          </button>
        )}
      </div>
      {groupedResults && (
        <div
          className="settings-search-results"
          aria-label="Résultats de recherche"
        >
          {matches.map(({ group, panel }) => (
            <button
              key={panel.id}
              type="button"
              onClick={() => focusPanel(group.id, panel.id)}
            >
              <span>
                <strong>{panel.title}</strong>
                {group.name !== panel.title && <small>{group.name}</small>}
              </span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </button>
          ))}
          {!matches.length && <p role="status">Aucun réglage ne correspond.</p>}
        </div>
      )}
      <div className="settings-workspace" hidden={groupedResults}>
        <nav
          role="tablist"
          aria-label="Sections des réglages"
          aria-orientation="vertical"
        >
          {groups.map((group, index) => {
            const Icon = group.icon;
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                id={`${prefix}-tab-${group.id}`}
                aria-controls={`${prefix}-panel-${group.id}`}
                aria-selected={active === group.id}
                tabIndex={active === group.id ? 0 : -1}
                onClick={() => activate(group.id)}
                onKeyDown={(event) => navigate(event, index)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{group.name}</span>
              </button>
            );
          })}
        </nav>
        {groups.map((group) => (
          <section
            className="settings-workspace-panel"
            key={group.id}
            hidden={active !== group.id}
            role="tabpanel"
            id={`${prefix}-panel-${group.id}`}
            aria-labelledby={`${prefix}-tab-${group.id}`}
            tabIndex={0}
          >
            {group.entries.map((panel) => (
              <section
                id={`${prefix}-settings-${panel.id}`}
                className="settings-group-item"
                tabIndex={-1}
                key={panel.id}
              >
                <header className="settings-intro">
                  <h3>{panel.title}</h3>
                  <p>{panel.description}</p>
                </header>
                {(!panel.deferred || visited.has(group.id)) && panel.content}
              </section>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
