import type { MapData } from "./mind-map-model";

type Draft = { revision: number; map: MapData | null };
const store = "drafts";

export type VisitorMapDraft = {
  read: () => Promise<Draft>;
  save: (revision: number, map: MapData | null) => Promise<number | null>;
  close: () => void;
};

export async function openVisitorMapDraft(path: string): Promise<VisitorMapDraft> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("feuillet-visitor-maps", 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Stockage local bloqué."));
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });

  database.onversionchange = () => database.close();
  return {
    read: () => new Promise((resolve, reject) => {
      const request = database.transaction(store).objectStore(store).get(path);
      request.onsuccess = () => resolve(request.result ?? { revision: 0, map: null });
      request.onerror = () => reject(request.error);
    }),
    save: (revision, map) => new Promise((resolve, reject) => {
      // Read and compare in the same transaction so an older tab cannot overwrite newer work.
      const transaction = database.transaction(store, "readwrite");
      const records = transaction.objectStore(store);
      let savedRevision: number | null = null;
      const request = records.get(path);
      transaction.onabort = () => reject(transaction.error);
      transaction.oncomplete = () => resolve(savedRevision);
      request.onsuccess = () => {
        if ((request.result?.revision ?? 0) !== revision) return;
        savedRevision = revision + 1;
        records.put({ revision: savedRevision, map }, path);
      };
    }),
    close: () => database.close(),
  };
}
