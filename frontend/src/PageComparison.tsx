import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, FileText, GitCompare, RotateCcw } from "lucide-react";
import { api, type Doc, type Page } from "./types";

export type Revision = { id: string; version: number; title: string; created_at: string };
type Comparison = {
  current: { title: string; content: Doc; version: number };
  reference: { title: string; content: Doc };
  referenceKey: string;
};
type Row = { old: number | null; at: number; remove: boolean };

function changes(before: Doc[], after: Doc[]): Row[] {
  const keys = (nodes: Doc[]) => nodes.map(node => JSON.stringify(node));
  const left = keys(before), right = keys(after);
  // Use exact matches as anchors, then align unmatched runs in document order.
  const positions = new Map<string, number[]>();
  right.forEach((key, index) => {
    if (!positions.has(key)) positions.set(key, []);
    positions.get(key)!.push(index);
  });
  const matrix = left.length * right.length <= 1_000_000
    ? Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1))
    : null;
  if (matrix) for (let i = left.length - 1; i >= 0; i--)
    for (let j = right.length - 1; j >= 0; j--)
      matrix[i][j] = left[i] === right[j] ? 1 + matrix[i + 1][j + 1] : Math.max(matrix[i + 1][j], matrix[i][j + 1]);

  const anchors: [number, number][] = [];
  if (matrix) {
    for (let i = 0, j = 0; i < left.length && j < right.length;) {
      if (left[i] === right[j]) anchors.push([i++, j++]);
      else if (matrix[i + 1][j] >= matrix[i][j + 1]) i++;
      else j++;
    }
  } else {
    let last = -1;
    left.forEach((key, i) => {
      const match = positions.get(key)?.find(index => index > last);
      if (match !== undefined) { anchors.push([i, match]); last = match; }
    });
  }
  anchors.push([left.length, right.length]);
  const rows: Row[] = [];
  let i = 0, j = 0;
  for (const [nextI, nextJ] of anchors) {
    while (i < nextI || j < nextJ) {
      rows.push({ old: i < nextI ? i++ : null, at: j, remove: j < nextJ });
      if (j < nextJ) j++;
    }
    i = nextI + 1;
    j = nextJ + 1;
  }
  return rows;
}

function blockText(node: Doc): string {
  if (node.type === "hardBreak") return "\n";
  if (node.text) return node.text;
  const content = node.content?.map(blockText).filter(Boolean);
  if (content?.length) return content.join(["paragraph", "heading", "text"].includes(node.type) ? "" : "\n");
  const a = node.attrs;
  return String(a?.label || a?.title || a?.name || a?.caption || a?.summary || a?.alt || a?.href || a?.url ||
    a?.map?.title || a?.src || "");
}

const blockNames: Record<string, string> = {
  paragraph:"Texte", heading:"Titre", toggleHeading:"Titre déroulant", image:"Image", fileBlock:"Fichier",
  bulletList:"Liste", orderedList:"Liste numérotée", taskList:"Liste de tâches", columns:"Colonnes",
  pageLink:"Lien vers une page", gallery:"Galerie", mindMap:"Carte mentale", formView:"Formulaire",
  databaseView:"Base de données", callout:"Encadré", buttonLink:"Bouton", horizontalRule:"Séparateur",
  bookmark:"Carte de lien", webVideo:"Vidéo", table:"Tableau", codeBlock:"Code",
};

function InlinePreview({ node }: { node: Doc }) {
  if (node.type === "hardBreak") return <br />;
  let content: ReactNode = node.text ?? node.content?.map((child, index) => <InlinePreview key={index} node={child} />);
  for (const mark of node.marks || []) {
    const color = /^#[0-9a-f]{3,8}$/i.test(mark.attrs?.color ?? "") ? mark.attrs.color : undefined;
    switch (mark.type) {
      case "bold": content = <strong>{content}</strong>; break;
      case "italic": content = <em>{content}</em>; break;
      case "underline":
      case "link": content = <u>{content}</u>; break;
      case "strike": content = <s>{content}</s>; break;
      case "code": content = <code>{content}</code>; break;
      case "highlight": content = <mark style={{ backgroundColor: color }}>{content}</mark>; break;
      case "textStyle": content = <span style={{ color }}>{content}</span>; break;
    }
  }
  return content;
}

function BlockPreview({ node, title }: { node?: Doc; title?: string }) {
  if (title !== undefined) return <div className="comparison-block"><small>Titre de la page</small><strong>{title}</strong></div>;
  if (!node) return <div className="comparison-block comparison-empty">Aucun bloc</div>;
  const source = node.type === "image" && node.attrs?.fileId;
  return <div className={`comparison-block comparison-${node.type}`}>
    <small>{blockNames[node.type] || "Bloc"}</small>
    {source && <img alt="" loading="lazy" src={`media.php?id=${encodeURIComponent(source)}&thumb=320`} />}
    <span>{["paragraph","heading"].includes(node.type) && node.content?.length
      ? <InlinePreview node={node}/> : blockText(node) || "Bloc sans texte"}</span>
  </div>;
}

