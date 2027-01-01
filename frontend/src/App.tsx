import { authenticateWithKey, IdentitySettings, LoginPage } from "./Identity";
import { SidebarShortcutNav, SidebarShortcutManager, ShortcutPagePanel, emptyShortcuts, type SidebarShortcut, type ShortcutList } from "./SidebarShortcuts";
import { updatePageFavicon } from "./page-favicon";
import { focusPresentationSection, presentationEditorRequest } from "./presentation-edit";
import { BackupManager } from "./BackupManager";
import { PageTemplatePicker, SavePageTemplate, StudentPreview } from "./PageTools";
import { PageComparison, type Revision } from "./PageComparison";
import "./page-tools.css";
import { PageSearch, type SearchResult } from "./PageSearch";
import { MindMapLibrary } from "./MindMapLibrary";
import { ToolLauncher, mapsToolHref, pedagogyToolHref } from "./ToolLauncher";
import type { MapData } from "./mind-map-model";
import { LibraryNavigator, LibrarySearchField } from "./LibraryNavigator";
import { GlobalAppearanceControls } from "./Customization";
import { SettingsWorkspace } from "./SettingsWorkspace";
import { CalendarWorkspace } from "./CalendarWorkspace";
import { CalendarSettings } from "./CalendarSettings";
import { VisitorToolsSettings } from "./VisitorToolsSettings";
import { EditorTabs } from "./EditorTabs";
import {
  useUpdates,
  UpdateBanner,
  UpdatePanel,
  UpdateProgress,
} from "./Updates";
import { FeuilletLogo } from "./FeuilletLogo";
import { PublicLinkSharing } from "./PublicLinkSharing";
import { publicPageLink } from "./public-sharing";
import { PublicHomePanel } from "./PublicHomePanel";
import { AdminHome } from "./AdminHome";
import { ContextMenu, type MenuAction } from "./ContextMenu";
import { Select } from "./Select";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { navigationShortcutMatches } from "./navigation";
import { MediaUsage } from "./MediaUsage";
import type { Editor } from "@tiptap/core";
import {
  Table as TableIcon,
  Menu,
  Search,
  Plus,
  ChevronDown,
  ChevronRight,
  Star,
  FileText,
  FileCode,
  Globe,
  Lock,
  MoreHorizontal,
  Copy,
  Trash2,
  History,
  ExternalLink,
  LogOut,
  LogIn,
  X,
  FileInput,
  Link2,
  MessageSquare,
  Users,
  Download,
  Boxes,
  CalendarDays,
  ArrowLeft,
  Settings,
  Check,
  AlertCircle,
  LoaderCircle,
  Image as ImageIcon,
  Folder,
  BookOpen,
  LayoutGrid,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
  Cloud,
  PanelLeftClose,
  Move,
  File,
  Music,
  Video,
  Palette,
  Maximize,
  Minimize,
  Pencil,
  Eye,
  LayoutTemplate,
  Presentation,
} from "lucide-react";
import { SidebarResizer } from "./SidebarResizer";
import { InternetImagePicker, type InternetImage } from "./InternetImagePicker";
import { IconPicker, FeuilletIcon } from "./IconPicker";
import {
  ThemeToggle,
  readThemePreference,
  storeThemePreference,
  applyThemePreference,
  useSystemDark,
  type ThemePreference,
} from "./ThemeToggle";
import { PoweredBy } from "./PoweredBy";
import { OnlineVideoForm } from "./ExternalEmbed";
import CourseEditor, { type EditorRequest } from "./Editor";
import { AppContext } from "./context";
import { ImageLightbox, type ZoomImage } from "./MediaLightbox";
import { DatabaseManager } from "./Database";
import { DatabasePicker } from "./DatabaseSurface";
import {
  CategoriesEditor,
  ThemeControls,
  ColorControl,
  NotebookControls,
  CoverTools,
  themeStyle,
} from "./Customization";
import "./app-v3.css";
import {
  api,
  setCsrf,
  type Session,
  type Category,
  type Notebook,
  type Page,
  type Doc,
  type FileRecord,
  emptyDoc,
  fileUrl,
  thumbUrl,
  pageUrl,
  sizeLabel,
  safeLink,
  type Space,
  type Appearance,
  type ImagePurpose,
  type Attribution,
  defaultAppearance,
} from "./types";

import "./app-v2.css";

const settingsGroupStorageKey = "feuillet.settings-group";

function useNavigationPreference(key: string, fallback: boolean) {
  const storageKey = `feuillet.${key}`;
  const [value, setValue] = useState(() => {
    try { return (localStorage.getItem(storageKey) ?? String(fallback)) === "true"; }
    catch { return fallback; }
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, String(value)); } catch {}
  }, [storageKey, value]);
  return [value, setValue] as const;
}

