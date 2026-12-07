import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Pencil, Plus, Trash2, X, Zap } from "lucide-react";
import { FeuilletIcon, IconPicker } from "./IconPicker";
import { Select } from "./Select";
import { api, pageUrl, type Page, type Space } from "./types";

const actions = {
  openPage: { label: "Ouvrir une page", icon: "lucide:book-open" },
  newPage: { label: "Créer une page", icon: "lucide:file-plus" },
  openDatabase: { label: "Ouvrir une base de données", icon: "lucide:database" },
  newDatabase: { label: "Créer une base de données", icon: "lucide:database" },
  newRecord: { label: "Créer une fiche dans une base", icon: "lucide:list-plus" },
  newForm: { label: "Créer un formulaire", icon: "lucide:clipboard-list" },
  tool: { label: "Ouvrir un outil", icon: "lucide:boxes" },
} as const;
const tools = { clock: "Horloge géante", wheel: "Roue du destin", maps: "Cartes mentales" };
type Kind = keyof typeof actions;
type Choice = { id: string; name: string };
export type SidebarShortcut = {
  id: string;
  kind: Kind;
  label: string;
  icon: string;
  target: string;
  space: string;
  showIn: string;
  title: string;
  template: string;
  open: "current" | "tab" | "side";
};
export type ShortcutList = { version: number; items: SidebarShortcut[] };
export const emptyShortcuts: ShortcutList = { version: 0, items: [] };

function freshShortcut(): SidebarShortcut {
  return {
    id: crypto.randomUUID(), kind: "newPage", label: "", icon: actions.newPage.icon,
    target: "", space: "", showIn: "", title: "", template: "", open: "current",
  };
}

export function SidebarShortcutNav({ items, scope, open, onToggle, onRun, running }: {
  items: SidebarShortcut[];
  scope: string;
  open: boolean;
  onToggle: () => void;
  onRun: (item: SidebarShortcut) => void;
  running: string;
}) {
  const visible = items.filter(item => !item.showIn || item.showIn === scope);
  if (!visible.length) return null;
  return <section className="nav-section quick-sidebar" aria-label="Raccourcis">
    <div className="nav-label quick-sidebar-header">
      <button type="button" className="quick-sidebar-toggle" aria-expanded={open} aria-controls="sidebar-shortcut-links" onClick={onToggle}>
        <ChevronDown size={13} aria-hidden="true" /> Raccourcis
      </button>
    </div>
    <div id="sidebar-shortcut-links" hidden={!open}>
      {visible.map(item => <button key={item.id} type="button" className="favorite-row quick-sidebar-item"
        title={item.label} disabled={!!running} aria-busy={running===item.id} onClick={()=>onRun(item)}>
        <FeuilletIcon icon={item.icon} size={16} /><span className="favorite-title">{item.label}</span>
      </button>)}
    </div>
  </section>;
}

