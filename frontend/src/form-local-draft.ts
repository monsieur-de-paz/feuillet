import { emptyValues, type CellValue, type Property } from "./database-types";

const lifetimeMs = 2 * 60 * 60 * 1000;
const storageKey = (id: string) => `feuillet.form-draft.${id}`;

function allowedValue(value: unknown): value is CellValue {
  return typeof value === "boolean" ||
    (typeof value === "string" && value.length <= 64000) ||
    (typeof value === "number" && Number.isFinite(value)) ||
    (Array.isArray(value) && value.length <= 100 && value.every(item => typeof item === "string" && item.length <= 1024));
}

export function forgetFormDraft(id: string) {
  try { sessionStorage.removeItem(storageKey(id)); } catch {}
}

export function readFormDraft(id: string, properties: Property[]) {
  const values = emptyValues(properties);
  let restored = false;
  try {
    const raw = sessionStorage.getItem(storageKey(id));
    if (!raw) return { values, restored };
    const stored = JSON.parse(raw);
    if (!Number.isFinite(stored.time) || Date.now() - stored.time > lifetimeMs ||
        !stored.fields || typeof stored.fields !== "object") {
      forgetFormDraft(id);
      return { values, restored };
    }
    for (const property of properties) {
      const field = stored.fields[property.id];
      if (property.type !== "files" && field?.type === property.type && allowedValue(field.value)) {
        values[property.id] = field.value;
        restored = true;
      }
    }
  } catch { forgetFormDraft(id); }
  return { values, restored };
}

export function saveFormDraft(id: string, properties: Property[], values: Record<string, CellValue>) {
  const fields: Record<string, { type: string; value: CellValue }> = {};
  for (const property of properties) {
    const value = values[property.id];
    if (property.type !== "files" && value !== "" && allowedValue(value) &&
        (!Array.isArray(value) || value.length)) fields[property.id] = { type: property.type, value };
  }
  if (!Object.keys(fields).length) return forgetFormDraft(id);
  try {
    sessionStorage.setItem(storageKey(id), JSON.stringify({ time: Date.now(), fields }));
  } catch {}
}
