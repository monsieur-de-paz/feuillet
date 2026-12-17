import { useRef, useState, type CSSProperties, type DragEvent } from "react";
import {
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  FlaskConical,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GraduationCap,
  Image,
  Layers3,
  LayoutDashboard,
  Lightbulb,
  Pencil,
  Plus,
  Presentation,
  Star,
  Trash2,
} from "lucide-react";
import { ScreenDialog } from "./ScreenInspector";
import { ScreenThumbnail, type PreviewTile } from "./ScreenThumbnail";
import type { ScreenContent } from "./screen-presets";
import { api, ApiError } from "./types";

const folderIcons = {
  folder: { icon: Folder, label: "Dossier" },
  book: { icon: BookOpen, label: "Livre" },
  class: { icon: GraduationCap, label: "École" },
  flask: { icon: FlaskConical, label: "Sciences" },
  presentation: { icon: Presentation, label: "Projection" },
  calendar: { icon: CalendarDays, label: "Calendrier" },
  idea: { icon: Lightbulb, label: "Idée" },
  briefcase: { icon: BriefcaseBusiness, label: "Travail" },
  star: { icon: Star, label: "Étoile" },
  image: { icon: Image, label: "Image" },
  checklist: { icon: ClipboardList, label: "Liste" },
  layers: { icon: Layers3, label: "Collection" },
} as const;

const folderColors = [
  ["Bleu", "#6ea7ef"],
  ["Turquoise", "#5bcebc"],
  ["Vert", "#83bf73"],
  ["Jaune", "#e7bb55"],
  ["Orange", "#e8875c"],
  ["Rose", "#e17da4"],
  ["Violet", "#ab94ed"],
  ["Ardoise", "#91a4bb"],
] as const;

type FolderDetails = {
  name: string;
  description: string;
  color: string;
  icon: keyof typeof folderIcons;
};
export type ScreenFolder = FolderDetails & { id: string; revision: number };
export type SavedScreen = ScreenContent & {
  id: string;
  revision: number;
  updated_at: string;
  folderId?: string;
};
export type ScreenSummary = Omit<SavedScreen, "widgets"> & {
  widgetCount: number;
  preview: PreviewTile[];
};
export type ScreenCatalog = {
  screens: ScreenSummary[];
  folders: ScreenFolder[];
};
type LibraryDialog =
  { kind: "folder"; id?: string } | { kind: "move"; id: string };

function FolderMark({
  details,
}: {
  details: Pick<FolderDetails, "icon" | "color">;
}) {
  const Icon = (folderIcons[details.icon] ?? folderIcons.folder).icon;
  return (
    <span
      className="screen-folder-mark"
      style={{ "--folder-color": details.color } as CSSProperties}
      aria-hidden="true"
    >
      <Icon size={22} />
    </span>
  );
}

