// Settings, a clearer order (owner 2026-12-31): every one of today's 47 rows, moved. Run: node docs/history/design/settings/order-1.cjs
const K = require('../../../design/kit.cjs');
const { I, P, av, scene, phone, col, render, toggle } = K;

const chev = I('ChevronRight', 14, 2.5, 'text-zinc-600');
const chip = (t) => `<span class="flex items-center gap-1.5"><span class="h-[20px] px-2 rounded-md bg-white/5 border border-white/10 text-blue-400 text-[10.5px] font-bold flex items-center">${t}</span>${I('ChevronDown', 12, 2, 'text-zinc-500')}</span>`;
const on = toggle(true), off = toggle(false);
const row = (ic, t, sub = '', right = chev, { red = false, active = false } = {}) => `<div class="flex items-center gap-3 px-3.5 min-h-[46px] py-[7px] ${active ? 'bg-white/[.09]' : ''}">
  <span class="w-7 h-7 rounded-[10px] ${red ? 'bg-red-500/10 border-red-500/20 text-red-500' : active ? 'bg-white text-black border-white' : 'bg-white/5 border-white/5 text-zinc-300'} border flex items-center justify-center shrink-0">${I(ic, 15)}</span>
  <div class="flex-1 min-w-0"><div class="text-[13px] font-bold leading-tight ${red ? 'text-red-500' : 'text-zinc-100'} truncate">${t}</div>${sub ? `<div class="text-[10.5px] text-zinc-500 truncate mt-0.5">${sub}</div>` : ''}</div>${right}</div>`;
const grp = (rows) => `<div class="rounded-[14px] bg-white/[.05] border border-white/[.06] divide-y divide-white/[.05] overflow-hidden">${rows.join('')}</div>`;
const sec = (t) => `<div class="px-2 pt-3.5 pb-1.5 text-[11px] font-bold text-zinc-400">${t}</div>`;
const round = (ic) => `<span class="w-9 h-9 rounded-full bg-white/[.06] border border-white/10 flex items-center justify-center">${I(ic, 17)}</span>`;
const search = (t = '') => `<div class="h-[38px] rounded-xl bg-white/5 border border-white/5 flex items-center gap-2.5 px-3.5 text-[13px] ${t ? 'text-white' : 'text-zinc-500'}">${I('Search', 14, 2, 'text-zinc-500')}${t || 'Search preferences...'}</div>`;
const drawer = (title, inner, { back = false, find = null } = {}) => phone(`${scene('forest')}<div class="absolute inset-0 bg-black/70 backdrop-blur-md"></div>
  <div class="absolute inset-x-0 bottom-0 top-[44px] rounded-t-[36px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 overflow-hidden">
  <div class="w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5"></div>
  <div class="grid grid-cols-[1fr_auto_1fr] items-center px-4 mt-2 h-10"><span>${back ? round('ChevronLeft') : ''}</span><span class="text-[15px] font-black">${title}</span><span class="justify-self-end">${round('X')}</span></div>
  ${find !== null ? `<div class="px-4 mt-2">${search(find)}</div>` : ''}<div class="mt-2.5 border-t border-white/5 px-3 pt-3">${inner}</div></div>`);
const logOut = `<div class="mt-3 h-[42px] rounded-[14px] bg-red-500/[.06] border border-red-500/25 text-red-400 text-[13px] font-bold flex items-center justify-center gap-2">${I('LogOut', 15)}Log Out</div>`;
const me = `<div class="flex items-center gap-3 px-3.5 py-3 rounded-[14px] bg-white/[.05] border border-white/[.06]">${av(P.me, 44)}<div class="flex-1 min-w-0"><div class="text-[15px] font-black">${P.me.name}</div><div class="text-[11.5px] text-zinc-400">@${P.me.handle}</div></div><span class="text-[11.5px] font-bold text-zinc-300">Edit Profile</span>${chev}</div>`;

