(() => {
  const script = document.currentScript;
  if (!script?.dataset.feedbackEndpoint || !window.HTMLDialogElement) return;
  const endpoint = new URL(script.dataset.feedbackEndpoint, location.href);
  const icon = (name) => '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="icons.svg#' + name + '"></use></svg>';
  const opener = document.createElement('button');
  opener.type = 'button';
  opener.className = 'feedback-fab';
  opener.setAttribute('aria-label', 'Donner un retour sur Feuillet');
  opener.title = 'Donner un retour';
  opener.innerHTML = icon('message-square');
  const dialog = document.createElement('dialog');
  dialog.className = 'feedback-dialog';
  dialog.setAttribute('aria-labelledby', 'feuillet-feedback-title');
  dialog.innerHTML = `
    <div class="feedback-dialog-panel">
      <header><h2 id="feuillet-feedback-title">Donner un retour</h2><button class="feedback-close" type="button" aria-label="Fermer">×</button></header>
      <form class="feedback-form">
        <fieldset class="feedback-types"><legend>Type de retour</legend>
          <label><input type="radio" name="kind" value="bug" checked><span>${icon('bug')} Bug</span></label>
          <label><input type="radio" name="kind" value="idea"><span>${icon('lightbulb')} Idée ou évolution</span></label>
          <label><input type="radio" name="kind" value="typo"><span>${icon('spell-check')} Orthographe</span></label>
        </fieldset>
        <label>Titre<input name="title" maxlength="160" required></label>
        <label><span data-message-label>Que s’est-il passé ?</span><textarea name="message" rows="4" maxlength="6000" required></textarea></label>
        <label data-expected>Quel résultat attendais-tu ? <small>Facultatif</small><textarea name="expected" rows="2" maxlength="3000"></textarea></label>
        <div class="feedback-honeypot" aria-hidden="true"><label>Site <input name="website" tabindex="-1" autocomplete="off"></label></div>
        <section class="feedback-capture" aria-label="Capture d’écran" data-capture>
          <strong>Capture d’écran <small>Facultative</small></strong>
          <p>Vérifie l’image avant de l’envoyer. Tu peux la retirer à tout moment.</p>
          <div class="feedback-actions">
            <button type="button" class="feedback-button" data-screen>${icon('camera')} Capturer un onglet</button>
            <label class="feedback-button feedback-pick">${icon('image')} Choisir une image<input type="file" accept="image/*"></label>
          </div>
          <div class="feedback-preview" hidden><img alt="Aperçu de la capture qui sera jointe"><button class="feedback-button" type="button" data-remove>Retirer la capture</button></div>
          <p class="feedback-notice" role="status" data-capture-status></p>
        </section>
        <label class="feedback-check"><input name="include_page" type="checkbox"> Joindre l’adresse de cette page</label>
        <div class="feedback-page-preview" data-page-preview hidden></div>
        <details class="feedback-diagnostics"><summary>Informations techniques jointes</summary><dl></dl></details>
        <p class="feedback-disclosure">Cette demande sera envoyée au mainteneur de Feuillet sur <strong data-destination></strong>.</p>
        <p class="feedback-notice" data-status role="status"></p>
        <footer><button type="button" class="feedback-button" data-cancel>Annuler</button><button type="submit" class="feedback-button feedback-primary">Envoyer</button></footer>
      </form>
      <section class="feedback-sent" hidden><span aria-hidden="true">✓</span><h3>Merci pour ton retour</h3><p role="status"></p><button class="feedback-button feedback-primary" type="button">Fermer</button></section>
    </div>`;
  document.body.append(opener, dialog);
  const form = dialog.querySelector('form');
  const sent = dialog.querySelector('.feedback-sent');
  const capture = dialog.querySelector('[data-capture]');
  const captureStatus = dialog.querySelector('[data-capture-status]');
  const preview = dialog.querySelector('.feedback-preview');
  const captureButton = dialog.querySelector('[data-screen]');
  const fileInput = dialog.querySelector('input[type=file]');
  const status = dialog.querySelector('[data-status]');
  const submit = form.querySelector('button[type=submit]');
  const diagnosis = form.querySelector('dl');
  const pagePreview = form.querySelector('[data-page-preview]');
  const getKind = () => form.elements.kind.value;
  let attachment = null, previewURL = '', busy = false, capturing = false, captureSerial = 0;
  let visit = null, diagnostics = {}, requestId = '';
  let captureStream = null;
  captureButton.hidden = !navigator.mediaDevices?.getDisplayMedia;
  dialog.querySelector('[data-destination]').textContent = endpoint.hostname;

  const bool = (value) => value ? 'Oui' : 'Non';

  function technicalInfo() {
    const ua = navigator.userAgent || '';
    const browser = /(?:Edg(?:A|iOS)?|OPR|Firefox|FxiOS|CriOS|Chrome|Version)\/([\d.]+)/.exec(ua);
    const family = browser?.[0].split('/')[0];
    const brands = { Edg:'Edge', EdgA:'Edge', EdgiOS:'Edge', OPR:'Opera', Firefox:'Firefox', FxiOS:'Firefox', CriOS:'Chrome', Chrome:'Chrome', Version:'Safari' };
    const priority = /(?:Edg(?:A|iOS)?|OPR|Firefox|FxiOS|CriOS)\/([\d.]+)/.exec(ua);
    const brand = priority?.[0].split('/')[0] ?? family;
    const time = new Date();
    const offset = -time.getTimezoneOffset();
    const magnitude = Math.abs(offset);
    const pad = (value) => String(value).padStart(2,'0');
    const scheme = document.documentElement.dataset.theme || document.body.dataset.theme ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    return {
      version:script.dataset.feedbackVersion, browser:brand ? brands[brand]+' '+(priority?.[1] ?? browser[1]) : 'Inconnu',
      agent:ua.slice(0,300), os:navigator.userAgentData?.platform || navigator.platform || '',
      time:time.toISOString(), zone:Intl.DateTimeFormat().resolvedOptions().timeZone || '',
      offset:(offset < 0 ? '-' : '+')+pad(Math.floor(magnitude/60))+':'+pad(magnitude%60),
      language:navigator.language || '', viewport:innerWidth+' × '+innerHeight, screen:screen.width+' × '+screen.height,
      density:String(devicePixelRatio), theme:{dark:'Sombre',oled:'OLED',light:'Clair'}[scheme] || '',
      mode:script.dataset.feedbackMode, pwa:bool(matchMedia('(display-mode: standalone)').matches || navigator.standalone),
      online:bool(navigator.onLine), motion:bool(matchMedia('(prefers-reduced-motion: reduce)').matches),
    };
  }

  function displayDiagnostics() {
    const labels = {
      version:'Version de Feuillet',browser:'Navigateur',agent:'Agent utilisateur',os:'Système',time:'Date et heure UTC',
      zone:'Fuseau horaire',offset:'Décalage UTC',language:'Langue',viewport:'Fenêtre',screen:'Écran',density:'Densité de pixels',
      theme:'Thème',mode:'Vue',pwa:'Mode application',online:'Connexion',motion:'Animations réduites',
    };
    diagnosis.replaceChildren();
    for (const [key,label] of Object.entries(labels)) {
      if (!diagnostics[key]) continue;
      const name = document.createElement('dt'), value = document.createElement('dd');
      name.textContent = label;
      value.textContent = diagnostics[key];
      diagnosis.append(name,value);
    }
  }

  function currentAddress() {
    const url = new URL(location.origin);
    url.pathname = location.pathname;
    const page = new URLSearchParams(location.search).get('page') ?? '';
    if (/^[a-z0-9][a-z0-9-]{0,189}$/i.test(page)) {
      url.searchParams.set('page',page);
      if (new URLSearchParams(location.search).get('read') === '1') url.searchParams.set('read','1');
    }
    return url.href;
  }

  function clearCapture() {
    captureSerial++;
    captureStream?.getTracks().forEach((track) => track.stop());
    attachment = null;
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = '';
    preview.querySelector('img').removeAttribute('src');
    preview.hidden = true;
    captureStatus.textContent = '';
    fileInput.value = '';
  }

  function setCapture(blob, generation) {
    if (!dialog.open || getKind() !== 'bug' || captureSerial !== generation) return;
    if (previewURL) URL.revokeObjectURL(previewURL);
    attachment = blob;
    previewURL = URL.createObjectURL(blob);
    preview.querySelector('img').src = previewURL;
    preview.hidden = false;
    captureStatus.textContent = 'Capture jointe. Vérifie l’aperçu.';
  }

  function syncType() {
    const kind = getKind();
    form.querySelector('[data-message-label]').textContent = {
      bug:'Que s’est-il passé et comment reproduire le problème ?', idea:'Quelle amélioration souhaites-tu ?', typo:'Quel passage faut-il corriger ?'
    }[kind];
    submit.disabled = busy || (capturing && kind === 'bug');
    form.elements.message.placeholder = {
      bug:'Décris ce que tu faisais juste avant le problème.', idea:'Explique le besoin et, si tu veux, donne un exemple.', typo:'Indique le texte actuel et la correction proposée.'
    }[kind];
    form.querySelector('[data-expected]').hidden = kind !== 'bug';
    capture.hidden = kind !== 'bug';
    form.querySelector('.feedback-diagnostics').hidden = kind === 'typo';
    if (kind !== 'bug') clearCapture();
  }

  async function jpeg(source, width, height) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d',{alpha:false});
    if (!context || !width || !height) throw Error('Image illisible');
    let factor = Math.min(1,1600/Math.max(width,height));
    for (const [scale,quality] of [[1,.84],[1,.65],[.72,.72],[.48,.65]]) {
      canvas.width = Math.max(1,Math.round(width*factor*scale));
      canvas.height = Math.max(1,Math.round(height*factor*scale));
      context.fillStyle = '#fff';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(source,0,0,canvas.width,canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve,'image/jpeg',quality));
      if (blob?.type === 'image/jpeg' && blob.size <= 750000) return blob;
    }
    throw Error('Capture trop volumineuse');
  }

  function waitForFrame(video) {
    let timer;
    const ready = video.readyState >= 2 ? Promise.resolve() :
      new Promise((resolve) => video.addEventListener('loadeddata',resolve,{once:true}));
    return Promise.race([
      Promise.all([video.play(),ready]),
      new Promise((_,reject) => {timer = setTimeout(() => reject(Error('Délai de capture dépassé')),3500);})
    ]).finally(() => clearTimeout(timer));
  }

  captureButton.addEventListener('click', async () => {
    if (capturing || busy) return;
    const generation = ++captureSerial;
    capturing = true;
    captureButton.disabled = true;
    submit.disabled = true;
    captureStatus.textContent = 'Choisis l’onglet à capturer dans la fenêtre du navigateur.';
    let stream;
    const video = document.createElement('video');
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:{ideal:2}},audio:false});
      if (captureSerial !== generation) return;
      captureStream = stream;
      dialog.dataset.capturing = 'true';
      // Leave the form out of the selected tab’s capture.
      await new Promise((resolve) => setTimeout(resolve,130));
      if (captureSerial !== generation) return;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await waitForFrame(video);
      setCapture(await jpeg(video,video.videoWidth,video.videoHeight),generation);
    } catch (error) {
      if (captureSerial === generation) captureStatus.textContent = error.name === 'NotAllowedError'
        ? 'Capture annulée. Tu peux choisir un fichier ou envoyer le rapport sans image.'
        : 'Capture indisponible. Tu peux choisir un fichier image.';
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      captureStream = null;
      video.srcObject = null;
      delete dialog.dataset.capturing;
      capturing = false;
      captureButton.disabled = false;
      submit.disabled = busy;
    }
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file || capturing || busy) return;
    const generation = ++captureSerial;
    if (file.size > 20000000) { captureStatus.textContent = 'Choisis une image de moins de 20 Mo.'; return; }
    capturing = true;
    captureButton.disabled = true;
    submit.disabled = true;
    captureStatus.textContent = 'Préparation de l’aperçu…';
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      setCapture(await jpeg(image,image.naturalWidth,image.naturalHeight),generation);
    } catch {
      if (captureSerial === generation) captureStatus.textContent = 'Image illisible. Essaie une capture au format PNG ou JPEG.';
    } finally {
      URL.revokeObjectURL(url);
      capturing = false;
      captureButton.disabled = false;
      submit.disabled = busy;
    }
  });
  form.querySelector('[data-remove]').addEventListener('click', clearCapture);
  form.elements.include_page.addEventListener('change', () => { pagePreview.hidden = !form.elements.include_page.checked; });
  form.addEventListener('change', (event) => { if (event.target.name === 'kind') syncType(); });
  dialog.addEventListener('cancel', (event) => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => { clearCapture(); opener.focus({preventScroll:true}); });
  for (const closer of dialog.querySelectorAll('.feedback-close,[data-cancel],.feedback-sent button')) {
    closer.addEventListener('click', () => { if (!busy) dialog.close(); });
  }
  opener.addEventListener('click', () => {
    if (dialog.open) return;
    form.reset();
    sent.hidden = true;
    form.hidden = false;
    status.textContent = '';
    visit = currentAddress();
    pagePreview.textContent = visit;
    pagePreview.hidden = true;
    diagnostics = technicalInfo();
    displayDiagnostics();
    requestId = '';
    syncType();
    dialog.showModal();
    form.elements.title.focus({preventScroll:true});
  });
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, (n) => n.toString(16).padStart(2,'0')).join('');
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || (capturing && getKind() === 'bug')) return;
    busy = submit.disabled = true;
    dialog.querySelector('.feedback-close').disabled = form.querySelector('[data-cancel]').disabled = true;
    const backend = endpoint.href;
    const payload = new FormData(form);
    payload.delete('include_page');
    if (form.elements.include_page.checked) payload.set('page_url',visit);
    if (getKind() === 'bug' && attachment) payload.set('screenshot',attachment,'capture.jpg');
    if (getKind() !== 'typo') payload.set('diagnostics',JSON.stringify(diagnostics));
    payload.set('request_id',requestId ||= uuid());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),15000);
    status.textContent = 'Envoi en cours…';
    try {
      const response = await fetch(backend,{method:'POST',body:payload,credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
      const result = await response.json();
      if (!response.ok || !Number.isSafeInteger(result.number)) throw Error(result.error || 'Envoi impossible. Réessaie dans un instant.');
      clearCapture();
      form.hidden = true;
      sent.hidden = false;
      sent.querySelector('p').textContent = 'Demande nº '+result.number+' reçue.';
      sent.querySelector('button').focus();
    } catch (error) {
      status.textContent = error instanceof TypeError || error.name === 'AbortError' || error.name === 'SyntaxError'
        ? 'La boîte de réception ne répond pas. Ton texte est toujours là, tu peux réessayer.'
        : error.message;
    } finally {
      clearTimeout(timer);
      busy = submit.disabled = false;
      dialog.querySelector('.feedback-close').disabled = form.querySelector('[data-cancel]').disabled = false;
    }
  });
})();
