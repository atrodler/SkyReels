// Views on my own posts (owner 2026-12-26), round 1: where the number goes. Run: node docs/history/design/post-views/round1.cjs
// The number is Bluesky's own estimate (`viewCount`, only sent to the post's author). People and numbers here are invented.
const K = require('../../../design/kit.cjs');
const { I, P, scene, topBar, homePill, glassBtn, bell, dock, page, actions, postInfo, shade, sheet, toggle, phone, col, render } = K;

const TEXT = 'Última luz sobre la sierra. Subimos a las 6 y valió la pena cada paso 🌄';
const header = topBar(homePill('Photos'));
const post = (info = {}, extra = '', column = actions({ likes: '142', comments: '18', reposts: '9' })) =>
  phone(page(`${scene('sunset')}${shade}${header}${column}${postInfo(P.me, TEXT, { time: '2h', social: '2,904 followers', check: false, ...info })}${extra}`) + dock(0));

const eye = (s = 13, sw = 2) => I('Eye', s, sw);
const a = post({ time: `2h <span class="mx-0.5 text-white/40">·</span> <span class="inline-flex items-center gap-1 font-bold text-white/90 align-[-1px]">${eye()}1.8K</span>` });
const b = post({ social: `2,904 followers</div> <div class="ml-1 inline-flex items-center gap-1.5 h-[24px] px-2.5 rounded-full bg-white/10 backdrop-blur text-[11px] font-bold">${eye(12)}1.8K views` });
const column = actions({ likes: '142', comments: '18', reposts: '9' }).replace('gap-[12px] z-20">',
  `gap-[12px] z-20"><div class="flex flex-col items-center gap-[2px] text-white">${eye(19)}<span class="text-[11px] font-bold">1.8K</span></div>`);
const c = post({}, '', column);

const tileBtn = (ic, t) => `<div class="flex-1 h-[60px] rounded-[16px] bg-white/[.05] border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold">${I(ic, 17)}${t}</div>`;
const mrow = (ic, t, red = '', right = '') => `<div class="flex items-center gap-3 px-4 h-[44px] text-[13px] font-semibold ${red}">${I(ic, 17, 1.75)}<span class="flex-1">${t}</span>${right}</div>`;
const group = (...rows) => `<div class="rounded-[16px] bg-white/[.05] border border-white/[.06] divide-y divide-white/[.05] mt-2.5">${rows.join('')}</div>`;
const d = post({}, sheet(`<div class="px-4 pt-4 pb-5">
  <div class="flex gap-2.5">${tileBtn('Languages', 'Translate')}${tileBtn('Clipboard', 'Copy text')}${tileBtn('EyeOff', 'Hide')}</div>
  ${group(mrow('Eye', 'Views', '', '<span class="text-[13px] font-black">1.8K</span>'))}
  ${group(mrow('Pin', 'Pin to profile'), mrow('MessageSquare', 'Who can reply', '', '<span class="text-zinc-500 text-[12px]">Everyone</span>'))}
  ${group(mrow('Trash2', 'Delete post', 'text-red-400'))}</div>`));

// What a tap on the number opens: Bluesky's own explanation and its on / off setting.
const info = post({ time: `2h <span class="mx-0.5 text-white/40">·</span> <span class="inline-flex items-center gap-1 font-bold text-white align-[-1px]">${eye()}1.8K</span>` }, sheet(`<div class="px-5 pt-5 pb-6">
  <div class="flex items-center gap-3.5"><span class="w-[48px] h-[48px] rounded-full bg-white/10 border border-white/10 flex items-center justify-center">${eye(22)}</span>
    <div><div class="text-[24px] leading-[26px] font-black tracking-tight">1,836</div><div class="text-[12px] text-zinc-400 font-semibold">views</div></div></div>
  <div class="text-[13px] leading-[19px] text-zinc-300 mt-4">About how many times people saw this post on Bluesky. Only you can see this number.</div>
  <div class="mt-4 rounded-[16px] bg-white/[.05] border border-white/[.06] flex items-center px-4 h-[50px] text-[13px] font-semibold"><span class="flex-1">Show views on my posts</span>${toggle(true)}</div></div>`));

// My profile's grid.
const stats = (likes, views, dark = '') => `<span class="absolute bottom-1.5 left-2 text-[10px] font-bold flex items-center gap-2 ${dark}"><span class="flex items-center gap-1">${I('Heart', 10, 2.5)}${likes}</span>${views ? `<span class="flex items-center gap-1">${eye(11, 2.4)}${views}</span>` : ''}</span>`;
const tile = (sc, likes, views, topRight = '') => `<div class="relative h-[164px] rounded-[12px] overflow-hidden">${scene(sc, 124, 164)}<div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent"></div>${stats(likes, views)}${topRight}</div>`;
const paper = (t, likes, views) => `<div class="relative h-[164px] rounded-[12px] overflow-hidden text-[#141414] p-2.5" style="background:linear-gradient(160deg,#fbf8f1,#ece6d9)"><div class="text-[26px] leading-[18px] font-black text-[#0e7490]">“</div><div class="text-[13px] font-extrabold leading-[16px] mt-0.5">${t}</div>${stats(likes, views, 'text-black/60')}</div>`;
const profileTop = topBar(`<span class="h-[26px] px-2.5 rounded-full bg-black/50 border border-white/10 text-[12px] font-bold flex items-center">${P.me.name}</span>`, { right: `<div class="flex gap-2">${glassBtn(I('Ellipsis', 19))}${bell()}</div>` });
const grid = phone(page(`<div class="absolute inset-x-[6px] top-[62px] grid grid-cols-3 gap-[4px]">
  ${tile('sunset', '142', '1.8K')}${tile('ocean', '64', '920')}${paper('La mejor cámara es la que llevás encima. Siempre.', '402', '5.1K')}
  ${tile('city', '38', '611')}${tile('forest', '21', '340')}${tile('snow', '210', '2.6K')}
  ${tile('desert', '96', '')}${tile('aurora', '980', '')}${tile('coffee', '57', '')}
  ${tile('ocean', '33', '')}${tile('sunset', '71', '')}${tile('city', '12', '')}</div>${profileTop}`) + dock(4));

render(__dirname, {
  'options-1': ['Vistas en mis posts', 'Solo en mis posts, y solo cuando Bluesky manda el número. En los posts de otras personas todo queda como hoy.', [
    col('A · Junto a la hora', 'Un ojo y el número al lado de "2h". No suma elementos ni mueve nada.', a),
    col('B · Pastilla propia', 'Al lado de la pastilla de seguidores, con la palabra "views".', b),
    col('C · En la columna', 'Arriba de los tres puntos, sin botón porque no es una acción.', c),
    col('D · Solo en el menú', 'El post queda igual; el número aparece al tocar los tres puntos.', d),
  ]],
  'options-2': ['Vistas: detalle y grilla', 'Dos agregados que combinan con cualquiera de las opciones.', [
    col('E · Al tocar el número', 'Número completo, qué significa y un interruptor para no verlo más.', info),
    col('F · En la grilla de mi perfil', 'Junto a los likes. Los posts viejos, sin dato, quedan como hoy.', grid),
  ]],
}, { tag: 'opciones · números inventados' });
