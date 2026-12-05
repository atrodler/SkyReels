import { ChatMessage, Conversation, Post, User } from '../types';

/*
 * Demo conversations (Settings → Advanced → Demo Messages): fake chats and
 * requests, kept in memory on this device only, so every part of the Messages
 * page can be tried without writing to anyone on Bluesky. They are mixed into
 * the real list; their ids start with "demo-", and `services/chat.ts` sends
 * every action on them here instead of to Bluesky. Reloading the page starts over.
 */

export const DEMO_PREFIX = 'demo-';
export const isDemoId = (id?: string | null) => !!id && id.startsWith(DEMO_PREFIX);

const ME = 'demo-me';

/** A round avatar drawn here (no network): two-color gradient + initials. */
const avatar = (initials: string, from: string, to: string) =>
    'data:image/svg+xml;utf8,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/><text x="48" y="60" font-family="Arial,sans-serif" font-size="36" font-weight="700" fill="white" text-anchor="middle">${initials}</text></svg>`,
    );

const person = (key: string, displayName: string, handle: string, initials: string, from: string, to: string): User => ({
    id: `did:plc:${DEMO_PREFIX}${key}`, handle, displayName, avatarUrl: avatar(initials, from, to), followers: 0, following: 0,
});

const PEOPLE = {
    lucia: person('lucia', 'Lucía Fernández', 'lucia.demo', 'LF', '#f472b6', '#8b5cf6'),
    mateo: person('mateo', 'Mateo Ruiz', 'mateo.demo', 'MR', '#38bdf8', '#2563eb'),
    cine: person('cine', 'Cine Club', 'cineclub.demo', 'CC', '#fb923c', '#dc2626'),
    sofi: person('sofi', 'Sofi R.', 'sofi.demo', 'S', '#34d399', '#0d9488'),
    tomas: person('tomas', 'Tomás Ibarra', 'tomas.demo', 'TI', '#a78bfa', '#6366f1'),
    ana: person('ana', 'Ana · ilustración', 'ana.demo', 'A', '#fbbf24', '#f97316'),
    diego: person('diego', 'Diego', 'diego.demo', 'D', '#94a3b8', '#475569'),
    galeria: person('galeria', 'Galería Norte', 'galerianorte.demo', 'GN', '#e879f9', '#c026d3'),
};

const photo = (seed: string, w = 720, h = 1280) => `https://picsum.photos/seed/skyreels-${seed}/${w}/${h}`;

const post = (key: string, author: User, text: string, media: { image?: string; images?: string[]; video?: string; aspectRatio?: number }): Post => ({
    id: `at://${author.id}/app.bsky.feed.post/${DEMO_PREFIX}${key}`,
    uri: `at://${author.id}/app.bsky.feed.post/${DEMO_PREFIX}${key}`,
    cid: `${DEMO_PREFIX}${key}`,
    author,
    text,
    imageUrl: media.image ?? media.images?.[0] ?? '',
    thumbUrl: media.video ? media.image : undefined,
    images: media.images,
    videoUrl: media.video,
    aspectRatio: media.aspectRatio ?? 9 / 16,
    likesCount: 1240, commentsCount: 87, sharesCount: 32,
    createdAt: '2h', isLiked: false, tags: [],
});

