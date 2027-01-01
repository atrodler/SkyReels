// Network Status → Services: what the lines say (owner 2027-01-01: they read as a percentage). Run: node docs/history/design/network-status/services-1.cjs
const K = require('../../../design/kit.cjs');
const { I, col, render } = K;
const G = '#22a55a', W = '#e0a106', R = '#f87171';
// Example: three quick ones (the owner's own numbers), a slow one and one that doesn't answer.
const ALL = [['Server', 'Your server', 'bsky.network', 774], ['Search', 'Feeds and search', 'AppView', 480], ['Waypoints', 'Relay', 'joins every server', 620], ['IdCard', 'Accounts', 'plc.directory', 1720], ['Radio', 'Live data', 'Jetstream', null]];
const colour = (ms) => ms === null ? R : ms > 1500 ? W : G;
const word = (ms) => ms === null ? 'No answer' : ms > 1500 ? 'Slow' : 'Fast';
const number = (ms) => ms === null ? 'No answer' : `${ms.toLocaleString('en')} ms`;
const tile = (ic) => `<span class="w-8 h-8 shrink-0 rounded-[10px] border border-white/10 bg-white/[.05] flex items-center justify-center text-zinc-200">${I(ic, 15)}</span>`;
const answer = (ms, t = number(ms)) => `<span class="ml-auto shrink-0 text-[12.5px] font-semibold ${ms === null ? 'text-red-400' : 'text-white'}">${t}</span>`;
const row = ([ic, name, where, ms], line, right = answer(ms)) => `<div class="flex items-center gap-[11px] py-[7px]">${tile(ic)}<div class="flex-1 min-w-0"><div class="flex items-baseline gap-[7px]"><b class="text-[13.5px] font-semibold text-white whitespace-nowrap">${name}</b><span class="text-[11px] text-zinc-500 truncate">${where}</span>${right}</div>${line}</div></div>`;
const card = (rows, foot = '') => `<div class="rounded-[18px] border border-white/[.08] bg-white/[.045] p-3.5"><div class="flex items-baseline justify-between mb-2"><h3 class="text-[13.5px] font-bold text-white">Services</h3><span class="text-[11.5px] text-zinc-500">4 of 5 answering</span></div>${rows.join('')}${foot}</div>`;
const dot = (at, c, big = 8) => `<span class="absolute rounded-full" style="left:${at}%;top:50%;width:${big}px;height:${big}px;margin:-${big / 2}px;background:${c}"></span>`;
const track = (inner, style = 'background:rgb(255 255 255/.09)') => `<div class="relative h-0.5 mt-[9px] mr-1 rounded-full" style="${style}">${inner}</div>`;
const fill = (at, c) => `<span class="absolute inset-y-0 left-0 rounded-full" style="width:${at}%;background:${c}"></span>`;
const on2s = (ms) => Math.min(100, ms / 20);

const now = card(ALL.map((s) => row(s, track(s[3] === null ? '' : fill(s[3] / 18.92, colour(s[3])) + dot(s[3] / 18.92, colour(s[3]))))));
const a = card(ALL.map((s) => row(s, track((s[3] === null ? '' : fill(on2s(s[3]), colour(s[3])) + dot(on2s(s[3]), colour(s[3]))) + '<span class="absolute w-px h-[8px] -top-[3px] bg-white/40" style="left:75%"></span>'))),
  '<div class="relative ml-[43px] mr-1 h-4 mt-0.5 text-[10px] text-zinc-500"><span class="absolute left-0">0</span><span class="absolute left-1/2 -translate-x-1/2">1 s</span><span class="absolute left-[75%] -translate-x-1/2 text-zinc-300">slow</span><span class="absolute right-0">2 s</span></div>');