const HOME = [
  [['CircleUserRound', 'Account', 'Handle, email, password, your data']],
  [['Rows3', 'Feeds', 'Replies, reposts, quotes, interests'], ['Palette', 'Display', 'Text size, videos, languages'], ['Bell', 'Notifications', 'In the app, on your phone']],
  [['Lock', 'Privacy', 'Who can reply, write to you, see you'], ['ShieldCheck', 'Moderation', 'Filters, muted, blocked']],
  [['Activity', 'Network Status', 'The last 24 hours, services and servers'], ['Info', 'About This App', 'Version and stored data']],
];
const home = (active = '') => HOME.map((g) => `<div class="mt-2.5">${grp(g.map(([ic, t, s]) => row(ic, t, s, chev, { active: t === active })))}</div>`).join('');

const privacy = `${sec('Who can reach you')}${grp([
  row('MessageSquare', 'Reply to Your Posts', 'Default for your new posts', chip('Everybody')), row('Quote', 'Quote Your Posts', 'Default for your new posts', on),
  row('Mail', 'Send You Messages', 'Who can start a chat with you', chip('Following')), row('Users', 'Add You to Groups', 'Who can add you to group chats', chip('Following')),
  row('BellRing', 'Subscribe to Your Posts', 'To be notified when you post', chip('Everybody'))])}
  ${sec('Who can see you')}${grp([row('EyeOff', 'Hide From Logged-out Visitors', 'Asks apps and sites not to show your profile', off), row('Sparkles', 'Hide From Algorithmic Feeds', 'Asks feeds not to pick your posts', off)])}`;

const groups = {
  Account: [['You', ['Edit Profile', 'Change Handle', 'Email', 'Birthday']], ['Signing in', ['Change Password', 'Two-Factor Authentication', 'App Passwords']], ['Your data', ['Export My Data', 'Chat Data']], ['Leaving', ['Deactivate Account', 'Delete Account']]],
  Feeds: [['Following feed', ['Hide Replies', 'Only Replies to People I Follow', 'Hide Replies With Few Likes', 'Hide Reposts', 'Hide Quote Posts']], ['Every feed', ['Hide Text-Only Posts', 'Hide Live Events', 'Interests', 'Manage Saved Feeds']]],
  Display: [['Text', ['App Text Size', 'Text Posts Style', 'Languages']], ['Posts', ['Autoplay Videos', 'Reply Order', 'Views on My Posts', 'Hide Verification Badges', 'Haptic Feedback']]],
  Notifications: [['', ['In-app Notifications', 'System Notices (computer)', 'Push Notifications', 'Post Subscriptions']]],
  Privacy: [['Who can reach you', ['Who Can Reply', 'Allow Quote Posts', 'Allow DMs From', 'Group Chat Invites', 'Who Can Subscribe']], ['Who can see you', ['Hide From Logged-out Visitors', 'Hide From Algorithmic Feeds']]],
  Moderation: [['What you see', ['Content Filters', 'Moderation Services', 'Muted Words & Tags', 'Hidden Posts']], ['People', ['Muted Accounts', 'Blocked Accounts', 'Moderation Lists']]],
  'On their own': [['', ['Network Status', 'Internal App State', 'Log Out']]],
};
const index = `<div class="w-[808px]"><div class="text-[13px] font-bold mb-0.5">Dónde queda cada opción</div><div class="text-[11px] text-zinc-400 mb-3 h-[30px]">Están todas las de hoy, no se quita ninguna. Lo mismo vale para la A y la B.</div>
  <div class="columns-3 gap-3">${Object.entries(groups).map(([t, parts]) => `<div class="break-inside-avoid mb-3 rounded-[16px] bg-white/[.04] border border-white/10 p-3.5"><div class="text-[14px] font-black">${t}</div>${parts.map(([s, items]) => `${s ? `<div class="mt-2 text-[10.5px] font-bold text-blue-400">${s}</div>` : '<div class="mt-1.5"></div>'}${items.map((i) => `<div class="text-[12px] leading-[19px] text-zinc-300">${i}</div>`).join('')}`).join('')}</div>`).join('')}</div></div>`;

