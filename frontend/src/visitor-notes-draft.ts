import type { Doc } from "./types";

export type NoteDraft = { id: string; title: string; doc: Doc };
export type NotesWorkspace = { tabs: NoteDraft[]; active: string; panes: string[]; split: boolean };
type Record = { revision: number; workspace: NotesWorkspace | null };
const storeName = "drafts";

export type NotesStorage = {
  read: () => Promise<Record>;
  save: (revision: number, workspace: NotesWorkspace) => Promise<number | null>;
  close: () => void;
};

export async function openNotesStorage(path: string): Promise<NotesStorage> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("feuillet-visitor-notes", 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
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
      const request = database.transaction(storeName).objectStore(storeName).get(path);
      request.onsuccess = () => resolve(request.result ?? { revision: 0, workspace: null });
      request.onerror = () => reject(request.error);
    }),
    save: (revision, workspace) => new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite", { durability: "strict" });
      const store = transaction.objectStore(storeName);
      const request = store.get(path);
      let nextRevision: number | null = null;
      transaction.onabort = () => reject(transaction.error);
      transaction.oncomplete = () => resolve(nextRevision);
      request.onsuccess = () => {
        if ((request.result?.revision ?? 0) !== revision) return;
        nextRevision = revision + 1;
        store.put({ revision: nextRevision, workspace }, path);
      };
    }),
    close: () => database.close(),
  };
}
