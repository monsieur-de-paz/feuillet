import { Node, type Editor, type NodeViewProps } from "@tiptap/core";
import { Fragment, type DOMOutputSpec } from "@tiptap/pm/model";
import { NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import { ChevronRight, GraduationCap, RefreshCw } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api } from "./types";

export const COMPETENCY_BLOCK_TITLE = "Compétences travaillées";

export function competencyLabels(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .slice(0, 100)
        .filter((label): label is string => typeof label === "string")
        .map((label) =>
          Array.from(label.replace(/\s+/gu, " ").trim()).slice(0, 600).join(""),
        )
        .filter(Boolean),
    ),
  ];
}

type Snapshot = {
  pageId: string;
  busy: boolean;
  error: string;
};
type PageCompetencies = Snapshot & {
  enabled: boolean;
  reload: () => Promise<string[] | null>;
};

const emptySnapshot: Snapshot = {
  pageId: "",
  busy: false,
  error: "",
};
export const PageCompetenciesContext = createContext<PageCompetencies>({
  ...emptySnapshot,
  enabled: false,
  reload: async () => null,
});

export function usePageCompetencies(enabled: boolean, pageId: string) {
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const pending = useRef<{
    controller: AbortController;
    result: Promise<string[] | null>;
  } | null>(null);
  const reload = useCallback(() => {
    if (!enabled || !pageId) return Promise.resolve(null);
    if (pending.current) return pending.current.result;
    const controller = new AbortController();
    setSnapshot({ pageId, busy: true, error: "" });
    const result = api<{
      enabled: boolean;
      competencies: { label: string }[];
    }>("pedagogy_page", undefined, { id: pageId }, controller.signal)
      .then(({ enabled: active, competencies }) => {
        if (controller.signal.aborted) return null;
        setSnapshot({
          pageId,
          busy: false,
          error: active ? "" : "Le module pédagogique est désactivé.",
        });
        return active
          ? competencyLabels(competencies.map(({ label }) => label))
          : null;
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return null;
        setSnapshot({
          pageId,
          busy: false,
          error:
            error instanceof Error
              ? error.message
              : "Le suivi est indisponible.",
        });
        return null;
      })
      .finally(() => {
        if (pending.current?.controller === controller) pending.current = null;
      });
    pending.current = { controller, result };
    return result;
  }, [enabled, pageId]);

  useEffect(() => {
    setSnapshot(emptySnapshot);
    return () => {
      pending.current?.controller.abort();
      pending.current = null;
    };
  }, [reload]);

  return {
    ...(snapshot.pageId === pageId ? snapshot : emptySnapshot),
    enabled: enabled && !!pageId,
    reload,
  };
}

export async function insertCompetencies(
  editor: Editor,
  load: PageCompetencies["reload"],
) {
  const { pedagogyCompetencies, paragraph } = editor.schema.nodes;
  const block = pedagogyCompetencies.create({ labels: [] });
  const inserted = editor
    .chain()
    .focus()
    .insertContent(Fragment.fromArray([block, paragraph.create()]))
    .run();
  if (!inserted) return;

  const labels = await load();
  if (!labels?.length || editor.isDestroyed) return;

  // Follow this node through edits while the page's labels are loading.
  let position: number | undefined;
  editor.state.doc.descendants((node, at) => {
    if (node === block) position = at;
    return position === undefined;
  });
  if (position === undefined) return;
  editor.view.dispatch(
    editor.state.tr
      .setNodeMarkup(position, undefined, { labels })
      .setMeta("addToHistory", false),
  );
}

function CompetenciesView({
  editor,
  node,
  updateAttributes,
  getPos,
}: NodeViewProps) {
  const state = useContext(PageCompetenciesContext);
  const labels = competencyLabels(node.attrs.labels);
  const editable = editor.isEditable && state.enabled;
  const [feedback, setFeedback] = useState("");

  if (!editor.isEditable && !labels.length) return null;
  async function refresh() {
    setFeedback("");
    const updated = await state.reload();
    if (!updated || editor.isDestroyed || typeof getPos() !== "number") return;
    updateAttributes({ labels: updated });
    setFeedback(
      updated.length
        ? "Encadré actualisé."
        : "Aucune compétence liée à cette page.",
    );
  }

  return (
    <NodeViewWrapper contentEditable={false}>
      <details className="pedagogy-competencies" open>
        <summary>
          <span className="pedagogy-competencies-icon" aria-hidden="true">
            <GraduationCap size={19} />
          </span>
          <strong>{COMPETENCY_BLOCK_TITLE}</strong>
          <ChevronRight
            className="pedagogy-competencies-chevron"
            size={18}
            aria-hidden="true"
          />
        </summary>
        <div className="pedagogy-competencies-body">
          {!!labels.length && (
            <ul>
              {labels.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          )}
          {editable && (
            <div className="pedagogy-competencies-tools">
              {!labels.length && !state.busy && (
                <p>
                  Relie cette page à des compétences dans le{" "}
                  <a
                    href="index.php?tool=pedagogy"
                    target="_blank"
                    rel="noopener"
                  >
                    suivi pédagogique
                  </a>
                  , puis actualise l’encadré.
                </p>
              )}
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={state.busy}
              >
                <RefreshCw size={15} aria-hidden="true" />
                {state.busy ? "Chargement…" : "Actualiser depuis le suivi"}
              </button>
              <small role="status">{state.error || feedback}</small>
            </div>
          )}
        </div>
      </details>
    </NodeViewWrapper>
  );
}

export const PedagogyCompetencies = Node.create({
  name: "pedagogyCompetencies",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      labels: {
        default: [],
        rendered: false,
        parseHTML: (element) =>
          competencyLabels(
            Array.from(
              element.querySelectorAll("li"),
              (item) => item.textContent,
            ),
          ),
      },
    };
  },
  parseHTML() {
    return [{ tag: "details[data-feuillet-competencies]" }];
  },
  renderHTML({ node }) {
    const items: DOMOutputSpec[] = competencyLabels(node.attrs.labels).map(
      (label) => ["li", label],
    );
    return [
      "details",
      { "data-feuillet-competencies": "", open: "" },
      ["summary", COMPETENCY_BLOCK_TITLE],
      ["ul", ...items],
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(CompetenciesView, {
      stopEvent: ({ event }) =>
        event.target instanceof Element &&
        !!event.target.closest("summary,button,a"),
    });
  },
});