function Modal({
  title,
  children,
  onClose,
  wide = false,
  closeDisabled = false,
  settings = false,
  calendar = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void | Promise<void>;
  wide?: boolean;
  closeDisabled?: boolean;
  settings?: boolean;
  calendar?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const headingId = useId();
  const [settingsSaving, setSettingsSaving] = useState(false);
  function requestClose() {
    if (closing.current || modalControls.current.closeDisabled) return;
    const node = ref.current;
    const closingTitle = modalControls.current.title;
    if (settings) {
      closing.current = true;
      setSettingsSaving(true);
      void Promise.resolve(modalControls.current.onClose()).finally(() => {
        closing.current = false;
        if (ref.current) setSettingsSaving(false);
      });
      return;
    }
    if (!node?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { modalControls.current.onClose(); return; }
    closing.current = true;
    const backdrop = node.parentElement;
    if (backdrop) backdrop.animate(
      [{ opacity: getComputedStyle(backdrop).opacity }, { opacity: 0 }],
      { duration: 220, easing: 'ease-out', fill: 'forwards' },
    );
    const animation = node.animate(
      [{ transform: getComputedStyle(node).transform }, { transform: 'translate3d(0,14px,0) scale(.96)' }],
      { duration: 220, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' },
    );
    animation.finished.catch(()=>{}).then(()=>{
      closing.current=false;
      if (ref.current===node && node.getAttribute('aria-label')===closingTitle) modalControls.current.onClose();
    });
  }
  const modalControls = useRef({ onClose, closeDisabled, title });
  modalControls.current = { onClose, closeDisabled, title };
  useEffect(() => {
    const before = document.activeElement as HTMLElement;
    const handle = (e: KeyboardEvent) => {
      if ((settings || calendar) && (e.defaultPrevented || document.querySelector("dialog[open],.feuillet-floating:popover-open"))) return;
      if (e.key === "Escape" && !modalControls.current.closeDisabled)
        requestClose();
      if (e.key === "Tab") {
        const candidates = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled):not([aria-hidden="true"]),textarea:not(:disabled),a[href],iframe[title],[tabindex="0"]',
        );
        const nodes = settings || calendar ? Array.from(candidates || []).filter((item) =>
          item.tabIndex >= 0 && !item.closest("[inert],[hidden]") && item.getClientRects().length > 0) : candidates;
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    const initial = settings && !matchMedia("(max-width: 720px)").matches
      ? 'input[type="search"]' : "input,button";
    ref.current?.querySelector<HTMLElement>(initial)?.focus();
    document.body.classList.add("modal-open");
    return () => {
      document.removeEventListener("keydown", handle);
      document.body.classList.remove("modal-open");
      before?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !closeDisabled) requestClose();
      }}
    >
      <div
        className={`modal ${wide ? "wide" : ""} ${settings ? "settings-modal" : ""} ${calendar ? "calendar-modal" : ""}`}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={settings ? undefined : title}
        aria-labelledby={settings ? headingId : undefined}
      >
        <div className={settings ? "settings-modal-header" : "modal-heading"}>
          {settings && <span className="settings-brand"><FeuilletLogo size={29} /></span>}
          <h2 id={headingId}>{title}</h2>
          <button
            className="icon-button"
            aria-label={settings ? "Fermer les réglages" : "Fermer"}
            disabled={closeDisabled || settingsSaving}
            onClick={requestClose}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function MediaCredit({
  credit,
  label = "Image",
}: {
  credit?: Attribution | null;
  label?: string;
}) {
  if (!credit) return null;
  return (
    <small className="media-credit">
      <span>
        {label} : {credit.author || credit.source_name || "Wikimedia Commons"}
        {credit.license ? ` · ${credit.license}` : ""}
      </span>
      {credit.source_url && (
        <a
          href={safeLink(credit.source_url)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Source ↗
        </a>
      )}
      {credit.license_url && (
        <a
          href={safeLink(credit.license_url)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Licence ↗
        </a>
      )}
    </small>
  );
}
function Spinner() {
  return <LoaderCircle className="spin" size={18} />;
}
function defaults(): Omit<
  Page,
  | "id"
  | "slug"
  | "version"
  | "visibility"
  | "has_unpublished_changes"
  | "published_at"
> {
  return {
    parent_id: null,
    title: "Sans titre",
    icon: "lucide:file-text",
    cover_id: null,
    icon_id: null,
    space_id: null,
    appearance: {},
    kind: "page",
    description: "",
    tags: [],
    source_url: "",
    source_name: "",
    sort_order: 0,
    content: emptyDoc,
  };
}
function readFavorites() {
  try {
    return JSON.parse(
      localStorage.getItem("feuillet-favorites") || "[]",
    ) as string[];
  } catch {
    return [];
  }
}
function titleOf(p: Page) {
  return p.title || "Sans titre";
}

const loginHome = document.getElementById("root")?.hasAttribute("data-login-home");

export default function App() {
  const [presentEdit] = useState(presentationEditorRequest);
  const framedSlideFocused = useRef(false);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [dashboard, setDashboard] = useState(false);
  const [dashboardSpace, setDashboardSpace] = useState("");
  const spacesRef = useRef<Space[]>([]);
  const navigationRequest = useRef(0);
  const [activeSpace, setActiveSpace] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [notebook, setNotebook] = useState<Notebook>({
    title: "Feuillet.",
    subtitle: "Mes notes, simplement",
    max_upload: 104857600,
    auto_publish: true,
    icon: "f.",
    icon_id: null,
  });
  const [serverLimit, setServerLimit] = useState(104857600);
  const [zoomedImage, setZoomedImage] = useState<ZoomImage | null>(null);
  const [databaseSearchTarget, setDatabaseSearchTarget] = useState<{ id: string; rowId?: string; action?: {kind:"newRecord"|"newForm";title:string} }>();
  const [searchFileId, setSearchFileId] = useState("");
  const mapInsertEditor = useRef<Editor | null>(null);
  const [databaseMode, setDatabaseMode] = useState<
    "manage" | "database" | "form"
  >("manage");
  const dbCallback = useRef<((id: string) => void) | null>(null);
  const formCallback = useRef<((id: string) => void) | null>(null);
  const focusNewTitle = useRef<string | null>(null);
  const [appearance, setAppearance] = useState<Appearance>(defaultAppearance);
  const [themePreference, setThemePreference] =
    useState<ThemePreference>(readThemePreference);
  const systemDark = useSystemDark();
  const displayAppearance = applyThemePreference(
    appearance,
    themePreference,
    systemDark,
  );
  function changeTheme(value: ThemePreference) {
    storeThemePreference(value);
    setThemePreference(value);
  }
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === "feuillet.theme")
        setThemePreference(readThemePreference());
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  useEffect(() => {
    Object.entries(themeStyle(displayAppearance)).forEach(([key, value]) => {
      if (key.startsWith("--"))
        document.documentElement.style.setProperty(key, String(value));
    });
    document.documentElement.style.colorScheme =
      displayAppearance.mode === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = displayAppearance.mode;
    document.body.dataset.theme = displayAppearance.mode;
  }, [appearance, themePreference, systemDark]);
  const appearanceRef = useRef<Appearance>(defaultAppearance);
  const appearanceSave = useRef<Promise<any>>(Promise.resolve());
  const [appearanceScope, setAppearanceScope] = useState<"global" | "page">(
    "global",
  );
  const [focus, setFocus] = useState(!!presentEdit);
  const [iconSpaceId, setIconSpaceId] = useState("");
  const spaceSave = useRef<Promise<void>>(Promise.resolve());
  const [spaceForm, setSpaceForm] = useState({ id: "", name: "", icon: "lucide:library", sidebar_color: "" });
  const [moveSpace, setMoveSpace] = useState("");
  const [imageTab, setImageTab] = useState<"files" | "internet">("files");
  const [renaming, setRenaming] = useState<FileRecord | null>(null);
  const [newFileName, setNewFileName] = useState("");
  const [newFileDescription, setNewFileDescription] = useState<string>();
  const [fileDetailsLoading, setFileDetailsLoading] = useState(false);
  const renameFromLibrary = useRef(false);
  const fileEditSequence = useRef(0);
  const imageCallback = useRef<((file: FileRecord) => void) | null>(null);
  const renameCallback = useRef<((file: FileRecord) => void) | null>(null);
  const modalRef = useRef<string | null>(null);

  const [session, setSession] = useState<Session | null>(null);
  const visitorToolsFlush = useRef<(() => Promise<void>) | null>(null);
  const notebookFlush = useRef<(() => Promise<void>) | null>(null);
  const publicHomeFlush = useRef<(() => Promise<void>) | null>(null);
  const updates = useUpdates(
    !!session?.authenticated && session.owner !== false,
    session?.csrf || "",
    async () => (await flushSettings()) && (await save()),
  );
  const [pages, setPages] = useState<Page[]>([]);
  const [trash, setTrash] = useState<Page[]>([]);
  const [draft, setDraft] = useState<Page | null>(null);
  const [tabNavigation, setTabNavigation] = useState({ id: "", newTab: false });
  const [loading, setLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);
  const [fatal, setFatal] = useState("");
  const [saveStatus, setSaveStatus] = useState<
    "saved" | "saving" | "dirty" | "error" | "conflict"
  >("saved");
  const [saveError, setSaveError] = useState("");
  const [sidebar, setSidebar] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(() => {
    try {
      return localStorage.getItem("feuillet.sidebar-hidden") === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("feuillet.sidebar-hidden", String(sidebarHidden));
    } catch {}
  }, [sidebarHidden]);
  const [mobile, setMobile] = useState(
    () => window.matchMedia("(max-width: 760px)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  function toggleNavigation() {
    if (mobile) setSidebar((v) => !v);
    else if (focus) {
      setFocus(false);
      setSidebarHidden(false);
    } else setSidebarHidden((v) => !v);
  }
  const [expandedBranches, setExpandedBranches] = useState<Set<string>>(() => new Set());
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const [shortcuts,setShortcuts]=useState<ShortcutList>(emptyShortcuts);
  const [shortcutsOpen,setShortcutsOpen]=useNavigationPreference("sidebarShortcutsOpen",true);
  const [shortcutBusy,setShortcutBusy]=useState("");
  const [shortcutPanel,setShortcutPanel]=useState<Page|null>(null);
  const [shortcutDatabaseName,setShortcutDatabaseName]=useState("");
  const quickActionPending = useRef(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [notebookDrawerOpen, setNotebookDrawerOpen] = useNavigationPreference("notebook-drawer-open", false);
  const [hideSingleNotebook, setHideSingleNotebook] = useNavigationPreference("hide-single-notebook", true);
  const [kind, setKind] = useState("");
  const [modal, setModal] = useState<string | null>(null);
  const [settingsGroup, setSettingsGroup] = useState(() => {
    try { return localStorage.getItem(settingsGroupStorageKey) ?? ""; }
    catch { return ""; }
  });
  const [toast, setToast] = useState("");
  const [pdfDownload, setPdfDownload] = useState<{
    url: string;
    filename: string;
    size: number;
  } | null>(null);
  const pdfUrlRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    },
    [],
  );
  const [busy, setBusy] = useState(false);
  const [transferUndo, setTransferUndo] = useState<any>(null);
  const transferring = useRef(false);
  const [modalError, setModalError] = useState("");
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [fileQuery, setFileQuery] = useState("");
  const [requested, setRequested] = useState<
    EditorRequest | "cover" | "icon" | null
  >(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [history, setHistory] = useState<Revision[]>([]);
  const [health, setHealth] = useState<any>(null);
  const [pageContext, setPageContext] = useState<{
    id: string;
    point?: { x: number; y: number };
    anchor?: HTMLElement;
    cover?: boolean;
    notebook?: boolean;
  } | null>(null);

  const [linkForm, setLinkForm] = useState({
    href: "",
    title: "",
    description: "",
    source: "",
  });
  const [moveParent, setMoveParent] = useState("");
  const [iconTarget, setIconTarget] = useState<"page" | "notebook" | "space">(
    "page",
  );
  const editorRef = useRef<Editor | null>(null);
  const insertEditor = useRef<Editor | null>(null);
  const draftRef = useRef<Page | null>(null);
  const dirtyRef = useRef(false);
  const savePromise = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const admin = !!session?.authenticated;
  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    const refresh = () => {
      void api<{ enabled: boolean }>("pedagogy_status", undefined, {}, controller.signal)
        .then(({ enabled }) => setSession((previous) => previous && previous.pedagogy_enabled !== enabled
          ? { ...previous, pedagogy_enabled: enabled } : previous))
        .catch(() => {});
    };
    const changed = (event: StorageEvent) => { if (event.key === "feuillet.pedagogy.changed") refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", changed);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", changed);
    };
  }, [admin]);
  useEffect(() => {
    if (!admin) return;
    const shortcut = (event: KeyboardEvent) => {
      const binding = notebook.sidebar_shortcut ?? "Mod+Shift+L";
      if (navigationShortcutMatches(binding, event)) {
        event.preventDefault();
        event.stopPropagation();
        toggleNavigation();
      }
    };
    document.addEventListener("keydown", shortcut, true);
    return () => document.removeEventListener("keydown", shortcut, true);
  }, [admin, notebook.sidebar_shortcut, mobile, focus]);
  const adminRef = useRef(admin);
  adminRef.current = admin;
  function notify(message: string) {
    setToast(message);
  }
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => setToast(""), 5000);
      return () => clearTimeout(id);
    }
  }, [toast]);
  function updateDraft(patch: Partial<Page>) {
    if (!draftRef.current) return;
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    dirtyRef.current = true;
    setDraft(next);
    setSaveStatus("dirty");
  }
  useEffect(() => {
    const changed = (event: Event) => {
      const { dbId, deletedPropertyId, pageVersions } =
        (event as CustomEvent).detail || {};
      if (!deletedPropertyId || !pageVersions || !draftRef.current) return;
      const current = draftRef.current;
      const change = pageVersions[current.id];
      if (!change) return;
      if (current.version !== change.before) {
        notify(
          "La page a aussi été modifiée ailleurs. Recharge-la avant de poursuivre la rédaction.",
        );
        return;
      }
      let content = current.content;
      const editor = editorRef.current;
      if (editor && !editor.isDestroyed) {
        const transaction = editor.state.tr;
        editor.state.doc.descendants((node, position) => {
          if (
            node.type.name !== "databaseView" ||
            node.attrs.dbId !== dbId ||
            !node.attrs.viewConfig
          )
            return;
          const previous = node.attrs.viewConfig;
          const viewConfig = {
            ...previous,
            filters: (previous.filters || []).filter(
              (f: any) => f.propertyId !== deletedPropertyId,
            ),
            hiddenPropertyIds: (previous.hiddenPropertyIds || []).filter(
              (id: string) => id !== deletedPropertyId,
            ),
            sort:
              previous.sort?.propertyId === deletedPropertyId
                ? null
                : previous.sort,
          };
          transaction.setNodeMarkup(position, undefined, {
            ...node.attrs,
            viewConfig,
          });
        });
        if (transaction.docChanged) {
          editor.view.dispatch(transaction.setMeta("preventUpdate", true));
          content = editor.getJSON();
        }
      }
      const next = { ...current, content, version: change.after };
      draftRef.current = next;
      setDraft(next);
      void loadList().catch(() => {});
    };
    window.addEventListener("feuillet:database-changed", changed);
    return () =>
      window.removeEventListener("feuillet:database-changed", changed);
  }, []);
  async function loadList() {
    const result = await api("pages");
    setPages(result.pages || []);
    if (result.spaces?.length)
      setActiveSpace((current) =>
        result.spaces.some((s: Space) => s.id === current)
          ? current
          : result.spaces[0].id,
      );
    setTrash(result.trash || []);
    if (result.spaces) {
      spacesRef.current = result.spaces;
      setSpaces(result.spaces);
    }
    if (result.categories) setCategories(result.categories);
    return result.pages as Page[];
  }
  function updateList(page: Page) {
    setPages((prev) =>
      prev.some((p) => String(p.id) === String(page.id))
        ? prev.map((p) =>
            String(p.id) === String(page.id) ? { ...p, ...page } : p,
          )
        : [...prev, page],
    );
  }
  useEffect(() => {
    const protect = (event: DragEvent) => {
      if (
        event.dataTransfer?.types.includes("Files") &&
        !(
          event.target instanceof HTMLInputElement &&
          event.target.type === "file"
        )
      )
        event.preventDefault();
    };
    const fallback = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) {
        event.preventDefault();
        notify(
          adminRef.current
            ? "Dépose tes fichiers à l’endroit souhaité dans le contenu d’une page."
            : "Connecte-toi pour ajouter des fichiers à une page.",
        );
      }
    };
    window.addEventListener("dragover", protect, true);
    window.addEventListener("drop", protect, true);
    window.addEventListener("drop", fallback);
    return () => {
      window.removeEventListener("dragover", protect, true);
      window.removeEventListener("drop", protect, true);
      window.removeEventListener("drop", fallback);
    };
  }, []);
  async function save(): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current);
    if (savePromise.current) return savePromise.current;
    if (!dirtyRef.current || !draftRef.current || !adminRef.current)
      return true;
    const task = (async () => {
      setSaveError("");
      try {
        while (dirtyRef.current && draftRef.current) {
          const snapshot = draftRef.current;
          dirtyRef.current = false;
          setSaveStatus("saving");
          const { page } = await api("save", {
            ...snapshot,
            content: snapshot.content || emptyDoc,
          });
          if (String(draftRef.current?.id) === String(snapshot.id)) {
            const changed = draftRef.current !== snapshot;
            const next = changed
              ? {
                  ...draftRef.current!,
                  version: page.version,
                  visibility: page.visibility,
                  has_unpublished_changes: page.has_unpublished_changes,
                }
              : { ...snapshot, ...page };
            draftRef.current = next;
            setDraft(next);
            updateList({ ...page, content: undefined });
          }
          setSaveStatus(dirtyRef.current ? "dirty" : "saved");
        }
        return true;
      } catch (e) {
        dirtyRef.current = true;
        setSaveError((e as Error).message);
        setSaveStatus((e as any).status === 409 ? "conflict" : "error");
        return false;
      } finally {
        savePromise.current = null;
      }
    })();
    savePromise.current = task;
    return task;
  }
  useEffect(() => {
    if (admin && dirtyRef.current) {
      timer.current = setTimeout(() => void save(), 900);
      return () => {
        if (timer.current) clearTimeout(timer.current);
      };
    }
  }, [draft]);
  useEffect(() => {
    const prevent = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, []);
  async function pasteBlocks(
    content: Doc,
    paths: number[][],
    sourceId: string,
  ): Promise<Doc> {
    const source = draftRef.current,
      editor = editorRef.current;
    if (!source || !editor || transferring.current)
      throw new Error("Une opération est déjà en cours.");
    if (
      !document.dispatchEvent(
        new Event("feuillet:before-page-change", { cancelable: true }),
      )
    )
      throw new Error(
        "Enregistre ou annule la modification en cours avant de coller.",
      );
    const before = editor.state.doc,
      root = document.getElementById("root"),
      wasInert = root?.inert;
    transferring.current = true;
    editor.setEditable(false, false);
    if (root) {
      root.inert = true;
      root.setAttribute("aria-busy", "true");
    }
    setBusy(true);
    notify("Création d’une copie indépendante…");
    const blockNavigation = (event: Event) => event.preventDefault();
    document.addEventListener("feuillet:before-page-change", blockNavigation);
    try {
      if (!(await save()))
        throw new Error("Enregistre la page avant de coller ces blocs.");
      if (!editor.state.doc.eq(before) || draftRef.current?.id !== source.id)
        throw new Error("La page a changé. Recommence le collage.");
      const result = await api("blocks_copy", {
        id: source.id,
        version: draftRef.current!.version,
        content,
        paths,
        source_id: sourceId,
      });
      draftRef.current = result.page;
      setDraft(result.page);
      dirtyRef.current = false;
      setSaveStatus("saved");
      updateList(result.page);
      if (result.files?.length) setFiles((prev) => [...result.files, ...prev]);
      await loadList().catch(() => {});
      return result.page.content;
    } finally {
      transferring.current = false;
      setBusy(false);
      if (root) {
        root.inert = !!wasInert;
        root.removeAttribute("aria-busy");
      }
      document.removeEventListener(
        "feuillet:before-page-change",
        blockNavigation,
      );
      if (!editor.isDestroyed) editor.setEditable(true, false);
    }
  }
  async function moveToPage(targetId: string, paths: number[][], content: Doc) {
    const source = draftRef.current,
      editor = editorRef.current;
    if (!source || !editor || transferring.current) return;
    if (targetId === String(source.id)) {
      notify("Choisis une autre page pour déplacer ces blocs.");
      return;
    }
    if (
      !document.dispatchEvent(
        new Event("feuillet:before-page-change", { cancelable: true }),
      )
    )
      return;
    transferring.current = true;
    editor.setEditable(false, false);
    setBusy(true);
    const blockNavigation = (event: Event) => event.preventDefault();
    document.addEventListener("feuillet:before-page-change", blockNavigation);
    try {
      updateDraft({ content });
      if (!(await save()))
        throw new Error("Enregistre la page avant de déplacer les blocs.");
      const { page: target } = await api("page", undefined, { id: targetId });
      if (!editor.state.doc.eq(editor.schema.nodeFromJSON(content)))
        throw new Error("La page a changé. Recommence le déplacement.");
      const result = await api("blocks_transfer", {
        source_id: source.id,
        source_version: draftRef.current!.version,
        target_id: target.id,
        target_version: target.version,
        paths,
      });
      draftRef.current = result.source;
      setDraft(result.source);
      dirtyRef.current = false;
      setEditorEpoch((n) => n + 1);
      updateList(result.source);
      updateList(result.target);
      setSaveStatus("saved");
      setTransferUndo({ ...result.undo, title: result.target.title });
      notify(
        `${result.count} bloc${result.count > 1 ? "s" : ""} déplacé${result.count > 1 ? "s" : ""} vers « ${result.target.title} ».`,
      );
    } catch (error) {
      notify((error as Error).message);
    } finally {
      transferring.current = false;
      setBusy(false);
      document.removeEventListener(
        "feuillet:before-page-change",
        blockNavigation,
      );
      if (!editor.isDestroyed) editor.setEditable(true, false);
    }
  }
  async function undoPageTransfer() {
    if (!transferUndo || transferring.current) return;
    if (
      !document.dispatchEvent(
        new Event("feuillet:before-page-change", { cancelable: true }),
      )
    )
      return;
    if (!(await save())) return;
    setBusy(true);
    try {
      const result = await api("blocks_restore", transferUndo);
      updateList(result.source);
      updateList(result.target);
      if (
        draftRef.current?.id === result.source.id ||
        draftRef.current?.id === result.target.id
      ) {
        const next =
          draftRef.current?.id === result.source.id
            ? result.source
            : result.target;
        draftRef.current = next;
        setDraft(next);
        setEditorEpoch((n) => n + 1);
      }
      setTransferUndo(null);
      notify("Déplacement annulé.");
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function openPage(
    id: string,
    replace = false,
    skipSave = false,
    newTab = false,
  ) {
    if (presentEdit && draftRef.current && id !== draftRef.current.id && id !== draftRef.current.slug) {
      window.open(pageUrl(id), "_blank", "noopener,noreferrer");
      return;
    }
    if (
      !document.dispatchEvent(
        new Event("feuillet:before-page-change", { cancelable: true }),
      )
    ) {
      notify(
        "Enregistre ou annule la fiche, le champ ou le formulaire en cours avant de changer de page.",
      );
      return;
    }
    if (!skipSave && !(await save())) {
      notify("La page doit être enregistrée avant de la quitter.");
      return;
    }
    const request = ++navigationRequest.current;
    setDashboard(false);
    setPageContext(null);
    setSidebar(false);
    setPageLoading(true);
    setSaveError("");
    try {
      const { page } = await api("page", undefined, { id });
      if (request !== navigationRequest.current) return;
      setTabNavigation({ id: String(page.id), newTab });
      const changedPage = String(draftRef.current?.id) !== String(page.id);
      draftRef.current = page;
      dirtyRef.current = false;
      setDraft(page);
      setActiveSpace(String(page.space_id || ""));
      setFocus(!!presentEdit || (page.appearance?.focus ?? appearanceRef.current.focus));
      setEditorEpoch((n) => n + 1);
      setSaveStatus("saved");
      const url = presentEdit
        ? `${pageUrl(page.id)}&edit=1&${presentEdit.kind === "quick" ? "quick_edit=1" : `present_edit=${presentEdit.slide}`}`
        : pageUrl(page.slug || page.id);
      if (replace) window.history.replaceState({}, "", url);
      else window.history.pushState({}, "", url);
      if (changedPage)
        requestAnimationFrame(() => {
          window.scrollTo(0, 0);
          document.querySelector(".main-panel")?.scrollTo(0, 0);
        });
    } catch (e) {
      if (request === navigationRequest.current) notify((e as Error).message);
    } finally {
      if (request === navigationRequest.current) setPageLoading(false);
    }
  }
  async function openDashboard(replace = false, requestedSpace = "") {
    if (!adminRef.current || !(await save())) return;
    if (
      !document.dispatchEvent(
        new Event("feuillet:before-page-change", { cancelable: true }),
      )
    )
      return;
    setPageContext(null);
    navigationRequest.current++;
    setPageLoading(false);
    setFocus(false);
    const space = spacesRef.current.find(
      (item) => String(item.id) === requestedSpace,
    );
    setDashboard(true);
    setDashboardSpace(space?.id || "");
    if (space) {
      setActiveSpace(String(space.id));
      setKind("");
      setSidebar(false);
    }
    setDraft(null);
    draftRef.current = null;
    editorRef.current = null;
    dirtyRef.current = false;
    setFatal("");
    const url =
      "index.php?dashboard=1" +
      (space ? "&space=" + encodeURIComponent(space.id) : "");
    if (replace) window.history.replaceState({}, "", url);
    else window.history.pushState({}, "", url);
    window.scrollTo(0, 0);
    document.querySelector(".main-panel")?.scrollTo(0, 0);
  }
  useEffect(() => {
    (async () => {
      try {
        const s = await api<Session>("session");
        setCsrf(s.csrf);
        setSession(s);
        if (s.installed === false) {
          setLoading(false);
          return;
        }
        if (
          !s.authenticated &&
          (loginHome || new URLSearchParams(location.search).has("edit"))
        ) {
          setModal("login");
          return;
        }
        const list = await loadList();
        await loadAppearance();
        const selected = new URLSearchParams(location.search).get("page");
        if (selected) {
          const p = list.find(
            (p) => String(p.id) === selected || p.slug === selected,
          );
          if (p) await openPage(String(p.id), true, true);
          else
            setFatal(
              "Cette page n’est pas disponible. Elle est peut-être privée ou a été retirée.",
            );
        } else if (s.authenticated) {
          setDashboard(true);
          const requested = new URLSearchParams(location.search).get("space");
          const space = spacesRef.current.find(
            (item) => String(item.id) === requested,
          );
          setDashboardSpace(space?.id || "");
          if (space) setActiveSpace(String(space.id));
          if (new URLSearchParams(location.search).has("calendar")) setModal("calendar");
        } else if (list.length) {
          const first = list.find((p) => !p.parent_id) || list[0];
          await openPage(String(first.id), true, true);
        }
      } catch (e) {
        setFatal((e as Error).message);
      } finally {
        setLoading(false);
      }
    })();
    const pop = () => {
      const id = new URLSearchParams(location.search).get("page");
      if (id) void openPage(id, true);
      else if (adminRef.current)
        void openDashboard(
          true,
          new URLSearchParams(location.search).get("space") || "",
        );
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (!presentEdit || !admin || loading || pageLoading || draft?.id !== presentEdit.page) return;
    async function onMessage(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== window.parent ||
          event.data?.type !== "feuillet:embedded-save" || draftRef.current?.id !== presentEdit?.page) return;
      const ready = document.dispatchEvent(new Event("feuillet:before-page-change", { cancelable: true }));
      const ok = ready && await save();
      window.parent.postMessage({
        type: "feuillet:embedded-saved",
        ok,
        error: ready ? "L’enregistrement a échoué. Vérifie le message dans l’éditeur." : "Termine les modifications en cours dans le bloc.",
      }, location.origin);
    }
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "feuillet:embedded-ready" }, location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [admin, draft?.id, loading, pageLoading, presentEdit]);
  async function perform(fn: () => Promise<void>) {
    setBusy(true);
    setModalError("");
    try {
      await fn();
    } catch (e) {
      setModalError((e as Error).message);
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function showModal(name: string) {
    if(modalRef.current === "settings" && name !== "settings" && !(await flushSettings())) return;
    setModalError("");
    setModal(name);
    setPageContext(null);
  }
  useEffect(() => {
    setKind("");
  }, [activeSpace]);
  useEffect(() => {
    if (!session) return;
    void api("settings")
      .then((result) => {
        if (result.notebook) setNotebook(result.notebook);
        if (result.server_upload_limit)
          setServerLimit(result.server_upload_limit);
      })
      .catch(() => {});
  }, [session?.authenticated]);
  useEffect(() => {
    if (!draft || focusNewTitle.current !== String(draft.id) || pageLoading)
      return;
    const frame = requestAnimationFrame(() => {
      const input =
        document.querySelector<HTMLTextAreaElement>(".page-title-input");
      if (input) {
        input.focus();
        input.select();
        focusNewTitle.current = null;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [draft?.id, pageLoading]);
  function chooseDatabase(callback: (id: string) => void) {
    dbCallback.current = callback;
    formCallback.current = null;
    setDatabaseMode("database");
    showModal("databases");
  }
  function chooseForm(callback: (id: string) => void) {
    formCallback.current = callback;
    dbCallback.current = null;
    setDatabaseMode("form");
    showModal("databases");
  }
  async function flushSettings() {
    try { await notebookFlush.current?.(); await publicHomeFlush.current?.(); await visitorToolsFlush.current?.();
      try { await appearanceSave.current; } catch { appearanceSave.current=api("settings",{appearance:appearanceRef.current});await appearanceSave.current; }
      return true; }
    catch(error) { setModalError((error as Error).message); return false; }
  }
  async function saveNotebook(value: Notebook) {
    if (!(await save()))
      throw new Error("Enregistre la page avant de modifier ces réglages.");
    const result = await api("settings", { notebook: value });
    setNotebook(result.notebook);
    const updatedPages = await loadList();
    const current = draftRef.current;
    const metadata = updatedPages.find((p) => p.id === current?.id);
    if (current && metadata && current.version === metadata.version) {
      const next = {
        ...current,
        visibility: metadata.visibility,
        has_unpublished_changes:
          dirtyRef.current || metadata.has_unpublished_changes,
      };
      draftRef.current = next;
      setDraft(next);
    }
    setServerLimit(result.server_upload_limit);
    setHealth((previous: any) =>
      previous
        ? {
            ...previous,
            upload_limit: Math.min(
              result.server_upload_limit,
              result.notebook.max_upload,
            ),
            configured_upload_limit: result.notebook.max_upload,
            server_upload_limit: result.server_upload_limit,
          }
        : previous,
    );
    setSession((prev) =>
      prev ? { ...prev, name: result.notebook.title } : prev,
    );

  }
  async function createPage(
    parent_id: string | null = null,
    options: { title?: string; open?: boolean; newTab?: boolean; space?: string; template?: string; shortcut?: boolean } = {},
  ): Promise<Page | null> {
    if (
      !document.dispatchEvent(
        new Event("feuillet:before-page-change", { cancelable: true }),
      )
    ) {
      notify(
        "Enregistre ou annule les données en cours avant de créer une page.",
      );
      return null;
    }
    if (!(await save())) return null;
    let created: Page | null = null;
    const create = async () => {
      const parent = pages.find((p) => String(p.id) === String(parent_id));
      const space = parent ? parent.space_id || "" : options.space || activeSpace;
      const metadata = {
        ...defaults(),
        parent_id,
        title: options.title || "Sans titre",
        space_id: space || null,
        category_id:
          categories.find(
            (c) =>
              c.id === kind &&
              String(c.space_id || "") ===
                String(space),
          )?.id || null,
        kind: categories.find((c) => c.id === kind)?.legacy_kind || "page",
      };
      const {page} = options.template
        ? await api("create_from_template", { page:metadata,template_id:options.template })
        : await api("save", metadata);
      created = page;
      if(options.open!==false)focusNewTitle.current = String(page.id);
      await loadList();
      if (options.open !== false)
        await openPage(String(page.id), false, false, !!options.newTab);
    };
    if(options.shortcut)await create();
    else await perform(create);
    return created;
  }
  async function publish() {
    if (!(await save())) return;
    await perform(async () => {
      const p = draftRef.current!;
      const { page, published_count } = await api("publish", {
        id: p.id,
        version: p.version,
      });
      await loadList();
      setModal(null);
      const next = { ...draftRef.current!, ...page };
      draftRef.current = next;
      setDraft(next);
      updateList(page);
      notify(
        next.visibility === "public"
          ? `${published_count} page${published_count > 1 ? "s" : ""} publiée${published_count > 1 ? "s" : ""}, sous-pages comprises.`
          : "La page et ses fichiers sont désormais privés.",
      );
    });
  }
  async function unpublish() {
    if (!(await save())) return;
    await perform(async () => {
      const p = draftRef.current!;
      const { page } = await api("visibility", {
        id: p.id,
        version: p.version,
        visibility: "private",
      });
      draftRef.current = { ...p, ...page };
      setDraft(draftRef.current);
      updateList(page);
      setModal(null);
      await loadList();
      notify("Cette page et ses sous-pages sont désormais privées.");
    });
  }
  async function duplicate() {
    if (!(await save())) return;
    await perform(async () => {
      const { page } = await api("duplicate", { id: draftRef.current!.id });
      await loadList();
      await openPage(String(page.id));
      notify("Une copie privée a été créée.");
    });
  }
  async function move() {
    if (!(await save())) return;
    await perform(async () => {
      const p = draftRef.current!;
      await api("move", {
        id: p.id,
        parent_id: moveParent || null,
        sort_order: p.sort_order,
        space_id: moveSpace || null,
        version: p.version,
      });
      await loadList();
      await openPage(String(p.id));
      setModal(null);
      notify("La page a été déplacée.");
    });
  }
  async function remove() {
    if (!(await save())) return;
    await perform(async () => {
      const id = draftRef.current!.id;
      await api("trash", { id });
      draftRef.current = null;
      setDraft(null);
      dirtyRef.current = false;
      const list = await loadList();
      setModal(null);
      if (list.length) await openPage(String(list[0].id));
      else window.history.replaceState({}, "", "index.php");
      notify("La page a été placée dans la corbeille.");
    });
  }
  async function loadAppearance() {
    const settings = await api("settings");
    appearanceRef.current = { ...defaultAppearance, ...settings.appearance };
    setAppearance(appearanceRef.current);
  }
  async function login(e?: React.FormEvent<HTMLFormElement>, automatic?: AbortSignal, remember = false) {
    e?.preventDefault();
    const form = e && new FormData(e.currentTarget);
    await perform(async () => {
      const result = form ? await api("login", { login: form.get("username"), password: form.get("password") }) : await authenticateWithKey(undefined, automatic, remember);
      if (!result) return;
      if (result.scoped_account) {
        location.assign("acces.php");
        return;
      }
      const route = new URLSearchParams(location.search);
      const returnTool = route.get("return_tool");
      if (returnTool === "calendar" || route.has("calendar")) {
        location.assign("index.php?edit=1&calendar=1");
        return;
      }
      if (returnTool === "screens" || returnTool === "clock" || returnTool === "maps" || returnTool === "pedagogy" || returnTool === "files") {
        const toolRoute = new URLSearchParams({ tool: returnTool });
        const returnFile = route.get("return_file");
        if (returnTool === "files" && returnFile) toolRoute.set("file", returnFile);
        location.assign(`index.php?${toolRoute}`);
        return;
      }
      if (new URLSearchParams(location.search).has("share")) {
        location.reload();
        return;
      }
      const s = await api<Session>("session");
      setCsrf(s.csrf);
      setSession(s);
      adminRef.current = true;
      await loadAppearance();
      setFatal("");
      const list = await loadList();
      const requested = new URLSearchParams(location.search).get("page");
      const selected = list.find(
        (p) => String(p.id) === requested || p.slug === requested,
      );
      if (selected) await openPage(String(selected.id), true, true);
      else if (draftRef.current)
        await openPage(String(draftRef.current.id), true, true);
      else if (list.length) await openPage(String(list[0].id), true, true);
      setModal(null);
      notify("Ton carnet est prêt à être modifié.");
    });
  }
  async function logout() {
    if (!(await save())) return;
    await perform(async () => {
      await api("logout", {});
      const s = await api<Session>("session");
      setCsrf(s.csrf);
      setSession(s);
      adminRef.current = false;
      const current = draftRef.current;
      window.location.assign(
        current?.visibility === "public"
          ? `index.php?page=${encodeURIComponent(current.slug || current.id)}&read=1`
          : "index.php?read=1&signed_out=1",
      );
    });
  }
  function toggleFavorite(id: string) {
    const next = favorites.includes(String(id))
      ? favorites.filter((x) => x !== String(id))
      : [...favorites, String(id)];
    setFavorites(next);
    try {
      localStorage.setItem("feuillet-favorites", JSON.stringify(next));
    } catch {}
  }
  async function request(kind: EditorRequest, editor: Editor) {
    if (kind === "mapLibrary") {
      mapInsertEditor.current = editor;
      void showModal("mind-map-library");
      return;
    }
    insertEditor.current = editor;
    setRequested(kind);
    if (["pageLink", "bookmark", "buttonLink"].includes(kind)) {
      setLinkForm({ href: "", title: "", description: "", source: "" });
      showModal(kind);
      return;
    }
    imageCallback.current = null;
    await showFiles(kind);
  }
  function insertLibraryMap(map: MapData) {
    const editor = mapInsertEditor.current;
    if (!editor || editor.isDestroyed) return;
    if (editor.chain().focus().insertContent({ type: "mindMap", attrs: { map } }).run()) {
      mapInsertEditor.current = null;
      setModal(null);
      notify("Une copie de la carte mentale a été insérée.");
    }
  }
  function openSearchResult(result: SearchResult) {
    setSearchOpen(false);
    if (result.type === "page") {
      void openPage(result.id);
    } else if (result.type === "database" || result.type === "row") {
      setDatabaseSearchTarget({ id: result.database_id || result.id, rowId: result.type === "row" ? result.id : undefined });
      setDatabaseMode("manage");
      dbCallback.current = null;
      formCallback.current = null;
      void showModal("databases");
    } else if (result.type === "map") {
      window.open(mapsToolHref(activeSpace, result), "_blank", "noopener");
    } else if (result.type === "image" && result.file_id) {
      setZoomedImage({ src: fileUrl(result.file_id), alt: result.title });
    } else if (result.file_id) {
      void showFiles(null, result);
    } else if (result.url) {
      window.open(result.url, "_blank", "noopener,noreferrer");
    }
  }
  async function showFiles(
    kind: Exclude<EditorRequest, "mapLibrary"> | "cover" | "icon" | null = null,
    file?: SearchResult,
  ) {
    setRequested(kind);
    setSearchFileId(file?.file_id || "");
    setFileQuery(file?.title || "");
    setImageTab("files");
    showModal("files");
    setFileLoading(true);
    try {
      const data = await api("files");
      setFiles(data.files || []);
    } catch (e) {
      setModalError((e as Error).message);
    } finally {
      setFileLoading(false);
    }
  }
  async function upload(file: File) {
    await perform(async () => {
      const fd = new FormData();
      fd.append("file", file);
      const data = await api("upload", fd);
      setFiles((prev) => [data.file, ...prev]);
      notify("Le fichier a été ajouté à la bibliothèque.");
      if (requested) selectFile(data.file);
    });
  }
  function selectFile(file: FileRecord) {
    if (!requested) return;
    if (imageCallback.current) {
      if (!file.mime.startsWith("image/")) {
        setModalError("Choisis une image.");
        return;
      }
      imageCallback.current(file);
      imageCallback.current = null;
      setRequested(null);
      setModal(null);
      return;
    }
    if (requested === "cover" || requested === "icon") {
      if (!file.mime.startsWith("image/")) {
        setModalError("Choisis une image pour la couverture.");
        return;
      }
      updateDraft(
        requested === "cover"
          ? {
              cover_id: String(file.id),
              cover_attribution: file.attribution || null,
            }
          : {
              icon_id: String(file.id),
              icon_attribution: file.attribution || null,
            },
      );
      setRequested(null);
      setModal(null);
      return;
    }
    const ed = insertEditor.current;
    if (!ed) return;
    if (requested === "image" && !file.mime.startsWith("image/")) {
      setModalError("Choisis un fichier image.");
      return;
    }
    if (requested === "pdf" && file.mime !== "application/pdf") {
      setModalError("Choisis un document PDF.");
      return;
    }
    if (
      ["audio", "video"].includes(requested) &&
      !file.mime.startsWith(requested + "/")
    ) {
      setModalError(`Choisis un fichier ${requested}.`);
      return;
    }
    const node =
      requested === "image"
        ? {
            type: "image",
            attrs: {
              src: fileUrl(file.id),
              alt: file.name,
              title: file.name,
              fileId: String(file.id),
            },
          }
        : {
            type: "fileBlock",
            attrs: {
              fileId: String(file.id),
              name: file.name,
              mime: file.mime,
              size: file.size,
              mode: requested === "file" ? "download" : requested,
            },
          };
    ed.chain()
      .focus()
      .insertContent([node, { type: "paragraph" }])
      .run();
    setModal(null);
    setRequested(null);
  }
  function insertLink(e: React.FormEvent) {
    e.preventDefault();
    if (!insertEditor.current) return;
    if (safeLink(linkForm.href) === "#") {
      setModalError("Indique une adresse HTTP ou HTTPS valide.");
      return;
    }
    const type = requested === "buttonLink" ? "buttonLink" : "bookmark";
    const attrs =
      type === "buttonLink"
        ? {
            href: safeLink(linkForm.href),
            label: linkForm.title || "Ouvrir la ressource",
          }
        : {
            href: safeLink(linkForm.href),
            title: linkForm.title || linkForm.href,
            description: linkForm.description,
            source: linkForm.source,
          };
    insertEditor.current
      .chain()
      .focus()
      .insertContent([{ type, attrs }, { type: "paragraph" }])
      .run();
    setModal(null);
  }
  function insertPage(page: Page) {
    insertEditor.current
      ?.chain()
      .focus()
      .insertContent([
        {
          type: "pageLink",
          attrs: {
            pageId: String(page.id),
            label: titleOf(page),
            icon: page.icon,
          },
        },
        { type: "paragraph" },
      ])
      .run();
    setModal(null);
  }
  function chooseImage(
    purpose: ImagePurpose,
    onSelect?: (file: FileRecord) => void,
  ) {
    imageCallback.current = onSelect || null;
    void showFiles(purpose);
  }
  async function updateSpaceDirect(id: string, patch: Partial<Space>) {
    const task = spaceSave.current
      .catch(() => {})
      .then(async () => {
        await api("save_space", { ...patch, id });
        await loadList();
        notify("Le carnet a été enregistré.");
      });
    spaceSave.current = task;
    return task;
  }
  function showNotebookIcon() {
    setIconTarget("notebook");
    showModal("icon");
  }
  async function applyChosenIcon(
    value: string,
    file: FileRecord | null = null,
    target = iconTarget,
  ) {
    if (target === "space")
      await updateSpaceDirect(iconSpaceId, {
        icon: value || "📚",
        icon_id: file?.id || null,
      });
    else if (target === "notebook")
      await saveNotebook({
        ...notebook,
        icon: value,
        icon_id: file?.id || null,
      });
    else
      updateDraft({
        icon: value || "lucide:file-text",
        icon_id: file?.id || null,
        icon_attribution: file?.attribution || null,
      });
    setModal(null);
  }
  function iconImageAction(
    action: "upload" | "library" | "internet" | "paste",
    file?: File,
  ) {
    const target = iconTarget;
    if (file) {
      void perform(async () => {
        const fd = new FormData();
        fd.append("file", file);
        const r = await api("upload", fd);
        await applyChosenIcon(
          target === "space"
            ? spacesRef.current.find((space) => space.id === iconSpaceId)
                ?.icon || "📚"
            : target === "notebook"
              ? notebook.icon || "f."
              : draftRef.current?.icon || "lucide:file-text",
          r.file,
          target,
        );
      });
      return;
    }
    chooseImage("icon", (stored) => {
      void perform(() =>
        applyChosenIcon(
          target === "space"
            ? spacesRef.current.find((space) => space.id === iconSpaceId)
                ?.icon || "📚"
            : target === "notebook"
              ? notebook.icon || "f."
              : draftRef.current?.icon || "lucide:file-text",
          stored,
          target,
        ),
      );
    });
    if (action === "internet") setImageTab("internet");
  }
  function closeFileDetails() {
    fileEditSequence.current++;
    setModal(renameFromLibrary.current ? "files" : null);
    setModalError("");
  }
  function renameFile(file: FileRecord, onRename?: (file: FileRecord) => void) {
    const sequence = ++fileEditSequence.current;
    renameCallback.current = onRename || null;
    renameFromLibrary.current = modal === "files";
    setRenaming(file);
    setNewFileName(file.name);
    setNewFileDescription(file.description);
    setFileDetailsLoading(file.description === undefined);
    void showModal("rename-file");
    if (file.description === undefined) {
      void api<{ file: FileRecord }>("file_info", undefined, { id: file.id })
        .then(({ file: stored }) => {
          if (fileEditSequence.current !== sequence) return;
          setNewFileName(stored.name);
          setNewFileDescription(stored.description ?? "");
        })
        .catch(error => {
          if (fileEditSequence.current === sequence) setModalError(error.message);
        })
        .finally(() => {
          if (fileEditSequence.current === sequence) setFileDetailsLoading(false);
        });
    }
  }
  async function submitRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming || fileDetailsLoading || !(await save())) return;
    await perform(async () => {
      const result = await api<{ file: FileRecord }>("rename_file", {
        id: renaming.id,
        name: newFileName,
        ...(newFileDescription !== undefined ? { description: newFileDescription } : {}),
      });
      setFiles((prev) => prev.map((file) => file.id === renaming.id ? result.file : file));
      if (result.file.name !== renaming.name) {
        setFileQuery(value => value === renaming.name ? result.file.name : value);
        await loadList();
        if (draftRef.current) await openPage(String(draftRef.current.id), true, true);
      }
      renameCallback.current?.(result.file);
      renameCallback.current = null;
      closeFileDetails();
      notify("Fiche du fichier enregistrée.");
    });
  }
  async function importInternet(image: InternetImage) {
    await perform(async () => {
      const { file } = await api("image_import", {
        title: image.title,
        provider: image.provider,
        id: image.id,
      });
      setFiles((prev) => [file, ...prev]);
      selectFile(file);
      notify("Image importée. Sa source et sa licence sont conservées.");
    });
  }
  async function saveSpace(e: React.FormEvent) {
    e.preventDefault();
    if (!(await save())) return;
    await perform(async () => {
      const result = await api("save_space", {
        ...spaceForm,
        id: spaceForm.id || undefined,
        ...(spaceForm.id &&
        spaces.find((space) => space.id === spaceForm.id)?.icon !==
          spaceForm.icon
          ? { icon_id: null }
          : {}),
      });
      await loadList();
      setModal(null);
      if (!spaceForm.id)
        await openDashboard(false, String(result.id || result.space?.id || ""));
      notify("Carnet enregistré.");
    });
  }
  async function deleteSpace() {
    if (!spaceForm.id || !(await save())) return;
    await perform(async () => {
      await api("delete_space", { id: spaceForm.id });
      setActiveSpace("");
      await loadList();
      if (draftRef.current)
        await openPage(String(draftRef.current.id), true, true);
      else if (dashboardSpace === spaceForm.id) await openDashboard(true);
      setModal(null);
      notify(
        "Le carnet a été supprimé. Ses pages et catégories ont été conservées.",
      );
    });
  }
  async function setAppearanceValues(patch: Partial<Appearance>, scope = appearanceScope) {
    if (scope === "page")
      updateDraft({
        appearance: { ...draftRef.current?.appearance, ...patch },
      });
    else {
      const next = { ...appearanceRef.current, ...patch };
      appearanceRef.current = next;
      setAppearance(next);
      appearanceSave.current = appearanceSave.current
        .catch(() => {})
        .then(() => api("settings", { appearance: next }));
      try {
        await appearanceSave.current;
      } catch (e) {
        notify((e as Error).message);
      }
    }
    if (patch.focus !== undefined) setFocus(patch.focus);
  }
  async function exportMarkdown() {
    if (!(await save()) || !draftRef.current) return;
    const a = document.createElement("a");
    a.href = `api.php?action=export_markdown&id=${encodeURIComponent(draftRef.current.id)}`;
    a.download = "";
    a.click();
    setPageContext(null);
  }
  async function downloadPdf() {
    if (!(await save()) || !draftRef.current) return;
    setPageContext(null);
    setBusy(true);
    try {
      const { exportPdf } = await import("./pdf-export");
      const generated = await exportPdf(
        draftRef.current,
        {
          ...appearanceRef.current,
          ...draftRef.current.appearance,
        },
        pages,
      );
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
      const url = URL.createObjectURL(generated.blob);
      pdfUrlRef.current = url;
      setPdfDownload({
        url,
        filename: generated.filename,
        size: generated.blob.size,
      });
      setModal("pdf-export");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function importDocument(file: File) {
    if (!(await save())) return;
    await perform(async () => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("space_id", activeSpace);
      const { page } = await api("import_document", fd);
      await loadList();
      await openPage(String(page.id));
      setModal(null);
      notify("Le document est devenu une page privée.");
    });
  }
  modalRef.current = modal;
  useEffect(() => {
    if (modal !== "files") return;
    const paste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.items || [])
        .find((x) => x.type.startsWith("image/"))
        ?.getAsFile();
      if (!file) return;
      e.preventDefault();
      void upload(file);
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [modal, requested]);

  function applyServerDraft(page: Page) {
    draftRef.current = page;
    setDraft(page);
    setEditorEpoch(n => n + 1);
    dirtyRef.current = false;
    setSaveStatus("saved");
    updateList(page);
  }
  async function showHistory() {
    if (!(await save()) || !draftRef.current) return;
    await showModal("history");
    setHistory([]);
    setFileLoading(true);
    try {
      const data = await api<{ history: Revision[] }>("history", undefined, { id: draftRef.current.id });
      setHistory(data.history);
    } catch (e) {
      setModalError((e as Error).message);
    } finally {
      setFileLoading(false);
    }
  }
  async function startPresentation() {
    if (!(await save()) || !draftRef.current) return;
    location.assign(`index.php?present=1&page=${encodeURIComponent(draftRef.current.slug)}`);
  }
  async function showStudentPreview() {
    if (await save()) await showModal("student-preview");
  }
  async function applyPageTemplate(template_id: string) {
    if (!await save()) throw new Error("Enregistre la page avant d’appliquer un modèle.");
    const current = draftRef.current;
    if (!current) return;
    const { page } = await api<{ page: Page }>("apply_page_template", {
      page_id: current.id, version: current.version, template_id,
    });
    applyServerDraft(page);
    await loadList();
    setModal(null);
    notify("Le modèle a été appliqué à la page.");
  }
  async function editPublicHome() {
    if (!(await save())) return;
    await perform(async () => {
      const result = await api("public_home", {
        create: true,
        space_id: activeSpace || undefined,
      });
      await loadList();
      setModal(null);
      await openPage(result.page_id);
      notify(
        "Rédige ton accueil, puis publie cette page pour l’afficher à la racine du site.",
      );
    });
  }
  async function reloadShortcuts() {
    setShortcuts(await api<ShortcutList>("sidebar_shortcuts"));
  }
  useEffect(()=>{
    if(!session?.authenticated){setShortcuts(emptyShortcuts);return;}
    const controller=new AbortController();
    void api<ShortcutList>("sidebar_shortcuts",undefined,{},controller.signal).then(result=>{
      if(!controller.signal.aborted)setShortcuts(result);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[session?.authenticated,session?.csrf]);
  async function saveShortcuts(items:SidebarShortcut[]) {
    setShortcuts(await api<ShortcutList>("sidebar_shortcuts",{version:shortcuts.version,items}));
    setShortcutsOpen(true);
  }
  async function showShortcutPage(page:Page, mode:SidebarShortcut["open"]) {
    if(mode==="side"){
      if(!document.dispatchEvent(new Event("feuillet:before-page-change",{cancelable:true}))||!await save()){
        notify("Enregistre les modifications en cours avant d’ouvrir cette page.");return;
      }
      setSidebar(false);setShortcutPanel(page);
    }else await openPage(page.id,false,false,mode==="tab");
  }
  async function openShortcutDatabase(id:string, action?:{kind:"newRecord"|"newForm";title:string}){
    setSidebar(false);setDatabaseMode("manage");setDatabaseSearchTarget({id,action});
    dbCallback.current=null;formCallback.current=null;
    await showModal("databases");
  }
  async function runSidebarShortcut(item:SidebarShortcut) {
    if(quickActionPending.current)return;
    if(item.kind==="tool"){
      const url=item.target==="clock"?"index.php?tool=clock":item.target==="wheel"?"index.php?wheels=1":mapsToolHref(activeSpace);
      window.open(url,"_blank","noopener,noreferrer");return;
    }
    quickActionPending.current=true;setShortcutBusy(item.id);
    try{
      if(item.kind==="openPage"||item.kind==="newPage"){
        const target=pages.find(page=>page.id===item.target);
        if(item.target&&!target)throw new Error("La page de destination de ce raccourci est indisponible.");
        if(item.kind==="openPage"&&target)await showShortcutPage(target,item.open);
        if(item.kind==="newPage"){
          if(item.space&&!spaces.some(space=>space.id===item.space))throw new Error("Le carnet de destination de ce raccourci est indisponible.");
          const page=await createPage(target?.id||null,{title:item.title,space:item.space,
            template:item.template,open:false,shortcut:true});
          if(page){
            if(item.open!=="side")focusNewTitle.current=page.id;
            await showShortcutPage(page,item.open);
          }
        }
      }else if(item.kind==="newDatabase"){
        setSidebar(false);setShortcutDatabaseName(item.title);await showModal("shortcut-new-database");
      }else await openShortcutDatabase(item.target,item.kind==="openDatabase"?undefined:{kind:item.kind,title:item.title});
    }catch(e){notify((e as Error).message);}
    finally{quickActionPending.current=false;setShortcutBusy("");}
  }
  async function showSettings() {
    if (!(await save())) return;
    showModal("settings");
    try {
      setHealth(await api("health"));
    } catch (e) {
      setModalError((e as Error).message);
    }
  }
  function rememberSettingsGroup(id: string) {
    setSettingsGroup(id);
    try { localStorage.setItem(settingsGroupStorageKey, id); }
    catch {}
  }
  useEffect(() => { updatePageFavicon(draft); }, [draft?.id, draft?.icon, draft?.icon_id]);
  useEffect(() => {
    const home = dashboard
      ? spaces.find((space) => String(space.id) === dashboardSpace)
      : undefined;
    document.title = draft
      ? `${titleOf(draft)} — ${session?.name || "Feuillet"}`
      : home
        ? `${home.name} — ${session?.name || "Feuillet"}`
        : session?.name || "Feuillet";
    const title =
      document.querySelector<HTMLTextAreaElement>(".page-title-input");
    if (title) {
      title.style.height = "auto";
      title.style.height = title.scrollHeight + "px";
    }
  }, [
    draft?.title,
    draft?.id,
    session?.name,
    dashboard,
    dashboardSpace,
    spaces,
  ]);
  useEffect(() => {
    let frame = 0;
    const resizeTitle = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const title =
          document.querySelector<HTMLTextAreaElement>(".page-title-input");
        if (title) {
          title.style.height = "auto";
          title.style.height = title.scrollHeight + "px";
        }
      });
    };
    let previousWidth = -1;
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect.width ?? 0;
            if (Math.abs(width - previousWidth) > 0.5) {
              previousWidth = width;
              resizeTitle();
            }
          });
    const panel = document.querySelector(".main-panel");
    if (panel) observer?.observe(panel);
    window.addEventListener("resize", resizeTitle);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resizeTitle);
    };
  }, [draft?.id, loading]);
  useEffect(() => {
    if (!admin) return;
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [admin]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || modal ||
          document.querySelector("dialog[open], [role='dialog'][aria-modal='true']")) return;
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [modal]);
  const activeNotebook = spaces.find((space) => space.id === activeSpace);
  const sidebarTint = /^#[0-9a-f]{6}$/i.test(activeNotebook?.sidebar_color || "")
    ? activeNotebook?.sidebar_color : undefined;
  const shownPages = pages.filter((page) => String(page.space_id || "") === activeSpace);

  function editNotebook(space?: Space) {
    setSpaceForm({
      id: space?.id || "",
      name: space?.name || "",
      icon: space?.icon || "lucide:library",
      sidebar_color: space?.sidebar_color || "",
    });
    void showModal("space");
  }
  const searchButton = (
    <button className="icon-button navigation-search-button" aria-label="Rechercher une page" title="Rechercher une page (Ctrl ou ⌘ K)"
      aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k" onClick={() => setSearchOpen(true)}>
      <Search size={17} />
    </button>
  );
  const settingsButton = (
    <button className="icon-button" aria-label="Réglages de Feuillet" title="Réglages de Feuillet" onClick={() => void showSettings()}>
      <Settings size={19} />
    </button>
  );
  function contextActions(target: Page): MenuAction[] {
    const action = (run: () => void | Promise<void>) => () => {
      void (async () => {
        if (String(draftRef.current?.id) !== String(target.id))
          await openPage(String(target.id));
        if (String(draftRef.current?.id) === String(target.id)) await run();
      })();
    };
    if (pageContext?.notebook)
      return [
        {
          label: "Changer l’icône du carnet",
          icon: <ImageIcon />,
          run: showNotebookIcon,
          group: "carnet",
        },
        {
          label: "Titre, thème et réglages",
          icon: <Settings />,
          run: () => void showSettings(),
          group: "carnet",
        },
        {
          label: "Masquer la navigation",
          icon: <PanelLeftClose />,
          run: toggleNavigation,
          group: "navigation",
        },
      ];
    if (pageContext?.cover)
      return [
        {
          label: "Changer la couverture",
          icon: <ImageIcon />,
          run: action(() => chooseImage("cover")),
        },
        {
          label: "Repositionner la couverture",
          icon: <Move />,
          run: () =>
            document.dispatchEvent(new Event("feuillet-reposition-cover")),
        },
        {
          label: "Retirer la couverture",
          icon: <X />,
          run: action(() => updateDraft({ cover_id: null })),
          group: "remove",
        },
      ];
    return [
      {
        label: "Ouvrir dans un nouvel onglet",
        icon: <ExternalLink />,
        group: "navigation",
        run: () => {
          void openPage(String(target.id), false, false, true);
        },
      },
      {
        label: "Renommer",
        icon: <Pencil />,
        run: action(() => {
          requestAnimationFrame(() => {
            const title =
              document.querySelector<HTMLTextAreaElement>(".page-title-input");
            title?.focus();
            title?.select();
          });
        }),
        group: "edit",
      },
      {
        label: "Changer l’icône",
        icon: <ImageIcon />,
        run: action(() => {
          setIconTarget("page");
          showModal("icon");
        }),
        group: "edit",
      },
      {
        label: "Apparence de la page",
        icon: <Palette />,
        run: action(() => {
          setAppearanceScope("page");
          showModal("appearance");
        }),
        group: "edit",
      },
      {
        label: "Propriétés",
        icon: <Settings />,
        run: action(() => showModal("metadata")),
        group: "edit",
      },
      {
        label: "Ajouter une sous-page",
        icon: <Plus />,
        run: action(() => createPage(String(target.id)).then(() => {})),
        group: "organize",
      },
      {
        label: "Dupliquer",
        icon: <Copy />,
        run: action(duplicate),
        group: "organize",
      },
      {
        label: "Déplacer",
        icon: <Move />,
        run: action(() => {
          setMoveParent(draftRef.current?.parent_id || "");
          setMoveSpace(draftRef.current?.space_id || "");
          showModal("move");
        }),
        group: "organize",
      },
      {
        label:
          target.visibility === "public"
            ? "Publication et accès"
            : "Partager la page",
        icon: <Globe />,
        run: action(() => showModal("publish")),
        group: "share",
      },
      ...(target.visibility === "public"
        ? [
            {
              label: "Copier le lien public",
              icon: <LinkIcon />,
              run: () => {
                void navigator.clipboard
                  ?.writeText(
                    publicPageLink(
                      target.slug || target.id,
                      location.href,
                      pages.find((page) => page.id === target.id)?.share_path,
                    ),
                  )
                  .then(() => notify("Le lien public a été copié."))
                  .catch(() =>
                    notify("Copie le lien depuis la fenêtre Publication."),
                  );
              },
              group: "share",
            },
          ]
        : []),
      {
        label: "Importer une page",
        icon: <FileInput />,
        run: action(() => showModal("import-document")),
        group: "export",
      },
      {
        label: "Exporter en Markdown",
        icon: <Download />,
        run: action(exportMarkdown),
        group: "export",
      },
      {
        label: "Télécharger le PDF",
        icon: <Download />,
        run: action(downloadPdf),
        group: "export",
      },
      {
        label: "Historique",
        icon: <History />,
        run: action(showHistory),
        group: "export",
      },
      {
        label: "Aperçu élève",
        icon: <Eye />,
        run: action(showStudentPreview),
        group: "view",
      },
      {
        label: "Présenter la page",
        icon: <Presentation />,
        run: action(startPresentation),
        group: "view",
      },
      {
        label: "Enregistrer comme modèle",
        icon: <LayoutTemplate />,
        run: action(async () => { if (await save()) await showModal("save-page-template"); }),
        group: "organize",
      },
      {
        label: "Plein écran",
        icon: <Maximize />,
        run: action(() => setFocus(true)),
        group: "view",
      },
      {
        label: "Mettre à la corbeille",
        icon: <Trash2 />,
        run: action(() => showModal("delete")),
        danger: true,
        group: "delete",
      },
    ].map((item) => ({ ...item, disabled: busy || saveStatus === "conflict" }));
  }
  function renderPageRow(
    p: Page,
    depth = 0,
    ancestors: string[] = [],
  ): ReactNode {
    if (ancestors.includes(String(p.id))) return null;
    const children = shownPages.filter((x) => String(x.parent_id) === String(p.id));
    const closed = !expandedBranches.has(String(p.id));
    return (
      <div key={p.id} className="tree-item">
        <div
          className={`page-row ${String(draft?.id) === String(p.id) ? "active" : ""}`}
          data-page-id={String(p.id)}
          style={{ paddingLeft: 4 + depth * 12 }}
        >
          <button
            className={`tree-toggle ${!children.length ? "invisible" : ""}`}
            aria-label={
              closed ? "Déplier les sous-pages" : "Replier les sous-pages"
            }
            aria-expanded={children.length ? !closed : undefined}
            onClick={() => setExpandedBranches((previous) => {
              const next = new Set(previous);
              if (next.has(String(p.id))) next.delete(String(p.id));
              else next.add(String(p.id));
              return next;
            })}
          >
            {closed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          </button>
          <button
            className="page-row-main"
            onClick={() => void openPage(String(p.id))}
          >
            <span className="page-icon">
              <FeuilletIcon icon={p.icon} iconId={p.icon_id} size={18} />
            </span>
            <span>{titleOf(p)}</span>
          </button>
          {admin && (
            <button
              className="row-context"
              aria-label={`Actions · ${titleOf(p)}`}
              aria-haspopup="menu"
              onClick={(e) =>
                setPageContext({ id: String(p.id), anchor: e.currentTarget })
              }
            >
              <MoreHorizontal size={16} />
            </button>
          )}
          {admin && p.visibility === "private" && (
            <Lock className="row-lock" size={12} />
          )}
        </div>
        {!closed &&
          children.map((c) =>
            renderPageRow(c, depth + 1, [...ancestors, String(p.id)]),
          )}
      </div>
    );
  }
  const ancestors: Page[] = [];
  let parent = draft?.parent_id;
  while (parent && ancestors.length < 12) {
    const p = pages.find((p) => String(p.id) === String(parent));
    if (!p || ancestors.some((x) => x.id === p.id)) break;
    ancestors.unshift(p);
    parent = p.parent_id;
  }
  const childPages = pages.filter((p) => {
    let current = p.parent_id;
    const visited = new Set<string>();
    while (current && !visited.has(String(current))) {
      if (String(current) === String(draft?.id)) return true;
      visited.add(String(current));
      current =
        pages.find((item) => String(item.id) === String(current))?.parent_id ||
        null;
    }
    return false;
  });
  const effectiveAppearance = applyThemePreference(
    { ...appearance, ...draft?.appearance },
    themePreference,
    systemDark,
  );
  const appearanceStyles = {
    ...themeStyle(effectiveAppearance),
    "--page-background": effectiveAppearance.background,
    "--page-text": effectiveAppearance.text,

    "--ink": effectiveAppearance.text,
  } as CSSProperties;
  const editAppearance =
    appearanceScope === "page"
      ? { ...appearance, ...draft?.appearance }
      : appearance;
  const inheritsPublic = !!(
    notebook.auto_publish_children &&
    draft?.parent_id &&
    pages.some(
      (p) =>
        String(p.id) === String(draft.parent_id) && p.visibility === "public",
    )
  );
  const dashboardNotebook = spaces.find(
    (space) => String(space.id) === dashboardSpace,
  );
  const hasPage = !!draft && !dashboard;
  if (loading)
    return (
      <div className="boot-screen">
        <FeuilletLogo size={64} />
        <Spinner />
        <p>Ouverture de ton carnet…</p>
      </div>
    );
  if (session?.installed === false)
    return (
      <div className="boot-screen">
        <FeuilletLogo size={64} />
        <h1>Bienvenue dans Feuillet</h1>
        <p>Quelques réglages suffisent pour ouvrir ton carnet.</p>
        <a className="primary-button" href="setup.php">
          Configurer Feuillet <ArrowUpRight size={17} />
        </a>
      </div>
    );
  if (modal === "login")
    return <LoginPage busy={busy} error={modalError} login={login}
      automatic={!loginHome || !new URLSearchParams(location.search).has("signed_out")}
      back={loginHome ? undefined : () => {
      const route = new URLSearchParams(location.search);
      if (!route.has("edit")) return setModal(null);
      if (document.referrer && window.history.length > 1) {
        const previous = new URL(document.referrer);
        if (previous.origin === location.origin && !previous.searchParams.has("edit"))
          return window.history.back();
      }
      const reader = new URLSearchParams({ read: "1" });
      for (const key of ["page", "root", "share"]) {
        const value = route.get(key);
        if (value) reader.set(key, value);
      }
      location.assign("index.php?" + reader);
    }} />;
  return (
    <AppContext.Provider
      value={{
        admin,
        moveToPage,
        pasteBlocks,
        uploadedFile: (file) =>
          setFiles((prev) => [file, ...prev.filter((f) => f.id !== file.id)]),
        pages,
        currentId: String(draft?.id || ""),
        openPage: (id) => void openPage(id),
        notify,
        createPage,
        chooseImage,
        renameFile,
        chooseDatabase,
        chooseForm,
        zoomImage: (src, alt) => setZoomedImage({ src, alt: alt || "Image" }),
      }}
    >
      <div
        onKeyDown={(e) => {
          if (
            !admin ||
            !draft ||
            !((e.key === "F10" && e.shiftKey) || e.key === "ContextMenu")
          )
            return;
          const target = e.target as HTMLElement;
          if (
            target.closest(
              'input,textarea,select,[contenteditable="true"],.modal,.database-modal,.feuillet-floating',
            )
          )
            return;
          e.preventDefault();
          setPageContext({
            id:
              target.closest<HTMLElement>("[data-page-id]")?.dataset.pageId ||
              String(draft.id),
            anchor: target,
          });
        }}
        onContextMenu={(e) => {
          if (!admin || e.shiftKey || e.defaultPrevented) return;
          const target = e.target as HTMLElement;
          if (
            target.closest(
              'input,textarea,select,[role="combobox"],.modal,.database-modal,.feuillet-floating',
            )
          )
            return;
          const id =
            target.closest<HTMLElement>("[data-page-id]")?.dataset.pageId ||
            target.closest<HTMLElement>("[data-page-target]")?.dataset
              .pageTarget ||
            draft?.id;
          if (!id) return;
          e.preventDefault();
          setPageContext({
            id: String(id),
            point: { x: e.clientX, y: e.clientY },
            cover: !!target.closest(".cover.with-image"),
            notebook: !!target.closest(".workspace-heading"),
          });
        }}
        style={themeStyle(displayAppearance)}
        data-theme={displayAppearance.mode || "light"}
        className={`app-shell ${presentEdit ? `presentation-editor ${presentEdit.kind==="quick"?"shortcut-embedded-editor":""}` : ""} ${focus ? "focus-mode" : ""} ${sidebarHidden ? "sidebar-collapsed" : ""} ${sidebar ? "sidebar-open" : ""} ${admin ? "admin-mode" : "public-mode"}`}
      >
        {sidebar && (
          <button
            className="sidebar-scrim"
            aria-label="Fermer la navigation"
            onClick={() => setSidebar(false)}
          />
        )}
        <aside
          className="sidebar compact-sidebar"
          style={{ "--notebook-tint": sidebarTint } as CSSProperties}
          aria-label="Navigation des pages"
          inert={mobile ? !sidebar : sidebarHidden || focus}
        >
          <div className="workspace-heading">
            <button
              className="brand-icon-change"
              type="button"
              disabled={!admin}
              title="Accueil de Feuillet"
              aria-label="Accueil de Feuillet"
              onClick={() => void openDashboard()}
            >
              <FeuilletIcon
                icon={notebook.icon || "f."}
                iconId={notebook.icon_id}
                size={36}
              />
            </button>
            <a
              href="index.php"
              className="workspace-name"
              onClick={(e) => {
                e.preventDefault();
                if (admin) void openDashboard();
              }}
            >
              <span>
                {session?.name || "Feuillet"}
                <small>{notebook.subtitle}</small>
              </span>
            </a>
            {admin && (
              <button
                className="sidebar-toggle"
                type="button"
                aria-label="Masquer la navigation"
                title={`Masquer la navigation (${notebook.sidebar_shortcut ? "Ctrl/Cmd + Maj + " + notebook.sidebar_shortcut.split("+").at(-1) : "bouton uniquement"})`}
                onClick={toggleNavigation}
              >
                <PanelLeftClose size={17} />
              </button>
            )}
            {!admin && (
              <button
                className="sidebar-close icon-button"
                aria-label="Fermer le menu"
                onClick={() => setSidebar(false)}
              >
                <PanelLeftClose size={18} />
              </button>
            )}
            {searchButton}
          </div>
          {spaces.length > 0 && (spaces.length !== 1 || !hideSingleNotebook) && (
            <details className="spaces-navigation notebook-drawer" open={notebookDrawerOpen}
              onToggle={(event) => setNotebookDrawerOpen(event.currentTarget.open)}>
              <summary title={activeNotebook?.name}>
                {activeNotebook && <FeuilletIcon icon={activeNotebook.icon} iconId={activeNotebook.icon_id} size={16} />}
                <span>{activeNotebook?.name || "Carnets"}</span><ChevronDown size={15} aria-hidden="true" />
              </summary>
              <div className="notebook-drawer-list" aria-label="Carnets">
                {spaces.map((space) => (
                  <div className={`space-row ${activeSpace === space.id ? "active" : ""}`} key={space.id}>
                    <button aria-pressed={activeSpace === space.id} onClick={() => {
                      if (admin) void openDashboard(false, space.id);
                      else setActiveSpace(space.id);
                    }}>
                      <FeuilletIcon icon={space.icon} iconId={space.icon_id} size={16} /><span>{space.name}</span>
                    </button>
                    {admin && <button className="space-edit" aria-label={`Modifier ${space.name}`} onClick={() => editNotebook(space)}><MoreHorizontal size={15} /></button>}
                  </div>
                ))}
                {admin && <button className="notebook-drawer-add" type="button" onClick={() => editNotebook()}><Plus size={15} /> Nouveau carnet</button>}
              </div>
            </details>
          )}
          <nav className="sidebar-navigation">
            {admin && <SidebarShortcutNav items={shortcuts.items} scope={activeSpace} open={shortcutsOpen}
              running={shortcutBusy} onToggle={()=>setShortcutsOpen(!shortcutsOpen)}
              onRun={item=>void runSidebarShortcut(item)} />}
            {admin &&
              favorites.some((id) => pages.some((p) => String(p.id) === id)) && (
                <div className="nav-section">
                  <div className="nav-label">Favoris</div>
                  {pages
                    .filter((p) => favorites.includes(String(p.id)))
                    .map((p) => (
                      <button
                        key={p.id}
                        className={`favorite-row ${String(draft?.id) === String(p.id) ? "active" : ""}`}
                        onClick={() => void openPage(String(p.id))}
                      >
                        <span>
                          <FeuilletIcon
                            icon={p.icon}
                            iconId={p.icon_id}
                            size={18}
                          />
                        </span>
                        <span className="favorite-title">{titleOf(p)}</span>
                      </button>
                    ))}
                </div>
              )}
            <div className="nav-section">
              <div className="nav-label">
                <span>{admin ? "Pages de ce carnet" : "Ressources disponibles"}</span>
                {admin && (
                  <button
                    title="Nouvelle page"
                    onClick={() => void createPage()}
                  >
                    <Plus size={15} />
                  </button>
                )}
              </div>
              {shownPages
                .filter((page) => !page.parent_id || !shownPages.some((parent) => parent.id === page.parent_id))
                .map((page) => renderPageRow(page))}
              {!shownPages.length && <div className="empty-nav">Aucune page pour le moment.</div>}
            </div>
          </nav>
          {admin && (
            <div className="sidebar-bottom">
              <button onClick={() => void showFiles()}><Folder size={16} /> Bibliothèque</button>
              <button aria-haspopup="dialog" onClick={() => void showModal("tool-launcher")}><Boxes size={16} /> Outils</button>
              <button onClick={() => {
                setDatabaseMode("manage");
                setDatabaseSearchTarget(undefined);
                dbCallback.current = null;
                formCallback.current = null;
                showModal("databases");
              }}><TableIcon size={16} /> Bases de données</button>
              <button onClick={() => void save().then(ok => { if (ok) void showModal("calendar"); })}><CalendarDays size={16} /> Calendrier</button>
              <button onClick={() => void showSettings()}><Settings size={16} /> Réglages</button>
            </div>
          )}
        </aside>
        {searchOpen && <PageSearch pages={pages} admin={admin} onOpen={openSearchResult}
          onClose={() => setSearchOpen(false)} />}
        {admin && !mobile && <SidebarResizer hidden={sidebarHidden || focus} />}
        {admin &&
          pageContext &&
          (() => {
            const target = pages.find((p) => String(p.id) === pageContext.id);
            return (
              target && (
                <ContextMenu
                  point={pageContext.point}
                  anchor={pageContext.anchor}
                  title={
                    pageContext.notebook
                      ? "Ce carnet"
                      : pageContext.cover
                        ? "Couverture"
                        : titleOf(target)
                  }
                  actions={contextActions(target)}
                  onClose={() => setPageContext(null)}
                />
              )
            );
          })()}
        {admin && (
          <ThemeToggle
            mode={effectiveAppearance.mode}
            onChange={changeTheme}
            className="mobile-theme-control"
          />
        )}
        <main className="main-panel" style={appearanceStyles}>
          {admin && (
            <UpdateBanner
              updates={updates}
              onOpen={() => showModal("settings")}
            />
          )}
          {focus && (
            <button
              className="focus-exit small-button"
              onClick={() => setFocus(false)}
            >
              <Minimize size={16} /> Quitter le plein écran
            </button>
          )}
          <div className="page-navigation">
            {admin && (
              !presentEdit && <EditorTabs
                pages={pages}
                current={draft}
                navigation={tabNavigation}
                spaces={spaces}
                onOpen={(id, newTab) => void openPage(id, false, false, newTab)}
                onShowNavigation={!mobile && (sidebarHidden || focus) ? toggleNavigation : undefined}
                onNew={() => void createPage(null, { newTab: true })}
                onClose={async (next) => {
                  if (next) {
                    await openPage(next);
                    return String(draftRef.current?.id) === next;
                  }
                  await openDashboard();
                  return draftRef.current === null;
                }}
              />
            )}
            <header className="topbar">
              <nav className="breadcrumbs" aria-label="Fil d’Ariane">
                <button
                  className="mobile-menu icon-button"
                  aria-label="Ouvrir la navigation"
                  onClick={() => setSidebar(true)}
                >
                  <Menu size={20} />
                </button>
                <button
                  className="breadcrumb-home"
                  onClick={() => {
                    if (!draft) {
                      void openDashboard();
                      return;
                    }
                    if (admin && draft.space_id) {
                      void openDashboard(false, String(draft.space_id));
                      return;
                    }
                    setActiveSpace(String(draft?.space_id || ""));
                    const rootPage = ancestors[0];
                    if (rootPage) void openPage(String(rootPage.id));
                  }}
                >
                  {spaces.find((s) => String(s.id) === String(draft?.space_id))
                    ?.name || notebook.title}
                </button>
                {admin && dashboard && dashboardNotebook && (
                  <>
                    <ChevronRight size={12} />
                    <span className="breadcrumb-current">
                      <FeuilletIcon icon={dashboardNotebook.icon} size={16} />{" "}
                      {dashboardNotebook.name}
                    </span>
                  </>
                )}
                {hasPage && (
                  <>
                    <ChevronRight size={12} />
                    {ancestors.map((p) => (
                      <span className="breadcrumb-parent" key={p.id}>
                        <button onClick={() => void openPage(String(p.id))}>
                          <FeuilletIcon
                            icon={p.icon}
                            iconId={p.icon_id}
                            size={15}
                          />{" "}
                          {titleOf(p)}
                        </button>
                        <ChevronRight size={12} />
                      </span>
                    ))}
                    <span className="breadcrumb-current">
                      <FeuilletIcon
                        icon={draft?.icon || "📚"}
                        iconId={draft?.icon_id}
                        size={16}
                      />{" "}
                      {dashboard
                        ? "Accueil"
                        : draft
                          ? titleOf(draft)
                          : "Ton carnet"}
                    </span>
                  </>
                )}
              </nav>
              {admin && hasPage && (
                <div className="topbar-actions">
                  {(sidebarHidden || focus || mobile) && searchButton}
                  <ThemeToggle
                    mode={effectiveAppearance.mode}
                    onChange={changeTheme}
                    className="desktop-theme-control"
                  />
                  <span className={`save-state state-${saveStatus}`}>
                    {saveStatus === "saving" ? (
                      <Spinner />
                    ) : saveStatus === "saved" ? (
                      <Check size={14} />
                    ) : saveStatus === "dirty" ? (
                      <Cloud size={14} />
                    ) : (
                      <AlertCircle size={14} />
                    )}
                    <span>
                      {saveStatus === "saving"
                        ? "Enregistrement…"
                        : saveStatus === "saved"
                          ? "Enregistré"
                          : saveStatus === "dirty"
                            ? "Modifications…"
                            : saveStatus === "conflict"
                              ? "Conflit de version"
                              : "Non enregistré"}
                    </span>
                  </span>
                  <button
                    className="icon-button favorite-button"
                    title={
                      favorites.includes(String(draft.id))
                        ? "Retirer des favoris"
                        : "Ajouter aux favoris"
                    }
                    aria-pressed={favorites.includes(String(draft.id))}
                    onClick={() => toggleFavorite(String(draft.id))}
                  >
                    <Star
                      size={17}
                      fill={
                        favorites.includes(String(draft.id))
                          ? "currentColor"
                          : "none"
                      }
                    />
                  </button>
                  <button
                    className={`publish-button ${draft.visibility === "public" ? "is-public" : ""}`}
                    disabled={busy || saveStatus === "conflict"}
                    onClick={() => showModal("publish")}
                  >
                    {draft.visibility === "public" ? (
                      <Globe size={15} />
                    ) : (
                      <Lock size={15} />
                    )}
                    <span>
                      {draft.visibility === "public"
                        ? draft.has_unpublished_changes
                          ? "Mettre à jour"
                          : "Publiée"
                        : "Partager"}
                    </span>
                  </button>
                  <button className="icon-button student-preview-button" title="Aperçu élève" aria-label="Aperçu élève"
                    onClick={() => void showStudentPreview()}><Eye size={18} /></button>
                  <button
                    className="icon-button"
                    title="Actions sur la page"
                    aria-label="Actions sur la page"
                    aria-haspopup="menu"
                    aria-expanded={!!pageContext}
                    onClick={(e) =>
                      setPageContext(
                        pageContext
                          ? null
                          : { id: String(draft.id), anchor: e.currentTarget },
                      )
                    }
                  >
                    <MoreHorizontal size={20} />
                  </button>
                  {!mobile && (sidebarHidden || focus) && settingsButton}
                </div>
              )}
              {admin && dashboard && (
                <div className="topbar-actions">
                  {(sidebarHidden || focus || mobile) && searchButton}
                  <ThemeToggle
                    mode={displayAppearance.mode}
                    onChange={changeTheme}
                    className="desktop-theme-control"
                  />
                  <button
                    className="icon-button"
                    aria-label="Importer une page"
                    title="Importer une page"
                    onClick={() => showModal("import-document")}
                  >
                    <FileInput size={19} />
                  </button>
                  {!mobile && (sidebarHidden || focus) && settingsButton}
                </div>
              )}
              {!admin && (
                <div className="reader-header-actions">
                  {mobile && searchButton}
                  <ThemeToggle
                    mode={effectiveAppearance.mode}
                    onChange={changeTheme}
                  />
                  <button
                    className="small-button reader-login-button"
                    onClick={() => showModal("login")}
                  >
                    <LogIn size={16} />
                    Connexion
                  </button>
                </div>
              )}
              {!admin && hasPage && (
                <div className="reader-actions">
                  <button
                    className="small-button"
                    onClick={() => void downloadPdf()}
                    disabled={busy}
                  >
                    <Download size={15} /> PDF
                  </button>
                  <a
                    className="reading-link"
                    href={`${pageUrl(draft.slug || draft.id)}&read=1`}
                  >
                    <BookOpen size={15} />
                    <span>Lecture simple</span>
                  </a>
                </div>
              )}
            </header>
          </div>
          {(saveStatus === "error" || saveStatus === "conflict") && (
            <div className="save-error" role="alert">
              <AlertCircle size={18} />
              <div>
                <strong>
                  {saveStatus === "conflict"
                    ? "Une version plus récente existe. Ton brouillon reste affiché ici."
                    : "Les modifications ne sont pas enregistrées."}
                </strong>
                <span>{saveError}</span>
              </div>
              {saveStatus === "conflict" ? (
                <>
                  <button
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(draft, null, 2)], {
                        type: "application/json",
                      });
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(blob);
                      a.download = "brouillon-feuillet.json";
                      a.click();
                      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
                    }}
                  >
                    Sauver une copie
                  </button>
                  <button onClick={() => showModal("reload")}>Recharger</button>
                </>
              ) : (
                <button onClick={() => void save()}>Réessayer</button>
              )}
            </div>
          )}
          {fatal && (
            <div className="fatal-notice">
              <AlertCircle size={23} />
              <p>{fatal}</p>
              <button
                className="small-button"
                onClick={() => {
                  setFatal("");
                  if (pages[0]) void openPage(String(pages[0].id));
                }}
              >
                Ouvrir les ressources
              </button>
            </div>
          )}
          {pageLoading ? (
            <div className="page-loading">
              <Spinner /> Ouverture de la page…
            </div>
          ) : admin && dashboard ? (
            <AdminHome
              key={dashboardNotebook?.id || "global"}
              notebook={dashboardNotebook}
              onUpdateNotebook={(patch) =>
                updateSpaceDirect(dashboardNotebook!.id, patch)
              }
              onEditNotebookIcon={() => {
                setIconSpaceId(dashboardNotebook!.id);
                setIconTarget("space");
                showModal("icon");
              }}
              onChooseNotebookCover={() => {
                const id = dashboardNotebook!.id;
                chooseImage("cover", (file) => {
                  void perform(() =>
                    updateSpaceDirect(id, {
                      cover_id: file.id,
                      cover_position: { x: 50, y: 50 },
                    }),
                  );
                });
              }}
              onZoomCover={() =>
                setZoomedImage({
                  src: fileUrl(dashboardNotebook!.cover_id!),
                  alt: "Couverture du carnet",
                })
              }
              mediaCredits={
                dashboardNotebook && (
                  <>
                    <MediaCredit
                      credit={dashboardNotebook.cover_attribution}
                      label="Couverture"
                    />
                    <MediaCredit
                      credit={dashboardNotebook.icon_attribution}
                      label="Icône"
                    />
                  </>
                )
              }
              categories={categories}
              categoryId={kind}
              onCategoryChange={setKind}
              pages={pages}
              spaces={spaces}
              onOpen={(id) => void openPage(id)}
              onCreate={() => void createPage()}
              onImport={() => showModal("import-document")}
            />
          ) : draft ? (
            <article
              data-page-key={draft.id}
              className={`course-page page-font-${effectiveAppearance.font} ${effectiveAppearance.width === "wide" ? "page-wide" : ""} ${draft.cover_id ? "has-cover" : ""}`}
            >
              <div
                className={`cover ${draft.cover_id ? "with-image" : "no-cover"}`}
              >
                {draft.cover_id && (
                  <CoverTools
                    id={draft.cover_id}
                    onDone={() => void save()}
                    position={draft.cover_position || { x: 50, y: 50 }}
                    admin={admin}
                    onPosition={(cover_position) =>
                      updateDraft({ cover_position })
                    }
                    onChoose={() => chooseImage("cover")}
                    onRemove={() => updateDraft({ cover_id: null })}
                    onZoom={() =>
                      setZoomedImage({
                        src: fileUrl(draft.cover_id!),
                        alt: "Couverture de la page",
                      })
                    }
                  />
                )}
              </div>
              <div className="page-body">
                <div className="page-icon-heading">
                  {admin ? (
                    <button
                      className="large-page-icon"
                      title="Changer l’icône"
                      onClick={() => {
                        setIconTarget("page");
                        showModal("icon");
                      }}
                    >
                      <FeuilletIcon
                        icon={draft.icon}
                        iconId={draft.icon_id}
                        size={62}
                      />
                    </button>
                  ) : (
                    <span className="large-page-icon">
                      <FeuilletIcon
                        icon={draft.icon}
                        iconId={draft.icon_id}
                        size={62}
                      />
                    </span>
                  )}
                </div>
                {admin && (
                  <div className="page-decorations">
                    <button
                      onClick={() => {
                        setIconTarget("page");
                        showModal("icon");
                      }}
                    >
                      Changer l’icône
                    </button>
                    {!draft.cover_id && (
                      <button onClick={() => chooseImage("cover")}>
                        <ImageIcon size={13} /> Ajouter une couverture
                      </button>
                    )}
                  </div>
                )}
                {admin ? (
                  <textarea
                    className="page-title-input"
                    aria-label="Titre de la page"
                    placeholder="Sans titre"
                    rows={1}
                    value={draft.title === "Sans titre" ? "" : draft.title}
                    onChange={(e) => {
                      e.target.style.height = "auto";
                      e.target.style.height = e.target.scrollHeight + "px";
                      updateDraft({ title: e.target.value });
                    }}
                    onKeyDown={(event) => {
                      if (
                        (event.key === "Tab" || event.key === "Enter") &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing &&
                        editorRef.current
                      ) {
                        event.preventDefault();
                        editorRef.current.commands.focus("start");
                      }
                    }}
                    onBlur={() => {
                      if (!draftRef.current?.title)
                        updateDraft({ title: "Sans titre" });
                    }}
                  />
                ) : (
                  <h1 className="page-title">{titleOf(draft)}</h1>
                )}
                {(draft.cover_attribution || draft.icon_attribution) && (
                  <div className="page-media-credits">
                    <div className="cover-source"><MediaCredit
                      credit={draft.cover_attribution}
                      label="Couverture"
                    /></div>
                    <MediaCredit
                      credit={draft.icon_attribution}
                      label="Icône"
                    />
                  </div>
                )}
                {(draft.description || (admin && draft.kind !== "page")) &&
                  (admin ? (
                    <textarea
                      className="page-description-input"
                      aria-label="Description"
                      placeholder="Une description pour cette ressource…"
                      value={draft.description || ""}
                      onChange={(e) =>
                        updateDraft({ description: e.target.value })
                      }
                    />
                  ) : (
                    <p className="page-description">{draft.description}</p>
                  ))}
                {draft.kind === "article" && draft.source_url && (
                  <a
                    className="article-source"
                    href={safeLink(draft.source_url)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <BookOpen size={15} />
                    {draft.source_name || "Lire l’article original"}
                    <ExternalLink size={14} />
                  </a>
                )}
                {(draft.tags || []).length > 0 && (
                  <div className="page-tags">
                    {draft.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                )}
                {admin && (
                  <div className="page-visibility">
                    <span className={`visibility-badge ${draft.visibility}`}>
                      {draft.visibility === "public" ? (
                        <Globe size={12} />
                      ) : (
                        <Lock size={12} />
                      )}{" "}
                      {draft.visibility === "public"
                        ? "Page publique"
                        : "Page privée"}
                    </span>
                    {draft.visibility === "public" &&
                      notebook.auto_publish !== false && (
                        <span className="draft-badge">
                          Synchronisation automatique
                        </span>
                      )}
                    {draft.visibility === "public" &&
                      draft.has_unpublished_changes && (
                        <span className="draft-badge">
                          Brouillon modifié · à publier
                        </span>
                      )}
                  </div>
                )}
                <CourseEditor
                  key={`${draft.id}-${admin ? "edit" : "read"}-${editorEpoch}`}
                  content={draft.content || emptyDoc}
                  admin={admin}
                  pedagogyEnabled={!!session?.pedagogy_enabled}
                  onChange={(content) => updateDraft({ content })}
                  onTemplates={() => void showModal("page-templates")}
                  onRequest={(kind, editor) => void request(kind, editor)}
                  onReady={(editor) => {
                    editorRef.current = editor;
                    if (presentEdit && !framedSlideFocused.current) {
                      framedSlideFocused.current = true;
                      requestAnimationFrame(() => { if (!editor.isDestroyed) focusPresentationSection(editor, presentEdit.slide); });
                    }
                  }}
                />
                {pages.some(
                  (p) => String(p.parent_id) === String(draft.id),
                ) && (
                  <section className="subpages-section">
                    <h3>Dans cette page</h3>
                    {pages
                      .filter((p) => String(p.parent_id) === String(draft.id))
                      .map((p) => (
                        <a
                          key={p.id}
                          data-page-target={String(p.id)}
                          href={pageUrl(p.id)}
                          onClick={(e) => {
                            e.preventDefault();
                            void openPage(String(p.id));
                          }}
                        >
                          <span>
                            <FeuilletIcon
                              icon={p.icon}
                              iconId={p.icon_id}
                              size={18}
                            />
                          </span>
                          <strong>{titleOf(p)}</strong>
                          <ArrowUpRight size={17} />
                        </a>
                      ))}
                  </section>
                )}
              </div>
            </article>
          ) : (
            <div className="empty-space">
              <span className="empty-symbol">🌱</span>
              <h1>
                {admin
                  ? "Tout commence par une page."
                  : "Ouvrir une page partagée."}
              </h1>
              <p>
                {admin
                  ? "Tes notes, tes idées et les documents à partager trouveront leur place ici."
                  : "Ouvre un lien de partage pour consulter une page."}
              </p>
              {admin && (
                <button
                  className="primary-button"
                  disabled={busy}
                  onClick={() => void createPage()}
                >
                  <Plus size={17} /> Créer ma première page
                </button>
              )}
            </div>
          )}
          <PoweredBy />
        </main>
      </div>
      {transferUndo && (
        <div className="transfer-undo" role="status">
          <span>Blocs déplacés vers « {transferUndo.title} »</span>
          <button disabled={busy} onClick={() => void undoPageTransfer()}>
            Annuler le déplacement
          </button>
          <button aria-label="Fermer" onClick={() => setTransferUndo(null)}>
            ×
          </button>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
          <button title="Fermer" onClick={() => setToast("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {admin && modal === "calendar" && <Modal calendar wide title="Calendrier" onClose={() => {
        setModal(null);
        const url = new URL(location.href);
        if (url.searchParams.has("calendar")) { url.searchParams.delete("calendar"); window.history.replaceState({}, "", url); }
      }}><CalendarWorkspace pages={pages} spaces={spaces} /></Modal>}
      {admin && modal === "tool-launcher" && (
        <Modal title="Outils" onClose={() => setModal(null)} wide>
          <ToolLauncher space={activeSpace} />
        </Modal>
      )}
      {admin && modal === "mind-map-library" && (
        <Modal wide title="Cartes mentales" onClose={() => setModal(null)}>
          <MindMapLibrary
            onPage={async (id) => { if (await save()) { setModal(null); void openPage(id); } }}
            onInsert={insertLibraryMap} />
          {modalError && <p className="form-error" role="alert">{modalError}</p>}
        </Modal>
      )}
      {modal === "space" && (
        <Modal
          title={spaceForm.id ? "Modifier le carnet" : "Créer un carnet"}
          onClose={() => setModal(null)}
        >
          <form className="modal-form notebook-settings-form" onSubmit={saveSpace}>
            <label>
              Nom du carnet
              <input
                required
                value={spaceForm.name}
                maxLength={100}
                onChange={(e) =>
                  setSpaceForm({ ...spaceForm, name: e.target.value })
                }
              />
            </label>
            <div className="notebook-color-control">
              <label><span className="notebook-color-title">Couleur du menu latéral</span>
                <input type="color" value={spaceForm.sidebar_color || "#38795d"}
                  onChange={(event) => setSpaceForm({ ...spaceForm, sidebar_color: event.target.value })} />
                <span className="notebook-color-value">{spaceForm.sidebar_color ? spaceForm.sidebar_color.toUpperCase() : "Par défaut"}</span>
              </label>
              <button className="small-button" type="button" disabled={!spaceForm.sidebar_color}
                onClick={() => setSpaceForm({ ...spaceForm, sidebar_color: "" })}>Couleur par défaut</button>
            </div>
            <details
              className="notebook-emoji-chooser"
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  (event.target as HTMLElement).matches('input[type="search"]')
                )
                  event.preventDefault();
              }}
            >
              <summary>
                <FeuilletIcon icon={spaceForm.icon} size={24} />
                <span>Choisir une icône pour ce carnet</span>
              </summary>
              <IconPicker
                value={{ emoji: spaceForm.icon, webIcon: spaceForm.icon.startsWith("lucide:") ? spaceForm.icon : null, iconId: null }}
                onEmoji={(icon) => setSpaceForm({ ...spaceForm, icon })}
                onWebIcon={(icon) => setSpaceForm({ ...spaceForm, icon })}
              />
            </details>
            {modalError && (
              <p role="alert" className="form-error">
                {modalError}
              </p>
            )}
            <div className="modal-actions">
              {spaceForm.id && (
                <button
                  type="button"
                  className="danger-button"
                  disabled={busy}
                  onClick={() => void deleteSpace()}
                >
                  Supprimer le carnet
                </button>
              )}
              <button className="primary-button" disabled={busy}>
                Enregistrer
              </button>
            </div>
            {spaceForm.id && (
              <p className="muted">
                Les pages et catégories seront déplacées dans un autre carnet.
                Si c’est le dernier, un nouveau carnet sera créé pour les
                conserver.
              </p>
            )}
          </form>
        </Modal>
      )}
      {modal === "rename-file" && renaming && (
        <Modal title="Modifier le fichier" onClose={closeFileDetails}>
          <form className="modal-form" onSubmit={submitRename}>
            <label>
              Nom du fichier
              <input
                required
                value={newFileName}
                maxLength={240}
                disabled={fileDetailsLoading}
                onChange={(e) => setNewFileName(e.target.value)}
              />
            </label>
            <label>
              Description
              <textarea rows={4} maxLength={2000}
                value={newFileDescription ?? ""}
                disabled={newFileDescription === undefined || busy}
                placeholder="Ajoute quelques mots pour retrouver le fichier"
                onChange={(event) => setNewFileDescription(event.target.value)} />
            </label>
            <p className="muted">Les visiteurs peuvent trouver cette description dans la recherche des pages publiées qui contiennent le fichier.</p>
            {modalError && <p className="form-error" role="alert">{modalError}</p>}
            <button className="primary-button" disabled={busy || fileDetailsLoading}>
              {busy || fileDetailsLoading ? <Spinner /> : <Check size={16} />} Enregistrer
            </button>
          </form>
        </Modal>
      )}
      {modal === "appearance" && (
        <Modal
          title={
            appearanceScope === "global"
              ? "Apparence générale"
              : "Apparence de cette page"
          }
          onClose={() => setModal(null)}
        >
          <div className="modal-form appearance-form">
            <p className="muted">
              {appearanceScope === "global"
                ? "Ces réglages s’appliquent à toutes les pages, sauf celles personnalisées individuellement."
                : "Ces choix remplacent les réglages généraux pour cette page."}
            </p>
            <label>
              Police
              <Select
                value={editAppearance.font}
                onChange={(e) =>
                  void setAppearanceValues({
                    font: e.target.value as Appearance["font"],
                  })
                }
              >
                <option value="sans">Sans empattements</option>
                <option value="serif">Avec empattements</option>
                <option value="mono">Monospace</option>
                <option value="quicksand">Quicksand</option>
                <option value="fraunces">Fraunces</option>
              </Select>
            </label>
            <ThemeControls
              value={editAppearance}
              onChange={(patch) => void setAppearanceValues(patch)}
              onReset={() =>
                void setAppearanceValues({
                  mode: "light",
                  background: "#ffffff",
                  text: "#37352f",
                  accent: "#38795d",
                  accentMode: "auto",
                  accentDark: "",
                  accentOled: "",
                })
              }
            />
            <div className="appearance-colors">
              <ColorControl
                label="Fond"
                value={editAppearance.background}
                onChange={(background) =>
                  void setAppearanceValues({ background })
                }
              />
              <ColorControl
                label="Texte"
                value={editAppearance.text}
                onChange={(text) => void setAppearanceValues({ text })}
              />
              {(!editAppearance.accentMode ||
                editAppearance.accentMode === "auto") && (
                <ColorControl
                  label="Accent"
                  value={editAppearance.accent}
                  onChange={(accent) => void setAppearanceValues({ accent })}
                />
              )}
            </div>
            <label>
              Largeur de lecture
              <Select
                value={editAppearance.width}
                onChange={(e) =>
                  void setAppearanceValues({
                    width: e.target.value as Appearance["width"],
                  })
                }
              >
                <option value="normal">Confortable</option>
                <option value="wide">Large</option>
              </Select>
            </label>
            <label className="appearance-checkbox">
              <input
                type="checkbox"
                checked={editAppearance.focus}
                onChange={(e) =>
                  void setAppearanceValues({ focus: e.target.checked })
                }
              />{" "}
              Ouvrir en mode plein écran
            </label>
            {appearanceScope === "page" && (
              <button
                className="small-button"
                onClick={() => {
                  updateDraft({ appearance: {} });
                  setFocus(appearance.focus);
                }}
              >
                Revenir aux réglages généraux
              </button>
            )}
            <button
              className="primary-button"
              onClick={async () => {
                try {
                  await appearanceSave.current;
                } catch {
                  return;
                }
                if (await save()) setModal(null);
              }}
            >
              Terminer
            </button>
          </div>
        </Modal>
      )}

      {modal === "pdf-export" && pdfDownload && (
        <Modal title="Ton PDF est prêt" onClose={() => setModal(null)}>
          <div className="modal-form">
            <p>
              {pdfDownload.filename} · {sizeLabel(pdfDownload.size)}
            </p>
            <a
              className="primary-button"
              href={pdfDownload.url}
              download={pdfDownload.filename}
            >
              <Download size={17} /> Enregistrer le PDF
            </a>
            <p className="muted">
              Le document contient le texte, les images et les références de
              cette page. Les activités interactives restent disponibles en
              ligne.
            </p>
          </div>
        </Modal>
      )}

      <ImageLightbox image={zoomedImage} onClose={() => setZoomedImage(null)} />
      {modal === "categories" && (
        <Modal title="Catégories de ce carnet" onClose={() => setModal(null)}>
          <CategoriesEditor
            categories={categories}
            spaceId={activeSpace}
            spaceName={
              spaces.find((s) => s.id === activeSpace)?.name || notebook.title
            }
            onRefresh={async () => {
              await loadList();
            }}
          />
        </Modal>
      )}
      {modal === "databases" && databaseMode === "database" && (<DatabasePicker onClose={() => setModal(null)} onChoose={(id) => { dbCallback.current?.(id); setModal(null); }} />)}
      {modal === "databases" && databaseMode !== "database" && (
        <div className="modal-backdrop">
          <div className={`database-modal ${databaseMode === "manage" ? "database-modal-roomy" : ""}`} role="dialog" aria-modal="true" aria-label="Bases de données">
            <DatabaseManager
              mode={databaseMode}
              initialDatabaseId={databaseMode === "manage" ? databaseSearchTarget?.id : undefined}
              initialRowId={databaseMode === "manage" ? databaseSearchTarget?.rowId : undefined}
              initialAction={databaseMode === "manage" ? databaseSearchTarget?.action : undefined}
              onClose={() => setModal(null)}
              onChooseDatabase={(id) => {
                dbCallback.current?.(id);
                setModal(null);
              }}
              onChooseForm={(id) => {
                formCallback.current?.(id);
                setModal(null);
              }}
            />
          </div>
        </div>
      )}
      {admin && shortcutPanel && <ShortcutPagePanel key={shortcutPanel.id} page={shortcutPanel} onClose={()=>{
        const current=shortcutPanel;
        setShortcutPanel(null);
        void loadList();
        if(draftRef.current?.id===current.id)void openPage(current.id,true,true);
      }}/>}
      {admin && modal === "shortcut-new-database" && <Modal title="Créer une base de données" onClose={()=>setModal(null)} closeDisabled={busy}>
        <form className="modal-form" onSubmit={event=>{
          event.preventDefault();
          if(!shortcutDatabaseName.trim()||busy)return;
          void perform(async()=>{
            const {database}=await api<{database:{id:string}}>("db_create",{name:shortcutDatabaseName.trim()});
            await openShortcutDatabase(database.id);
          });
        }}>
          <label>Nom de la base<input value={shortcutDatabaseName} maxLength={160} required autoFocus
            onChange={event=>setShortcutDatabaseName(event.target.value)} /></label>
          {modalError&&<p className="form-error" role="alert">{modalError}</p>}
          <button type="submit" className="primary-button" disabled={busy||!shortcutDatabaseName.trim()}>Créer la base</button>
        </form>
      </Modal>}
      {modal === "publish" && draft && (
        <Modal
          title={
            draft.visibility === "public"
              ? "Publication de la page"
              : "Partager cette page"
          }
          onClose={() => setModal(null)}
        >
          <div className="modal-form">
            <p>
              <strong>{titleOf(draft)}</strong>
              {draft.visibility === "public"
                ? notebook.auto_publish !== false
                  ? " est accessible publiquement. Chaque modification enregistrée est automatiquement visible aux visiteurs."
                  : " est accessible publiquement. Les modifications du brouillon restent privées jusqu’à leur publication."
                : " est privée. Son lien nécessite une connexion administrateur. Si tu publies la page, elle devient accessible à toute personne disposant du lien."}
            </p>
            <div className="publication-notice">
              <Globe size={19} />
              <span>
                Les images, PDF et médias utilisés dans la version publiée
                deviennent également accessibles. Toutes ses sous-pages
                actuelles seront publiées également. Les fichiers de ces pages
                deviendront accessibles.
              </span>
            </div>
            {!!childPages.length && (
              <details>
                <summary>
                  {childPages.length} sous-page
                  {childPages.length > 1 ? "s" : ""} concernée
                  {childPages.length > 1 ? "s" : ""}
                </summary>
                <ul>
                  {childPages.map((p) => (
                    <li key={p.id}>
                      <FeuilletIcon
                        icon={p.icon}
                        iconId={p.icon_id}
                        size={15}
                      />{" "}
                      {titleOf(p)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <p className="muted">
              {notebook.auto_publish_children
                ? "Les futures sous-pages héritent automatiquement de l’accès public de leur parent."
                : "Les sous-pages ajoutées plus tard restent privées jusqu’à leur publication."}{" "}
              Rendre cette page privée retire aussi ses sous-pages de la
              consultation publique.
            </p>
            <PublicLinkSharing
              key={draft.id}
              pageId={draft.id}
              slug={draft.slug}
              path={
                pages.find((page) => page.id === draft.id)?.share_path ?? null
              }
              privatePage={draft.visibility === "private"}
              onPathChange={(path) =>
                setPages((previous) =>
                  previous.map((page) =>
                    page.id === draft.id ? { ...page, share_path: path } : page,
                  ),
                )
              }
            />
            {draft.visibility === "public" && (
              <a
                className="public-url"
                href={publicPageLink(
                  draft.slug || draft.id,
                  location.href,
                  pages.find((page) => page.id === draft.id)?.share_path,
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={15} /> Ouvrir la version publiée
              </a>
            )}
            {inheritsPublic && (
              <p className="muted">
                Cette page hérite de l’accès public de son parent. Pour la
                rendre privée, désactive l’héritage dans les réglages ou rends
                son parent privé.
              </p>
            )}
            <div className="modal-actions">
              {draft.visibility === "public" && (
                <button
                  className="small-button"
                  disabled={busy || inheritsPublic}
                  onClick={() => void unpublish()}
                >
                  <Lock size={14} /> Rendre privée
                </button>
              )}
              <button
                className="primary-button"
                disabled={busy || saveStatus === "conflict"}
                onClick={() => void publish()}
              >
                {busy ? <Spinner /> : <Globe size={15} />}{" "}
                {draft.visibility === "public"
                  ? "Publier le brouillon"
                  : "Publier cette page"}
              </button>
            </div>
            {modalError && <p className="form-error">{modalError}</p>}
          </div>
        </Modal>
      )}
      {modal === "icon" && (
        <Modal
          title={
            iconTarget === "notebook"
              ? "L’icône du site"
              : iconTarget === "space"
                ? "L’icône du carnet"
                : "L’icône de la page"
          }
          onClose={() => setModal(null)}
        >
          <IconPicker
            value={{
              emoji:
                iconTarget === "space"
                  ? spaces.find((space) => space.id === iconSpaceId)?.icon ||
                    "📚"
                  : iconTarget === "notebook"
                    ? notebook.icon || "f."
                    : draft?.icon || "lucide:file-text",
              webIcon: (iconTarget === "space"
                ? spaces.find((space) => space.id === iconSpaceId)?.icon
                : iconTarget === "notebook"
                  ? notebook.icon
                  : draft?.icon
              )?.startsWith("lucide:")
                ? (iconTarget === "space"
                    ? spaces.find((space) => space.id === iconSpaceId)?.icon
                    : iconTarget === "notebook"
                      ? notebook.icon
                      : draft?.icon) || null
                : null,
              iconId:
                iconTarget === "space"
                  ? spaces.find((space) => space.id === iconSpaceId)?.icon_id ||
                    null
                  : iconTarget === "notebook"
                    ? notebook.icon_id || null
                    : draft?.icon_id || null,
            }}
            busy={busy}
            onEmoji={(value) => void perform(() => applyChosenIcon(value))}
            onWebIcon={(value) => void perform(() => applyChosenIcon(value))}
            onImage={iconImageAction}
            onRemove={() =>
              void perform(() =>
                applyChosenIcon(
                  iconTarget === "notebook"
                    ? "f."
                    : iconTarget === "space"
                      ? "📚"
                      : "lucide:file-text",
                ),
              )
            }
          />
          {modalError && (
            <p role="alert" className="form-error">
              {modalError}
            </p>
          )}
        </Modal>
      )}
      {modal === "files" && (
        <Modal
          title={
            requested === "video"
              ? "Ajouter une vidéo"
              : requested === "cover"
                ? "Choisir une couverture"
                : requested === "icon"
                  ? "Choisir une icône"
                  : requested
                    ? "Insérer une ressource"
                    : "Bibliothèque de fichiers"
          }
          wide
          onClose={() => {
            setModal(null);
            setRequested(null);
          }}
        >
          <div className="file-library">
            {!requested && <a className="small-button" href="index.php?tool=files" target="_blank" rel="noopener">
              <FileInput size={16} aria-hidden="true" /> Déposer ou partager un fichier <ExternalLink size={14} aria-hidden="true" />
            </a>}
            {(requested === "icon" ||
              requested === "cover" ||
              requested === "image") && (
              <>
                <div className="picker-tabs">
                  <button
                    className={imageTab === "files" ? "selected" : ""}
                    onClick={() => setImageTab("files")}
                  >
                    Mes images
                  </button>
                  <button
                    className={imageTab === "internet" ? "selected" : ""}
                    onClick={() => setImageTab("internet")}
                  >
                    Rechercher sur Internet
                  </button>
                </div>
                <p className="muted">
                  Tu peux aussi coller une image depuis le presse-papiers.
                </p>
              </>
            )}
            {requested === "video" && (
              <div className="picker-tabs" aria-label="Source de la vidéo">
                <button
                  type="button"
                  className={imageTab === "files" ? "selected" : ""}
                  aria-pressed={imageTab === "files"}
                  disabled={busy}
                  onClick={() => setImageTab("files")}
                >
                  Fichier vidéo
                </button>
                <button
                  type="button"
                  className={imageTab === "internet" ? "selected" : ""}
                  aria-pressed={imageTab === "internet"}
                  disabled={busy}
                  onClick={() => setImageTab("internet")}
                >
                  Vidéo en ligne
                </button>
              </div>
            )}
            {requested === "video" && imageTab === "internet" && (
              <OnlineVideoForm
                showLibrary
                onInsert={(video) => {
                  const editor = insertEditor.current;
                  if (!editor || editor.isDestroyed) return;
                  editor
                    .chain()
                    .focus()
                    .insertContent([
                      { type: "webVideo", attrs: video },
                      { type: "paragraph" },
                    ])
                    .run();
                  setRequested(null);
                  setModal(null);
                }}
              />
            )}
            {requested !== "video" && imageTab === "internet" && (
              <InternetImagePicker busy={busy} onPick={(image) => void importInternet(image)} />
            )}
            <div hidden={imageTab !== "files"}>
              <label
                className={`upload-drop ${busy ? "uploading" : ""}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!busy && e.dataTransfer.files[0])
                    void upload(e.dataTransfer.files[0]);
                }}
              >
                {busy ? <Spinner /> : <FileInput size={25} />}
                <strong>
                  {busy ? "Envoi en cours…" : "Ajouter un fichier"}
                </strong>
                <span>Dépose un fichier ici ou clique pour le choisir.</span>
                <input
                  type="file"
                  disabled={busy}
                  aria-label="Ajouter un fichier"
                  accept={
                    requested === "cover" ||
                    requested === "icon" ||
                    requested === "image"
                      ? "image/*"
                      : requested === "pdf"
                        ? "application/pdf"
                        : requested === "audio"
                          ? "audio/*"
                          : requested === "video"
                            ? "video/*"
                            : undefined
                  }
                  onChange={(e) => {
                    if (e.target.files?.[0]) void upload(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {modalError && (
                <p className="form-error" role="alert">
                  {modalError}
                </p>
              )}
              <LibrarySearchField value={fileQuery} onChange={value => {
                setSearchFileId("");
                setFileQuery(value);
              }} />
              {fileLoading ? (
                <div className="loading-row">
                  <Spinner /> Chargement des fichiers…
                </div>
              ) : (
                <LibraryNavigator files={searchFileId ? files.filter((file) => file.id === searchFileId) : files} query={fileQuery} requested={requested} mapsHref={mapsToolHref(activeSpace)} onOpenPage={async id=>{if(await save()){setModal(null);void openPage(id);}}}>{visibleFiles=>(<div className="library-list">
                  {visibleFiles
                    .filter((f) => {
                      if (["cover", "icon", "image"].includes(requested || ""))
                        return f.mime.startsWith("image/");
                      if (requested === "pdf")
                        return f.mime === "application/pdf";
                      if (requested === "audio")
                        return f.mime.startsWith("audio/");
                      if (requested === "video")
                        return f.mime.startsWith("video/");
                      return true;
                    })
                    .map((file) => (
                      <div className="library-file" key={file.id}>
                        {file.mime.startsWith("image/") ? (
                          <img src={thumbUrl(file.id, 320)} alt="" />
                        ) : (
                          <div className="file-type-icon">
                            {file.mime.startsWith("audio/") ? (
                              <Music />
                            ) : file.mime.startsWith("video/") ? (
                              <Video />
                            ) : (
                              <FileText />
                            )}
                          </div>
                        )}
                        <div className="library-file-name">
                          <strong>{file.name}</strong>
                          {!!file.description && <span className="library-file-description">{file.description}</span>}
                          <MediaCredit credit={file.attribution} />
                          <small>
                            {sizeLabel(file.size)} · {file.mime}
                          </small>
                        </div>
                        <MediaUsage
                          onOpenSpace={async (id) => {
                            if (await save()) {
                              setModal(null);
                              void openDashboard(false, id);
                            }
                          }}
                          id={file.id}
                          name={file.name}
                          onOpenPage={async (id) => {
                            if (await save()) {
                              setModal(null);
                              void openPage(id);
                            }
                          }}
                        />
                        <button
                          className="icon-button"
                          title={`Modifier ${file.name}`}
                          aria-label={`Modifier ${file.name}`}
                          onClick={() => renameFile(file)}
                        >
                          <Pencil size={15} />
                        </button>
                        {!requested && file.mime === "application/pdf" && <button className="icon-button" type="button"
                          title="Fichiers sources du PDF" aria-label={"Sources de " + file.name}
                          data-file-preview={file.id} data-file-name={file.name} data-pdf-sources><FileCode size={16} aria-hidden="true" /></button>}
                        {!requested && <button className="icon-button" type="button" aria-label={`Aperçu de ${file.name}`}
                          data-file-preview={file.id} data-file-name={file.name}><ExternalLink size={16} /></button>}
                        {!requested && <a href={`index.php?tool=files&file=${encodeURIComponent(file.id)}`}
                          target="_blank" rel="noopener" className="icon-button" title="Partager ce fichier"
                          aria-label={`Partager ${file.name}`}><Link2 size={16} aria-hidden="true" /></a>}
                        {requested ? (
                          <button
                            className="small-button"
                            disabled={busy}
                            onClick={() => selectFile(file)}
                          >
                            Choisir
                          </button>
                        ) : (
                          <a
                            href={fileUrl(file.id, true)}
                            className="icon-button"
                            title="Télécharger"
                          >
                            <Download size={17} />
                          </a>
                        )}
                      </div>
                    ))}
                  {!files.length && (
                    <div className="empty-list">
                      Tes fichiers apparaîtront ici après leur premier ajout.
                    </div>
                  )}
                </div>
                )}</LibraryNavigator>
              )}
            </div>
            <p className="library-note">
              <ShieldCheck size={14} /> Les fichiers sont accessibles aux
              visiteurs via une page ou une base publiée, ou comme icône du
              site. Les décorations de carnet restent privées.
            </p>
          </div>
        </Modal>
      )}
      {(modal === "bookmark" || modal === "buttonLink") && (
        <Modal
          title={
            modal === "bookmark"
              ? "Ajouter un article ou un lien"
              : "Ajouter un bouton"
          }
          onClose={() => setModal(null)}
        >
          <form className="modal-form" onSubmit={insertLink}>
            <label>
              Adresse du lien
              <input
                type="url"
                required
                placeholder="https://…"
                value={linkForm.href}
                onChange={(e) =>
                  setLinkForm({ ...linkForm, href: e.target.value })
                }
              />
            </label>
            <label>
              {modal === "buttonLink" ? "Texte du bouton" : "Titre"}
              <input
                required
                value={linkForm.title}
                onChange={(e) =>
                  setLinkForm({ ...linkForm, title: e.target.value })
                }
              />
            </label>
            {modal === "bookmark" && (
              <>
                <label>
                  Ton commentaire
                  <textarea
                    placeholder="Pourquoi lire cette ressource ?"
                    value={linkForm.description}
                    onChange={(e) =>
                      setLinkForm({ ...linkForm, description: e.target.value })
                    }
                  />
                </label>
                <label>
                  Source ou média
                  <input
                    value={linkForm.source}
                    onChange={(e) =>
                      setLinkForm({ ...linkForm, source: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            {modalError && <p className="form-error">{modalError}</p>}
            <button className="primary-button">Insérer dans la page</button>
          </form>
        </Modal>
      )}
      {modal === "pageLink" && (
        <Modal
          title="Lier une page de ton carnet"
          onClose={() => setModal(null)}
        >
          <div className="modal-page-list">
            {pages
              .filter((p) => String(p.id) !== String(draft?.id))
              .map((p) => (
                <button key={p.id} onClick={() => insertPage(p)}>
                  <span>
                    <FeuilletIcon icon={p.icon} iconId={p.icon_id} size={18} />
                  </span>
                  <strong>{titleOf(p)}</strong>
                  <ChevronRight size={16} />
                </button>
              ))}
            {pages.length < 2 && (
              <p>Crée une autre page pour ajouter un lien vers elle.</p>
            )}
          </div>
        </Modal>
      )}
      {modal === "metadata" && draft && (
        <Modal title="Propriétés de la page" onClose={() => setModal(null)}>
          <div className="modal-form">
            <label>
              Catégorie de cette page
              <Select
                aria-label="Catégorie de cette page"
                value={draft.category_id || ""}
                onChange={(e) =>
                  updateDraft({ category_id: e.target.value || null })
                }
              >
                <option value="">Sans catégorie</option>
                {categories
                  .filter(
                    (c) =>
                      !c.deleted_at &&
                      String(c.space_id || "") === String(draft.space_id || ""),
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                {draft.category_id &&
                  !categories.some(
                    (c) => c.id === draft.category_id && !c.deleted_at,
                  ) && (
                    <option value={draft.category_id}>Catégorie retirée</option>
                  )}
              </Select>
            </label>
            <label>
              Type de page
              <Select
                value={draft.kind}
                onChange={(e) =>
                  updateDraft({ kind: e.target.value as Page["kind"] })
                }
              >
                <option value="page">Page</option>
                <option value="class">Collection</option>
                <option value="article">Article</option>
              </Select>
            </label>
            <label>
              Description
              <textarea
                value={draft.description || ""}
                onChange={(e) => updateDraft({ description: e.target.value })}
              />
            </label>
            <label>
              Étiquettes (séparées par des virgules)
              <input
                defaultValue={(draft.tags || []).join(", ")}
                onBlur={(e) =>
                  updateDraft({
                    tags: e.target.value
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
              />
            </label>
            {draft.kind === "article" && (
              <>
                <label>
                  Adresse de l’article
                  <input
                    type="url"
                    value={draft.source_url || ""}
                    onChange={(e) =>
                      updateDraft({ source_url: e.target.value })
                    }
                  />
                </label>
                <label>
                  Nom du média
                  <input
                    value={draft.source_name || ""}
                    onChange={(e) =>
                      updateDraft({ source_name: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            <p className="muted">
              Ces informations permettent d’organiser les galeries et la
              recherche. La page conserve une adresse stable quand tu changes
              son titre.
            </p>
            <button
              className="primary-button"
              onClick={() => {
                void save();
                setModal(null);
              }}
            >
              Terminer
            </button>
          </div>
        </Modal>
      )}
      {modal === "move" && draft && (
        <Modal title="Déplacer la page" onClose={() => setModal(null)}>
          <div className="modal-form">
            <label>
              Carnet
              <Select
                value={moveSpace}
                onChange={(e) => {
                  setMoveSpace(e.target.value);
                  setMoveParent("");
                }}
              >
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.icon} {space.name}
                  </option>
                ))}
              </Select>
            </label>
            <label>
              Placer dans
              <Select
                value={moveParent}
                onChange={(e) => setMoveParent(e.target.value)}
              >
                <option value="">Racine du carnet</option>
                {pages
                  .filter(
                    (p) =>
                      String(p.id) !== String(draft.id) &&
                      String(p.space_id || "") === moveSpace,
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      <FeuilletIcon
                        icon={p.icon}
                        iconId={p.icon_id}
                        size={15}
                      />{" "}
                      {titleOf(p)}
                    </option>
                  ))}
              </Select>
            </label>
            <p className="muted">Les sous-pages suivent leur page parente.</p>
            {modalError && <p className="form-error">{modalError}</p>}
            <button
              className="primary-button"
              disabled={busy}
              onClick={() => void move()}
            >
              {busy ? <Spinner /> : <Move size={17} />} Déplacer
            </button>
          </div>
        </Modal>
      )}
      {modal === "delete" && draft && (
        <Modal
          title="Placer cette page dans la corbeille ?"
          onClose={() => setModal(null)}
        >
          <div className="modal-form">
            <p>
              <strong>{titleOf(draft)}</strong> et ses sous-pages seront
              retirées de l’espace public. Tu pourras les restaurer depuis la
              corbeille.
            </p>
            <div className="modal-actions">
              <button className="small-button" onClick={() => setModal(null)}>
                Annuler
              </button>
              <button
                className="danger-button"
                disabled={busy}
                onClick={() => void remove()}
              >
                Mettre à la corbeille
              </button>
            </div>
          </div>
        </Modal>
      )}
      {modal === "reload" && (
        <Modal
          title="Recharger la version du serveur ?"
          onClose={() => setModal(null)}
        >
          <div className="modal-form">
            <p>
              Les modifications locales non enregistrées seront remplacées.
              Utilise « Sauver une copie » avant de recharger si tu souhaites
              les conserver.
            </p>
            <div className="modal-actions">
              <button className="small-button" onClick={() => setModal(null)}>
                Annuler
              </button>
              <button
                className="primary-button"
                onClick={() => {
                  dirtyRef.current = false;
                  setModal(null);
                  void openPage(String(draftRef.current?.id), true, true);
                }}
              >
                Recharger
              </button>
            </div>
          </div>
        </Modal>
      )}
      {modal === "trash" && (
        <Modal title="Corbeille" onClose={() => setModal(null)}>
          <div className="modal-list">
            {trash.map((p) => (
              <div key={p.id}>
                <span>
                  <FeuilletIcon icon={p.icon} iconId={p.icon_id} size={18} />
                </span>
                <strong>{titleOf(p)}</strong>
                <button
                  className="small-button"
                  disabled={busy}
                  onClick={() =>
                    void perform(async () => {
                      await api("restore", { id: p.id });
                      await loadList();
                      notify("La page a été restaurée en privé.");
                    })
                  }
                >
                  <RefreshCw size={14} /> Restaurer
                </button>
              </div>
            ))}
            {!trash.length && (
              <p className="empty-list">La corbeille est vide.</p>
            )}
            <p className="muted">
              Une page restaurée sous un parent public suit l’héritage lorsqu’il
              est activé. Les autres pages restaurées restent privées.
            </p>
          </div>
        </Modal>
      )}
      {modal === "student-preview" && draft && (
        <Modal wide title="Aperçu élève" onClose={() => setModal(null)}>
          <StudentPreview page={draft} />
        </Modal>
      )}
      {modal === "page-templates" && draft && (
        <Modal wide title="Choisir un modèle de page" onClose={() => setModal(null)}>
          <PageTemplatePicker onApply={applyPageTemplate} />
        </Modal>
      )}
      {modal === "save-page-template" && draft && (
        <Modal title="Enregistrer comme modèle" onClose={() => setModal(null)}>
          <SavePageTemplate page={draft} onSaved={() => {
            setModal(null); notify("Modèle enregistré. Retrouve-le avec /modele sur une page vide.");
          }} />
        </Modal>
      )}
      {modal === "history" && draft && (
        <Modal wide title="Historique et comparaison" onClose={() => setModal(null)}>
          {modalError && <p className="form-error">{modalError}</p>}
          {fileLoading ? <Spinner /> :
            <PageComparison key={draft.id} page={draft} revisions={history} onRestore={page => {
              applyServerDraft(page); notify("Modification enregistrée dans le brouillon.");
            }} />}
        </Modal>
      )}
      {modal === "import-document" && (
        <Modal title="Importer une page" onClose={() => setModal(null)}>
          <div className="modal-form">
            <p>
              Un document TXT, Markdown, RTF ou un export HTML de Notion devient une page privée
              dans le carnet{" "}
              <strong>
                {spaces.find((space) => String(space.id) === activeSpace)
                  ?.name || "actif"}
              </strong>
              . Le Markdown et les styles de texte courants du RTF sont
              conservés.
            </p>
            <label className="primary-button import-button">
              Choisir un document
              <input
                type="file"
                accept=".txt,.md,.markdown,.rtf,.html,.zip"
                disabled={busy}
                onChange={(event) => {
                  if (event.target.files?.[0])
                    void importDocument(event.target.files[0]);
                  event.target.value = "";
                }}
              />
            </label>
            <p className="muted">
              Pour Notion, exporte une page au format HTML avec ses sous-pages,
              puis sélectionne le ZIP obtenu. Le ZIP peut inclure les fichiers et
              les images. Les autres documents sont limités à 2 Mo.
            </p>
            {modalError && <p className="form-error">{modalError}</p>}
          </div>
        </Modal>
      )}
      {updates.progress && (
        <Modal
          title="Mise à jour de Feuillet"
          closeDisabled={updates.busy}
          onClose={() => {
            if (!updates.busy) updates.dismiss();
          }}
        >
          <UpdateProgress updates={updates} />
        </Modal>
      )}
      {admin && modal === "settings" && !updates.progress && (
        <Modal settings title="Réglages" onClose={async () => { if(await flushSettings())setModal(null); }}>
          <SettingsWorkspace error={modalError} preferredGroup={settingsGroup} onGroupChange={rememberSettingsGroup} panels={[
            {
              id: "notebook", title: "Identité et publication",
              description: "Nom du site, synchronisation des pages et limite des fichiers.",
              content: <>
                <button className="small-button" onClick={showNotebookIcon}>
                  <ImageIcon size={17} /> Changer le logo du site
                </button>
                <NotebookControls value={notebook} serverLimit={serverLimit}
                  onSave={saveNotebook} saveRef={notebookFlush} />
              </>,
            },
            {
              id: "navigation", title: "Carnets et navigation",
              description: "Gère tes carnets et choisis ce qui apparaît dans le menu latéral.",
              content: <>
                <label className="settings-toggle">
                  <span><strong>Masquer le sélecteur quand il n’y a qu’un carnet</strong></span>
                  <input type="checkbox" checked={hideSingleNotebook}
                    onChange={(event) => setHideSingleNotebook(event.target.checked)} />
                </label>
                {spaces.length > 0 && <div className="settings-notebook-list">
                  {spaces.map((space) => (
                    <button className="small-button" key={space.id} onClick={() => editNotebook(space)}
                      aria-label={`Modifier le carnet ${space.name}`}>
                      <FeuilletIcon icon={space.icon} iconId={space.icon_id} size={17} /> {space.name}
                      {space.sidebar_color && <span className="notebook-tint-swatch" style={{ backgroundColor: space.sidebar_color }} />}
                      <Pencil size={14} />
                    </button>
                  ))}
                </div>}
                <div className="settings-utility-links">
                  <button className="small-button" onClick={() => editNotebook()}><Plus size={16} /> Nouveau carnet</button>
                  <button className="small-button" onClick={() => showModal("categories")}><LayoutGrid size={16} /> Catégories du carnet actif</button>
                </div>
              </>,
            },
            {
              id: "shortcuts", title: "Raccourcis",
              description: "Retrouve tes actions fréquentes dans la barre latérale.",
              deferred: true,
              content: <SidebarShortcutManager list={shortcuts} pages={pages} spaces={spaces}
                onSave={saveShortcuts} onReload={reloadShortcuts} />,
            },
            {
              id: "public", title: "Accueil public",
              description: "Choisis la page que les visiteurs découvrent à l’adresse de ton site.",
              content: <PublicHomePanel pages={pages} saveRef={publicHomeFlush}
                onEdit={() => void flushSettings().then(ok => { if (ok) void editPublicHome(); })} />,
            },
            {
              id: "visitor-tools", title: "Outils visiteurs",
              description: "Choisis les outils accessibles sans connexion et où les visiteurs peuvent les trouver.",
              deferred: true,
              content: <VisitorToolsSettings value={notebook.visitor_tools} flushRef={visitorToolsFlush}
                onSave={async value => {
                  const result = await api("settings", { notebook: { visitor_tools: value } });
                  setNotebook(result.notebook);
                }} />,
            },
            {
              id: "appearance", title: "Apparence",
              description: "Choisis le thème, les couleurs et la mise en page de Feuillet.",
              content: <GlobalAppearanceControls value={appearance} onChange={patch => void setAppearanceValues(patch, "global")} />,
            },
            { id: "calendar", title: "Calendrier", description: "Synchronise tes événements par iCal et gère le lien d’abonnement.", deferred: true, content: <CalendarSettings /> },
            {
              id: "backup", title: "Import de documents",
              description: "Un fichier TXT, Markdown, RTF ou un export HTML de Notion devient une page privée dans le carnet actif.",
              content: <label className="small-button import-button">
                <FileInput size={16} /> Choisir un document
                <input type="file" aria-label="Choisir un document à importer"
                  accept=".txt,.md,.markdown,.rtf,.html,.zip,text/plain,text/markdown,application/rtf,text/rtf"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void importDocument(file);
                    event.target.value = "";
                  }} />
              </label>,
            },
            ...(session?.owner ? [{
              id: "backups", title: "Sauvegardes",
              description: "Crée une archive, vérifie son contenu ou importe des copies privées.",
              deferred: true,
              content: <BackupManager onImport={async () => { await loadList(); }} />,
            }] : []),
            {
              id: "updates", title: "Mises à jour",
              description: "Version de Feuillet et état de l’hébergement.",
              content: <>
                <UpdatePanel updates={updates} />
                {health && <div className="health-grid">
                  <span>PHP <strong>{health.php}</strong></span>
                  <span>Base <strong>{health.driver}</strong></span>
                  <span>Envoi maximal <strong>{typeof health.upload_limit === "number" ? sizeLabel(health.upload_limit) : health.upload_limit}</strong></span>
                  <span>Stockage <strong>{health.storage_writable ? "Accessible" : "À vérifier"}</strong></span>
                </div>}
              </>,
            },
            {
              id: "pedagogy", title: "Module pédagogique",
              description: "Programme officiel, progression par niveau et suivi des classes.",
              content: <div className="settings-utility-links">
                <a className="small-button" href={pedagogyToolHref} target="_blank" rel="noopener">
                  {session?.pedagogy_enabled ? "Ouvrir le module" : "Configurer le module"} <ExternalLink size={16} />
                </a>
              </div>,
            },
            ...(session?.owner && document.body.dataset.feedbackInboxHref ? [{
              id: "feedback", title: "Demandes",
              description: "Consulte les retours envoyés depuis les installations de Feuillet.",
              content: <a className="small-button" href={document.body.dataset.feedbackInboxHref}>
                <MessageSquare size={16} /> Ouvrir les demandes
              </a>,
            }] : []),
            {
              id: "identity", title: "Ma connexion", deferred: true,
              description: "Personnalise ton identifiant ou ajoute une clé pour te connecter sans mot de passe.",
              content: <IdentitySettings />,
            },
            {
              id: "accounts", title: "Comptes et accès",
              description: "Attribue des droits aux utilisateurs et aux agents IA.",
              content: <a className="small-button" href="comptes.php"><Users size={16} /> Gérer les comptes</a>,
            },
            {
              id: "tools", title: "Session et corbeille",
              description: "Gère ta connexion et retrouve les pages supprimées.",
              content: <div className="settings-utility-links">
                <button className="small-button" onClick={() => showModal("trash")}>
                  <Trash2 size={16} /> Corbeille{trash.length ? ` (${trash.length})` : ""}
                </button>
                <button className="small-button" onClick={() => void flushSettings().then((ok) => { if (ok) void logout(); })}>
                  <LogOut size={16} /> Se déconnecter
                </button>
              </div>,
            },
          ].filter(({ id }) => session?.owner !== false || !["identity", "accounts", "updates"].includes(id))} />
        </Modal>
      )}
    </AppContext.Provider>
  );
}
function LinkIcon() {
  return <ExternalLink size={16} />;
}
