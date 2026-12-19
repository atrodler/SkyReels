// Mockups (2026-12-18): generic avatar, profile status notices, Settings by sign-in kind.
// Static HTML in the app's style (Tailwind CDN + the app's Inter), shot with Playwright.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const FONT = 'file://' + path.resolve(__dirname, '../../../../public/fonts/inter-latin-wght-normal.woff2');
const ic = {
  person: (c = 'currentColor', s = 1) => `<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="9" r="${4.2 * s}" fill="${c}"/><path d="M${12 - 7.5 * s} ${20.5}c0-${4 * s} ${3.4 * s}-${6.3 * s} ${7.5 * s}-${6.3 * s}s${7.5 * s} ${2.3 * s} ${7.5 * s} ${6.3 * s}" fill="${c}"/></svg>`,
  user: `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>`,
  chev: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>`,
  ext: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  eyeoff: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.5 7.5C4 9.2 2.5 12 2.5 12S6 18 12 18c1.6 0 3-.4 4.3-1"/></svg>`,
  ban: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3 4.5 6v6c0 4.5 3.2 7.7 7.5 9 4.3-1.3 7.5-4.5 7.5-9V6z"/><path d="m9 9 6 6M15 9l-6 6"/></svg>`,
  mute: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6"/></svg>`,
  butterfly: `<svg viewBox="0 0 24 24" width="18" height="18" fill="#3b82f6"><path d="M6.3 4.4C8.8 6.3 11.5 10 12 11.6c.5-1.6 3.2-5.3 5.7-7.2 1.8-1.3 4.8-2.4 4.8 1 0 .7-.4 5.6-.6 6.4-.8 2.8-3.6 3.5-6.1 3 4.4.8 5.5 3.3 3.1 5.7-4.6 4.7-6.6-1.2-7.1-2.7-.1-.3-.1-.4-.1-.3 0-.1 0 0-.1.3-.5 1.5-2.5 7.4-7.1 2.7-2.4-2.4-1.3-4.9 3.1-5.7-2.5.5-5.3-.2-6.1-3C1.9 11 1.5 6.1 1.5 5.4c0-3.4 3-2.3 4.8-1z"/></svg>`,
};
// Avatar options.
const AV = {
  A: (s) => `<div style="width:${s}px;height:${s}px" class="rounded-full bg-zinc-700 overflow-hidden flex items-end justify-center text-zinc-400"><div style="width:${s * 0.86}px;height:${s * 0.86}px">${ic.person('#a1a1aa', 1)}</div></div>`,
  B: (s) => `<div style="width:${s}px;height:${s}px" class="rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white/60"><div style="width:${s * 0.52}px;height:${s * 0.52}px">${ic.user}</div></div>`,
  C: (s) => `<div style="width:${s}px;height:${s}px;background:#0070ff" class="rounded-full overflow-hidden flex items-end justify-center"><div style="width:${s * 0.86}px;height:${s * 0.86}px">${ic.person('#fff', 1)}</div></div>`,
};
const page = (body, w) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com/3.4.16"></script>
<style>@font-face{font-family:Inter;src:url(${FONT}) format('woff2');font-weight:100 900}body{font-family:Inter,sans-serif;margin:0;background:#141414;color:#fff;padding:28px;width:${w}px}
.phone{width:360px;height:740px;border-radius:34px;overflow:hidden;position:relative;background:#000;border:1px solid rgba(255,255,255,.08)}
.t{font-size:20px;font-weight:800;margin:0 0 12px}.s{font-size:13px;color:#a1a1aa;margin:-6px 0 14px;line-height:1.35}</style></head><body>${body}</body></html>`;

// 1. Avatars: each option in the places it shows.
const avatarCol = (k, title, note) => `<div class="rounded-3xl bg-black border border-white/10 p-5" style="width:300px">
  <div class="t">${title}</div><div class="s">${note}</div>
  <div class="flex items-end gap-4 mb-5">${AV[k](88)}${AV[k](56)}${AV[k](40)}${AV[k](24)}</div>
  <div class="rounded-xl bg-white/5 border border-white/5 divide-y divide-white/5">
   ${['Sin foto', 'Otra persona'].map((n, i) => `<div class="flex items-center gap-2.5 px-3 h-[56px]">${i ? '<div class="w-10 h-10 rounded-full" style="background:linear-gradient(135deg,#f59e0b,#ef4444)"></div>' : AV[k](40)}<div class="flex-1"><div class="text-[13px] font-bold">${n}</div><div class="text-[11px] text-blue-400">@${i ? 'ana' : 'someone'}.bsky.social</div></div><div class="h-7 px-3 rounded-full bg-white text-black text-[11px] font-bold flex items-center">Follow</div></div>`).join('')}
  </div>
  <div class="mt-4 flex items-center gap-2 h-[30px] pl-[3px] pr-3 rounded-full bg-black/50 border border-white/10 w-max">${AV[k](24)}<span class="text-[12px] font-bold">someone</span><span class="text-[12px] text-green-400">.bsky.social</span></div>
</div>`;
const avatars = page(`<div class="text-[22px] font-black mb-1">Foto genérica para perfiles sin foto</div><div class="text-[14px] text-zinc-400 mb-5">La misma para todos, dibujada por la app (sin pedirla a otro sitio). Tamaños: perfil, tarjeta, listas, píldora del post.</div>
<div class="flex gap-5">${avatarCol('A', 'A · Silueta gris', 'Gris neutro, la silueta llena; discreta sobre el fondo negro.')}${avatarCol('B', 'B · Vidrio con contorno', 'Como los botones de la app: vidrio oscuro y el ícono de persona en línea.')}${avatarCol('C', 'C · Azul de Bluesky', 'La de la app oficial de Bluesky: azul con la silueta blanca.')}</div>`, 980);

// 2. Profile status: a profile with a notice.
const glow = (c) => `<div class="absolute inset-x-0 top-0 h-[300px]" style="background:radial-gradient(70% 90% at 25% 0%, ${c}, transparent 70%);opacity:.75"></div>`;
const header = (name, handle, stats = true, followBtn = 'Follow') => `
 <div class="absolute top-3 left-3 w-11 h-11 rounded-full bg-black/40 border border-white/10 backdrop-blur"></div>
 <div class="absolute top-[18px] left-1/2 -translate-x-1/2 h-[24px] px-2.5 rounded-full bg-black/50 border border-white/10 text-[12px] font-bold flex items-center">${handle}</div>
 <div class="relative pt-[66px] px-[25px]">
  <div class="flex items-start justify-between"><div class="text-[26px] font-black leading-tight mt-1">${name}</div>${AV.A(84)}</div>
  ${stats ? `<div class="mt-[-30px] w-[244px] h-[46px] rounded-xl bg-zinc-900/70 border border-white/15 grid grid-cols-3 text-center items-center"><div><div class="text-[14px] font-black">—</div><div class="text-[8px] text-zinc-400 font-bold">POSTS</div></div><div><div class="text-[14px] font-black">—</div><div class="text-[8px] text-zinc-400 font-bold">FOLLOWERS</div></div><div><div class="text-[14px] font-black">—</div><div class="text-[8px] text-zinc-400 font-bold">FOLLOWING</div></div></div>` : '<div class="h-[16px]"></div>'}
  ${followBtn ? `<div class="mt-3 flex gap-2"><div class="flex-1 h-[34px] rounded-full bg-white/10 border border-white/15 text-[13px] font-bold flex items-center justify-center">${followBtn}</div><div class="w-[34px] h-[34px] rounded-full bg-white/10 border border-white/15"></div></div>` : ''}
 </div>`;
const card = (icon, color, title, line, button) => `<div class="mx-4 mt-6 rounded-[22px] bg-white/[0.06] border border-white/10 backdrop-blur-xl p-5 flex flex-col items-center text-center gap-2">
  <div class="w-12 h-12 rounded-full flex items-center justify-center" style="background:${color}22;color:${color}">${icon}</div>
  <div class="text-[17px] font-black">${title}</div><div class="text-[12.5px] text-zinc-400 leading-snug max-w-[260px]">${line}</div>
  ${button ? `<div class="mt-2 h-10 px-6 rounded-full bg-white text-black text-[13px] font-bold flex items-center">${button}</div>` : ''}</div>`;
const tiles = `<div class="grid grid-cols-3 gap-1 px-1.5 mt-3">${[0, 1, 2, 3, 4, 5].map((i) => `<div class="rounded-xl h-[150px]" style="background:hsl(${190 + i * 20} 35% 32%)"></div>`).join('')}</div>`;
const pill = (text, color, action) => `<div class="mx-[25px] mt-3 h-[38px] rounded-xl flex items-center gap-2 px-3 text-[12.5px] font-bold" style="background:${color}1f;border:1px solid ${color}55;color:${color}">${ic.mute.replace('width="22" height="22"', 'width="16" height="16"')}<span class="flex-1">${text}</span><span class="h-[26px] px-3 rounded-full bg-white text-black text-[11.5px] flex items-center">${action}</span></div>`;
const phone = (label, inner) => `<div><div class="text-[15px] font-bold mb-2">${label}</div><div class="phone">${inner}</div></div>`;
const status = page(`<div class="text-[22px] font-black mb-1">Perfil: cuando la cuenta está desactivada, suspendida, bloqueada o silenciada</div><div class="text-[14px] text-zinc-400 mb-5">Una tarjeta de vidrio en lugar de los posts dice qué pasa y qué se puede hacer. Silenciada: los posts se ven, con una franja arriba.</div>
<div class="flex gap-5 flex-wrap" style="width:1900px">
${phone('1 · Desactivada', glow('#52525b') + header('pepe', '@pepe.bsky.social', false, '') + card(ic.moon, '#a1a1aa', 'This account is deactivated', 'Its owner turned it off for now. It may come back; its posts are hidden until then.'))}
${phone('2 · Suspendida', glow('#7f1d1d') + header('pepe', '@pepe.bsky.social', false, '') + card(ic.shield, '#f87171', 'This account is suspended', 'Bluesky\'s moderation took it down for breaking the rules. Its posts can\'t be seen.'))}
${phone('3 · La bloqueé yo', glow('#3f3f46') + header('Pepe Pérez', '@pepe.bsky.social', true, 'Unblock') + card(ic.ban, '#f87171', 'You blocked this account', 'You don\'t see each other\'s posts, and they can\'t reply to you or follow you.', 'Unblock'))}
${phone('4 · Me bloqueó', glow('#3f3f46') + header('Pepe Pérez', '@pepe.bsky.social', true, '') + card(ic.ban, '#a1a1aa', 'This account blocked you', 'You can\'t see its posts or interact with it.'))}
${phone('5 · Silenciada', glow('#155e75') + header('Pepe Pérez', '@pepe.bsky.social', true, 'Following') + pill('You muted this account', '#fbbf24', 'Unmute') + tiles)}
</div><div class="text-[13px] text-zinc-400 mt-4" style="width:1900px">Si la bloqueé o silencié con una lista de moderación, la línea dice "…by the list <i>Nombre</i>" y el botón abre esa lista. La tarjeta pequeña (al tocar un nombre) muestra lo mismo en tamaño chico.</div>`, 1960);

// 3. Settings by sign-in kind.
const row = (icon, label, sub, right, dim) => `<div class="flex items-center gap-3 px-3.5 h-[51px] ${dim ? 'opacity-45' : ''}"><div class="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-zinc-300 text-[13px]">${icon}</div><div class="flex-1 min-w-0"><div class="text-[13px] font-bold">${label}</div><div class="text-[10.5px] text-zinc-500 truncate">${sub}</div></div>${right}</div>`;
const chev = `<span class="text-zinc-500">${ic.chev}</span>`;
const sw = (on) => `<span class="w-9 h-[22px] rounded-full relative ${on ? 'bg-blue-500' : 'bg-white/15'}"><span class="absolute top-[3px] w-4 h-4 rounded-full bg-white" style="left:${on ? 17 : 3}px"></span></span>`;
const onBsky = `<span class="h-[22px] px-2 rounded-full bg-white/10 text-[10px] font-bold text-zinc-300 flex items-center gap-1">${ic.ext.replace('15', '11').replace('15', '11')}bsky.app</span>`;
const settings = (full) => `<div class="absolute inset-x-0 top-[44px] bottom-0 rounded-t-[35px] bg-[#0b0b0b] border-t border-white/10 px-3">
  <div class="w-9 h-1 rounded-full bg-white/20 mx-auto mt-2.5"></div>
  <div class="flex items-center justify-between px-2 mt-3"><div class="text-[19px] font-black">Settings</div><div class="h-8 px-4 rounded-full bg-white text-black text-[11px] font-black flex items-center">DONE</div></div>
  <div class="text-[10px] font-black tracking-widest text-zinc-500 mt-5 mb-2 px-2">ACCOUNT &amp; SECURITY</div>
  ${full ? '' : `<div class="rounded-xl bg-blue-500/10 border border-blue-500/25 p-3 mb-2 flex gap-2.5 items-start"><span class="mt-0.5">${ic.butterfly}</span><div class="text-[11.5px] leading-snug text-blue-100"><b>Signed in with Bluesky.</b> For your safety, Bluesky only lets its own app change these. The grey ones open bsky.app.</div></div>`}
  <div class="rounded-xl bg-white/[0.04] border border-white/5 divide-y divide-white/5">
   ${row('@', 'Change Handle', full ? 'alice.bsky.social' : 'alice.bsky.social · on bsky.app', full ? chev : onBsky, !full)}
   ${row('✉', 'Email', full ? 'a•••@gmail.com · verified' : 'a•••@gmail.com · verified', full ? chev : onBsky, !full)}
   ${row('⚿', 'Change Password', 'A code by email, then a new one', chev, false)}
   ${row('🔒', 'App Passwords', full ? '2 in use' : 'On bsky.app', full ? chev : onBsky, !full)}
   ${row('🔑', 'Two-Factor Authentication', full ? 'Email code when you sign in · On' : 'On · change it on bsky.app', full ? chev : onBsky, !full)}
   ${row('🎂', 'Birthday', 'Only you can see it', chev, false)}
   ${row('⇩', 'Export My Data', 'Posts, likes, follows (.car)', chev, false)}
  </div>
  <div class="text-[10px] font-black tracking-widest text-zinc-500 mt-5 mb-2 px-2">PRIVACY &amp; SAFETY · NEW</div>
  <div class="rounded-xl bg-white/[0.04] border border-white/5 divide-y divide-white/5">
   ${row('◌', 'Hide From Algorithmic Feeds', 'Ask feeds not to recommend your posts', sw(false), false)}
   ${row('💬', 'Chat Data', 'Export or delete your messages', chev, false)}
  </div>
  <div class="text-[10px] font-black tracking-widest text-zinc-500 mt-5 mb-2 px-2">DANGER ZONE</div>
  <div class="rounded-xl bg-white/[0.04] border border-white/5 divide-y divide-white/5">
   ${row('⏻', '<span class="text-red-400">Deactivate Account</span>', full ? 'Hide it for now; sign in to come back' : 'On bsky.app', full ? chev : onBsky, !full)}
   ${row('🗑', '<span class="text-red-400">Delete Account</span>', full ? 'A code by email, then your password' : 'On bsky.app', full ? chev : onBsky, !full)}
  </div></div>`;
const sets = page(`<div class="text-[22px] font-black mb-1">Settings según cómo se inició sesión</div><div class="text-[14px] text-zinc-400 mb-5" style="width:760px">Con la contraseña principal todo se hace dentro de la app. Con "Sign in with Bluesky" (o una contraseña de app) Bluesky no deja cambiar estas cosas desde otras apps: se ven en gris, con un aviso arriba, y abren bsky.app. Cambiar la contraseña funciona igual para todos (código por email). Abajo, las dos opciones de AT Protocol que faltaban.</div>
<div class="flex gap-6">${phone('A · Contraseña principal: todo en la app', settings(true))}${phone('B · Sign in with Bluesky / contraseña de app', settings(false))}</div>`, 800);

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [name, html, w] of [['avatars', avatars, 980], ['profile-status', status, 1960], ['settings-signin', sets, 800]]) {
    const p = await b.newPage({ viewport: { width: w + 56, height: 600 }, deviceScaleFactor: 1 });
    const tmp = path.join(__dirname, `_${name}.html`); fs.writeFileSync(tmp, html);
    await p.goto('file://' + tmp); await p.waitForTimeout(1500); fs.unlinkSync(tmp);
    await p.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true });
    await p.close();
  }
  await b.close();
})();
