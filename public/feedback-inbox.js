(() => {
  const root = document.querySelector('[data-feedback-inbox]');
  if (!root) return;
  const form = root.querySelector('.feedback-filters');
  const list = root.querySelector('[data-tickets]');
  const totalLine = root.querySelector('[data-result]');
  const notice = root.querySelector('[data-notice]');
  const pagination = root.querySelector('.feedback-pagination');
  const options = root.querySelector('[data-bulk]');
  const copy = root.querySelector('[data-copy]');
  const clear = root.querySelector('[data-clear]');
  const select = root.querySelector('[data-select]');
  const dialog = root.querySelector('dialog');
  const prev = root.querySelector('[data-prev]');
  const next = root.querySelector('[data-next]');
  const selected = new Set();
  const states = Object.fromEntries([...options.options].filter((option) => option.value)
    .map((option) => [option.value,option.textContent]));
  const kinds = Object.fromEntries([...form.elements.kind.options].filter((option) => option.value)
    .map((option) => [option.value,option.textContent]));
  let filters = new URLSearchParams(), count = 0, page = 1, generation = 0, request;
  let busy = false;
  const copyForm = dialog.querySelector('form');
  const copyText = dialog.querySelector('[data-copy-text]');
  const copyStatus = dialog.querySelector('[data-copy-status]');
  const copyConfirm = dialog.querySelector('[data-copy-confirm]');
  let copyGeneration = 0;

  function element(tag,text,className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  async function api(action, query, data, signal) {
    const search = new URLSearchParams(query);
    search.set('action',action);
    const response = await fetch('feedback.php?'+search, {
      method:data ? 'POST' : 'GET', cache:'no-store', signal,
      headers:data ? {'Content-Type':'application/json','X-CSRF-Token':root.dataset.token} : undefined,
      body:data ? JSON.stringify(data) : undefined,
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || 'Les demandes sont indisponibles.');
    return result;
  }

  function updateSelection() {
    const total = count+' demande'+(count===1?'':'s');
    const chosen = selected.size ? ' · '+selected.size+' sélectionnée'+(selected.size===1?'':'s') : '';
    totalLine.textContent = total+chosen;
    select.disabled = busy || !count;
    copy.disabled = clear.disabled = options.disabled = busy || !selected.size;
    for (const box of list.querySelectorAll('input[data-number]')) box.checked = selected.has(Number(box.dataset.number));
  }

  function ticket(item) {
    const card = element('article', '', 'feedback-ticket');
    const check = element('input');
    check.type = 'checkbox';
    check.dataset.number = item.number;
    check.setAttribute('aria-label','Sélectionner la demande nº '+item.number);
    check.addEventListener('change', () => {
      if (check.checked) selected.add(item.number);
      else selected.delete(item.number);
      updateSelection();
    });
    const details = element('details');
    const summary = element('summary');
    const time = element('time');
    time.dateTime = item.received_at;
    time.textContent = new Intl.DateTimeFormat('fr-FR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(item.received_at));
    const meta = element('div','','feedback-ticket-meta');
    const kind = element('span',kinds[item.kind],'feedback-pill');
    kind.dataset.kind = item.kind;
    const state = element('span',states[item.state],'feedback-pill');
    state.dataset.state = item.state;
    meta.append(element('span','#'+item.number),kind,state,time);
    if (item.capture) meta.append(element('span','Avec capture'));
    summary.append(meta, element('strong',item.title));
    details.append(summary);
    const contents = element('section','','feedback-ticket-content');
    contents.append(element('h3','Demande'),element('p',item.message,'feedback-ticket-text'));
    if (item.expected) contents.append(element('h3','Résultat attendu'),element('p',item.expected,'feedback-ticket-text'));
    if (item.page_url) {
      let url;
      try { url = new URL(item.page_url); } catch { /* Invalid legacy value */ }
      if (url && ['http:','https:'].includes(url.protocol)) {
        const link = element('a',url.href);
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noreferrer';
        contents.append(element('h3','Page jointe'),link);
      }
    }
    const pairs = Object.entries(item.diagnostics);
    if (pairs.length) {
      const technical = element('details','','feedback-diagnostics');
      technical.append(element('summary','Informations techniques'));
      const dl = element('dl');
      for (const [label,value] of pairs) dl.append(element('dt',label),element('dd',value));
      technical.append(dl);
      contents.append(technical);
    }
    if (item.capture) {
      const imagePanel = element('details', '', 'feedback-inbox-capture');
      imagePanel.append(element('summary','Afficher la capture'));
      const href = 'feedback.php?action=capture&number='+item.number;
      let image;
      imagePanel.addEventListener('toggle', () => {
        if (!imagePanel.open || image) return;
        image = element('img');
        image.src = href;
        image.alt = 'Capture jointe à la demande nº '+item.number;
        imagePanel.append(image);
      });
      const download = element('a','Télécharger la capture','feedback-button');
      download.href = href+'&download=1';
      contents.append(imagePanel, download);
    }
    details.append(contents);
    card.append(check,details);
    return card;
  }

  async function load(destination = page) {
    request?.abort();
    request = new AbortController();
    const version = ++generation;
    list.setAttribute('aria-busy','true');
    const search = new URLSearchParams(filters);
    search.set('p',destination);
    try {
      const result = await api('list',search,null,request.signal);
      if (version !== generation) return;
      count = result.total;
      page = result.page;
      const pages = Math.ceil(count/40);
      pagination.hidden = pages <= 1;
      prev.disabled = page <= 1;
      next.disabled = page >= pages;
      root.querySelector('[data-page]').textContent = 'Page '+page+' sur '+pages;
      const tickets = result.tickets.map(ticket);
      if (tickets.length) list.replaceChildren(...tickets);
      else list.replaceChildren(element('p','Aucune demande ne correspond.','feedback-empty'));
      updateSelection();
    } catch (error) {
      if (version === generation) list.replaceChildren(element('p',error.message,'feedback-empty'));
    } finally {
      if (version === generation) list.setAttribute('aria-busy','false');
    }
  }

  async function perform(task) {
    if (busy) return;
    busy = true;
    notice.textContent = '';
    updateSelection();
    try { await task(); }
    catch (error) { notice.textContent = error.message; }
    finally { busy = false; updateSelection(); }
  }

  async function copyAll(ids, options) {
    const parts = [];
    let copied = 0;
    for (let index = 0; index < ids.length; index += 100) {
      const result = await api('copy',null,{numbers:ids.slice(index,index+100),options});
      if (result.count) parts.push(index ? result.text.replace(/^# Demandes Feuillet\n/,'') : result.text);
      copied += result.count;
    }
    if (!copied) throw Error('Aucune demande à copier.');
    return {text:parts.join('\n'),count:copied};
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    filters = new URLSearchParams(new FormData(form));
    notice.textContent = '';
    void load(1);
  });
  for (const name of ['kind','state']) form.elements[name].addEventListener('change', () => form.requestSubmit());
  prev.addEventListener('click', () => void load(page-1));
  next.addEventListener('click', () => void load(page+1));
  clear.addEventListener('click', () => { selected.clear(); updateSelection(); });
  select.addEventListener('click', () => void perform(async () => {
    const {numbers} = await api('matching',filters);
    if (new Set([...selected,...numbers]).size > 5000) throw Error('La sélection peut contenir jusqu’à 5 000 demandes.');
    numbers.forEach((number) => selected.add(number));
  }));
  options.addEventListener('change', () => {
    const state = options.value;
    options.value = '';
    if (!state) return;
    const numbers = [...selected];
    void perform(async () => {
      await api('state',null,{numbers,state});
      notice.textContent = 'État mis à jour pour '+numbers.length+' demande'+(numbers.length===1?'':'s')+'.';
      await load();
    });
  });
  async function loadCopy() {
    const generation = ++copyGeneration;
    const values = new FormData(copyForm);
    copyText.value = '';
    copyConfirm.disabled = true;
    copyStatus.textContent = 'Préparation du texte…';
    try {
      const result = await copyAll([...selected].sort((a,b) => b-a), {
        fields:values.getAll('fields'),bug:values.get('bug'),other:values.get('other'),
      });
      if (generation !== copyGeneration || !dialog.open) return;
      copyText.value = result.text;
      copyStatus.textContent = '';
      copyConfirm.disabled = false;
    } catch (error) {
      if (generation === copyGeneration) copyStatus.textContent = error.message;
    }
  }
  copy.addEventListener('click', () => {
    dialog.showModal();
    void loadCopy();
  });
  copyForm.addEventListener('change', () => void loadCopy());
  copyConfirm.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(copyText.value);
      copyStatus.textContent = 'Sélection copiée.';
    } catch {
      copyText.focus();
      copyText.select();
      copyStatus.textContent = 'Le texte est sélectionné. Copie-le avec ton raccourci clavier.';
    }
  });
  dialog.addEventListener('close', () => {
    copyGeneration++;
    copyText.value = '';
    copy.focus();
  });
  void load(1);
})();
