import { useMemo, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Folder,
  Image,
  Link2,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { FeuilletIcon } from "./IconPicker";
import {
  fileUrl,
  pageUrl,
  thumbUrl,
  uploadLibraryFile,
  type FileRecord,
  type Page,
  type Space,
} from "./types";
import { calendarNormalize, type CalendarLink } from "./calendar-dates";

export function calendarPagePath(page: Page, pages: Page[], spaces: Space[]) {
  const names: string[] = [];
  const seen = new Set([page.id]);
  let parent = pages.find((item) => item.id === page.parent_id);
  while (parent && !seen.has(parent.id)) {
    names.unshift(parent.title || "Sans titre");
    seen.add(parent.id);
    const id = parent.parent_id;
    parent = pages.find((item) => item.id === id);
  }
  const space = spaces.find((item) => item.id === page.space_id);
  if (space) names.unshift(space.name);
  return names.join(" / ");
}

function ResourceChip({
  children,
  onRemove,
  disabled = false,
}: {
  children: ReactNode;
  onRemove: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="cal-resource-chip">
      {children}
      <button
        className="cal-icon"
        aria-label="Retirer"
        disabled={disabled}
        type="button"
        onClick={onRemove}
      >
        <X size={15} />
      </button>
    </div>
  );
}

function CalendarPagePicker({
  pages,
  spaces,
  selected,
  toggle,
  close,
}: {
  pages: Page[];
  spaces: Space[];
  selected: string[];
  toggle: (id: string) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const [collapsedSpaces, setCollapsedSpaces] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const byParent = useMemo(() => {
    const ids = new Set(pages.map((page) => page.id));
    const map = new Map<string, Page[]>();
    for (const page of pages) {
      const key =
        page.parent_id && ids.has(page.parent_id)
          ? page.parent_id
          : `space:${page.space_id ?? ""}`;
      map.set(key, [...(map.get(key) ?? []), page]);
    }
    return map;
  }, [pages]);
  const roots = [...byParent.keys()].filter((key) => key.startsWith("space:"));
  const terms = calendarNormalize(query).trim().split(/\s+/).filter(Boolean);
  function row(page: Page, level: number, trail = new Set<string>()) {
    if (trail.has(page.id)) return null;
    const children = byParent.get(page.id) ?? [];
    const open = expanded.includes(page.id);
    return (
      <div key={page.id} className="cal-tree-branch">
        <div
          className="cal-tree-row"
          style={{ paddingInlineStart: Math.min(level, 9) * 15 }}
        >
          {children.length ? (
            <button
              type="button"
              className="cal-tree-caret"
              aria-label={`${open ? "Replier" : "Déplier"} ${page.title}`}
              aria-expanded={open}
              onClick={() =>
                setExpanded((old) =>
                  open ? old.filter((id) => id !== page.id) : [...old, page.id],
                )
              }
            >
              {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
          ) : (
            <span className="cal-tree-spacer" />
          )}
          <button
            type="button"
            className="cal-resource-result"
            aria-pressed={selected.includes(page.id)}
            onClick={() => toggle(page.id)}
          >
            <FeuilletIcon icon={page.icon} iconId={page.icon_id} size={19} />
            <span className="cal-resource-text">
              <strong>{page.title || "Sans titre"}</strong>
            </span>
            {selected.includes(page.id) && <Check size={17} />}
          </button>
        </div>
        {open &&
          children.map((child) =>
            row(child, level + 1, new Set([...trail, page.id])),
          )}
      </div>
    );
  }
  const matches = terms.length
    ? pages.filter((page) => {
        const text = calendarNormalize(
          `${page.title} ${calendarPagePath(page, pages, spaces)}`,
        );
        return terms.every((term) => text.includes(term));
      })
    : [];
  return (
    <div className="cal-resource-picker">
      <div className="cal-resource-search">
        <Search size={16} />
        <input
          autoFocus
          aria-label="Rechercher une page"
          placeholder="Page ou carnet…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          type="button"
          className="cal-icon"
          aria-label="Fermer la sélection des pages"
          onClick={close}
        >
          <X size={17} />
        </button>
      </div>
      <div className="cal-resource-results">
        {terms.length ? (
          matches.length ? (
            matches.map((page) => (
              <button
                key={page.id}
                type="button"
                className="cal-resource-result"
                aria-pressed={selected.includes(page.id)}
                onClick={() => toggle(page.id)}
              >
                <FeuilletIcon
                  icon={page.icon}
                  iconId={page.icon_id}
                  size={20}
                />
                <span className="cal-resource-text">
                  <strong>{page.title || "Sans titre"}</strong>
                  <small>{calendarPagePath(page, pages, spaces)}</small>
                </span>
                {selected.includes(page.id) && <Check size={17} />}
              </button>
            ))
          ) : (
            <p>Aucune page trouvée.</p>
          )
        ) : roots.length ? (
          roots.map((key) => {
            const space = spaces.find((item) => item.id === key.slice(6));
            const open = !collapsedSpaces.includes(key);
            return (
              <section key={key} className="cal-tree-space">
                <button
                  type="button"
                  className="cal-resource-result"
                  aria-expanded={open}
                  onClick={() =>
                    setCollapsedSpaces((old) =>
                      open ? [...old, key] : old.filter((item) => item !== key),
                    )
                  }
                >
                  {open ? (
                    <ChevronDown size={16} />
                  ) : (
                    <ChevronRight size={16} />
                  )}
                  <Folder size={17} />
                  <span className="cal-resource-text">
                    <strong>{space?.name ?? "Pages"}</strong>
                  </span>
                </button>
                {open && byParent.get(key)?.map((page) => row(page, 1))}
              </section>
            );
          })
        ) : (
          <p>Aucune page dans ce Feuillet.</p>
        )}
      </div>
      <button
        type="button"
        onClick={close}
        className="cal-primary cal-resource-done"
      >
        Terminé{selected.length ? ` · ${selected.length}` : ""}
      </button>
    </div>
  );
}

export function CalendarPages({
  pages,
  spaces,
  ids,
  onChange,
}: {
  pages: Page[];
  spaces: Space[];
  ids: string[];
  onChange: (ids: string[]) => void;
}) {
  const [picking, setPicking] = useState(false);
  function toggle(id: string) {
    onChange(
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }
  return (
    <div className="cal-resource-group">
      <strong>Pages Feuillet</strong>
      {ids.map((id) => {
        const page = pages.find((item) => item.id === id);
        return (
          <ResourceChip key={id} onRemove={() => toggle(id)}>
            <a
              href={pageUrl(page?.slug || id)}
              target="_blank"
              rel="noopener"
              title={
                page
                  ? calendarPagePath(page, pages, spaces)
                  : "Page indisponible"
              }
            >
              <FeuilletIcon
                icon={page?.icon ?? "lucide:file-text"}
                iconId={page?.icon_id}
                size={19}
              />
              <span className="cal-resource-name">
                {page?.title || "Page indisponible"}
              </span>
              <ExternalLink size={14} />
            </a>
          </ResourceChip>
        );
      })}
      {picking ? (
        <CalendarPagePicker
          pages={pages}
          spaces={spaces}
          selected={ids}
          toggle={toggle}
          close={() => setPicking(false)}
        />
      ) : (
        <button
          type="button"
          className="cal-add-resource"
          onClick={() => setPicking(true)}
        >
          <Plus size={16} /> Associer une page
        </button>
      )}
    </div>
  );
}

function FileIcon({ file }: { file?: FileRecord }) {
  return file?.mime.startsWith("image/") ? (
    <img
      className="cal-resource-image"
      src={thumbUrl(file.id, 96)}
      alt=""
      loading="lazy"
    />
  ) : (
    <FileText size={19} />
  );
}

export function CalendarFiles({
  files,
  libraryStatus,
  ids,
  onChange,
  onUpload,
  onBusy,
}: {
  files: FileRecord[];
  libraryStatus: "loading" | "ready" | "error";
  ids: string[];
  onChange: (ids: string[]) => void;
  onUpload: (files: FileRecord[]) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(24);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const matches = files.filter((file) =>
    calendarNormalize(`${file.name} ${file.description ?? ""}`).includes(
      calendarNormalize(query.trim()),
    ),
  );
  function toggle(id: string) {
    onChange(
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }
  async function upload(selected: File[]) {
    if (!selected.length) return;
    setError("");
    setProgress(0);
    onBusy(true);
    const added: FileRecord[] = [];
    try {
      for (const [index, file] of selected.entries()) {
        const result = await uploadLibraryFile(file, file.name, (value) =>
          setProgress(Math.round(((index + value) / selected.length) * 100)),
        );
        added.push(result);
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      if (added.length) {
        onUpload(added);
        onChange([...new Set([...ids, ...added.map((file) => file.id)])]);
      }
      setProgress(null);
      onBusy(false);
    }
  }
  return (
    <div className="cal-resource-group">
      <strong>Images et fichiers</strong>
      {ids.map((id) => {
        const file = files.find((item) => item.id === id);
        return (
          <ResourceChip
            key={id}
            onRemove={() => toggle(id)}
            disabled={progress !== null}
          >
            <a
              href={
                file?.mime.startsWith("image/")
                  ? fileUrl(id)
                  : `file-preview.php?id=${encodeURIComponent(id)}`
              }
              target="_blank"
              rel="noopener"
            >
              <FileIcon file={file} />
              <span className="cal-resource-name">
                {file?.name ?? "Fichier indisponible"}
              </span>
              <ExternalLink size={14} />
            </a>
          </ResourceChip>
        );
      })}
      <div className="cal-resource-actions">
        <button
          type="button"
          className="cal-add-resource"
          onClick={() => setPicking(!picking)}
          disabled={progress !== null}
        >
          <Image size={16} /> Bibliothèque
        </button>
        <label className="cal-upload-label">
          <Upload size={16} /> Importer
          <input
            type="file"
            multiple
            disabled={progress !== null}
            onChange={(event) => {
              const selected = Array.from(event.target.files ?? []);
              event.target.value = "";
              void upload(selected);
            }}
          />
        </label>
      </div>
      {progress !== null && (
        <progress max={100} value={progress} aria-label="Envoi des fichiers" />
      )}
      {error && (
        <p className="calendar-error" role="alert">
          {error}
        </p>
      )}
      {picking && (
        <div className="cal-resource-picker">
          <div className="cal-resource-search">
            <Search size={16} />
            <input
              aria-label="Rechercher un fichier"
              value={query}
              placeholder="Nom ou description du fichier…"
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(24);
              }}
            />
            <button
              type="button"
              className="cal-icon"
              aria-label="Fermer la bibliothèque"
              onClick={() => setPicking(false)}
            >
              <X size={17} />
            </button>
          </div>
          <div className="cal-resource-results">
            {matches.slice(0, limit).map((file) => (
              <button
                className="cal-resource-result"
                key={file.id}
                type="button"
                aria-pressed={ids.includes(file.id)}
                disabled={progress !== null}
                onClick={() => toggle(file.id)}
              >
                <FileIcon file={file} />
                <span className="cal-resource-text">
                  <strong>{file.name}</strong>
                  <small>{file.description || file.mime}</small>
                </span>
                {ids.includes(file.id) && <Check size={17} />}
              </button>
            ))}
            {!matches.length && (
              <p>
                {libraryStatus === "loading"
                  ? "Chargement de la bibliothèque…"
                  : libraryStatus === "error"
                    ? "Bibliothèque indisponible."
                    : "Aucun fichier trouvé."}
              </p>
            )}
            {matches.length > limit && (
              <button type="button" onClick={() => setLimit(limit + 24)}>
                Afficher plus
              </button>
            )}
          </div>
          <button
            type="button"
            className="cal-primary cal-resource-done"
            onClick={() => setPicking(false)}
          >
            Terminé
          </button>
        </div>
      )}
    </div>
  );
}

export function CalendarLinks({
  links,
  onChange,
}: {
  links: CalendarLink[];
  onChange: (links: CalendarLink[]) => void;
}) {
  return (
    <div className="cal-resource-group">
      <strong>Liens web</strong>
      {links.map((link, index) => (
        <div className="cal-link-edit" key={index}>
          <Link2 size={18} />
          <div>
            <input
              aria-label={`Nom du lien ${index + 1}`}
              placeholder="Nom du lien (facultatif)"
              value={link.label}
              maxLength={160}
              onChange={(event) =>
                onChange(
                  links.map((item, i) =>
                    i === index ? { ...item, label: event.target.value } : item,
                  ),
                )
              }
            />
            <input
              type="url"
              required
              value={link.url}
              maxLength={2000}
              aria-label={`URL ${index + 1}`}
              placeholder="https://…"
              onChange={(event) =>
                onChange(
                  links.map((item, i) =>
                    i === index ? { ...item, url: event.target.value } : item,
                  ),
                )
              }
            />
          </div>
          <button
            type="button"
            className="cal-icon"
            aria-label={`Retirer le lien ${index + 1}`}
            onClick={() => onChange(links.filter((_, i) => i !== index))}
          >
            <X size={17} />
          </button>
        </div>
      ))}
      {links.length < 30 && (
        <button
          className="cal-add-resource"
          type="button"
          onClick={() => onChange([...links, { label: "", url: "" }])}
        >
          <Plus size={16} /> Ajouter une URL
        </button>
      )}
    </div>
  );
}
