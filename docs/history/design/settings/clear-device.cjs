// Settings: clear what SkyReels keeps on this device (owner 2026-12-15, after "Video" got stuck in one browser
// and only Chrome's "Site settings → Clear & reset" fixed it).
// Run: node docs/history/design/settings/clear-device.cjs → clear-device.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 18, sw = 2, cls = '') => {
  if (!icons[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));
};

const W = 300, H = 640;
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#0f3b3a,#0b2a2a 45%,#050f10)"></div>`;
const drawer = (inner, sub = false) => `<div class="absolute inset-x-0 bottom-0 top-[34px] rounded-t-[35px] border-t border-white/15 bg-[#0a0a0a]/75 backdrop-blur-3xl overflow-hidden flex flex-col">
  <div class="flex justify-center pt-2"><span class="w-9 h-1 rounded-full bg-white/25"></span></div>
  <div class="flex items-center justify-between px-5 pt-3 pb-3">${sub ? `<div class="flex items-center gap-1.5"><span class="-ml-1.5 w-7 h-7 rounded-full flex items-center justify-center text-gray-300">${I('ChevronLeft', 20)}</span><span class="text-[17px] font-black">${sub}</span></div>` : '<span class="text-[19px] font-black">Settings</span>'}<span class="h-7 px-3.5 rounded-full bg-white text-black text-[10px] font-black flex items-center">DONE</span></div>
  <div class="flex-1 overflow-hidden px-3">${inner}</div></div>`;
const section = (title, icon, rows) => `<div class="flex items-center gap-1.5 px-2 pt-3 pb-2 text-[9.5px] font-black uppercase tracking-[0.15em] text-zinc-400">${I(icon, 11, 2.5, 'text-blue-400')}${title}</div>
  <div class="rounded-2xl bg-white/5 border border-white/10 divide-y divide-white/[0.06]">${rows.join('')}</div>`;
const row = (icon, label, desc, right = I('ChevronRight', 16, 2, 'text-zinc-500'), cls = '', hi = false) => `<div class="flex items-center gap-3 px-3 py-2.5 ${hi ? 'bg-blue-500/10 ring-1 ring-blue-400/50 rounded-2xl' : ''}">
  <span class="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center ${cls || 'text-zinc-300'}">${I(icon, 16)}</span>
  <div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold ${cls}">${label}</div>${desc ? `<div class="text-[10.5px] text-zinc-500 leading-tight mt-0.5">${desc}</div>` : ''}</div>${right}</div>`;
