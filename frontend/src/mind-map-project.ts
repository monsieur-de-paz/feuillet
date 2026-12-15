import type { Bubble, MapData } from "./mind-map-model";

export const mindMapProjectExtension = ".feuillet-map";
export const maxMindMapProjectBytes = 32 * 1024 * 1024;
const format = "feuillet-mind-map";
const layouts = ["radial", "tree", "org", "flow", "bilateral", "orbit"] as const;
const themes = ["cards", "branches", "organic", "classic"] as const;
const defaults = { fill: "#E4EEE8", ink: "#243A36", line: "#73988B" };
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && !!value && !Array.isArray(value);
const string = (value: unknown, length: number, fallback = "") =>
  typeof value === "string" ? value.slice(0, length) : fallback;
const color = (value: unknown, fallback: string) =>
  typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
const number = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.find(item => item === value) ?? fallback;
const invalid = () => new Error("Ce fichier de carte mentale est incomplet ou incompatible.");

function webUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2000 || !/^https?:\/\//i.test(value)) return "";
  try {
    const url = new URL(value);
    return url.username || url.password ? "" : url.href;
  } catch {
    return "";
  }
}

/** A portable map has text, web links and geometry, with no server attachment references. */
export function portableMindMap(data: MapData): MapData {
  return {
    ...data,
    display: "page",
    nodes: data.nodes.map(({ media, ...node }) => node),
  };
}

export function normalizePortableMap(value: unknown): MapData {
  if (!isRecord(value) || !Array.isArray(value.nodes) || !value.nodes.length || value.nodes.length > 300 ||
      !Array.isArray(value.links) || value.links.length > 600) throw invalid();

  const ids = new Set<string>();
  const nodes: Bubble[] = value.nodes.map(node => {
    if (!isRecord(node) || typeof node.id !== "string" || !/^[a-z0-9-]{1,64}$/i.test(node.id) ||
        Object.hasOwn(Object.prototype, node.id) || ids.has(node.id) || typeof node.parent !== "string" ||
        typeof node.text !== "string" || !Number.isFinite(node.x) || !Number.isFinite(node.y)) throw invalid();
    ids.add(node.id);
    return {
      id: node.id, parent: node.parent, text: string(node.text, 1500),
      x: number(node.x, -100000, 100000, 0), y: number(node.y, -100000, 100000, 0),
      fill: color(node.fill, defaults.fill), ink: color(node.ink, defaults.ink), line: color(node.line, defaults.line),
      bold: node.bold === true, italic: node.italic === true, size: number(node.size, 12, 28, 16),
      url: webUrl(node.url), note: string(node.note, 1500), content: string(node.content, 20000),
      row: node.row === true, childrenSide: pick(node.childrenSide, ["auto", "above", "below"] as const, "auto"),
      outline: pick(node.outline, ["auto", "underline", "box"] as const, "auto"),
    };
  });

  const parents = new Map(nodes.map(node => [node.id, node.parent]));
  for (const node of nodes) {
    const visited = new Set<string>();
    for (let id = node.id; id; id = parents.get(id)!) {
      if (!parents.has(id) || visited.has(id)) throw invalid();
      visited.add(id);
    }
  }

  const links = value.links.map(link => {
    if (!isRecord(link) || typeof link.from !== "string" || typeof link.to !== "string" ||
        !ids.has(link.from) || !ids.has(link.to)) throw invalid();
    return { from: link.from, to: link.to, color: color(link.color, defaults.line) };
  });

  const positions = (input: unknown) => Object.fromEntries([...ids].flatMap(id => {
    const point = isRecord(input) ? input[id] : undefined;
    if (!isRecord(point) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return [];
    return [[id, { x: number(point.x, -100000, 100000, 0), y: number(point.y, -100000, 100000, 0) }]];
  }));

  const styleLayouts: MapData["styleLayouts"] = {};
  const views: MapData["views"] = {};
  const scenes: MapData["scenes"] = {};
  for (const theme of themes) {
    const layout = isRecord(value.styleLayouts) ? value.styleLayouts[theme] : undefined;
    if (typeof layout === "string" && layouts.some(item => item === layout)) styleLayouts[theme] = layout;
    for (const sceneLayout of layouts) {
      const key = `${theme}:${sceneLayout}`;
      const scene = isRecord(value.scenes) ? value.scenes[key] : undefined;
      if (isRecord(scene) && typeof scene.signature === "string" && /^[a-f0-9]{1,8}$/.test(scene.signature))
        scenes[key] = { signature: scene.signature, positions: positions(scene.positions) };
    }
  }
  for (const layout of layouts) {
    const view = isRecord(value.views) ? value.views[layout] : undefined;
    if (isRecord(view)) views[layout] = positions(view);
  }
  return {
    title: string(value.title, 200, "Carte mentale"), display: "page",
    layout: pick(value.layout, layouts, "radial"), theme: pick(value.theme, themes, "cards"),
    centerId: typeof value.centerId === "string" && ids.has(value.centerId) ? value.centerId : "",
    scenes, styleLayouts, views, nodes, links,
  };
}

export function readMindMapProject(source: string): MapData {
  const project: unknown = JSON.parse(source.replace(/^\uFEFF/, ""));
  if (!isRecord(project) || project.format !== format || project.version !== 1) throw invalid();
  return normalizePortableMap(project.map);
}

export function writeMindMapProject(data: MapData): string {
  return JSON.stringify({ format, version: 1, map: normalizePortableMap(data) }, null, 2) + "\n";
}

const escapeMarkdown = (text: string) => text.replace(/[\\`*_{}\[\]<>#!|~&]/g, "\\$&");
const asLine = (text: string) => escapeMarkdown(text.replace(/\s+/g, " ").trim());

export function mindMapMarkdown(data: MapData): string {
  const nodes = new Map(data.nodes.map(node => [node.id, node]));
  const children = new Map<string, Bubble[]>();
  for (const node of data.nodes) {
    const branch = children.get(node.parent) ?? [];
    branch.push(node);
    children.set(node.parent, branch);
  }
  const lines = [`# ${asLine(data.title) || "Carte mentale"}`, ""];
  const visited = new Set<string>();
  function branch(node: Bubble, depth: number) {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    const indent = "  ".repeat(depth);
    const bodyIndent = indent + "  ";
    lines.push(indent + "- " + (asLine(node.text) || "Idée"));
    const notes = [node.note, node.content].filter(Boolean).join("\n\n");
    if (notes) {
      lines.push("");
      for (const line of notes.split(/\r?\n/)) lines.push(line ? bodyIndent + escapeMarkdown(line) : "");
    }
    const url = webUrl(node.url);
    if (url) lines.push("", `${bodyIndent}[Lien](<${url}>)`);
    for (const child of children.get(node.id) ?? []) branch(child, depth + 1);
  }
  for (const node of data.nodes) if (!nodes.has(node.parent)) branch(node, 0);
  for (const node of data.nodes) branch(node, 0);
  if (data.links.length) {
    lines.push("", "## Liens transversaux", "");
    for (const { from, to } of data.links) {
      const source = nodes.get(from), target = nodes.get(to);
      if (source && target) lines.push(`- ${asLine(source.text)} → ${asLine(target.text)}`);
    }
  }
  return lines.join("\n") + "\n";
}

export function saveMindMapFile(title: string, suffix: string, content: string, mime: string) {
  const name = title.trim().replace(/[\x00-\x1f<>:"/\\|?*]+/g, " ").replace(/[ .]+$/g, "").slice(0, 100) || "Carte mentale";
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name + suffix;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
