import { useEffect, useState } from "react";
import { Archive, CheckCircle2, Download, FileSearch, HardDrive, Plus, RotateCcw, Trash2 } from "lucide-react";
import { api, sizeLabel } from "./types";

type ArchiveInfo = { id: string; created_at: string; size: number; checked_at?: string };
type Inventory = { archives: ArchiveInfo[]; space: number | null };
type Report = { pages: number; files: number; spaces: number; databases: number; forms: number; rows: number; templates: number; exported_at: string | null };
type Selection = { label: string; archive?: ArchiveInfo; file?: File; report?: Report };
const date = (value: string) => new Date(value.replace(" ", "T")).toLocaleString("fr-FR");
const deviceSize = (value: number) => value >= 1_073_741_824 ? `${(value / 1_073_741_824).toFixed(1)} Go` : sizeLabel(value);

export function BackupManager({ onImport }: { onImport: () => void | Promise<void> }) {
  const [inventory, setInventory] = useState<Inventory | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<"delete" | "restore" | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void api<Inventory>("backup_list", undefined, {}, controller.signal).then(setInventory)
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, []);
  async function run(label: string, operation: () => Promise<void>) {
    setBusy(label); setError(""); setNotice(""); setConfirm(null);
    try { await operation(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }
  function fileBody(file: File) { const data = new FormData(); data.append("file", file); return data; }
  async function verify(item: Selection) {
    setSelected(item);
    const report = item.file
      ? await api<Report>("backup_verify", fileBody(item.file))
      : await api<Report>("backup_verify", {}, { id: item.archive!.id });
    setSelected({ ...item, report });
    if(item.archive) setInventory(await api<Inventory>("backup_list"));
  }
  async function finish() {
    if (!selected || !confirm) return;
    const id = selected.archive?.id;
    if (confirm === "delete" && id) {
      setInventory(await api<Inventory>("backup_delete", {}, { id }));
      setSelected(null); setNotice("Sauvegarde supprimée.");
    } else if (confirm === "restore" && selected.report) {
      const result = selected.file
        ? await api<Report>("import", fileBody(selected.file))
        : await api<Report>("backup_restore", {}, { id: id! });
      await onImport();
      setNotice(`${result.pages} page(s) et ${result.files} fichier(s) importés. Les pages sont privées.`);
      setSelected(null);
    }
  }

  return <div className="backup-manager">
    <div className="maintenance-actions">
      <button type="button" disabled={!!busy} className="primary-button" onClick={() => void run("Création de l’archive…", async() => {
        const next = await api<Inventory>("backup_create", {});
        setInventory(next);
        if(next.archives[0]) await verify({ archive:next.archives[0], label:date(next.archives[0].created_at) });
        setNotice("Sauvegarde créée sur le serveur et vérifiée.");
      })}><Plus size={17} /> Créer une sauvegarde</button>
      <label className="small-button import-button"><FileSearch size={16}/> Contrôler un ZIP
        <input type="file" accept=".zip,application/zip" disabled={!!busy} onChange={event => {
          const file=event.target.files?.[0];
          event.target.value="";
          if(file) void run("Contrôle de l’archive…",()=>verify({ file,label:file.name }));
        }}/>
      </label>
    </div>
    <div className="backup-overview">
      <span><Archive size={16}/> {inventory?.archives.length ?? "–"} archive(s)</span>
      {inventory?.space != null && <span><HardDrive size={16}/> {deviceSize(inventory.space)} libres sur le serveur</span>}
      {inventory?.archives[0] && <span>Dernière copie le {date(inventory.archives[0].created_at)}</span>}
    </div>
    <p className="muted">Les archives contiennent les pages, les modèles, les fichiers et les bases avec leurs réponses. Télécharge une copie pour la conserver hors de l’hébergement.</p>
    {busy && <p role="status">{busy}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p role="status"><CheckCircle2 size={16}/> {notice}</p>}
    <div className="backup-archives">
      {inventory?.archives.length===0 && <p className="empty-list">Aucune sauvegarde enregistrée sur ce serveur.</p>}
      {inventory?.archives.map(item=><div className="backup-archive" key={item.id}>
        <Archive size={20}/><div><strong>{date(item.created_at)}</strong><small>{deviceSize(item.size)}{item.checked_at && ` · Vérifiée le ${date(item.checked_at)}`}</small></div>
        <div className="maintenance-actions">
          <button type="button" className="small-button" disabled={!!busy} onClick={()=>void run("Contrôle de l’archive…",()=>verify({ archive:item, label:date(item.created_at) }))}><FileSearch size={15}/> Vérifier</button>
          <a className="small-button" href={`api.php?action=backup_download&id=${encodeURIComponent(item.id)}`}><Download size={15}/> Télécharger</a>
          <button type="button" className="icon-button" disabled={!!busy} aria-label={`Supprimer la sauvegarde du ${date(item.created_at)}`} onClick={()=>{
            setSelected({ archive:item, label:date(item.created_at) }); setConfirm("delete");
          }}><Trash2 size={16}/></button>
        </div>
      </div>)}
    </div>
    {selected?.report && <div className="backup-report">
      <h4><CheckCircle2 size={19}/> Archive vérifiée</h4>
      <p>{selected.label}{selected.file && selected.report.exported_at ? ` · Export du ${date(selected.report.exported_at)}` : ""}</p>
      <div className="backup-counts">
        {([["pages","Pages"],["files","Fichiers"],["spaces","Carnets"],["databases","Bases"],["forms","Formulaires"],["rows","Lignes"],["templates","Modèles"]] as const).map(([key,label])=><div key={key}><strong>{selected.report![key]}</strong><span>{label}</span></div>)}
      </div>
      <button type="button" className="small-button" disabled={!!busy} onClick={()=>setConfirm("restore")}><RotateCcw size={16}/> Importer des copies privées</button>
    </div>}
    {confirm && selected && <div className="backup-confirm">
      <strong>{confirm==="delete" ? "Supprimer cette archive du serveur ?" : "Importer le contenu vérifié ?"}</strong>
      <p>{confirm==="delete" ? selected.label : "Les pages, modèles, bases et fichiers seront copiés dans ton espace. Les pages seront privées et les formulaires fermés."}</p>
      <div className="maintenance-actions">
        <button type="button" className="small-button" onClick={()=>setConfirm(null)}>Annuler</button>
        <button type="button" className={confirm==="delete" ? "small-button danger" : "primary-button"} disabled={!!busy} onClick={()=>void run(confirm==="delete"?"Suppression…":"Import des copies…",finish)}>{confirm==="delete"?"Supprimer l’archive":"Importer"}</button>
      </div>
    </div>}
  </div>;
}