const zones = `background:linear-gradient(90deg,${G}88 0 50%,${W}88 75%,${R}88 100%)`;
const b = card(ALL.map((s) => row(s, track(s[3] === null ? '' : `<span class="absolute rounded-full bg-white" style="left:${on2s(s[3])}%;top:50%;width:10px;height:10px;margin:-5px;box-shadow:0 0 0 3px #101514"></span>`, s[3] === null ? undefined : zones))),
  '<div class="flex justify-between ml-[43px] mr-1 mt-0.5 text-[10px] text-zinc-500"><span>Fast</span><span>Slow</span></div>');
const c = card(ALL.map(([ic, name, where, ms]) => `<div class="flex items-center gap-[11px] py-[7px]">${tile('Smartphone')}<div class="flex-1 min-w-0"><div class="flex items-baseline gap-[7px]"><b class="text-[13.5px] font-semibold text-white whitespace-nowrap">${name}</b><span class="text-[11px] text-zinc-500 truncate">${where}</span>${answer(ms)}</div>
  <div class="relative flex items-center h-[8px] mt-[6px]">${ms === null
    ? `<span class="w-[38%] h-0.5 rounded-full" style="background:${R}"></span><span class="flex-1 flex justify-center" style="color:${R}">${I('X', 12, 3)}</span><span class="w-[38%] border-t-2 border-dashed border-white/15"></span>`
    : `<span class="w-full h-0.5 rounded-full" style="background:${colour(ms)}"></span>${dot(0, colour(ms))}${dot(100, colour(ms))}`}</div></div>${tile(ic)}</div>`));
const bars = (ms) => { const n = ms === null ? 0 : ms < 600 ? 4 : ms < 1000 ? 3 : ms < 1500 ? 2 : 1; return `<span class="flex items-end gap-[2.5px] h-4">${[5, 8, 12, 16].map((h, i) => `<span class="w-[4px] rounded-[1.5px]" style="height:${h}px;background:${i < n ? colour(ms) : 'rgb(255 255 255/.13)'}"></span>`).join('')}</span>`; };
const plain = ([ic, name, where, ms], right) => `<div class="flex items-center gap-[11px] py-[7px]">${tile(ic)}<div class="flex-1 min-w-0"><b class="block text-[13.5px] leading-tight font-semibold text-white">${name}</b><span class="text-[11px] text-zinc-500">${where}</span></div>${right}</div>`;
const d = card(ALL.map((s) => plain(s, `<span class="text-[12.5px] font-semibold ${s[3] === null ? 'text-red-400' : 'text-white'}">${number(s[3])}</span>${bars(s[3])}`)));
const e = card(ALL.map((s) => plain(s, `${s[3] === null ? '' : `<span class="text-[12px] text-zinc-400">${number(s[3])}</span>`}<span class="h-[22px] px-2.5 rounded-full text-[11px] font-bold flex items-center" style="color:${colour(s[3])};background:${colour(s[3])}22">${word(s[3])}</span>`)));
const two = (x, t, sub, y) => `<div class="h-[306px]">${x}</div><div class="h-9"></div><div class="text-[15px] font-black text-white mb-1">${t}</div><div class="text-[12px] leading-[1.45] text-zinc-400 mb-4 min-h-[52px]">${sub}</div>${y}`;
render(__dirname, { 'services-1': ['Services: what the line says', 'Same five services in every option. Example numbers: one slow, one not answering.', [
  col('Now', 'The line ends a little past the slowest answer, so it looks like a percentage.', two(now, 'C · Connection', 'From your device to the service. A whole line means connected; a broken one, no answer. Its length says nothing else.', c)),
  col('A · Same look, fixed scale', 'Always 0 to 2 seconds, with the numbers written below and a mark where “slow” begins.', two(a, 'D · Signal bars', 'Like a phone’s signal: more bars, faster. No line.', d)),
  col('B · Fast to slow', 'No filled part: only a marker on a scale from green to red, with its ends named.', two(b, 'E · Words', 'No drawing: the time and a word.', e)),
]] }, { tag: 'mockup · round 1' });
