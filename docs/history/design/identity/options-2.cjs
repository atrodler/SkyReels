// Network identity drawer, round 2 (owner 2026-12-22: likes B; better? certain signs when something is wrong? is the
// "Federated network" button needed?).
// Run: node docs/history/design/identity/options-2.cjs → options-2.png, options-2-signals.png, options-2-footer.png
const K = require('../../../design/kit.cjs');
const { I, scene, topBar, col, render } = K;

const phoneOf = (H) => (inner) => `<div class="relative w-[390px] h-[${H}px] overflow-hidden rounded-[30px] border border-white/10 bg-black text-white flex-shrink-0 shadow-2xl">${scene('aurora')}${topBar('<span></span>')}
<div class="absolute inset-0 bg-black/60 backdrop-blur-sm z-40"></div>${inner}</div>`;
const drawer = (rows, { foot = slim(), H = 800 } = {}) => phoneOf(H)(`<div class="absolute inset-x-0 bottom-0 z-50 rounded-t-[35px] bg-[#0a0a0a]/95 border-t border-white/10">
  <div class="absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full"></div>
  <div class="h-[60px] flex items-center justify-between px-6 border-b border-white/5"><div class="flex items-center gap-2">${I('Fingerprint', 18, 2, 'text-blue-500')}<span class="text-sm font-bold uppercase tracking-wider">Network Identity</span></div>
  <span class="text-[10px] font-bold px-3 py-1.5 rounded-lg border bg-white/5 text-gray-400 border-white/5">COPY ALL</span></div>
  <div class="px-5 pt-1">${rows.join('')}</div>${foot}</div>`);

// ── The sign on each row's icon: what was checked and how it went.
const SIGN = { ok: ['bg-emerald-500 text-black', 'Check'], warn: ['bg-amber-400 text-black', 'TriangleAlert'], bad: ['bg-rose-500 text-white', 'X'], none: ['bg-zinc-600 text-white', 'Minus'] };
const sign = (s) => s ? `<span class="absolute -right-1 -bottom-1 w-4 h-4 rounded-full ${SIGN[s][0]} flex items-center justify-center ring-2 ring-[#0a0a0a]">${I(SIGN[s][1], 9, 4)}</span>` : '';
const TONE = { ok: 'text-emerald-400', warn: 'text-amber-300', bad: 'text-rose-400', none: 'text-gray-500', info: 'text-blue-400' };
const row = (ic, title, value, sub, s, { right = 'Copy', small = false, mono = true, below = '' } = {}) => `<div class="border-b border-white/5 last:border-0 py-[13px]"><div class="flex items-center gap-4">
  <span class="relative w-10 h-10 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center flex-shrink-0 text-gray-400">${I(ic, 20)}${sign(s)}</span>
  <div class="flex-1 min-w-0"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-0.5">${title}</div><div class="${small ? 'text-[12.5px] leading-5 tracking-[-.02em]' : 'text-sm'} font-medium text-gray-200 truncate ${mono ? 'mono' : ''}">${value}</div>
  <div class="text-xs font-bold mt-0.5 ${TONE[sub[1] || s || 'info']}">${sub[0]}</div></div>
  ${right ? `<span class="w-8 h-10 flex items-center justify-center text-gray-500">${I(right, 18)}</span>` : ''}</div>${below}</div>`;

const did = row('Hash', 'Decentralized ID (DID)', 'did:plc:k4m7qdr…t5wx2v', ['Active account'], 'ok');
const handle = row('AtSign', 'Handle', 'kai.photo', ['The domain is theirs'], 'ok');
const server = row('Server', 'Personal Data Server (PDS)', 'morel.us-east.host.bsky.network', ['Online · 48 ms · run by Bluesky'], 'ok', { small: true });
const dot = (t, d, c = 'bg-blue-500', last = false, dc = 'text-gray-500') => `<div class="flex gap-3 ${last ? '' : 'pb-3'}"><span class="relative w-2 flex-shrink-0 flex justify-center"><span class="mt-[5px] w-2 h-2 rounded-full ${c} z-10"></span>${last ? '' : '<span class="absolute top-[9px] bottom-[-17px] w-px bg-white/10"></span>'}</span><span class="flex-1 text-[12px] text-gray-200 leading-[17px]">${t}</span><span class="text-[11px] ${dc} leading-[17px]">${d}</span></div>`;
const line = (...d) => `<div class="mt-3 ml-[56px] mr-2">${d.join('')}</div>`;
const hist = (open) => row('History', 'History', 'Created April 12, 2023', ['3 changes · last one Mar 2026', 'info'], '', { mono: false, right: open ? 'ChevronUp' : 'ChevronDown',
  below: open ? line(dot('Changed their handle', 'Mar 2026'), dot('Moved to an independent server', 'Nov 2024', 'bg-emerald-500'), dot('Started using their own domain', 'Aug 2023'), dot('Account created', 'Apr 2023', 'bg-gray-500', true)) : '' });