function FolderEditor({
  folder,
  busy,
  error,
  onSave,
  onDelete,
  onClose,
}: {
  folder?: ScreenFolder;
  busy: boolean;
  error: string;
  onSave: (details: FolderDetails) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<FolderDetails>(
    folder ?? {
      name: "",
      description: "",
      icon: "folder",
      color: folderColors[0][1],
    },
  );
  const [deleting, setDeleting] = useState(false);

  if (deleting)
    return (
      <div className="screen-library-form">
        <p>
          Supprimer « {folder?.name} » ? Ses écrans reviendront dans « Mes
          écrans ».
        </p>
        {error && (
          <p className="screen-alert" role="alert">
            {error}
          </p>
        )}
        <div className="screen-library-dialog-actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => setDeleting(false)}
          >
            Annuler
          </button>
          <button
            type="button"
            className="screen-danger"
            disabled={busy}
            onClick={onDelete}
          >
            Supprimer le dossier
          </button>
        </div>
      </div>
    );

  return (
    <form
      className="screen-library-form screen-widget-fields"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && values.name.trim()) onSave(values);
      }}
    >
      <div className="screen-folder-form-name">
        <FolderMark details={values} />
        <label>
          Nom du dossier
          <input
            required
            data-screen-autofocus
            value={values.name}
            maxLength={80}
            placeholder="Ex. Projets de 4e"
            onChange={(event) =>
              setValues({ ...values, name: event.target.value })
            }
          />
        </label>
      </div>
      <fieldset className="screen-folder-options">
        <legend>Couleur</legend>
        <div className="screen-folder-colors">
          {folderColors.map(([label, color]) => (
            <button
              type="button"
              key={color}
              title={label}
              aria-label={label}
              aria-pressed={values.color.toLowerCase() === color}
              style={{ "--folder-color": color } as CSSProperties}
              onClick={() => setValues({ ...values, color })}
            >
              {values.color.toLowerCase() === color && (
                <Check size={16} aria-hidden="true" />
              )}
            </button>
          ))}
          <label
            className="screen-folder-custom-color"
            title="Couleur personnalisée"
          >
            <span className="screen-sr-only">Couleur personnalisée</span>
            <input
              type="color"
              value={values.color}
              onChange={(event) =>
                setValues({ ...values, color: event.target.value })
              }
            />
          </label>
        </div>
      </fieldset>
      <fieldset className="screen-folder-options">
        <legend>Icône</legend>
        <div className="screen-folder-icons">
          {Object.entries(folderIcons).map(([id, { icon: Icon, label }]) => (
            <button
              type="button"
              key={id}
              title={label}
              aria-label={label}
              aria-pressed={values.icon === id}
              onClick={() =>
                setValues({ ...values, icon: id as FolderDetails["icon"] })
              }
            >
              <Icon size={19} aria-hidden="true" />
            </button>
          ))}
        </div>
      </fieldset>
      <label>
        Description <span className="screen-field-optional">facultative</span>
        <textarea
          value={values.description}
          maxLength={160}
          rows={2}
          onChange={(event) =>
            setValues({ ...values, description: event.target.value })
          }
        />
      </label>
      {error && (
        <p className="screen-alert" role="alert">
          {error}
        </p>
      )}
      <div className="screen-library-dialog-actions">
        {folder && (
          <button
            className="screen-folder-delete"
            type="button"
            disabled={busy}
            onClick={() => setDeleting(true)}
          >
            <Trash2 size={16} aria-hidden="true" /> Retirer le dossier
          </button>
        )}
        {!folder && (
          <button type="button" disabled={busy} onClick={onClose}>
            Annuler
          </button>
        )}
        <button
          className="screen-primary"
          type="submit"
          disabled={busy || !values.name.trim()}
        >
          {folder ? "Enregistrer" : "Créer le dossier"}
        </button>
      </div>
    </form>
  );
}

function MoveScreen({
  screen,
  folders,
  busy,
  error,
  onMove,
  onClose,
}: {
  screen: ScreenSummary;
  folders: ScreenFolder[];
  busy: boolean;
  error: string;
  onMove: (folderId: string | null) => void;
  onClose: () => void;
}) {
  const original = folders.some(({ id }) => id === screen.folderId)
    ? screen.folderId!
    : "";
  const [destination, setDestination] = useState(original);
  return (
    <form
      className="screen-library-form screen-widget-fields"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && original !== destination) onMove(destination || null);
      }}
    >
      <p className="screen-move-name">
        <LayoutDashboard size={18} aria-hidden="true" /> {screen.name}
      </p>
      <label>
        Destination
        <select
          value={destination}
          data-screen-autofocus
          onChange={(event) => setDestination(event.target.value)}
        >
          <option value="">Mes écrans · Sans dossier</option>
          {folders.map(({ id, name }) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="screen-alert">
          {error}
        </p>
      )}
      <div className="screen-library-dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>
          Annuler
        </button>
        <button
          className="screen-primary"
          type="submit"
          disabled={busy || original === destination}
        >
          <FolderInput size={16} aria-hidden="true" /> Déplacer
        </button>
      </div>
    </form>
  );
}

