import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Eye, LayoutTemplate, Monitor, Search, Smartphone, Trash2 } from "lucide-react";
import { FeuilletIcon } from "./IconPicker";
import { api, type Page } from "./types";
import { publicPageLink } from "./public-sharing";

type Template = { id: string; name: string; description: string; icon: string; builtin: boolean };

export function StudentPreview({ page }: { page: Page }) {
  const [phone, setPhone] = useState(false);
  const url = `index.php?page=${encodeURIComponent(page.slug)}&root=${encodeURIComponent(page.id)}&read=1&student=1`;
  return <div className="student-preview">
    <div className="student-preview-toolbar">
      <div><Eye size={18}/><span>{page.visibility === "public" ? "Version publiée" : "Page privée"}</span></div>
      {page.visibility === "public" && <>
        <div className="student-devices" role="group" aria-label="Format de l’aperçu">
          <button type="button" className="icon-button" aria-label="Ordinateur" title="Ordinateur" aria-pressed={!phone} onClick={()=>setPhone(false)}><Monitor size={18}/></button>
          <button type="button" className="icon-button" aria-label="Téléphone" title="Téléphone" aria-pressed={phone} onClick={()=>setPhone(true)}><Smartphone size={18}/></button>
        </div>
        <a className="small-button" target="_blank" rel="noopener noreferrer" href={publicPageLink(page.slug, location.href, page.share_path)}>Lien public <ArrowUpRight size={14}/></a>
      </>}
    </div>
    {page.visibility !== "public"
      ? <p className="empty-list">Les élèves ne peuvent pas ouvrir cette page tant qu’elle est privée.</p>
      : <>
        {page.has_unpublished_changes && <p className="student-draft-note">Les dernières modifications sont en brouillon. Voici ce que les élèves voient actuellement.</p>}
        <div className={`student-preview-screen${phone ? " phone" : ""}`}>
          <iframe title={phone ? "Aperçu élève sur téléphone" : "Aperçu élève sur ordinateur"} src={url} tabIndex={0} />
        </div>
      </>}
  </div>;
}

export function PageTemplatePicker({ onApply }: { onApply: (id: string) => Promise<void> }) {
  const [templates,setTemplates] = useState<Template[] | null>(null);
  const [query,setQuery] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState("");
  const [remove,setRemove] = useState<Template | null>(null);
  const [preview,setPreview] = useState<Template | null>(null);
  const previewButton = useRef<HTMLButtonElement | null>(null);
  const previewHeading = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => { if (preview) previewHeading.current?.focus(); }, [preview]);
  useEffect(() => {
    const controller=new AbortController();
    void api<{templates:Template[]}>("page_templates",undefined,{},controller.signal)
      .then(result=>setTemplates(result.templates))
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
    return ()=>controller.abort();
  },[]);
  async function act(id: string, operation: () => Promise<void>) {
    setBusy(id);setError("");
    try { await operation(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }
  const normalized = (value:string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const visible = templates?.filter(item => normalized(item.name + " " + item.description).includes(normalized(query.trim())));
  return <div className="template-picker">
    {preview && <section className="template-preview" aria-labelledby="template-preview-heading">
      <header>
        <div><button type="button" className="small-button" onClick={()=>{
          setPreview(null);
          requestAnimationFrame(()=>previewButton.current?.focus());
        }}>← Retour aux modèles</button>
        <h3 id="template-preview-heading" tabIndex={-1} ref={previewHeading}>{preview.name}</h3></div>
        <button type="button" className="primary-button" disabled={!!busy} onClick={()=>void act(preview.id,()=>onApply(preview.id))}>
          {busy===preview.id ? "Application…" : "Utiliser ce modèle"}
        </button>
      </header>
      {error && <p className="form-error" role="alert">{error}</p>}
      <iframe title={`Aperçu de ${preview.name}`} src={`index.php?template_preview=${encodeURIComponent(preview.id)}&mode=${encodeURIComponent(document.documentElement.dataset.theme || "light")}`}
        sandbox="allow-same-origin" />
    </section>}
    <div className="template-list" hidden={!!preview}>
    <label className="template-search"><Search size={18}/><input aria-label="Rechercher un modèle" placeholder="Rechercher un modèle…" value={query} onChange={event=>setQuery(event.target.value)} autoFocus /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!templates && !error && <p role="status">Chargement des modèles…</p>}
    {visible?.length===0 && <p className="empty-list">Aucun modèle trouvé.</p>}
    {visible?.map(item=><div className="page-template" key={item.id}>
      <button type="button" className="page-template-select" disabled={!!busy} onClick={()=>void act(item.id,()=>onApply(item.id))}>
        <FeuilletIcon icon={item.icon} size={22}/>
        <span><strong>{item.name}</strong><small>{item.description || (item.builtin ? "" : "Modèle enregistré")}</small></span>
        <span>{busy===item.id ? "Application…" : "Utiliser"}</span>
      </button>
      <button type="button" className="icon-button" disabled={!!busy} aria-label={`Aperçu du modèle ${item.name}`} title="Aperçu du modèle" onClick={event=>{
        previewButton.current=event.currentTarget;
        setError("");
        setPreview(item);
      }}><Eye size={18}/></button>
      {!item.builtin && <button type="button" className="icon-button" disabled={!!busy} aria-label={`Supprimer le modèle ${item.name}`} onClick={()=>setRemove(item)}><Trash2 size={16}/></button>}
    </div>)}
    {remove && <div className="backup-confirm">
      <strong>Supprimer le modèle « {remove.name} » ?</strong>
      <p>Les pages déjà créées restent disponibles.</p>
      <div className="maintenance-actions"><button type="button" className="small-button" onClick={()=>setRemove(null)}>Annuler</button>
      <button type="button" className="small-button danger" disabled={!!busy} onClick={()=>void act("delete",async()=>{
        const result=await api<{templates:Template[]}>("delete_page_template",{template_id:remove.id});
        setTemplates(result.templates);setRemove(null);
      })}>Supprimer</button></div>
    </div>}
    </div>
  </div>;
}

export function SavePageTemplate({ page, onSaved }: { page: Page; onSaved: () => void }) {
  const [name,setName] = useState(page.title === "Sans titre" ? "" : page.title);
  const [description,setDescription] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);setError("");
    try {
      await api("save_page_template",{page_id:page.id,name,description});
      onSaved();
    } catch (e) {setError((e as Error).message);}
    finally {setBusy(false);}
  }
  return <form className="modal-form" onSubmit={event=>void save(event)}>
    <p className="muted">Feuillet garde une copie de la page, de ses sous-pages et de la structure des bases liées. Les réponses aux formulaires restent dans la base d’origine.</p>
    <label>Nom du modèle<input value={name} onChange={event=>setName(event.target.value)} maxLength={90} required autoFocus /></label>
    <label>Description <span className="muted">(facultative)</span><input value={description} onChange={event=>setDescription(event.target.value)} maxLength={180} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="maintenance-actions"><button className="primary-button" disabled={busy || !name.trim()}><LayoutTemplate size={17}/> {busy ? "Création…" : "Créer le modèle"}</button></div>
  </form>;
}
