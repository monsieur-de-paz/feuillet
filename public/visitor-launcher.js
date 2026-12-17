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

  function hideActions(trigger) {
    const mobile = trigger?.closest("[data-reader-command-bar]")?.querySelector("[data-reader-mobile]");
    if (mobile?.getAttribute("aria-expanded") !== "true") return null;
    mobile.setAttribute("aria-expanded", "false");
    return mobile;
  }

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !document.querySelector("dialog[open]")) {
      const theme = document.querySelector("[data-reader-theme][open]");
      const mobile = document.querySelector('[data-reader-mobile][aria-expanded="true"]');
      if (theme || mobile) {
        event.preventDefault();
        if (theme) {
          theme.open = false;
          theme.querySelector("summary")?.focus({ preventScroll: true });
        } else {
          mobile.setAttribute("aria-expanded", "false");
          mobile.focus({ preventScroll: true });
        }
        return;
      }
    }
    if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey ||
        document.querySelector("dialog[open]")) return;
    const trigger = document.querySelector("[data-reader-search]");
    if (trigger) {
      event.preventDefault();
      hideActions(trigger);
      trigger.focus({ preventScroll: true });
      void search(trigger);
    }
  });

  document.addEventListener("click", event => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    const theme = document.querySelector("[data-reader-theme][open]");
    if (theme && !theme.contains(target)) theme.open = false;
    const expanded = document.querySelector('[data-reader-mobile][aria-expanded="true"]');
    if (expanded && !expanded.parentElement.contains(target)) hideActions(expanded);
    const trigger = target.closest?.("[data-reader-mobile],[data-reader-search],[data-visitor-launcher]");
    if (!trigger) return;

    if (trigger.hasAttribute("data-reader-mobile")) {
      trigger.setAttribute("aria-expanded", String(trigger.getAttribute("aria-expanded") !== "true"));
      return;
    }
    if (trigger.hasAttribute("data-reader-search")) {
      hideActions(trigger);
      void search(trigger);
      return;
    }
    const template = document.querySelector("template[data-visitor-launcher-template]");
    const dialog = template?.content.querySelector("dialog")?.cloneNode(true);
    if (!dialog || document.querySelector(".visitor-tools-dialog[open]")) return;
    const focus = hideActions(trigger) || trigger;
    document.body.append(dialog);
    if (show(dialog, trigger, true, focus)) event.preventDefault();
  });
})();
