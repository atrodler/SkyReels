/** A lexicon: Bluesky's description of an address (what it takes and answers). */
export type Lexicon = { id: string; defs: Record<string, unknown> };

/**
 * Parts of Bluesky's API the app never calls: the tools of moderators and server administrators, private spaces, phone
 * contacts. `@atproto/api` ships the description of every address and reads them all at start, a good part of what the
 * app loads first. An address the app begins to use must leave this list (`tests/unit/lexicons.unit.ts` checks it).
 */
const UNUSED = /^(tools\.ozone|com\.germnetwork|com\.atproto\.(admin|lexicon|managedspace|memberspace|personalspace|space|temp)|app\.bsky\.(contact|draft))\./;

/** Every lexicon named inside a value (`ref`, `refs`), without its `#part`. */
const namedIn = (value: unknown, found: Set<string>) => {
    if (Array.isArray(value)) return value.forEach((v) => namedIn(v, found));
    if (!value || typeof value !== 'object') return;
    const { type, ref, refs } = value as { type?: unknown; ref?: unknown; refs?: unknown };
    const names = type === 'ref' ? [ref] : type === 'union' && Array.isArray(refs) ? refs : [];
    for (const name of names) if (typeof name === 'string') found.add(name.replace(/^lex:/, '').split('#')[0]);
    Object.values(value).forEach((v) => namedIn(v, found));
};

/** The same without the texts that explain each part (a field that is called `description` is an object: it stays). */
const withoutTexts = <T>(value: T): T => {
    if (Array.isArray(value)) return value.map(withoutTexts) as T;
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).filter(([k, v]) => !(k === 'description' && typeof v === 'string')).map(([k, v]) => [k, withoutTexts(v)])) as T;
};

/** The lexicons the app needs: all but `UNUSED`, and of those the ones another one names. */
export const trimLexicons = (all: Lexicon[]): Lexicon[] => {
    const byId = new Map(all.map((l) => [l.id, l]));
    const kept = new Set(all.filter((l) => !UNUSED.test(l.id)).map((l) => l.id));
    // A Set visits what is added while it is being walked.
    for (const id of kept) {
        const named = new Set<string>();
        namedIn(byId.get(id)?.defs, named);
        for (const name of named) if (byId.has(name)) kept.add(name);
    }
    return all.filter((l) => kept.has(l.id)).map(withoutTexts);
};

/** Vite plugin (build only): puts the trimmed list in place of the library's, read once and shared by all who use it. */
export const trimLexiconsPlugin = () => ({
    name: 'trim-lexicons',
    apply: 'build' as const,
    async transform(code: string, id: string) {
        const file = id.split('?')[0].replaceAll('\\', '/');
        if (!file.includes('/@atproto/api/dist/')) return null;
        if (file.endsWith('/client/lexicons.js')) {
            const from = code.indexOf('export const schemaDict = {');
            const to = code.indexOf('export const schemas = Object.values(schemaDict);');
            // The library changed its shape: leave it whole.
            if (from < 0 || to < from) return null;
            const { schemaDict } = await import(/* @vite-ignore */ `file://${file}`) as { schemaDict: Record<string, Lexicon> };
            // As text for JSON.parse: the browser reads it faster than the same thing written as code.
            const text = JSON.stringify(JSON.stringify(trimLexicons(Object.values(schemaDict))));
            return { code: `${code.slice(0, from)}export const schemas = /* @__PURE__ */ JSON.parse(${text});${code.slice(to + 'export const schemas = Object.values(schemaDict);'.length)}`, map: null };
        }
        if (file.endsWith('/dist/index.js')) {
            const shared = code.replace('new Lexicons(internalLexicons)', 'internalLexicons');
            return shared === code ? null : { code: shared, map: null };
        }
        // Each client made its own reading of the list; they share the one the library already makes.
        if (/\/(agent|atp-agent|client\/index)\.js$/.test(file)) {
            const shared = code
                .replace(/import \{ schemas \} from '(.*lexicons\.js)';/, "import { lexicons as schemas } from '$1';");
            return shared === code ? null : { code: shared, map: null };
        }
        return null;
    },
});