export function PageComparison({ page, revisions, onRestore }: {
  page: Page;
  revisions: Revision[];
  onRestore: (page: Page) => void;
}) {
  const [source, setSource] = useState(page.visibility === "public" ? "published" : revisions[1]?.id || revisions[0]?.id || "");
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [error, setError] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [confirmAll, setConfirmAll] = useState(false);
  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    setError("");
    setComparison(null);
    void api<Comparison>("page_comparison", undefined, { id: page.id, source }, controller.signal)
      .then(setComparison).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [page.id, source, refresh]);

  async function restore(row: Row | { title: true } | { whole: true }) {
    if (!comparison || restoring) return;
    setRestoring(true);
    setError("");
    try {
      const result = await api<{ page: Page }>("restore_history_change", {
        id: page.id, source, version: comparison.current.version, reference_key: comparison.referenceKey, ...row,
      });
      onRestore(result.page);
      setConfirmAll(false);
      setRefresh(value => value + 1);
    } catch (e) { setError((e as Error).message); }
    finally { setRestoring(false); }
  }
  const before = comparison?.reference.content.content || [];
  const after = comparison?.current.content.content || [];
  const rows = comparison ? changes(before, after) : [];
  const titleChanged = comparison && comparison.reference.title !== comparison.current.title;
  return <div className="comparison-workspace">
    <label className="comparison-picker"><GitCompare size={18} /><span>Comparer le brouillon avec</span>
      <select value={source} disabled={restoring} onChange={event => {
        setComparison(null);
        setConfirmAll(false);
        setSource(event.target.value);
      }}>
        {page.visibility === "public" && <option value="published">La version publiée</option>}
        {!source && <option value="">Aucune version enregistrée</option>}
        {revisions.map(item => <option value={item.id} key={item.id}>
          Version {item.version} · {new Date(item.created_at.replace(" ", "T")).toLocaleString("fr-FR")}
        </option>)}
      </select>
    </label>
    {error && <p className="form-error" role="alert">{error} <button type="button" className="small-button" onClick={()=>setRefresh(n=>n+1)}>Recharger</button></p>}
    {!comparison && source && !error && <p role="status">Comparaison en cours…</p>}
    {comparison && <><div className="comparison-head"><span>Version de référence</span><span>Brouillon actuel</span></div>
      {!rows.length && !titleChanged && <p className="empty-list"><FileText size={17} /> Le titre et le contenu sont identiques.</p>}
      {titleChanged && <div className="comparison-row"><div className="comparison-grid">
        <BlockPreview title={comparison.reference.title} /><BlockPreview title={comparison.current.title} />
      </div><button type="button" className="small-button" disabled={restoring} onClick={() => void restore({ title: true })}><RotateCcw size={14} /> Rétablir le titre</button></div>}
      {(rows.length > 0 || titleChanged) && (confirmAll
        ? <div className="backup-confirm"><p>Rétablir tout le contenu et le titre de la version de référence ?</p>
          <div className="maintenance-actions"><button type="button" className="small-button" onClick={()=>setConfirmAll(false)}>Annuler</button>
          <button type="button" className="primary-button" disabled={restoring} onClick={()=>void restore({ whole: true })}>Rétablir le contenu</button></div></div>
        : <div><button type="button" className="small-button" disabled={restoring} onClick={()=>setConfirmAll(true)}><RotateCcw size={14}/> Rétablir tout le contenu</button></div>)}
      {rows.map((row,index) => <div className="comparison-row" key={`${row.at}-${row.old}-${index}`}>
        <div className="comparison-grid">
          <BlockPreview node={row.old===null ? undefined : before[row.old]} />
          <BlockPreview node={row.remove ? after[row.at] : undefined} />
        </div>
        <div className="comparison-row-actions"><span>{row.old===null ? <><ArrowUp size={14}/> Ajouté</> : row.remove ? "Modifié" : <><ArrowDown size={14}/> Retiré</>}</span>
          <button type="button" className="small-button" disabled={restoring} onClick={() => void restore(row)}>
            <RotateCcw size={14} /> {row.old===null ? "Retirer l’ajout" : "Rétablir le bloc"}
          </button>
        </div>
      </div>)}
    </>}
    <p className="muted">Les blocs et le titre sont comparés. Les rétablissements sont enregistrés dans le brouillon.</p>
  </div>;
}