const toggleOff = `<span class="w-9 h-5 rounded-full bg-white/10 border border-white/15 relative"><span class="absolute left-0.5 top-0.5 w-3.5 h-3.5 rounded-full bg-white/80"></span></span>`;
const advanced = (rowNew) => section('Advanced & Danger Zone', 'Cpu', [
  row('MessagesSquare', 'Demo Messages', 'Fake chats to try the Messages page', toggleOff),
  row('Database', 'Internal App State', 'Your stored preferences'),
  rowNew,
  row('UserMinus', 'Deactivate Account', 'Opens on bsky.app', I('ExternalLink', 14, 2, 'text-zinc-500'), 'text-red-400'),
  row('Trash', 'Delete Account', 'Opens on bsky.app', I('ExternalLink', 14, 2, 'text-zinc-500'), 'text-red-400'),
]);
const listScreen = (rowNew) => drawer(`<div class="opacity-40">${section('Profile', 'User', [row('SquarePen', 'Edit Profile', 'Name, bio, picture and banner')])}</div>${advanced(rowNew)}`);
const phone = (inner, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[44px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;

// The dialog (same look as the composer's draft question).
const dialog = (title, l1, l2, action) => `<div class="absolute inset-0 bg-black/60 backdrop-blur-[3px] flex items-center justify-center"><div class="w-[272px] bg-zinc-900/90 backdrop-blur-3xl border border-red-400/25 rounded-3xl p-4 shadow-[0_20px_50px_rgba(0,0,0,.55),0_0_30px_rgba(239,68,68,0.12)]">
  <div class="flex items-center gap-3 mb-3.5"><div class="w-11 h-11 rounded-full bg-red-500/20 border border-red-500/30 flex items-center justify-center text-red-400 flex-shrink-0">${I('TriangleExclamationPoint', 20)}</div>
  <div><div class="text-[14px] font-bold leading-snug">${title}</div><div class="text-[11.5px] text-zinc-400 leading-snug">${l1}<br>${l2}</div></div></div>
  <div class="flex gap-2"><span class="flex-1 py-3 rounded-xl bg-white/10 text-white font-bold text-xs flex items-center justify-center">Cancel</span><span class="flex-1 py-3 rounded-xl bg-red-500/90 text-white font-bold text-xs flex items-center justify-center gap-1.5">${I('Eraser', 14)}${action}</span></div></div></div>`;

const ROW_A = row('Eraser', 'Clear Data on This Device', 'Fixes stuck feeds · you stay signed in', I('ChevronRight', 16, 2, 'text-zinc-500'), '', true);
const A1 = listScreen(ROW_A);
const A2 = listScreen(ROW_A) + dialog('Clear this device’s data?', 'Feeds and settings load again.', 'Your accounts stay signed in.', 'Clear');

// B · a page that shows what is kept, with ticks.
const tick = (on) => on ? `<span class="w-5 h-5 rounded-md bg-blue-500 flex items-center justify-center text-white">${I('Check', 13, 3.5)}</span>` : `<span class="w-5 h-5 rounded-md border-2 border-white/25"></span>`;
const ROW_B = row('HardDrive', 'Data on This Device', 'What SkyReels keeps here · clear it', I('ChevronRight', 16, 2, 'text-zinc-500'), '', true);
const item = (on, icon, label, detail) => `<div class="flex items-start gap-3 px-3 py-2.5">${tick(on)}<div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold flex items-center gap-1.5">${I(icon, 13, 2, 'text-zinc-400')}${label}</div><div class="text-[10.5px] text-zinc-500 leading-tight mt-0.5">${detail}</div></div></div>`;
const B = drawer(`<p class="px-2 pb-2.5 text-[11px] text-zinc-400 leading-snug">SkyReels keeps these on this phone to open faster. If something looks stuck, clear it: it loads again from Bluesky.</p>
  <div class="rounded-2xl bg-white/5 border border-white/10 divide-y divide-white/[0.06]">
  ${item(true, 'Layers', 'Saved feeds and posts', '2.4 MB · a copy to open quickly')}
  ${item(true, 'SlidersHorizontal', 'Settings of this device', 'Languages: Spanish · autoplay on · video fit')}
  ${item(true, 'MapPin', 'Place for Bluesky’s feeds', 'Buenos Aires, AR · asked to Bluesky again')}
  ${item(true, 'FingerprintPattern', 'Device ids', 'The random ids Bluesky’s app also sends')}
  ${item(false, 'Clock', 'Search history', '12 searches')}
  ${item(false, 'LogOut', 'Signed-in accounts', '2 accounts · you would sign in again')}</div>
  <div class="mt-3 py-3 rounded-xl bg-red-500/90 text-white font-bold text-xs flex items-center justify-center gap-1.5">${I('Eraser', 14)}Clear selected</div>`, 'Data on This Device');

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1250px] mt-1 mb-4 leading-snug">${t}</div>`;
const title = (t) => `<div class="text-[19px] font-black mt-6">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1360px]"><div class="text-[26px] font-black">Settings · clear what SkyReels keeps on this device</div>
${note('Like Chrome’s “Clear & reset” for the site, but from inside the app, and it works for the installed app too. A new row in “Advanced & Danger Zone” (marked in blue). The values on B are examples: the real page shows what this device really has.')}
${title('A · One row and a question')}
${note('Clears everything SkyReels keeps here except the sign-in; the app then starts again on its own.')}
<div class="flex gap-5">${phone(A1, 'A · The row', 'In Advanced, under Internal App State')}${phone(A2, 'A · The question', 'The same small dialog as the composer’s draft question')}</div>
${title('B · A page that shows what is kept')}
${note('Each thing with what it holds today (so we can see, for example, which languages were set), ticked to clear it. Search history and the sign-in are unticked unless you tick them.')}
<div class="flex gap-5">${phone(listScreen(ROW_B), 'B · The row', 'Opens a page')}${phone(B, 'B · The page', 'Tick what to clear; “Clear selected” asks first, like A')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1420, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'clear-device.png'), fullPage: true });
  await browser.close();
})();
