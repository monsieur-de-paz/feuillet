import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { MindMapLibrary } from "./MindMapLibrary";
import { makeMap } from "./mind-map-model";
import { api, setCsrf, type Page, type Session } from "./types";
import type { SearchResult } from "./PageSearch";

function initialMap(params: URLSearchParams): SearchResult | undefined {
  const page = params.get("map_page") || "";
  const index = Number(params.get("map_index") || "0");
  const version = params.get("map_version");
  if (!/^[a-f0-9-]{36}$/i.test(page) || !Number.isSafeInteger(index) || index < 0) return undefined;
  return { id: `${page}:${index}`, type: "map", title: "Carte mentale", detail: "", page_id: page, index,
    page_version: version && /^\d+$/.test(version) ? Number(version) : undefined };
}

export function MapsWorkspace() {
  const [params] = useState(() => new URLSearchParams(location.search));
  const [initial] = useState(() => initialMap(params));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const session = await api<Session>("session");
      setCsrf(session.csrf);
      const space = params.get("space") || "";
      const result = await api<{ page: Page }>("save", {
        title: "Carte mentale", icon: "lucide:git-fork",
        ...(/^[a-f0-9-]{36}$/i.test(space) ? { space_id: space } : {}),
        content: { type: "doc", content: [{ type: "mindMap", attrs: { map: makeMap() } }, { type: "paragraph" }] },
      });
      location.assign(`index.php?page=${encodeURIComponent(result.page.slug || result.page.id)}`);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return <main className="maps-workspace">
    <a className="text-button maps-home" href="index.php?dashboard=1"><ArrowLeft size={16} /> Feuillet</a>
    <MindMapLibrary initial={initial} standalone busy={busy} onCreate={() => void create()}
      onPage={(id) => location.assign(`index.php?page=${encodeURIComponent(id)}`)} />
    {error && <p className="form-error" role="alert">{error}</p>}
  </main>;
}
