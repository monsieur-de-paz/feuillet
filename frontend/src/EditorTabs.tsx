import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PanelLeftOpen, Plus, X } from "lucide-react";
import { FeuilletIcon } from "./IconPicker";
import { visitEditorTab, nextEditorTab, readEditorTabs } from "./editor-tabs";
import { TabPicker } from "./TabPicker";
import type { Page, Space } from "./types";
export function EditorTabs({
  pages,
  spaces,
  current,
  navigation,
  onOpen,
  onClose,
  onNew,
  onShowNavigation,
}: {
  pages: Page[];
  spaces: Space[];
  current: Page | null;
  navigation: { id: string; newTab: boolean };
  onOpen: (id: string, newTab?: boolean) => void;
  onClose: (next: string | null) => Promise<boolean>;
  onNew: () => void;
  onShowNavigation?: () => void;
}) {
  const [picking,setPicking] = useState(false);
  const key = "feuillet.editor-tabs:" + new URL(".", location.href).pathname;
  const [ids, setIds] = useState<string[]>(() => {
      try {
        return readEditorTabs(localStorage.getItem(key));
      } catch {
        return [];
      }
    }),
    list = useRef<HTMLDivElement>(null),
    previous = useRef<string | null>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const tabs = ids
    .map((id) => pages.find((p) => String(p.id) === id))
    .filter((p): p is Page => !!p);
  useEffect(() => {
    if (current) {
      const id = String(current.id),
        old = previous.current;
      setIds((prev) =>
        visitEditorTab(
          prev,
          id,
          old,
          navigation.id === id && navigation.newTab,
        ),
      );
      previous.current = id;
    }
  }, [current?.id]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {}
  }, [ids, key]);
  function updateEdges() {
    const strip = list.current;
    if (!strip) return;
    const left = strip.scrollLeft > 2;
    const right = strip.scrollLeft < strip.scrollWidth - strip.clientWidth - 2;
    setEdges((current) => left === current.left && right === current.right ? current : { left, right });
  }
  useEffect(() => {
    const strip = list.current;
    if (!strip) return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(strip);
    for (const tab of strip.children) if (tab instanceof HTMLElement) observer.observe(tab);
    updateEdges();
    return () => observer.disconnect();
  }, [tabs.length, current?.id, !!onShowNavigation]);
  useEffect(() => {
    const strip = list.current;
    const active = strip?.querySelector<HTMLElement>(".editor-tab.is-active");
    if (!strip || !active) return;
    const bounds = strip.getBoundingClientRect();
    const tab = active.getBoundingClientRect();
    if (tab.left < bounds.left) strip.scrollLeft += tab.left - bounds.left;
    if (tab.right > bounds.right) strip.scrollLeft += tab.right - bounds.right;
    updateEdges();
  }, [current?.id, tabs.length]);
  function scrollTabs(direction: number) {
    const strip = list.current;
    if (!strip) return;
    strip.scrollBy({ left: direction * Math.max(120, strip.clientWidth * .72),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  async function close(id: string) {
    if (
      String(current?.id) === id &&
      !(await onClose(
        nextEditorTab(
          tabs.map((p) => String(p.id)),
          id,
        ),
      ))
    )
      return;
    setIds((prev) => prev.filter((p) => p !== id));
  }
  return (
    <>
    <nav className="editor-tabs" aria-label="Pages ouvertes">
      {onShowNavigation && (
        <button type="button" className="icon-button editor-tabs-navigation"
          aria-label="Afficher la navigation" title="Afficher la navigation" onClick={onShowNavigation}>
          <PanelLeftOpen size={17} />
        </button>
      )}
      {(edges.left || edges.right) && <button className="editor-tab-scroll" type="button" aria-label="Onglets précédents"
        disabled={!edges.left} onClick={() => scrollTabs(-1)}><ChevronLeft size={16} /></button>}
      <div
        className="editor-tabs-scroll"
        role="tablist"
        ref={list}
        onScroll={updateEdges}
        aria-label="Onglets de rédaction"
      >
        {tabs.map((p, i) => {
          const id = String(p.id),
            active = id === String(current?.id),
            title = active ? current!.title : p.title;
          return (
            <div key={id} className={`editor-tab ${active ? "is-active" : ""}`}>
              <button
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active || (!current && i === 0) ? 0 : -1}
                title={title}
                onClick={() => {
                  if (!active) onOpen(id);
                }}
                onKeyDown={(e) => {
                  const direction =
                    e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                  if (direction) {
                    e.preventDefault();
                    const next = (i + direction + tabs.length) % tabs.length;
                    list.current
                      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                      [next]?.focus({ preventScroll: true });
                    onOpen(String(tabs[next].id));
                  }
                }}
              >
                <FeuilletIcon icon={p.icon} iconId={p.icon_id} size={16} />
                <span>{title || "Sans titre"}</span>
              </button>
              <button
                type="button"
                className="editor-tab-close"
                aria-label={`Fermer l’onglet ${title || "Sans titre"}`}
                onClick={() => void close(id)}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
      {(edges.left || edges.right) && <button className="editor-tab-scroll" type="button" aria-label="Onglets suivants"
        disabled={!edges.right} onClick={() => scrollTabs(1)}><ChevronRight size={16} /></button>}
      <button
        type="button"
        className="editor-tab-new"
        aria-label="Nouvel onglet"
        title="Nouvel onglet"
        aria-haspopup="dialog"
        aria-expanded={picking}
        onClick={()=>setPicking(true)}
      >
        <Plus size={17} />
      </button>
    </nav>
    {picking && <TabPicker pages={pages} spaces={spaces} current={current} openIds={ids}
      onClose={()=>setPicking(false)}
      onChoose={id=>{setPicking(false);if(id!==current?.id)onOpen(id,true)}}
      onCreate={()=>{setPicking(false);onNew()}}/>}
    </>
  );
}
