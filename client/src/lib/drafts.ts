// Local safety net: unsaved editor state in IndexedDB, keyed by post id or a temp id.
import { createStore, del, get, keys, set } from 'idb-keyval';

const store = createStore('ghost-admin-pwa', 'drafts');

export interface LocalDraft {
  key: string;
  title: string;
  lexical: string;
  savedAt: string; // when written locally
  serverUpdatedAt: string | null; // server updated_at this was based on
}

export const draftKey = (type: string, id: string) => `${type}:${id}`;

export async function saveLocalDraft(d: LocalDraft) {
  try {
    await set(d.key, d, store);
  } catch {
    /* storage full or unavailable: nothing else we can do */
  }
}
export async function getLocalDraft(key: string): Promise<LocalDraft | undefined> {
  try {
    return await get<LocalDraft>(key, store);
  } catch {
    return undefined;
  }
}
export async function clearLocalDraft(key: string) {
  try {
    await del(key, store);
  } catch {
    /* ignore */
  }
}
export async function listLocalDraftKeys() {
  try {
    return (await keys(store)).map(String);
  } catch {
    return [];
  }
}