const chips = ['Account', 'Feeds', 'Display', 'Notifications', 'Privacy', 'Moderation'];
const B = drawer('Settings', `<div class="flex gap-1.5 overflow-hidden -mx-3 px-3 pb-1">${chips.map((c) => `<span class="h-[30px] px-3 rounded-full ${c === 'Feeds' ? 'bg-white text-black' : 'bg-white/[.06] border border-white/10 text-zinc-300'} text-[12px] font-bold flex items-center shrink-0">${c}</span>`).join('')}</div>
  ${sec('Feeds · Following')}${grp([row('MessageSquare', 'Hide Replies', '', off), row('UserX', 'Only Replies to People I Follow', '', on), row('Heart', 'Hide Replies With Few Likes', '', chip('Off')), row('Repeat', 'Hide Reposts', '', off), row('Quote', 'Hide Quote Posts', '', off)])}
  ${sec('Feeds · Every feed')}${grp([row('Type', 'Hide Text-Only Posts', 'Only photos and videos in the feed', on), row('Radio', 'Hide Live Events', '', off), row('Sparkles', 'Interests', '6 selected'), row('List', 'Manage Saved Feeds')])}
  ${sec('Display · Text')}${grp([row('ALargeSmall', 'App Text Size', '100 % of the normal size'), row('Type', 'Text Posts Style', 'Sans · Inter')])}`, { find: '' });

const found = drawer('Settings', `${sec('Privacy')}${grp([row('MessageSquare', 'Reply to Your Posts', 'Default for your new posts', chip('Everybody'))])}
  ${sec('Feeds')}${grp([row('MessageSquare', 'Hide Replies', 'Following feed', off), row('UserX', 'Only Replies to People I Follow', 'Following feed', on), row('Heart', 'Hide Replies With Few Likes', 'Following feed', chip('Off'))])}
  ${sec('Display')}${grp([row('ArrowDown', 'Reply Order', 'In the comments of a post', chip('Hot'))])}
  ${sec('Notifications')}${grp([row('MessageCircle', 'Replies', 'In-app Notifications', chip('Everyone'))])}`, { find: 'repl' });

const desktop = `<div class="w-[1226px]"><div class="text-[13px] font-bold mb-0.5">A en desktop, ventana flotante</div><div class="text-[11px] text-zinc-400 mb-3 h-[30px]">Las categorías quedan fijas a la izquierda y su contenido a la derecha: se cambia de una a otra sin volver atrás. En columna al costado es como en el teléfono.</div>
  <div class="relative h-[700px] rounded-[20px] overflow-hidden border border-white/10">${scene('aurora', 1226, 700)}<div class="absolute inset-0 bg-black/60 backdrop-blur-md"></div>
  <div class="absolute left-1/2 -translate-x-1/2 top-[26px] w-[900px] h-[648px] rounded-[28px] bg-[#0a0a0a]/75 border border-white/10 overflow-hidden">
    <div class="grid grid-cols-[1fr_auto_1fr] items-center px-4 h-[62px] border-b border-white/5"><span>${round('PanelRight')}</span><span class="text-[15px] font-black">Settings</span><span class="justify-self-end">${round('X')}</span></div>
    <div class="flex h-[586px]"><div class="w-[330px] p-3 border-r border-white/5">${search()}<div class="mt-2.5">${me}</div>${home('Privacy').replaceAll('mt-2.5', 'mt-2')}</div>
    <div class="flex-1 px-4 pt-1"><div class="px-2 pt-3 text-[18px] font-black">Privacy</div>${privacy}</div></div>
  </div></div></div>`;

const tag = 'Settings · orden';
render(__dirname, {
  'order-1': ['Settings, más ordenado', 'Hoy son 47 opciones en una sola lista larga. Se agrupan según lo que uno viene a buscar, y las seis categorías tienen nombres de una palabra.', [
    col('A · Categorías', 'La portada entra en una pantalla. Cada categoría abre su página.', drawer('Settings', me + home() + logOut, { find: '' })),
    col('A · Dentro de una categoría', 'Pocas opciones, separadas con un título que dice de qué son.', drawer('Privacy', privacy, { back: true })),
    col('A · Buscar', 'Encuentra en todas las categorías, se cambia ahí mismo y dice dónde está.', found),
    col('B · Una lista con atajos', 'Todo sigue en una lista, en el orden nuevo. Los botones de arriba saltan a cada parte.', B)]],
  'order-1-desktop': ['Settings en desktop', 'La opción A en pantalla grande.', [desktop, '', '']],
  'order-1-index': ['Settings, el orden nuevo', 'Qué hay en cada categoría.', [index, '']],
}, { tag });
