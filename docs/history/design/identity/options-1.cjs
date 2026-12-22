// Network identity drawer, round 1 (owner 2026-12-22: "me gusta bastante el actual"): the same look, with real data.
// Run: node docs/history/design/identity/options-1.cjs → options-1.png, options-1-cases.png
const K = require('../../../design/kit.cjs');
const { I, P, av, scene, topBar, col, render } = K;

const H = 800;
const phone = (inner) => `<div class="relative w-[390px] h-[${H}px] overflow-hidden rounded-[30px] border border-white/10 bg-black text-white flex-shrink-0 shadow-2xl">${scene('aurora')}${topBar('<span></span>')}
<div class="absolute inset-0 bg-black/60 backdrop-blur-sm z-40"></div>${inner}</div>`;
const drawer = (rows, { foot = federated(), over = '' } = {}) => phone(`<div class="absolute inset-x-0 bottom-0 z-50 rounded-t-[35px] bg-[#0a0a0a]/95 border-t border-white/10">
  <div class="absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full"></div>
  <div class="h-[60px] flex items-center justify-between px-6 border-b border-white/5"><div class="flex items-center gap-2">${I('Fingerprint', 18, 2, 'text-blue-500')}<span class="text-sm font-bold uppercase tracking-wider">Network Identity</span></div>
  <span class="text-[10px] font-bold px-3 py-1.5 rounded-lg border bg-white/5 text-gray-400 border-white/5">COPY ALL</span></div>
  <div class="px-5 pt-1">${rows.join('')}</div><div class="relative p-6 pt-2 pb-7">${foot}</div>${over}</div>`);
const federated = () => `<div class="w-full py-3 bg-white/5 border border-white/5 rounded-2xl flex items-center justify-center gap-2">${I('Globe', 14, 2, 'text-green-500')}<span class="text-xs font-bold text-gray-300 uppercase tracking-wide">Federated Network</span>${I('Info', 12, 2, 'text-gray-600')}</div>`;

const sub = (t, c = 'text-blue-400', ic = '') => `<div class="text-xs font-bold mt-0.5 truncate flex items-center gap-1.5 ${c}">${ic ? I(ic, 12, 2.5) : ''}<span class="truncate">${t}</span></div>`;
const row = (ic, title, value, s = '', { copy = true, mono = true, tone = 'text-gray-400', below = '', right = '' } = {}) => `<div class="border-b border-white/5 last:border-0 py-[14px]"><div class="flex items-center gap-4">
  <span class="w-10 h-10 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center flex-shrink-0 ${tone}">${I(ic, 20)}</span>
  <div class="flex-1 min-w-0"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-0.5">${title}</div><div class="text-sm font-medium text-gray-200 truncate ${mono ? 'mono' : ''}">${value}</div>${s}</div>
  ${right || (copy ? `<span class="w-10 h-10 flex items-center justify-center text-gray-500">${I('Copy', 18)}</span>` : '')}</div>${below}</div>`;
const fake = (t) => `<span class="inline-flex items-center ml-2 px-1.5 h-[16px] rounded bg-rose-500/20 text-rose-300 text-[9px] font-black uppercase tracking-wide align-middle" style="font-family:Inter">${t}</span>`;

const DID = 'did:plc:k4m7qd…x2v';
const did = row('Hash', 'Decentralized ID (DID)', DID, sub('Permanent: never changes', 'text-gray-500'));
const handle = row('AtSign', 'Handle', 'kai.photo', sub('Verified: the domain is theirs', 'text-blue-400', 'BadgeCheck'));
const server = row('Server', 'Personal Data Server (PDS)', 'morel.us-east.host.bsky.network', sub('Online · 48 ms · run by Bluesky', 'text-emerald-400', 'Activity'));
const created = row('Database', 'Account created', 'April 12, 2023', sub('3 years ago', 'text-blue-400'), { copy: false });

// B: what the public record of the account says happened, without the old handles.
const dot = (t, d, c = 'bg-blue-500', last = false) => `<div class="flex gap-3 ${last ? '' : 'pb-3'} relative"><span class="relative w-2 flex-shrink-0 flex justify-center"><span class="mt-[5px] w-2 h-2 rounded-full ${c} z-10"></span>${last ? '' : '<span class="absolute top-[9px] bottom-[-17px] w-px bg-white/10"></span>'}</span><span class="flex-1 text-[12px] text-gray-200 leading-[17px]">${t}</span><span class="text-[11px] text-gray-500 leading-[17px]">${d}</span></div>`;
const history = row('History', 'History', '3 changes since 2023', sub('Last one: handle, Mar 2026', 'text-blue-400'), { mono: false, right: `<span class="w-10 h-10 flex items-center justify-center text-gray-500">${I('ChevronUp', 18)}</span>`,
  below: `<div class="mt-3 ml-[56px] mr-2">${dot('Changed their handle', 'Mar 2026')}${dot('Moved to another server', 'Nov 2024', 'bg-emerald-500')}${dot('Started using their own domain', 'Aug 2023')}${dot('Account created', 'Apr 2023', 'bg-gray-500', true)}</div>` });