export function ScreenLibrary({
  screens,
  folders,
  folderId,
  busy,
  onFolder,
  onSavedFolder,
  onDeletedFolder,
  onMoved,
  onRefresh,
  onOpen,
  onCreate,
}: ScreenCatalog & {
  folderId: string | null;
  busy: boolean;
  onFolder: (id: string | null) => void;
  onSavedFolder: (folder: ScreenFolder) => void;
  onDeletedFolder: (id: string) => void;
  onMoved: (screen: ScreenSummary) => void;
  onRefresh: () => void;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const [dialog, setDialog] = useState<LibraryDialog | null>(null);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [dragged, setDragged] = useState("");
  const [dropTarget, setDropTarget] = useState<string | null | undefined>();
  const dragSource = useRef("");
  const active = folders.find((folder) => folder.id === folderId);
  const edit =
    dialog?.kind === "folder"
      ? folders.find((folder) => folder.id === dialog.id)
      : undefined;
  const move =
    dialog?.kind === "move"
      ? screens.find((screen) => screen.id === dialog.id)
      : undefined;
  const foldersById = new Set(folders.map(({ id }) => id));
  const visible = screens.filter((screen) =>
    active
      ? screen.folderId === active.id
      : !screen.folderId || !foldersById.has(screen.folderId),
  );
  const sortedFolders = [...folders].sort((a, b) =>
    a.name.localeCompare(b.name, "fr", { numeric: true }),
  );

  function show(next: LibraryDialog) {
    setError("");
    setMessage("");
    setDialog(next);
  }

  function close() {
    if (!writing) setDialog(null);
  }

  async function editLibrary(operation: () => Promise<string>) {
    if (busy || writing) return;
    setWriting(true);
    setError("");
    setMessage("");
    try {
      setMessage(await operation());
      setDialog(null);
    } catch (reason) {
      setError((reason as Error).message);
      if (
        reason instanceof ApiError &&
        ["conflict", "not_found"].includes(reason.code)
      )
        onRefresh();
    } finally {
      setWriting(false);
    }
  }

  function moveScreen(source: ScreenSummary, folderId: string | null) {
    void editLibrary(async () => {
      const { screen } = await api<{ screen: ScreenSummary }>("screen_move", {
        id: source.id,
        revision: source.revision,
        folderId,
      });
      onMoved(screen);
      const target = folders.find((folder) => folder.id === screen.folderId);
      return target
        ? `Écran déplacé dans « ${target.name} ».`
        : "Écran déplacé dans « Mes écrans ».";
    });
  }

  function endDrag() {
    dragSource.current = "";
    setDragged("");
    setDropTarget(undefined);
  }

  function dropZone(destination: string | null) {
    return {
      "data-drop-available": !!dragged,
      "data-drop-over": dropTarget === destination,
      onDragOver(event: DragEvent<HTMLElement>) {
        if (!dragSource.current || busy || writing || dialog) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDropTarget(destination);
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next))
          setDropTarget((previous) =>
            previous === destination ? undefined : previous,
          );
      },
      onDrop(event: DragEvent<HTMLElement>) {
        if (!dragSource.current || busy || writing || dialog) return;
        event.preventDefault();
        const source = visible.find(
          (screen) => screen.id === dragSource.current,
        );
        endDrag();
        if (source && (source.folderId ?? null) !== destination)
          moveScreen(source, destination);
      },
    };
  }

  return (
    <section className="screen-library-page" data-font="sans">
      <div className="screen-library-heading">
        <div className="screen-library-titles">
          {active && (
            <nav aria-label="Chemin du dossier">
              <button
                type="button"
                className="screen-library-root-drop"
                {...dropZone(null)}
                onClick={() => onFolder(null)}
              >
                Mes écrans
              </button>
              <ChevronRight size={14} aria-hidden="true" />
              <span>Dossier</span>
            </nav>
          )}
          <div className="screen-library-title-line">
            {active && <FolderMark details={active} />}
            <h1>{active?.name || "Mes écrans"}</h1>
          </div>
          {active?.description && <p>{active.description}</p>}
        </div>
        <div className="screen-library-actions">
          {active ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => show({ kind: "folder", id: active.id })}
            >
              <Pencil size={17} aria-hidden="true" /> Personnaliser
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => show({ kind: "folder" })}
            >
              <FolderPlus size={18} aria-hidden="true" /> Nouveau dossier
            </button>
          )}
          <button
            type="button"
            className="screen-primary"
            disabled={busy}
            onClick={onCreate}
          >
            <Plus size={19} aria-hidden="true" /> Nouvel écran
          </button>
        </div>
      </div>
      {message && (
        <p className="screen-library-status" role="status">
          <Check size={16} aria-hidden="true" /> {message}
        </p>
      )}
      {!dialog && error && (
        <p className="screen-alert" role="alert">
          {error}
        </p>
      )}
      {!active && sortedFolders.length > 0 && (
        <section className="screen-library-section">
          <h2>Dossiers</h2>
          <div className="screen-folder-grid">
            {sortedFolders.map((folder) => {
              const count = screens.filter(
                (screen) => screen.folderId === folder.id,
              ).length;
              return (
                <div
                  className="screen-folder-entry"
                  key={folder.id}
                  {...dropZone(folder.id)}
                >
                  <button
                    type="button"
                    className="screen-folder-open"
                    disabled={busy}
                    onClick={() => onFolder(folder.id)}
                  >
                    <FolderMark details={folder} />
                    <span>
                      <strong>{folder.name}</strong>
                      <small>
                        {count} écran{count === 1 ? "" : "s"}
                      </small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="screen-library-quick"
                    disabled={busy}
                    aria-label={`Personnaliser « ${folder.name} »`}
                    title="Personnaliser le dossier"
                    onClick={() => show({ kind: "folder", id: folder.id })}
                  >
                    <Pencil size={17} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
      <section className="screen-library-section">
        <h2>
          {!active && folders.length > 0 ? "Écrans sans dossier" : "Écrans"}
        </h2>
        {visible.length ? (
          <div className="screen-library">
            {visible.map((screen) => (
              <div
                className="screen-library-entry"
                key={screen.id}
                data-dragging={dragged === screen.id}
              >
                <button
                  type="button"
                  className="screen-library-card"
                  disabled={busy || writing}
                  draggable={folders.length > 0 && !busy && !writing}
                  onDragStart={(event) => {
                    if (busy || writing || dialog || !folders.length) {
                      event.preventDefault();
                      return;
                    }
                    event.dataTransfer.setData(
                      "application/x-feuillet-screen",
                      screen.id,
                    );
                    event.dataTransfer.effectAllowed = "move";
                    dragSource.current = screen.id;
                    setDragged(screen.id);
                  }}
                  onDragEnd={endDrag}
                  onClick={() => onOpen(screen.id)}
                >
                  <ScreenThumbnail
                    tiles={screen.preview}
                    theme={screen.theme}
                    columns={screen.columns}
                    appearance={screen.appearance}
                  />
                  <span className="screen-library-card-title">
                    <strong>{screen.name}</strong>
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </span>
                  <small>
                    {screen.widgetCount} carte
                    {screen.widgetCount === 1 ? "" : "s"}
                  </small>
                </button>
                {folders.length > 0 && (
                  <button
                    type="button"
                    className="screen-library-quick"
                    aria-label={`Déplacer « ${screen.name} »`}
                    title="Déplacer l’écran"
                    disabled={busy}
                    onClick={() => show({ kind: "move", id: screen.id })}
                  >
                    <FolderInput size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="screen-library-empty">
            <span>
              <FolderOpen size={23} aria-hidden="true" />
            </span>
            <p>
              {active
                ? "Ce dossier est vide."
                : folders.length
                  ? "Tous tes écrans sont rangés."
                  : "Aucun écran pour le moment."}
            </p>
          </div>
        )}
      </section>
      {dialog?.kind === "folder" && (
        <ScreenDialog
          className="screen-library-dialog"
          title={dialog.id ? "Personnaliser le dossier" : "Nouveau dossier"}
          onClose={close}
        >
          {!dialog.id || edit ? (
            <FolderEditor
              folder={edit}
              busy={writing}
              error={error}
              onClose={close}
              onSave={(details) =>
                void editLibrary(async () => {
                  const { folder } = await api<{ folder: ScreenFolder }>(
                    "screen_folder_save",
                    {
                      ...details,
                      id: edit?.id,
                      revision: edit?.revision,
                    },
                  );
                  onSavedFolder(folder);
                  return edit ? "Dossier mis à jour." : "Dossier créé.";
                })
              }
              onDelete={() =>
                edit &&
                void editLibrary(async () => {
                  await api("screen_folder_delete", {
                    id: edit.id,
                    revision: edit.revision,
                  });
                  onDeletedFolder(edit.id);
                  return "Dossier supprimé. Ses écrans sont dans « Mes écrans ».";
                })
              }
            />
          ) : (
            <p className="screen-alert" role="alert">
              {error || "Ce dossier a été supprimé."}
            </p>
          )}
        </ScreenDialog>
      )}
      {dialog?.kind === "move" && (
        <ScreenDialog
          className="screen-library-dialog"
          title="Déplacer l’écran"
          onClose={close}
        >
          {move ? (
            <MoveScreen
              screen={move}
              folders={sortedFolders}
              busy={writing}
              error={error}
              onClose={close}
              onMove={(folderId) => moveScreen(move, folderId)}
            />
          ) : (
            <p className="screen-alert" role="alert">
              {error || "Cet écran a été supprimé."}
            </p>
          )}
        </ScreenDialog>
      )}
    </section>
  );
}