export function SidebarShortcutManager({ list, pages, spaces, onSave, onReload }: {
  list: ShortcutList;
  pages: Page[];
  spaces: Space[];
  onSave: (items: SidebarShortcut[]) => Promise<void>;
  onReload: () => Promise<void>;
}) {
  const [draft,setDraft] = useState<SidebarShortcut | null>(null);
  const [databases,setDatabases] = useState<Choice[]>([]);
  const [templates,setTemplates] = useState<Choice[]>([]);
  const [loading,setLoading] = useState(true);
  const [picking,setPicking] = useState(false);
  const [remove,setRemove] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const nameInput = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (draft) nameInput.current?.focus(); }, [draft?.id]);
  const [loadError,setLoadError] = useState("");
  useEffect(()=>{
    const controller=new AbortController();
    void Promise.all([
      api<{databases:Choice[]}>("db_list",undefined,{},controller.signal),
      api<{templates:Choice[]}>("page_templates",undefined,{},controller.signal),
    ]).then(([db,model])=>{setDatabases(db.databases);setTemplates(model.templates);})
      .catch(e=>{if(!controller.signal.aborted)setLoadError(e.message);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[]);
  const pageChoices=useMemo(()=>{
    const byId=new Map(pages.map(page=>[page.id,page]));
    const namesBySpace=new Map(spaces.map(space=>[space.id,space.name]));
    return pages.map(page=>{
    const names = [page.title || "Sans titre"];
    const visited = new Set([page.id]);
    let parent=page.parent_id;
    while(parent && !visited.has(parent)){
      visited.add(parent);
      const next=byId.get(parent);
      if(!next)break;
      names.unshift(next.title || "Sans titre");
      parent=next.parent_id;
    }
    return {id:page.id,name:[namesBySpace.get(page.space_id||""),...names].filter(Boolean).join(" / ")};
    }).sort((a,b)=>a.name.localeCompare(b.name,"fr"));
  },[pages,spaces]);
  const pageAction=draft?.kind==="openPage"||draft?.kind==="newPage";
  const databaseAction=draft?.kind==="openDatabase"||draft?.kind==="newRecord"||draft?.kind==="newForm";
  function change(patch: Partial<SidebarShortcut>) { setDraft(current=>current&&({...current,...patch})); }
  function options(choices: Choice[], current: string) {
    return <>
      {!!current&&!choices.some(choice=>choice.id===current)&&<option value={current}>Destination indisponible</option>}
      {choices.map(choice=><option key={choice.id} value={choice.id}>{choice.name}</option>)}
    </>;
  }
  async function commit(items:SidebarShortcut[], message:string, done?:()=>void) {
    setBusy(true);setError("");setNotice("");
    try{await onSave(items);setNotice(message);done?.();}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  function edit(item:SidebarShortcut|null) {
    setError("");setRemove("");setPicking(false);
    setDraft(item);
  }
  function shift(index:number, distance:number) {
    const next=[...list.items];
    [next[index],next[index+distance]]=[next[index+distance],next[index]];
    void commit(next,"Ordre des raccourcis enregistré.");
  }
  function submit(event:FormEvent) {
    event.preventDefault();
    if(!draft || busy || !draft.label.trim())return;
    const items=list.items.some(item=>item.id===draft.id)
      ? list.items.map(item=>item.id===draft.id?draft:item) : [...list.items,draft];
    void commit(items,"Raccourci enregistré.",()=>{
      edit(null);
      requestAnimationFrame(()=>addButton.current?.focus());
    });
  }
  return <div className="quick-manager">
    <div className="quick-manager-heading">
      <button ref={addButton} type="button" className="primary-button" disabled={busy||list.items.length>=30} onClick={()=>edit(freshShortcut())}><Plus size={16}/> Ajouter un raccourci</button>
    </div>
    <div className="quick-save-status" role="status">{notice}</div>
    {!draft&&!list.items.length&&<p className="quick-empty">Ajoute un raccourci pour retrouver une action dans la barre latérale.</p>}
    {error&&<div className="form-error" role="alert">{error} <button type="button" className="small-button" disabled={busy} onClick={async()=>{
      try{await onReload();setError("");}catch(e){setError((e as Error).message);}
    }}>Recharger la liste</button></div>}
    {list.items.length>0&&<div className="quick-manager-list" aria-label="Raccourcis enregistrés">
      {list.items.map((item,index)=><div className="quick-manager-row" key={item.id}>
        <FeuilletIcon icon={item.icon} size={19}/>
        <div><strong>{item.label}</strong><small>{actions[item.kind].label}{item.showIn&&` · ${spaces.find(space=>space.id===item.showIn)?.name||"Carnet indisponible"}`}</small></div>
        <div className="quick-row-actions">
          <button type="button" className="icon-button" disabled={busy||!index} aria-label={`Remonter ${item.label}`} onClick={()=>shift(index,-1)}><ArrowUp size={15}/></button>
          <button type="button" className="icon-button" disabled={busy||index===list.items.length-1} aria-label={`Descendre ${item.label}`} onClick={()=>shift(index,1)}><ArrowDown size={15}/></button>
          <button type="button" className="icon-button" disabled={busy} aria-label={`Modifier ${item.label}`} onClick={()=>edit(item)}><Pencil size={15}/></button>
          <button type="button" className="icon-button" disabled={busy} aria-label={`Supprimer ${item.label}`} onClick={()=>setRemove(item.id)}><Trash2 size={15}/></button>
        </div>
      </div>)}
    </div>}
    {remove&&<div className="backup-confirm">
      <strong>Supprimer « {list.items.find(item=>item.id===remove)?.label} » ?</strong>
      <div className="maintenance-actions">
        <button type="button" className="small-button" onClick={()=>setRemove("")}>Annuler</button>
        <button type="button" className="small-button danger" disabled={busy}
          onClick={()=>void commit(list.items.filter(item=>item.id!==remove),"Raccourci supprimé.",()=>{setRemove("");if(draft?.id===remove)edit(null);})}>Supprimer le raccourci</button>
      </div>
    </div>}
    {draft&&<form className="quick-form" onSubmit={submit}>
      <div className="quick-form-heading"><Zap size={18}/><h3>{list.items.some(item=>item.id===draft.id)?"Modifier le raccourci":"Nouveau raccourci"}</h3></div>
      {loadError&&<p className="form-error" role="alert">{loadError}</p>}
      <div className="quick-form-grid">
        <label>Nom du raccourci<input ref={nameInput} required maxLength={60} value={draft.label} onChange={event=>change({label:event.target.value})} placeholder="Ex. Nouveau compte rendu"/></label>
        <label>Action<Select aria-label="Action" value={draft.kind} onChange={event=>{
          const kind=event.target.value as Kind;
          change({kind,icon:draft.icon===actions[draft.kind].icon?actions[kind].icon:draft.icon,target:"",space:"",template:"",open:"current"});
        }}>{Object.entries(actions).map(([id,action])=><option key={id} value={id}>{action.label}</option>)}</Select></label>
        {pageAction&&<label>{draft.kind==="openPage"?"Page à ouvrir":"Créer dans la page"}
          <Select aria-label="Page de destination" value={draft.target} required={draft.kind==="openPage"} onChange={event=>change({target:event.target.value})}>
            <option value="">{draft.kind==="openPage"?"Choisir une page":"À la racine d’un carnet"}</option>
            {options(pageChoices,draft.target)}
          </Select></label>}
        {draft.kind==="newPage"&&!draft.target&&<label>Carnet de destination<Select aria-label="Carnet de destination" value={draft.space} onChange={event=>change({space:event.target.value})}>
          <option value="">Carnet actif</option>{options(spaces,draft.space)}
        </Select></label>}
        {databaseAction&&<label>Base de données<Select aria-label="Base de données cible" required disabled={loading} value={draft.target} onChange={event=>change({target:event.target.value})}>
          <option value="">{loading?"Chargement…":"Choisir une base"}</option>{options(databases,draft.target)}
        </Select></label>}
        {draft.kind==="tool"&&<label>Outil<Select aria-label="Outil cible" required value={draft.target} onChange={event=>change({target:event.target.value})}>
          <option value="">Choisir un outil</option>{Object.entries(tools).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </Select></label>}
        {["newPage","newDatabase","newRecord","newForm"].includes(draft.kind)&&<label>Titre initial <span className="muted">(facultatif)</span>
          <input value={draft.title} maxLength={draft.kind==="newPage"?160:120} onChange={event=>change({title:event.target.value})}/></label>}
        {draft.kind==="newPage"&&<label>Modèle de page<Select aria-label="Modèle de page" disabled={loading} value={draft.template} onChange={event=>change({template:event.target.value})}>
          <option value="">Page vierge</option>{options(templates,draft.template)}
        </Select></label>}
        {pageAction&&<label>Ouvrir dans<Select aria-label="Ouvrir dans" value={draft.open} onChange={event=>change({open:event.target.value as SidebarShortcut["open"]})}>
          <option value="current">L’onglet actif</option><option value="tab">Un nouvel onglet de Feuillet</option><option value="side">Un panneau latéral</option>
        </Select></label>}
        <label>Visible dans<Select aria-label="Visible dans" value={draft.showIn} onChange={event=>change({showIn:event.target.value})}>
          <option value="">Tous les carnets</option>{options(spaces,draft.showIn)}
        </Select></label>
      </div>
      <div className="quick-form-actions">
        <button type="button" className="small-button" aria-expanded={picking} onClick={()=>setPicking(value=>!value)}>
          <FeuilletIcon icon={draft.icon} size={17}/> Changer l’icône
        </button>
        <span/>
        <button type="button" className="small-button" onClick={()=>{edit(null);addButton.current?.focus();}}>Annuler</button>
        <button type="submit" className="primary-button" disabled={busy||!draft.label.trim()}>{busy?"Enregistrement…":"Enregistrer le raccourci"}</button>
      </div>
      {picking&&<IconPicker defaultTab="web" value={{emoji:draft.icon.startsWith("lucide:")?"":draft.icon,webIcon:draft.icon.startsWith("lucide:")?draft.icon:null,iconId:null}}
        onEmoji={icon=>{change({icon});setPicking(false);}} onWebIcon={icon=>{change({icon});setPicking(false);}}/>}
    </form>}
  </div>;
}

export function ShortcutPagePanel({ page, onClose }: { page: Page; onClose: () => void }) {
  const dialog=useRef<HTMLDialogElement>(null);
  const frame=useRef<HTMLIFrameElement>(null);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const timer=useRef<number|undefined>(undefined);
  const onCloseRef=useRef(onClose);
  onCloseRef.current=onClose;
  useEffect(()=>{
    dialog.current?.showModal();
    function onMessage(event:MessageEvent){
      if(event.origin!==location.origin||event.source!==frame.current?.contentWindow)return;
      if(event.data?.type==="feuillet:embedded-ready"){setReady(true);return;}
      if(event.data?.type!=="feuillet:embedded-saved")return;
      window.clearTimeout(timer.current);
      setBusy(false);
      if(event.data.ok)onCloseRef.current();
      else setError(event.data.error);
    }
    window.addEventListener("message",onMessage);
    return ()=>{window.removeEventListener("message",onMessage);window.clearTimeout(timer.current);dialog.current?.close();};
  },[]);
  function close(){
    if(busy)return;
    if(!ready){onClose();return;}
    setBusy(true);setError("");
    frame.current?.contentWindow?.postMessage({type:"feuillet:embedded-save"},location.origin);
    timer.current=window.setTimeout(()=>{setBusy(false);setError("L’enregistrement prend du temps. Réessaie.");},12000);
  }
  return <dialog ref={dialog} className="shortcut-page-panel" aria-label="Édition latérale" onCancel={event=>{event.preventDefault();close();}}>
    <header><FeuilletIcon icon={page.icon} iconId={page.icon_id} size={19}/><strong>{page.title}</strong>
      <button className="small-button" type="button" onClick={close} disabled={busy}><X size={15}/>{busy?"Enregistrement…":"Fermer"}</button></header>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <iframe ref={frame} title="Éditeur latéral" src={`${pageUrl(page.id)}&edit=1&quick_edit=1`} />
  </dialog>;
}
