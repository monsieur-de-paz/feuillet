import "./style.css";
import "./gallery-layout.css";
import React, { useEffect, useState } from "react";
import { api, defaultAppearance } from "./types";
import { themeStyle } from "./Customization";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./interface.css";
import "../../public/atelier.css";
import "../../public/atelier.js";
import { PoweredBy } from "./PoweredBy";
import "../../public/forms.css";
import "./navigation-workspace.css";
import "./visitor-notes.css";
import "../../public/page-search.css";
import { DatabaseProjection } from "./DatabaseProjection";
import { CalendarWorkspace } from "./CalendarWorkspace";
import { SessionClock } from "./SessionClock";
import { ProjectionScreens } from "./ProjectionScreens";
import { VisitorWheel } from "./VisitorWheel";
import { VisitorMaps } from "./VisitorMaps";
import type { VisitorTools } from "./VisitorToolsSettings";
import { MapsWorkspace } from "./MapsWorkspace";
import { PedagogyWorkspace } from "./PedagogyWorkspace";
import "./session-tools.css";
import { WheelWorkspace } from "./WheelWorkspace";
import { PublicForm } from "./Database";
import { FeuilletIcon } from "./IconPicker";
import {
  ThemeToggle,
  applyThemePreference,
  useSystemDark,
  readThemePreference,
  storeThemePreference,
  type ThemePreference,
} from "./ThemeToggle";
import { VisitorNotes } from "./VisitorNotes";

function PublicFormScreen({ children, editorTool = false }: { children: React.ReactNode; editorTool?: boolean }) {
  const [base, setBase] = useState(defaultAppearance);
  const [publicTools, setPublicTools] = useState(false);
  const [brand, setBrand] = useState({
    title: "Feuillet.",
    icon: "feuillet",
    icon_id: null as string | null,
  });
  const [preference, setPreference] =
    useState<ThemePreference>(readThemePreference);
  const systemDark = useSystemDark();
  const appearance = applyThemePreference(base, preference, systemDark);
  useEffect(() => {
    let alive = true;
    void api("settings")
      .then((settings) => {
        if (!alive) return;
        setBase({ ...defaultAppearance, ...settings.appearance });
        setPublicTools(Object.values((settings.notebook.visitor_tools ?? {}) as VisitorTools).includes("menu"));
        setBrand({
          title: settings.notebook.title,
          icon: settings.notebook.icon,
          icon_id: settings.notebook.icon_id,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    Object.entries(themeStyle(appearance)).forEach(([key, value]) => {
      if (key.startsWith("--"))
        document.body.style.setProperty(key, String(value));
    });
    document.documentElement.style.colorScheme =
      appearance.mode === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = appearance.mode;
    document.body.dataset.theme = appearance.mode;
    document.body.style.setProperty("--page-background", appearance.background);
    document.body.style.setProperty("--page-text", appearance.text);
    document.body.style.background = appearance.background;
    if (document.body.dataset.wheelWorkspace || document.body.dataset.feuilletTool === "calendar")
      document.documentElement.style.background = appearance.background;
    document.body.style.color = appearance.text;
  }, [base, preference, systemDark]);
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key === null || e.key === "feuillet.theme")
        setPreference(readThemePreference());
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  return (
    <>
      <header className="reader-header">
        <nav className="reader-breadcrumbs" aria-label="Site">
          <a className="reader-brand" href={editorTool ? "index.php?dashboard=1" : "index.php"}>
            <FeuilletIcon icon={brand.icon} iconId={brand.icon_id} size={24} />
            <span>{brand.title}</span>
          </a>
        </nav>
        <div className="reader-header-actions">
          <ThemeToggle
            mode={appearance.mode}
            onChange={(value) => {
              storeThemePreference(value);
              setPreference(value);
            }}
          />
          {!editorTool && publicTools && <a className="reader-edit-link" href="index.php?tool=visitors" data-visitor-launcher aria-haspopup="dialog" aria-expanded="false">Outils</a>}
          {!editorTool && <a className="reader-edit-link" href="index.php?edit=1">Connexion</a>}
        </div>
      </header>
      {children}
      <PoweredBy />
    </>
  );
}
const target =
  document.getElementById("root") || document.getElementById("app");
if (target)
  createRoot(target).render(
    <React.StrictMode>
      {document.body.dataset.feuilletTool === "screens" ? (
        <ProjectionScreens />
      ) : document.body.dataset.feuilletTool === "calendar" ? (
        <PublicFormScreen editorTool={document.body.dataset.toolAdmin === "1"}><CalendarWorkspace /></PublicFormScreen>
      ) : document.body.dataset.feuilletTool === "clock" ? (
        <SessionClock />
      ) : document.body.dataset.feuilletTool === "draw" ? (
        <PublicFormScreen><VisitorWheel /></PublicFormScreen>
      ) : document.body.dataset.feuilletTool === "public-maps" ? (
        <PublicFormScreen><VisitorMaps /></PublicFormScreen>
      ) : document.body.dataset.feuilletTool === "notes" ? (
        <VisitorNotes />
      ) : document.body.dataset.feuilletTool === "maps" ? (
        <PublicFormScreen editorTool>
          <MapsWorkspace />
        </PublicFormScreen>
      ) : document.body.dataset.feuilletTool === "pedagogy" ? (
        <PublicFormScreen editorTool>
          <PedagogyWorkspace />
        </PublicFormScreen>
      ) : document.body.dataset.wheelWorkspace ? (
        <PublicFormScreen>
          <WheelWorkspace />
        </PublicFormScreen>
      ) : new URLSearchParams(location.search).get("form") ? (
        <PublicFormScreen>
          <PublicForm
            token={new URLSearchParams(location.search).get("form")!}
          />
        </PublicFormScreen>
      ) : new URLSearchParams(location.search).get("project") ? (
        <PublicFormScreen>
          <DatabaseProjection
            id={new URLSearchParams(location.search).get("project")!}
          />
        </PublicFormScreen>
      ) : (
        <App />
      )}
    </React.StrictMode>,
  );
