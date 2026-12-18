import { ArrowUpRight, CalendarDays, Clock3, CloudUpload, Disc3, GitFork, GraduationCap, LayoutDashboard, NotebookPen } from "lucide-react";
import type { SearchResult } from "./PageSearch";

export function mapsToolHref(space?: string, item?: SearchResult) {
  const params = new URLSearchParams({ tool: "maps" });
  if (space) params.set("space", space);
  if (item?.page_id) {
    params.set("map_page", item.page_id);
    params.set("map_index", String(item.index ?? 0));
    if (item.page_version !== undefined) params.set("map_version", String(item.page_version));
  }
  return `index.php?${params}`;
}

export const pedagogyToolHref = "index.php?tool=pedagogy";

const tools = [
  { id: "calendar", label: "Calendrier", subtitle: "Organiser ses événements", icon: CalendarDays },
  { id: "screens", label: "Écrans de projection", subtitle: "Composer et projeter", icon: LayoutDashboard },
  { id: "clock", label: "Horloge géante", subtitle: "Projeter l’heure", icon: Clock3 },
  { id: "wheel", label: "Roue du destin", subtitle: "Tirer au sort", icon: Disc3 },
  { id: "maps", label: "Cartes mentales", subtitle: "Créer et explorer", icon: GitFork },
  { id: "notes", label: "Prise de notes", subtitle: "Écrire en Markdown", icon: NotebookPen },
  { id: "files", label: "Dépôt de fichiers", subtitle: "Déposer et partager", icon: CloudUpload },
  { id: "pedagogy", label: "Progression pédagogique", subtitle: "Suivre ses classes", icon: GraduationCap },
] as const;

export function ToolLauncher({ space }: { space?: string }) {
  const urls = { calendar: "index.php?tool=calendar", screens: "index.php?tool=screens", clock: "index.php?tool=clock", wheel: "index.php?wheels=1", maps: mapsToolHref(space), files: "index.php?tool=files", notes: "index.php?tool=notes", pedagogy: pedagogyToolHref };
  return <div className="tool-launcher" aria-label="Applications Feuillet">
    {tools.map(({ id, label, subtitle, icon: Icon }) => (
      <a key={id} href={urls[id]} target="_blank" rel="noopener" className={`tool-tile tool-tile-${id}`}
        aria-label={`${label} (nouvel onglet)`}>
        <span className="tool-tile-icon" aria-hidden="true"><Icon strokeWidth={1.6} /><ArrowUpRight /></span>
        <strong>{label}</strong>
        <small>{subtitle}</small>
      </a>
    ))}
  </div>;
}
