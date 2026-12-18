import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function CalendarDialog({
  title,
  children,
  onClose,
  search = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  search?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement;
    dialog.showModal();
    if (matchMedia("(pointer:fine)").matches)
      dialog
        .querySelector<HTMLElement>("[data-calendar-autofocus]")
        ?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className={`calendar-dialog${search ? " calendar-search-dialog" : ""}`}
      ref={ref}
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key === "Escape" || event.key === "Tab")
          event.stopPropagation();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close.current();
      }}
    >
      <div className="calendar-dialog-content">
        <header>
          <h2>{title}</h2>
          <button
            type="button"
            className="cal-icon"
            aria-label="Fermer"
            onClick={() => close.current()}
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