/** Only when something is wrong: what it is, in plain words. */
const strip = (s, t, x) => `<div class="mt-3 mb-1 rounded-2xl border ${s === 'bad' ? 'bg-rose-500/[.08] border-rose-500/25' : 'bg-amber-500/[.07] border-amber-500/20'} px-3.5 py-3 flex gap-3"><span class="${TONE[s]} mt-px">${I(s === 'bad' ? 'ShieldAlert' : 'TriangleAlert', 17)}</span><div><div class="text-[13px] font-bold leading-[18px]">${t}</div><div class="text-[11.5px] text-gray-400 leading-[16px] mt-0.5">${x}</div></div></div>`;

// ── Footers
const slim = (t = 'Checked just now', c = 'text-emerald-400', ic = 'ShieldCheck') => `<div class="mx-6 mt-1 mb-6 pt-3 border-t border-white/5 flex items-center text-[11.5px] font-semibold text-gray-500"><span class="flex items-center gap-1.5 ${c}">${I(ic, 13)}</span><span class="ml-1.5">${t}</span><span class="ml-2 text-gray-400">${I('RefreshCw', 12, 2.5)}</span><span class="flex-1"></span><span class="flex items-center gap-1.5 text-gray-400">What is this?${I('Info', 12)}</span></div>`;
const fed = `<div class="p-6 pt-2 pb-7"><div class="w-full py-3 bg-white/5 border border-white/5 rounded-2xl flex items-center justify-center gap-2">${I('Globe', 14, 2, 'text-green-500')}<span class="text-xs font-bold text-gray-300 uppercase tracking-wide">Federated Network</span>${I('Info', 12, 2, 'text-gray-600')}</div></div>`;
const record = `<div class="p-6 pt-2 pb-7"><div class="w-full py-3 bg-white/5 border border-white/5 rounded-2xl flex items-center justify-center gap-2">${I('ScrollText', 14, 2, 'text-blue-400')}<span class="text-xs font-bold text-gray-300 uppercase tracking-wide">See the public record</span>${I('ArrowUpRight', 13, 2.5, 'text-gray-500')}</div></div>`;
const about = `<div class="absolute left-5 right-5 bottom-[58px] z-10 rounded-2xl bg-[#1a1a1a] border border-white/10 p-4 shadow-2xl"><div class="flex gap-3"><span class="w-8 h-8 rounded-lg bg-green-500/10 text-green-400 flex items-center justify-center flex-shrink-0">${I('Globe', 16)}</span><div class="text-[11.5px] leading-[17px] text-gray-400"><div class="text-[12.5px] font-bold text-white mb-0.5">An open network</div>Their account isn’t tied to one company: the ID is permanent, and they can change handle or server and keep their followers.<div class="mt-2 pt-2 border-t border-white/5 flex items-center gap-1.5 text-blue-400 font-bold">See the public record${I('ArrowUpRight', 12, 2.5)}</div></div></div></div>`;

const newHist = row('History', 'History', 'Created December 17, 2026', ['5 days ago · 2 changes since', 'warn'], 'warn', { mono: false, right: 'ChevronUp', below: line(dot('Changed their handle', 'Yesterday', 'bg-amber-400', false, 'text-amber-300'), dot('Changed their handle', '3 days ago', 'bg-amber-400', false, 'text-amber-300'), dot('Account created', '5 days ago', 'bg-gray-500', true, 'text-amber-300')) });

