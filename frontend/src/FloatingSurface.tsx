import {
  useLayoutEffect,
  useRef,
  type ReactNode,
  type CSSProperties,
} from "react";
import { fitPopover } from "./interface-geometry";

/** A top-layer surface stays inside its theme and dialog in the DOM. */
export function FloatingSurface({
  children,
  anchor,
  point,
  onClose,
  className = "",
  label,
  role = "menu",
  matchAnchorWidth = true,
  stayBesideAnchor = false,
}: {
  children: ReactNode;
  anchor?: HTMLElement | null;
  point?: { x: number; y: number };
  onClose: () => void;
  className?: string;
  label: string;
  role?: string;
  matchAnchorWidth?: boolean;
  stayBesideAnchor?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const placeRef = useRef<(() => void) | null>(null);
  close.current = onClose;
  useLayoutEffect(() => {
    const node = ref.current!;
    // Manual popovers allow nested menus inside a modal without closing its parent.
    if (node.showPopover) node.showPopover();
    else node.style.display = "block";
    const place = () => {
      const rect = anchor?.getBoundingClientRect();
      const vp = window.visualViewport;
      const width = vp?.width || innerWidth,
        height = vp?.height || innerHeight;
      const offsetX = vp?.offsetLeft || 0,
        offsetY = vp?.offsetTop || 0;
      node.style.maxWidth = `${Math.max(40, width - 16)}px`;
      // Measure layout dimensions, not the scale currently used by the opening
      // animation, or positioning can jump while the surface is appearing.
      const size = {
        width: node.offsetWidth,
        height: stayBesideAnchor ? node.scrollHeight + node.offsetHeight - node.clientHeight : node.offsetHeight,
      };
      const fit = fitPopover({
        x: (point?.x ?? rect?.left ?? 8) - offsetX,
        y: (point?.y ?? rect?.bottom ?? 8) - offsetY,
        width: size.width,
        height: size.height,
        viewportWidth: width,
        viewportHeight: height,
        anchorTop: rect ? rect.top - offsetY : undefined,
        stayBesideAnchor,
      });
      node.style.left = `${fit.left + offsetX}px`;
      node.style.top = `${fit.top + offsetY}px`;
      node.style.maxHeight = `${fit.maxHeight}px`;
      node.style.transformOrigin = rect
        ? `${Math.max(12, Math.min(size.width - 12, rect.left + rect.width / 2 - fit.left - offsetX))}px ${fit.top + offsetY < rect.top ? "100%" : "0%"}`
        : "top left";
      if (rect && matchAnchorWidth) node.style.minWidth = `${Math.min(rect.width, width - 16)}px`;
    };
    placeRef.current = place;
    place();
    if (stayBesideAnchor) node.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (
        !node.contains(e.target as Node) &&
        !anchor?.contains(e.target as Node)
      )
        close.current();
    };
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Only the innermost open surface owns Escape (e.g. a select in a filter).
        const surfaces = [
          ...document.querySelectorAll<HTMLElement>(".feuillet-floating"),
        ].filter((surface) => surface.getClientRects().length);
        if (surfaces.at(-1) !== node) return;
        e.preventDefault();
        e.stopPropagation();
        close.current();
      }
    };
    const scroll = (e: Event) => {
      if (node.contains(e.target as Node)) return;
      const rect = anchor?.getBoundingClientRect();
      if (stayBesideAnchor && rect && rect.bottom > 0 && rect.top < (visualViewport?.height || innerHeight)) place();
      else close.current();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", dismiss, true);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    const observer = new ResizeObserver(place);
    observer.observe(node);
    if (stayBesideAnchor && anchor) observer.observe(anchor);
    return () => {
      placeRef.current = null;
      observer.disconnect();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", dismiss, true);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      if (node.matches(":popover-open")) node.hidePopover();
    };
  }, [anchor, point?.x, point?.y, matchAnchorWidth, stayBesideAnchor]);
  useLayoutEffect(() => {
    if (stayBesideAnchor) placeRef.current?.();
  });
  return (
    <div
      ref={ref}
      popover="manual"
      role={role}
      aria-label={label}
      className={`feuillet-floating ${className}`}
      style={{ margin: 0 } as CSSProperties}
    >
      {children}
    </div>
  );
}
