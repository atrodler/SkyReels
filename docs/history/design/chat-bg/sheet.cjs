// Chat background options: shots of the real chat (tests/zz-chatbg, deleted after) on one sheet.
// Run: node docs/history/design/chat-bg/sheet.cjs [minimal|styles|s2|s6] → options.png / options-minimal.png / options-styles.png / options-s2.png / options-s6.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs'); const path = require('path'); const { chromium } = require('playwright');
const D = __dirname;
const MINIMAL = process.argv[2] === 'minimal';
const STYLES = process.argv[2] === 'styles';
const S2BG = process.argv[2] === 's2';
const S6G = process.argv[2] === 's6';
const OPTIONS = S6G ? [
  ['g1', 'G1 · Su color / mi azul', 'Su color arriba y el azul de tus mensajes abajo; en el medio, negro. Cada uno "en su lado" de la pantalla.'],
  ['g2', 'G2 · Su color / violeta', 'Su color arriba y violeta abajo. Más cálido y nocturno.'],
  ['g3', 'G3 · Su color / su opuesto', 'Abajo, el color opuesto al suyo (para este naranja, un verde agua). Cada chat tendría su propia pareja de colores.'],
  ['g4', 'G4 · Cielo continuo', 'Un solo degradé de arriba a abajo, sin negro en el medio: de su color, pasando por magenta, a azul profundo.'],
  ['g5', 'G5 · Como G1, más suave', 'Los mismos colores que G1, a dos tercios de intensidad.'],
  ['g6', 'G6 · Esquinas', 'Su color en la esquina de arriba a la izquierda (su lado) y azul en la de abajo a la derecha (el tuyo), en diagonal.'],
] : S2BG ? [
  ['t1', 'T1 · El de testing', 'Sin globos + el fondo que está hoy en testing: luz de su color arriba y un toque azul a la derecha.'],
  ['t2', 'T2 · Solo arriba, más suave', 'La misma luz de arriba, más ancha y más tenue, sin el azul.'],
  ['t3', 'T3 · Atardecer', 'Su color baja en línea recta desde arriba y se apaga a mitad de pantalla. Sin manchas redondas.'],
  ['t4', 'T4 · Desde abajo', 'La luz sale de donde escribís, detrás de la caja de mensaje, y se apaga hacia arriba.'],
  ['t5', 'T5 · Dos lados', 'Su color del lado izquierdo (donde están sus mensajes) y azul del derecho (los tuyos). Acompaña el estilo sin globos.'],
  ['t6', 'T6 · Sus palabras con color', 'La luz de arriba de testing y, además, sus mensajes en un tono claro de su color en vez de gris.'],
] : STYLES ? [
  ['now', 'Ahora', 'Como referencia.'],
  ['s1', 'S1 · Blanco y negro', 'Sin brillos ni bordes. Mis mensajes blancos con letra negra, los suyos gris oscuro. Lo más limpio y elegante, estilo Apple.'],
  ['s2', 'S2 · Sin globos', 'Como un guion o una transcripción: solo texto, los suyos en gris a la izquierda y los míos en blanco a la derecha, con aire entre bloques.'],
  ['s3', 'S3 · Papel', 'El chat en color papel crema con mensajes blancos y negros, como una carta. Un contraste fuerte con el resto de la app, que es negra.'],
  ['s4', 'S4 · Tono sobre tono', 'Todo el chat en un tono oscuro de su color, mis mensajes en su color pleno. Cada conversación tiene su propio color, sin degradés.'],
  ['s5', 'S5 · Editorial', 'Letra serif grande, globos casi cuadrados con borde fino, mis mensajes en marfil. Como una revista.'],
  ['s6', 'S6 · Mono', 'Letra monoespaciada, globos rectos con una rayita: de su color en los suyos y blanca en los míos. Técnico y sobrio.'],
] : MINIMAL ? [
  ['now', 'Ahora', 'Como referencia.'],
  ['m1', 'M1 · Negro y una línea', 'Negro puro. Su color aparece solo en una línea finísima bajo el encabezado.'],
  ['m2', 'M2 · Grafito cálido', 'Un casi-negro apenas cálido, liso, sin nada más. Como papel oscuro.'],
  ['m3', 'M3 · Monograma', 'Su inicial enorme en letra serif, solo el contorno, finísimo y de su color. Como la marca de una casa de moda.'],
  ['m4', 'M4 · Grilla fina', 'Líneas de 1 px casi invisibles formando una cuadrícula, como un plano de arquitectura.'],
  ['m5', 'M5 · Lomo', 'Negro, con una franja vertical de 2 px de su color en el borde izquierdo, como el lomo de un libro.'],
  ['m6', 'M6 · Marco', 'Un marco fino de su color alrededor de la conversación, con las esquinas redondeadas.'],
] : [

  ['now', 'Ahora', 'Un brillo del color de su foto arriba y uno azul a la derecha. El resto, negro.'],
  ['f1', 'F1 · Aurora', 'Manchas grandes y difusas de su color, azul y violeta. En la app se moverían muy despacio, como una aurora.'],
  ['f2', 'F2 · Su foto', 'Su foto de perfil enorme y desenfocada detrás de todo, oscureciéndose hacia abajo. Cada chat se ve distinto.'],
  ['f3', 'F3 · Puntos', 'Una grilla de puntitos de su color que se desvanece hacia abajo. Hace juego con el "tirar para actualizar".'],
  ['f4', 'F4 · Dibujitos', 'Un patrón suave de íconos (corazones, música, cámara, estrellas...) teñido con su color, estilo WhatsApp.'],
  ['f5', 'F5 · Degradé con grano', 'Su color arriba a la izquierda, violeta y azul abajo a la derecha, con textura de película.'],
  ['f6', 'F6 · Luces', 'Círculos de luz desenfocados de su color y azul, como luces de noche fuera de foco.'],
];
const img = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(D, f + '.png')).toString('base64');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;background:#111;color:#fff;font-family:Inter,system-ui,sans-serif;padding:40px}
h1{font-size:34px;margin:0 0 6px} p.lead{color:#9ca3af;font-size:15px;margin:0 0 28px;max-width:1500px}
.grid{display:grid;grid-template-columns:repeat(4,330px);gap:28px}
.card h2{font-size:18px;margin:10px 0 4px} .card p{font-size:13px;color:#9ca3af;margin:0;line-height:1.4}
.card img{width:330px;border-radius:22px;border:1px solid rgba(255,255,255,.12);display:block}
</style></head><body>
<h1>${S6G ? 'Chat Mono (S6) · degradé de dos colores' : S2BG ? 'Chat sin globos (S2) · fondos' : STYLES ? 'Chat · estilos completos' : 'Chat · opciones de fondo' + (MINIMAL ? ' · minimalistas' : '')}</h1>
<p class="lead">Capturas del chat real en un teléfono de 390 px. Para comparar, todas usan la misma foto de ejemplo (tonos de atardecer); en la app el color sale de la foto de cada persona. ${S6G ? 'Todas con el estilo S6 (Mono); un color arriba y otro abajo.' : S2BG ? 'Todas con el estilo S2 (sin globos).' : STYLES ? 'Acá cambia todo el chat: mensajes, letra y fondo.' : 'Los mensajes no cambian, solo el fondo.'}</p>
<div class="grid">${OPTIONS.map(([f, t, n]) => `<div class="card"><img src="${img(f)}"><h2>${t}</h2><p>${n}</p></div>`).join('')}</div>
</body></html>`;
(async () => {
  const file = path.join(D, 'sheet.html'); fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1520, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto('file://' + file); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(D, S6G ? 'options-s6.png' : S2BG ? 'options-s2.png' : STYLES ? 'options-styles.png' : MINIMAL ? 'options-minimal.png' : 'options.png'), fullPage: true });
  await browser.close(); fs.unlinkSync(file);
})();
