// Final design: Settings (docs/specs/settings.md). Run: node docs/design/settings/final.cjs
const K = require('../kit.cjs');
const { I, P, scene, topBar, homePill, dock, page, phone, col, render, toggle } = K;

const behind = page(`${scene('forest')}${topBar(homePill('Photos'))}`) + dock(0);
const sheetOf = (inner) => `<div class="absolute inset-0 bg-black/55 backdrop-blur-sm z-40"></div>
  <div class="absolute inset-x-0 bottom-0 top-[70px] rounded-t-[28px] bg-[#0e1313]/95 backdrop-blur-2xl border-t border-white/10 z-50 overflow-hidden">
  <div class="w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5"></div>
  <div class="flex justify-between items-center px-6 pt-4"><span class="text-[20px] font-black">Settings</span><span class="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-black tracking-wide flex items-center">DONE</span></div>
  <div class="mx-4 mt-4 h-[42px] rounded-[14px] bg-white/[.04] border border-white/10 flex items-center gap-2.5 px-3.5 text-[14px] text-zinc-500">${I('Search', 15)}Search preferences...</div>
  <div class="px-3 pt-1">${inner}</div></div>`;
const sec = (ic, t, c = 'text-blue-400') => `<div class="flex items-center gap-1.5 px-2 pt-5 pb-2 text-[10px] font-black tracking-[.2em] ${c}">${I(ic, 12)}<span class="text-zinc-400">${t.toUpperCase()}</span></div>`;
const grp = (rows) => `<div class="rounded-[18px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06] overflow-hidden">${rows.join('')}</div>`;
const chev = I('ChevronRight', 15, 2, 'text-zinc-600');
const r = (ic, t, sub = '', right = chev, red = false) => `<div class="flex items-center gap-3 px-3.5 min-h-[52px] py-2"><span class="w-8 h-8 rounded-[10px] ${red ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-white/[.06] border-white/10 text-zinc-300'} border flex items-center justify-center flex-shrink-0">${I(ic, 15)}</span>
  <div class="flex-1 min-w-0"><div class="text-[14px] font-bold ${red ? 'text-red-400' : ''}">${t}</div>${sub ? `<div class="text-[11px] text-zinc-500 truncate">${sub}</div>` : ''}</div>${right}</div>`;
const chip = (t) => `<span class="flex items-center gap-1 text-zinc-500"><span class="h-[22px] px-2 rounded-md bg-blue-500/10 border border-blue-500/30 text-blue-300 text-[11px] font-bold flex items-center">${t}</span>${I('ChevronDown', 13)}</span>`;

const top = phone(behind + sheetOf(`${sec('Shield', 'Account & Security')}${grp([r('PenLine', 'Edit Profile', 'Name, bio, picture and banner'), r('AtSign', 'Change Handle', '@' + P.me.handle), r('Mail', 'Email', 'Confirm or change it'), r('KeyRound', 'Change Password', 'With a code sent to your email'), r('Lock', 'App Passwords', 'Passwords for other apps'), r('ShieldCheck', 'Two-Factor Authentication', 'Email code when you sign in'), r('Cake', 'Birthday', 'Only you can see it'), r('Download', 'Export My Data', 'All your posts, likes and follows (.car file)')])}
  ${sec('EyeOff', 'Privacy & Safety')}${grp([r('Funnel', 'Content Filters', 'Adult content and labels · 4 hidden'), r('VolumeX', 'Muted Words & Tags', '2 muted'), r('EyeOff', 'Hidden Posts', '1 hidden')])}`));

const middle = phone(behind + sheetOf(`${sec('LayoutDashboard', 'Content & Display')}${grp([r('ListOrdered', 'Reply Order', 'In the comments of a post', chip('Hot')), r('MessageSquare', 'Hide Replies', 'Following feed', toggle(false)), r('Repeat', 'Hide Reposts', 'Following feed', toggle(false)), r('Quote', 'Hide Quote Posts', 'Following feed', toggle(false)),
  r('Type', 'Text Posts Style', 'Sans · Inter'), r('AlignLeft', 'Hide Text-Only Posts', 'Only photos and videos in the feed', toggle(true)), r('Play', 'Autoplay Videos', 'Off: tap a video to play it', toggle(true)), r('Vibrate', 'Haptic Feedback', 'Vibration on likes and long presses (Android)', toggle(true)), r('Languages', 'Languages', 'English, Español'), r('Sparkles', 'Interests', 'Topics for suggestions')])}`));

// In-app Notifications: the name (with ›) opens its page of every kind; the switch at the right is separate.
const inApp = `<div class="flex items-center gap-3 px-3.5 min-h-[52px] py-2"><span class="w-8 h-8 rounded-[10px] bg-white/[.06] border border-white/10 text-zinc-300 border flex items-center justify-center flex-shrink-0">${I('Bell', 15)}</span>
  <div class="flex-1 min-w-0"><div class="text-[14px] font-bold flex items-center gap-0.5">In-app Notifications${I('ChevronRight', 15, 2.5, 'text-zinc-500')}</div><div class="text-[11px] text-zinc-500 truncate">Likes, replies, follows, messages…</div></div>${toggle(true)}</div>`;
const bottom = phone(behind + sheetOf(`${sec('Bell', 'Notifications')}${grp([inApp, r('Smartphone', 'Push Notifications', 'Phone alerts, per kind'), r('BellRing', 'Post Subscriptions', 'Accounts whose posts notify you')])}
  ${sec('Cpu', 'Advanced & Danger Zone')}${grp([r('Database', 'Internal App State', 'Your stored preferences'), r('UserX', 'Deactivate Account', 'Hide everything until you come back', chev, true), r('Trash2', 'Delete Account', 'For good, with a code by email', chev, true)])}
  <div class="mt-4 h-[46px] rounded-[16px] bg-red-500/[.06] border border-red-500/30 text-red-400 text-[14px] font-bold flex items-center justify-center gap-2">${I('LogOut', 16)}Log Out</div>
  <div class="text-center mt-5 text-[9px] mono tracking-[.4em] text-zinc-600">SKYREELS V1.0</div><div class="text-center text-[8px] font-black tracking-[.2em] text-blue-500/40 mt-1">AT PROTOCOL FEDERATED</div>`));

render(__dirname, {
  settings: ['Settings', 'One drawer from the side menu (Settings at its bottom): a search box, then sections. Rows are Settings cards: an icon tile, the name, a short line; on the right a toggle, a choice (blue chip) or › to a page of its own.', [
    col('Account and privacy', 'Account & Security, Privacy & Safety.', top),
    col('Content & Display', 'Feed options, Text Posts, autoplay, languages.', middle),
    col('Notifications and the end', 'In-app Notifications › (every kind on its page) with its own switch; push; Advanced & Danger Zone in red.', bottom),
  ]],
});
