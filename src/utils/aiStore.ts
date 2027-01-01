import type { AiMark } from '../services/aiMarks';

/** What the C2PA library reads in a file: each step of its making signs a manifest; the last one is the active one. */
type Action = { action: string; digitalSourceType?: string; softwareAgent?: string | { name?: string } };
type Manifest = {
    claim_generator_info?: { name?: string }[] | null;
    signature_info?: { issuer?: string | null; common_name?: string | null; time?: string | null } | null;
    assertions?: { label: string; data?: unknown }[];
    ingredients?: { relationship?: string; active_manifest?: string | null }[];
};
export type Store = { active_manifest?: string | null; manifests?: Record<string, Manifest>; validation_state?: string | null };

const actionsOf = (m: Manifest): Action[] => (m.assertions ?? []).filter((a) => a.label.startsWith('c2pa.actions'))
    .flatMap((a) => (a.data as { actions?: Action[] } | undefined)?.actions ?? []);
const typeOf = (a: Action) => a.digitalSourceType?.split('/').pop();

/**
 * All of it or parts of it: all, when it was created with AI and nothing else was put in later (also after being resized
 * or watermarked); parts, when AI was used on something that started otherwise. Null: no AI in it.
 */
const aiIn = (store: Store, id: string | null | undefined, seen: Set<string> = new Set()): 'all' | 'parts' | null => {
    const m = id ? store.manifests?.[id] : undefined;
    if (!id || !m || seen.has(id)) return null;
    seen.add(id);
    const actions = actionsOf(m);
    const created = actions.find((a) => a.action === 'c2pa.created');
    const from = (m.ingredients ?? []).filter((i) => i.relationship !== 'inputTo'); // inputTo: only what it was asked with
    const parents = from.filter((i) => i.relationship === 'parentOf').map((i) => aiIn(store, i.active_manifest, seen));
    const others = from.filter((i) => i.relationship !== 'parentOf').map((i) => aiIn(store, i.active_manifest, seen));
    const starts = created ? (typeOf(created) === 'trainedAlgorithmicMedia' ? 'all' : null) : parents[0] ?? null;
    const added = actions.some((a) => a.action === 'c2pa.placed') || others.length > 0;
    if (starts === 'all' && !added) return 'all';
    const touched = actions.some((a) => typeOf(a) === 'trainedAlgorithmicMedia' || typeOf(a) === 'compositeWithTrainedAlgorithmicMedia');
    return starts || touched || others.some(Boolean) ? 'parts' : null;
};

/** The mark, only when the signature holds and belongs to a known maker ("Trusted"). */
export const readStore = (store: Store): AiMark | null => {
    if (store.validation_state !== 'Trusted') return null;
    const ai = aiIn(store, store.active_manifest);
    if (!ai) return null;
    const active = store.manifests![store.active_manifest!];
    const info = active.signature_info;
    return {
        by: 'mark', parts: ai === 'parts', tool: active.claim_generator_info?.[0]?.name || undefined,
        signer: info?.issuer || info?.common_name || undefined, date: info?.time || undefined,
    };
};