// ── The signals, by how sure they are.
const list = (s, title, note, rows) => `<div class="rounded-[24px] bg-[#0a0a0a] border border-white/10 px-5 pt-4 pb-2"><div class="flex items-center gap-2 mb-1"><span class="w-5 h-5 rounded-full ${SIGN[s][0]} flex items-center justify-center">${I(SIGN[s][1], 11, 3.5)}</span><span class="text-[14px] font-bold">${title}</span></div><div class="text-[11.5px] text-gray-400 leading-[16px] mb-1">${note}</div>${rows.join('')}</div>`;

render(__dirname, {
  'options-2': ['Network identity: B, improved', 'Each row says with a small sign whether it was checked and how it went. Nothing extra on top when all is well; a clear notice only when it isn’t. The server’s name fits whole.', [
    col('1 · All in order', 'The history starts closed: the drawer is as short as today’s.', drawer([did, handle, server, hist(false)])),
    col('2 · History open', 'A tap on the row. Old handles are never shown.', drawer([did, handle, row('Server', 'Personal Data Server (PDS)', 'pds.kai.photo', ['Online · 112 ms · independent'], 'ok'), hist(true)])),
    col('3 · Something is wrong', 'Certain: the domain was asked and it names another account.', drawer([strip('bad', 'This handle isn’t theirs', 'kai.photo belongs to another account, so this may not be who it says it is.'), did, row('AtSign', 'Handle', 'kai.photo', ['Belongs to another account'], 'bad'), server, hist(false)], { foot: slim('Checked just now', 'text-rose-400', 'ShieldAlert') })),
    col('4 · Worth a look', 'True, but not proof of anything: said as a fact, in amber.', drawer([did, row('AtSign', 'Handle', 'kaimendes-official.bsky.social', ['Given by bsky.social', 'none'], 'ok', { small: true }), server, newHist], { foot: slim('Checked just now', 'text-amber-300', 'ShieldQuestionMark') })),
  ]],
  'options-2-signals': ['What each sign means', 'Red only for what can be proven. When it can’t be known, it says so in grey instead of guessing.', [
    col('Certain', '', list('bad', 'Something is wrong', 'Asked at the source; the answer says no.', [
      row('AtSign', 'Handle', 'kai.photo', ['Belongs to another account'], 'bad', { right: '' }),
      row('Hash', 'Decentralized ID (DID)', 'did:plc:k4m7qdr…t5wx2v', ['Suspended by its server'], 'bad', { right: '' }),
      row('Flag', 'Bluesky’s moderation', 'Impersonation', ['Label put by Bluesky'], 'bad', { right: '', mono: false }),
    ])),
    col('Facts to weigh', '', list('warn', 'Worth a look', 'All true, but honest accounts do it too.', [
      row('History', 'History', 'Created 5 days ago', ['New account (under 30 days)'], 'warn', { right: '', mono: false }),
      row('AtSign', 'Handle', 'kai.photo', ['Changed 2 days ago'], 'warn', { right: '' }),
      row('AtSign', 'Handle', 'kai.photo', ['The domain points nowhere now'], 'warn', { right: '' }),
    ])),
    col('Unknown', '', list('none', 'Couldn’t be checked', 'No connection, or no answer: never shown as their fault.', [
      row('AtSign', 'Handle', 'kai.photo', ['Couldn’t check it now'], 'none', { right: 'RefreshCw' }),
      row('Server', 'Personal Data Server (PDS)', 'pds.kai.photo', ['No answer'], 'none', { right: 'RefreshCw' }),
      row('History', 'History', 'Created April 12, 2023', ['This kind of ID keeps no history'], 'none', { right: '', mono: false }),
    ])),
  ]],
  'options-2-footer': ['The bottom button', '"Federated network" says the same for everyone, so it takes the best spot without telling anything about this person.', [
    col('Today', 'A big button for a fixed text.', drawer([server, hist(false)], { foot: fed, H: 420 })),
    col('F1 · A thin line (recommended)', 'When it was checked, a way to check again, and the explanation for who wants it.', drawer([server, hist(false)], { H: 420 })),
    col('F1, after "What is this?"', 'The same explanation as today, and the way to the public record.', drawer([server, hist(false)], { foot: about + slim(), H: 420 })),
    col('F2 · A button that does something', 'Opens this account’s public record on the web.', drawer([server, hist(false)], { foot: record, H: 420 })),
  ]],
}, { tag: 'SkyReels · round 2' });
// options-2-signals.png and options-2-footer.png were then cropped at the bottom (empty space).