const POSTS = {
    video: post('video', PEOPLE.cine, 'El plano secuencia más largo del año 🎬', { image: photo('film'), video: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', aspectRatio: 16 / 9 }),
    sunset: post('sunset', PEOPLE.mateo, 'Atardecer desde la terraza 🌇', { image: photo('sunset') }),
    gallery: post('gallery', PEOPLE.ana, 'Bocetos nuevos, ¿cuál les gusta más?', { images: [photo('sketch1', 900, 1200), photo('sketch2', 900, 1200), photo('sketch3', 900, 1200)], aspectRatio: 3 / 4 }),
    expo: post('expo', PEOPLE.galeria, 'Inauguramos el viernes: "Luz de invierno". Entrada libre ✨', { image: photo('gallery-expo') }),
};

type DemoMessage = { id: string; text: string; from: string; minutesAgo: number; post?: Post; reactions?: { value: string; from: string }[] };
type DemoConvo = { id: string; peer: User; status: 'accepted' | 'request'; muted: boolean; unread: number; messages: DemoMessage[] };

let seq = 0;
const m = (from: User | 'me', minutesAgo: number, text: string, extra: Partial<DemoMessage> = {}): DemoMessage =>
    ({ id: `${DEMO_PREFIX}m${++seq}`, text, from: from === 'me' ? ME : from.id, minutesAgo, ...extra });

const DAY = 24 * 60;

const initialConvos = (): DemoConvo[] => [
    {
        id: `${DEMO_PREFIX}lucia`, peer: PEOPLE.lucia, status: 'accepted', muted: false, unread: 2, messages: [
            m(PEOPLE.lucia, DAY + 300, 'Holaa! cómo va?'),
            m('me', DAY + 290, 'Bien! recién llego de viaje'),
            m('me', DAY + 289, 'vos?'),
            m(PEOPLE.lucia, 95, 'Todo tranqui. ¿Viste el video que te mandé? 😂'),
            m(PEOPLE.lucia, 94, '', { post: POSTS.video }),
            m('me', 60, 'jajaja sí, lo vi tres veces', { reactions: [{ value: '😂', from: PEOPLE.lucia.id }] }),
            m(PEOPLE.lucia, 4, 'Mirá esto también', { post: POSTS.gallery }),
            m(PEOPLE.lucia, 3, '¿Cuál te gusta más? Yo voto por el segundo ✏️'),
        ],
    },
    {
        id: `${DEMO_PREFIX}mateo`, peer: PEOPLE.mateo, status: 'accepted', muted: false, unread: 1, messages: [
            m('me', 200, '¿Al final vas el sábado?'),
            m(PEOPLE.mateo, 30, 'Sí! Te paso la foto de ayer', { post: POSTS.sunset }),
        ],
    },
    {
        id: `${DEMO_PREFIX}cine`, peer: PEOPLE.cine, status: 'accepted', muted: true, unread: 0, messages: [
            m(PEOPLE.cine, 70, 'Esta semana: ciclo de cine coreano 🇰🇷'),
            m(PEOPLE.cine, 65, '', { post: POSTS.video }),
        ],
    },
    {
        id: `${DEMO_PREFIX}sofi`, peer: PEOPLE.sofi, status: 'accepted', muted: false, unread: 0, messages: [
            m(PEOPLE.sofi, 320, '¿Me pasás el link del tema que pusiste?'),
            m('me', 300, 'jajaja ya no puede ser', { reactions: [{ value: '❤️', from: PEOPLE.sofi.id }] }),
        ],
    },
    {
        id: `${DEMO_PREFIX}tomas`, peer: PEOPLE.tomas, status: 'accepted', muted: false, unread: 0, messages: [
            m('me', 2 * DAY + 60, '¿Llegaste bien?'),
            m(PEOPLE.tomas, 2 * DAY, 'Te escribo cuando llegue'),
        ],
    },
    {
        // A long chat: room to scroll up and try "↓ N new".
        id: `${DEMO_PREFIX}ana`, peer: PEOPLE.ana, status: 'accepted', muted: false, unread: 0, messages: [
            ...Array.from({ length: 24 }, (_, i) => m(i % 3 === 0 ? 'me' : PEOPLE.ana, 20 * DAY - i * 37, [
                '¿Viste la expo nueva?', 'Todavía no, ¿está buena?', 'Buenísima, hay una sala entera de acuarelas',
                'Tengo que ir', 'Vamos juntas el finde', 'Dale!',
            ][i % 6])),
            m(PEOPLE.ana, 20 * DAY - 24 * 37, '', { post: POSTS.gallery }),
            m('me', 20 * DAY - 25 * 37, 'Me encantó tu último post'),
        ],
    },
    {
        id: `${DEMO_PREFIX}diego`, peer: PEOPLE.diego, status: 'request', muted: false, unread: 1, messages: [
            m(PEOPLE.diego, 120, 'Hola! Vi tu video del recital, ¿lo filmaste vos? Me gustaría compartirlo en mi página.'),
        ],
    },
    {
        id: `${DEMO_PREFIX}galeria`, peer: PEOPLE.galeria, status: 'request', muted: false, unread: 2, messages: [
            m(PEOPLE.galeria, 180, 'Te invitamos a la inauguración del viernes 🎨'),
            m(PEOPLE.galeria, 179, '', { post: POSTS.expo }),
        ],
    },
];

/** "Now" for the demo, fixed when the demo starts so the times stay put. */
let startedAt = Date.now();
let convos: DemoConvo[] | null = null;
const data = () => {
    if (!convos) { startedAt = Date.now(); convos = initialConvos(); }
    return convos;
};
const find = (id: string) => {
    const convo = data().find(c => c.id === id);
    if (!convo) throw new Error('Demo conversation not found');
    return convo;
};
const iso = (minutesAgo: number) => new Date(startedAt - minutesAgo * 60_000).toISOString();
const later = () => (Date.now() - startedAt) / -60_000; // "minutes ago" for a message sent now

const relative = (minutesAgo: number) => {
    const min = Math.max(0, Math.round(minutesAgo + (Date.now() - startedAt) / 60_000));
    if (min < 1) return 'now';
    if (min < 60) return `${min}m`;
    if (min < DAY) return `${Math.floor(min / 60)}h`;
    return `${Math.floor(min / DAY)}d`;
};

const toMessage = (msg: DemoMessage): ChatMessage => ({
    id: msg.id,
    text: msg.text,
    sender: { did: msg.from },
    sentAt: relative(msg.minutesAgo),
    sentAtIso: iso(msg.minutesAgo),
    isSelf: msg.from === ME,
    reactions: (msg.reactions ?? []).map(r => ({ value: r.value, mine: r.from === ME })),
    post: msg.post,
});

const toConversation = (c: DemoConvo): Conversation => {
    const last = c.messages[c.messages.length - 1];
    return {
        id: c.id,
        peer: c.peer,
        lastMessage: last ? (last.text || (last.post ? 'Shared a post' : '')) : '',
        lastMessageAt: last ? relative(last.minutesAgo) : '',
        lastMessageDate: last ? iso(last.minutesAgo) : undefined,
        lastMessageMine: last?.from === ME,
        lastMessageIsPost: !!last?.post && !last.text,
        unreadCount: c.unread,
        muted: c.muted,
        status: c.status,
        rev: String(c.messages.length),
    };
};

const pause = () => new Promise(resolve => setTimeout(resolve, 120));

export const demoChat = {
    listConversations: async (): Promise<Conversation[]> => { await pause(); return data().map(toConversation); },
    getMessages: async (convoId: string): Promise<ChatMessage[]> => find(convoId).messages.map(toMessage),
    /** Sends a message; they answer a few seconds later (to try "↓ N new"). */
    send: async (convoId: string, text: string) => {
        const convo = find(convoId);
        convo.messages.push(m('me', later(), text));
        if (convo.status === 'request') convo.status = 'accepted';
        const replies = ['jajaja 😂', '¡Dale!', 'Buenísimo 🙌', 'Ahora te cuento', '😮 en serio?', '❤️'];
        setTimeout(() => {
            convo.messages.push(m(convo.peer, later(), replies[Math.floor(Math.random() * replies.length)]));
        }, 2500);
    },
    react: async (convoId: string, messageId: string, value: string, on: boolean) => {
        const msg = find(convoId).messages.find(x => x.id === messageId);
        if (!msg) throw new Error('Demo message not found');
        const others = (msg.reactions ?? []).filter(r => !(r.from === ME && r.value === value));
        msg.reactions = on ? [...others, { value, from: ME }] : others;
    },
    markRead: async (convoId: string) => { find(convoId).unread = 0; },
    setMuted: async (convoId: string, muted: boolean) => { find(convoId).muted = muted; },
    leave: async (convoId: string) => { convos = data().filter(c => c.id !== convoId); },
    accept: async (convoId: string) => { find(convoId).status = 'accepted'; },
    deleteMessage: async (convoId: string, messageId: string) => {
        const convo = find(convoId);
        convo.messages = convo.messages.filter(x => x.id !== messageId);
    },
    report: async () => { await pause(); },
    /** The demo people, for "New message" suggestions. */
    people: (): User[] => Object.values(PEOPLE),
};
