(() => {
  const root = document.querySelector('.pdf-sources[data-csrf]');
  if (!root || !root.dataset.csrf) return;
  const list = root.querySelector('#source-list');
  const status = root.querySelector('#source-status');
  const pdf = root.dataset.pdf;
  let files = null, linked = new Set([...list.querySelectorAll('[data-source]')].map(row => row.dataset.source));
  let busy = false;

  async function api(action, body) {
    const headers = body === undefined ? {} : { 'X-CSRF-Token': root.dataset.csrf };
    if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch('api.php?action=' + encodeURIComponent(action), {
      method: body === undefined ? 'GET' : 'POST',
      headers, credentials: 'same-origin',
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || data.error || 'Impossible de modifier les sources.');
    return data;
  }
  function el(tag, cls, content) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (content !== undefined) node.textContent = content;
    return node;
  }
  function sourceHref(id, preview) {
    const query = new URLSearchParams({ id, pdf_source: pdf });
    if (preview) query.set('theme',root.dataset.theme);
    else query.set('download','1');
    return (preview ? 'file-preview.php?' : 'media.php?') + query;
  }
  function link(label, href) {
    const node = el('a','',label);
    node.href = href;
    return node;
  }
  function render(sources) {
    linked = new Set(sources.map(source => source.id));
    list.replaceChildren();
    sources.forEach(source => {
      const row = el('article','source-row');
      row.dataset.source = source.id;
      const info = el('div','source-row-info');
      const ext = source.name.split('.').at(-1).toLowerCase();
      info.append(el('span','source-extension',ext.toUpperCase()),el('strong','',source.name),el('small','',source.size<1024?source.size+' o':source.size<1048576?Math.round(source.size/102.4)/10+' Ko':Math.round(source.size/104857.6)/10+' Mo'));
      const actions = el('div','source-row-actions');
      const label = el('label','source-visibility');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox'; checkbox.checked = source.public; checkbox.dataset.sourceVisibility = '';
      label.append(checkbox,el('span','',source.public?'Visible si PDF publié':'Privé'));
      actions.append(label);
      if (['tex','latex','ltx','md','markdown','mdown','mkd'].includes(ext)) actions.append(link('Lire le code',sourceHref(source.id,true)));
      actions.append(link('Télécharger',sourceHref(source.id,false)));
      const remove = el('button','','Dissocier');
      remove.type='button';remove.dataset.sourceRemove='';remove.setAttribute('aria-label','Dissocier '+source.name);
      actions.append(remove);row.append(info,actions);list.append(row);
    });
    if (!sources.length) list.append(el('p','source-empty','Aucune source disponible.'));
    if (files) renderLibrary();
  }
  function renderLibrary() {
    const results=root.querySelector('#source-results');
    const q=root.querySelector('#source-search').value.toLocaleLowerCase().trim();
    results.replaceChildren();
    const matches=files.filter(file=>file.id!==pdf&&!linked.has(file.id)&&file.name.toLocaleLowerCase().includes(q));
    for (const file of matches.slice(0,100)) {
      const button=el('button','source-library-item',file.name);
      button.type='button';button.dataset.sourcePick=file.id;button.disabled=busy;
      results.append(button);
    }
    if (!matches.length) results.append(el('p','source-empty','Aucun fichier à associer.'));
    if (matches.length>100) results.append(el('p','source-empty','Affine la recherche pour voir d’autres fichiers.'));
  }
  function report(message,error=false) {
    status.textContent=message;
    status.dataset.error=String(error);
  }
  function setBusy(value) {
    busy=value;
    root.setAttribute('aria-busy',String(value));
    root.querySelectorAll('button,input,textarea,select').forEach(control=>control.disabled=value);
  }
  async function perform(operation) {
    if (busy) return;
    setBusy(true);report('Enregistrement…');
    try { await operation();report('Sources enregistrées.'); }
    catch (error) {report(error.message,true);}
    finally {setBusy(false);}
  }
  async function add(id) {
    const response=await api('pdf_sources_add',{pdf,source:id});
    render(response.sources);
  }
  async function upload(file) {
    const data=new FormData();data.append('file',file);
    const response=await api('upload',data);
    if (files) files.unshift(response.file);
    try {await add(response.file.id);}
    catch (error) {throw new Error('Fichier envoyé dans la bibliothèque. Association à réessayer : '+error.message);}
  }
  root.querySelectorAll('details').forEach(details=>details.addEventListener('toggle',async()=>{
    if (!details.open || !details.querySelector('#source-results') || files) return;
    const results=root.querySelector('#source-results');
    results.textContent='Chargement…';
    try {files=(await api('files')).files;renderLibrary();}
    catch(error){results.textContent=error.message;}
  }));
  root.querySelector('#source-search').addEventListener('input',()=>{if(files)renderLibrary();});
  const input=root.querySelector('#source-files');
  const uploadZone=root.querySelector('.source-upload-zone');
  document.addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files'))event.preventDefault();});
  document.addEventListener('drop',event=>{if(event.dataTransfer?.types.includes('Files')&&!event.target.closest('.source-upload-zone'))event.preventDefault();});
  uploadZone.addEventListener('dragover',event=>{event.preventDefault();uploadZone.dataset.drag='true';});
  uploadZone.addEventListener('dragleave',()=>delete uploadZone.dataset.drag);
  uploadZone.addEventListener('drop',event=>{
    event.preventDefault();delete uploadZone.dataset.drag;
    const dropped=[...event.dataTransfer.files];
    if(dropped.length)void perform(async()=>{for(const file of dropped)await upload(file);});
  });
  root.querySelector('#source-upload').addEventListener('submit',event=>{
    event.preventDefault();const selected=[...input.files];
    void perform(async()=>{for(const file of selected)await upload(file);input.value='';input.closest('details').open=false;});
  });
  root.querySelector('#source-paste').addEventListener('submit',event=>{
    event.preventDefault();
    const name=root.querySelector('#source-filename').value.trim(), ext=root.querySelector('#source-format').value;
    const text=root.querySelector('#source-text');
    if(!name||!text.value)return;
    const filename=name.toLowerCase().endsWith('.'+ext)?name:name+'.'+ext;
    void perform(async()=>{await upload(new File([text.value],filename,{type:'text/plain;charset=utf-8'}));text.value='';text.closest('details').open=false;});
  });
  list.addEventListener('change',event=>{
    const input=event.target;
    if(!input.matches('[data-source-visibility]')||busy)return;
    const visible=input.checked,id=input.closest('[data-source]').dataset.source;
    void perform(async()=>{
      try {render((await api('pdf_sources_visibility',{pdf,source:id,public:visible})).sources);}
      catch(error){input.checked=!visible;throw error;}
    });
  });
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||busy)return;
    if(button.dataset.sourcePick)void perform(()=>add(button.dataset.sourcePick));
    if(button.hasAttribute('data-source-remove')){
      const id=button.closest('[data-source]').dataset.source;
      void perform(async()=>render((await api('pdf_sources_remove',{pdf,source:id})).sources));
    }
  });
})();