// C: one light at the top, and each row explains itself.
const summary = (ok, t, s) => `<div class="mt-3 mb-1 rounded-2xl border ${ok ? 'bg-emerald-500/[.07] border-emerald-500/20' : 'bg-amber-500/[.08] border-amber-500/25'} p-3 flex items-center gap-3"><span class="relative">${av(P.kai, 40)}<span class="absolute -right-1 -bottom-1 w-[18px] h-[18px] rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-400'} text-black flex items-center justify-center ring-2 ring-[#0c0c0d]">${I(ok ? 'Check' : 'TriangleAlert', 11, 3)}</span></span><div class="min-w-0"><div class="text-[13px] font-bold">${t}</div><div class="text-[11.5px] text-gray-400 leading-[15px] mt-0.5">${s}</div></div></div>`;
const help = (t) => `<div class="mt-2.5 ml-[56px] mr-2 text-[11.5px] leading-[16px] text-gray-400 border-l-2 border-blue-500/50 pl-2.5">${t}</div>`;
const serverOpen = row('Server', 'Personal Data Server (PDS)', 'morel.us-east.host.bsky.network', sub('Online · 48 ms · run by Bluesky', 'text-emerald-400', 'Activity'),
  { below: help('The computer where their posts, likes and follows are stored. They can move to another one and keep their followers.') });

const old = [
  row('Hash', 'Decentralized ID (DID)', `did:plc:did:plc:k4…${fake('wrong')}`),
  row('AtSign', 'Handle Resolution', 'kai.photo', sub('Hosted on kai.photo')),
  row('Server', 'Personal Data Server (PDS)', `pds.kai.photo${fake('guessed')}`, sub(`Status: Online (24ms)${fake('invented')}`, 'text-emerald-400')),
  row('Database', 'Data Repository', 'Signed & Authenticated', sub(`Created: October 25, 2023${fake('invented')}`)),
];
render(__dirname, {
  'options-1': ['Network identity', 'The look stays. What changes is that every line becomes real, and each option adds one thing on top of the one before.', [
    col('Today', 'In red, what is made up: the same date and "24ms" for everyone.', drawer(old)),
    col('A · Same drawer, real data', 'The true ID, server and date; the handle checked; the server really timed.', drawer([did, handle, server, created])),
    col('B · A + history', 'What changed and when, from the public record. Without their old handles.', drawer([did, handle, server, history])),
    col('C · A + a clear answer', 'On top, whether all is in order. A tap on a row says what it is.', drawer([summary(true, 'Everything checks out', 'The handle, the ID and the server all agree.'), did, handle, serverOpen, created])),
  ]],
  'options-1-cases': ['When something is different', 'The same rows for every option; only a colour and a few words change.', [
    col('Their own server', 'Not run by Bluesky.', drawer([did, handle, row('Server', 'Personal Data Server (PDS)', 'pds.kai.photo', sub('Online · 112 ms · independent', 'text-emerald-400', 'Activity')), created])),
    col('A Bluesky handle', 'No domain of their own.', drawer([did, row('AtSign', 'Handle', 'kaimendes.bsky.social', sub('Given by bsky.social', 'text-gray-400')), server, created])),
    col('The handle doesn’t match', 'The domain no longer points to them: could be an impersonator.', drawer([did, row('AtSign', 'Handle', 'kai.photo', sub('Not verified: points to someone else', 'text-amber-300', 'TriangleAlert'), { tone: 'text-amber-300' }), server, row('Database', 'Account created', 'December 17, 2026', sub('5 days ago', 'text-amber-300'), { copy: false })])),
    col('Can’t be checked', 'The server doesn’t answer, or there is no connection.', drawer([did, handle, row('Server', 'Personal Data Server (PDS)', 'pds.kai.photo', sub('Not answering now', 'text-rose-400', 'WifiOff'), { tone: 'text-rose-400' }), created])),
  ]],
}, { tag: 'SkyReels · round 1' });
