import type { Gif } from '../services/gifs';
import { accountGetIdb, accountSetIdb } from './accountStorage';

/** One post of a draft (a draft can be a whole thread). Pictures/videos are kept as files, with their ALT texts. */
export interface DraftPost { text: string; files: File[]; labels: string[]; alts?: string[]; gif?: Gif | null; gifAlt?: string }
export interface Draft { id: string; savedAt: number; posts: DraftPost[]; langs: string[] }

/**
 * Drafts of the post composer, kept on this device (IndexedDB, so pictures
 * and videos fit). Bluesky has no drafts of its own to sync with.
 */
const KEY = 'skyreels_drafts';

export const readDrafts = async (): Promise<Draft[]> => {
    try {
        const list = await accountGetIdb<Draft[]>(KEY);
        return Array.isArray(list) ? [...list].sort((a, b) => b.savedAt - a.savedAt) : [];
    } catch {
        return [];
    }
};

export const saveDraft = async (draft: Omit<Draft, 'id' | 'savedAt'>): Promise<Draft> => {
    const full: Draft = { ...draft, id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, savedAt: Date.now() };
    await accountSetIdb(KEY, [full, ...(await readDrafts())]);
    return full;
};

export const deleteDraft = async (id: string) => {
    await accountSetIdb(KEY, (await readDrafts()).filter((d) => d.id !== id));
};
