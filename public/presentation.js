(() => {
  const stage = document.querySelector(".presentation-stage");
  let slides = [...stage.querySelectorAll("[data-slide]")];
  const counter = document.querySelector("[data-slide-count]");
  const previous = document.querySelector('[data-step="-1"]');
  const next = document.querySelector('[data-step="1"]');
  const fullscreen = document.querySelector("[data-fullscreen]");
  const quit = document.querySelector("[data-quit]");
  const edit = document.querySelector("[data-edit-url]");
  const editorPane = document.querySelector("[data-edit-frame]");
  const editorFrame = editorPane?.querySelector("iframe");
  const message = editorPane?.querySelector("[data-edit-message]");
  const controls = document.querySelector(".presentation-controls");
  let index = 0;
  let editing = false;
  let saveTimeout;

  function stopMedia(slide) {
    slide.querySelectorAll("video,audio").forEach(media => media.pause());
    for (const frame of slide.querySelectorAll("iframe[src]")) {
      frame.dataset.presentationSource = frame.getAttribute("src");
      frame.removeAttribute("src");
    }
  }

  function select(target, focus = true) {
    const nextIndex = Math.max(0, Math.min(slides.length - 1, target));
    if (nextIndex !== index) {
      stopMedia(slides[index]);
      slides[index].hidden = true;
      index = nextIndex;
    }
    const slide = slides[index];
    slide.hidden = false;
    slide.scrollTop = 0;
    for (const frame of slide.querySelectorAll("iframe[data-presentation-source]")) {
      frame.src = frame.dataset.presentationSource;
      delete frame.dataset.presentationSource;
    }
    counter.textContent = `${index + 1} / ${slides.length}`;
    previous.disabled = !index;
    next.disabled = index === slides.length - 1;
    if (focus) slide.querySelector(".reader-page").focus({ preventScroll: true });
  }
  previous.onclick = () => select(index - 1);
  next.onclick = () => select(index + 1);
  if (!document.fullscreenEnabled) fullscreen.hidden = true;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { fullscreen.textContent = "Plein écran indisponible"; }
  };
  document.addEventListener("fullscreenchange", () => {
    fullscreen.textContent = document.fullscreenElement ? "Réduire" : "Plein écran";
  });
  document.addEventListener("keydown", event => {
    if (editing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest("a,button,input,textarea,select,summary,[contenteditable],video,audio,dialog,[role=dialog]")) return;
    const target = { ArrowRight: index + 1, PageDown: index + 1, ArrowLeft: index - 1,
      PageUp: index - 1, Home: 0, End: slides.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(target);
  });
  function status(text = "") {
    message.textContent = text;
    message.hidden = !text;
  }
  function toggleEditor(visible) {
    editing = visible;
    stage.hidden = controls.hidden = visible;
    editorPane.hidden = !visible;
    quit.hidden = visible;
    if (!visible) editorFrame.removeAttribute("src");
    edit.textContent = visible ? "Reprendre la présentation" : "Modifier";
    edit.setAttribute("aria-expanded", String(visible));
  }
  async function refreshSlides() {
    const response = await fetch(location.href, { cache: "no-store", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error();
    const view = new DOMParser().parseFromString(await response.text(), "text/html");
    const fresh = [...view.querySelectorAll(".presentation-stage > [data-slide]")];
    if (!fresh.length) throw new Error();
    const active = Math.min(index, fresh.length - 1);
    fresh.forEach((slide, i) => { slide.hidden = i !== active; });
    stage.replaceChildren(...fresh);
    slides = [...stage.querySelectorAll("[data-slide]")];
    index = active;
    document.title = view.title;
    document.querySelector("link[data-feuillet-favicon]").href = view.querySelector("link[data-feuillet-favicon]").getAttribute("href");
    document.querySelector("[data-presentation-title]").textContent = view.querySelector("[data-presentation-title]").textContent;
    window.FeuilletReaderTheme?.setBase(view.body.getAttribute("style"), view.body.dataset.baseMode);
    toggleEditor(false);
    select(index);
  }
  if (edit) {
    edit.onclick = () => {
      if (!editing) {
        stopMedia(slides[index]);
        toggleEditor(true);
        editorFrame.hidden = false;
        status("Ouverture de l’éditeur…");
        edit.disabled = true;
        const url = new URL(edit.dataset.editUrl, location.href);
        url.searchParams.set("present_edit", index);
        editorFrame.src = url.href;
        saveTimeout = setTimeout(() => {
          edit.disabled = false;
          status("L’éditeur met du temps à s’ouvrir.");
        }, 12000);
      } else {
        edit.disabled = true;
        status("Enregistrement…");
        editorFrame.contentWindow.postMessage({ type: "feuillet:embedded-save" }, location.origin);
        saveTimeout = setTimeout(() => {
          edit.disabled = false;
          status("L’enregistrement prend du temps. Réessaie.");
        }, 12000);
      }
    };
    window.addEventListener("message", async event => {
      if (!editing || event.origin !== location.origin || event.source !== editorFrame.contentWindow) return;
      if (event.data?.type === "feuillet:embedded-ready") {
        clearTimeout(saveTimeout);
        edit.disabled = false;
        status();
      } else if (event.data?.type === "feuillet:embedded-saved") {
        clearTimeout(saveTimeout);
        if (!event.data.ok) {
          status(event.data.error);
          edit.disabled = false;
          return;
        }
        try {
          await refreshSlides();
        } catch { status("Les modifications sont enregistrées. Réessaie d’afficher la présentation."); }
        finally { edit.disabled = false; }
      }
    });
  }
  select(0, false);
})();
