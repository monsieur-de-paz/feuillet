(() => {
  document.addEventListener("click", event => {
    const trigger = event.target.closest?.("[data-visitor-launcher]");
    if (!trigger || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const template = trigger.nextElementSibling?.matches("template[data-visitor-launcher-template]")
      ? trigger.nextElementSibling
      : document.querySelector("template[data-visitor-launcher-template]");
    const dialog = template?.content.querySelector("dialog")?.cloneNode(true);
    if (!dialog?.showModal || document.querySelector(".tool-launcher-dialog[open]")) return;

    document.body.append(dialog);
    dialog.addEventListener("close", () => {
      dialog.remove();
      trigger.setAttribute("aria-expanded", "false");
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    }, { once: true });
    dialog.addEventListener("click", click => {
      if (click.target === dialog) dialog.close();
    });
    try {
      dialog.showModal();
      event.preventDefault();
      trigger.setAttribute("aria-expanded", "true");
    } catch {
      dialog.remove();
    }
  });
})();
