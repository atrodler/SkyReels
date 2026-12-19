import { accountSession } from './accountStorage';
/**
 * Where the user was in the home feed, kept for this browser tab only (sessionStorage).
 * Phones often reload a page that sat in the background; this lets the app come back
 * to the same feed and post instead of starting over. A fresh start (new tab, app
 * opened again) begins at the top as usual.
 */
export interface ResumeState {
    feedType: 'FOLLOWING' | 'FOR_YOU';
    feedUri: string | null;
    feedTitle: string;
    postId: string | null;
}

const KEY = 'skyreels_resume';

export const readResumeState = (): ResumeState | null => {
    try {
        const raw = accountSession.getItem(KEY);
        if (!raw) return null;
        const state = JSON.parse(raw);
        if (state?.feedType !== 'FOLLOWING' && state?.feedType !== 'FOR_YOU') return null;
        return state as ResumeState;
    } catch {
        return null;
    }
};

export const writeResumeState = (state: ResumeState) => {
    try { accountSession.setItem(KEY, JSON.stringify(state)); } catch { /* storage blocked */ }
};
