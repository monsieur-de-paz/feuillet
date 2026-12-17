(() => {
  const script = document.currentScript;
  const searchScript = new URL("assets/reader-search.js", script.src);
  searchScript.search = new URL(script.src).search;
  let loadingSearch = false;

  function show(dialog, trigger, remove = false, focus = trigger) {
    if (!dialog?.showModal || dialog.open) return false;
    const close = () => {
      if (remove) dialog.remove();
      trigger.setAttribute("aria-expanded", "false");
      if (focus?.isConnected && !document.querySelector("dialog[open]")) focus.focus({ preventScroll: true });
    };
    dialog.addEventListener("close", close, { once: true });
    dialog.onclick = event => {
      if (event.target === dialog) {
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
          dialog.close();
      }
    };
    try {
      dialog.showModal();
      trigger.setAttribute("aria-expanded", "true");
      return true;
    } catch {
      dialog.removeEventListener("close", close);
      if (remove) dialog.remove();
      return false;
    }
  }

  async function search(trigger) {
    if (loadingSearch || document.querySelector(".page-search-dialog[open]")) return;
    loadingSearch = true;
    trigger.setAttribute("aria-busy", "true");
    try {
      const module = await import(searchScript.href);
      if (!trigger.isConnected) trigger = document.querySelector("[data-reader-search]");
      if (trigger && !document.querySelector("dialog[open]")) module.openReaderSearch(trigger);
    } catch {
      const status = document.createElement("p");
      status.className = "reader-network-status";
      status.setAttribute("role", "status");
      status.textContent = "La recherche est momentanément indisponible.";
      document.body.append(status);
      setTimeout(() => status.remove(), 3500);
    } finally {
      trigger?.removeAttribute("aria-busy");
      loadingSearch = false;
    }
  }

  document.addEventListener("keydown", event => {
    if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey ||
        document.querySelector("dialog[open]")) return;
    const trigger = document.querySelector("[data-reader-search]");
    if (trigger) {
      event.preventDefault();
      trigger.focus({ preventScroll: true });
      void search(trigger);
    }
  });

  document.addEventListener("click", event => {
    const trigger = event.target.closest?.("[data-reader-options],[data-reader-search],[data-visitor-launcher]");
    if (!trigger || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    if (trigger.hasAttribute("data-reader-search")) {
      void search(trigger);
      return;
    }
    if (trigger.hasAttribute("data-reader-options")) {
      show(trigger.parentElement.querySelector(".reader-command-dialog"), trigger);
      window.FeuilletReaderTheme?.refresh();
      return;
    }
    const template = document.querySelector("template[data-visitor-launcher-template]");
    const dialog = template?.content.querySelector("dialog")?.cloneNode(true);
    if (!dialog || document.querySelector(".visitor-tools-dialog[open]")) return;
    const options = trigger.closest(".reader-command-dialog");
    options?.close();
    document.body.append(dialog);
    if (show(dialog, trigger, true, options ? document.querySelector("[data-reader-options]") : trigger)) event.preventDefault();
  });
})();
