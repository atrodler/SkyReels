// Text posts' backgrounds, round 9 (owner 2026-12-17): the dark and light colours were too colourful; they should
// still be colours, but all sober. On light backgrounds the author pill keeps its normal look (not darkened).
// Current vs A) muted (same hues, little colour) vs B) stone (greys with a hint of colour).
// Run: node docs/history/design/text-posts/round9.cjs → backgrounds-sober.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const { chromium } = require('playwright');

const OPTIONS = [
  { name: 'Now', note: 'Current colours', dark: [['Graphite', '#18191c'], ['Black', '#000000'], ['Navy', '#111a33'], ['Forest', '#11291f'], ['Plum', '#271633'], ['Wine', '#3a1420'], ['Cocoa', '#2e2119']],
    light: [['Paper', '#f3efe6'], ['White', '#ffffff'], ['Sky', '#d9e8fb'], ['Mint', '#d5f2e3'], ['Lilac', '#e6dcf7'], ['Blush', '#f9dce4'], ['Butter', '#fbefc4']] },
  { name: 'A · Muted', note: 'The same colours, with much less colour in them', dark: [['Graphite', '#18191c'], ['Black', '#000000'], ['Slate', '#1a2029'], ['Moss', '#1b231e'], ['Mauve', '#221d27'], ['Oxblood', '#2a1c1f'], ['Umber', '#26201b']],
    light: [['Paper', '#f3efe6'], ['White', '#ffffff'], ['Mist', '#e1e6ec'], ['Sage', '#e0e7df'], ['Heather', '#e6e1ea'], ['Rose', '#eee1e1'], ['Sand', '#eee6d6']] },
  { name: 'B · Stone', note: 'Greys with only a hint of colour', dark: [['Graphite', '#18191c'], ['Black', '#000000'], ['Steel', '#1b1e23'], ['Olive', '#1d201d'], ['Smoke', '#201e22'], ['Clay', '#231f1f'], ['Taupe', '#221f1c']],
    light: [['Paper', '#f3efe6'], ['White', '#ffffff'], ['Fog', '#eaecef'], ['Stone', '#e8eae5'], ['Ash', '#eae8ec'], ['Linen', '#efeae7'], ['Bone', '#efebe1']] },
];

const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const ink = (bg) => ((lum(bg) + 0.05) / (lum('#141414') + 0.05) > (lum('#f4f5f7') + 0.05) / (lum(bg) + 0.05) ? '#141414' : '#f4f5f7');

// The author line as the app draws it: avatar + the pill (`variant="content"`: black/25 glass, white letters) + time.
const tile = ([name, bg]) => {
  const c = ink(bg); const light = c === '#141414';
  return `<div class="tile" style="background:${bg}">
    <div class="words" style="color:${c}">Spent the morning fixing a missing comma. Coffee time ☕</div>
    <div class="author"><span class="av"></span><span class="pill">bob.mock.test</span><span class="time" style="color:${light ? 'rgba(20,20,20,.65)' : 'rgba(255,255,255,.6)'}">30m</span></div>
    <div class="name" style="color:${c}">${name}</div></div>`;
};
const html = `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700&display=swap" rel="stylesheet">
<style>
body{margin:0;background:#0b0b0c;color:#e5e7eb;font-family:Inter,sans-serif;padding:24px 28px;width:1010px}
h1{font-size:20px;margin:0 0 4px} .sub{color:#9ca3af;font-size:13px;margin-bottom:18px}
.opt{margin-bottom:26px} .opt h2{font-size:16px;margin:0 0 2px} .opt p{margin:0 0 10px;color:#9ca3af;font-size:12px}
.row{display:flex;gap:10px;margin-bottom:10px} .lab{width:44px;font-size:11px;color:#9ca3af;padding-top:6px;text-transform:uppercase;letter-spacing:.06em}
.tile{position:relative;width:122px;height:200px;border-radius:14px;overflow:hidden;border:1px solid rgba(255,255,255,.08)}
.words{position:absolute;left:10px;right:10px;top:16px;font-weight:600;font-size:15px;line-height:1.2}
.author{position:absolute;left:8px;bottom:26px;display:flex;align-items:center;gap:5px}
.av{width:18px;height:18px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#93c5fd,#2563eb);border:1px solid rgba(255,255,255,.2)}
.pill{height:16px;padding:0 6px;border-radius:99px;display:flex;align-items:center;font-size:8px;font-weight:700;color:#fff;background:rgba(0,0,0,.25);backdrop-filter:blur(12px);border:1px solid rgba(255,255,255,.1);text-shadow:0 1px 1px rgba(0,0,0,.05)}
.time{font-size:8px;font-weight:500}
.name{position:absolute;left:10px;bottom:7px;font-size:10px;font-weight:700;opacity:.75}
</style></head><body>
<h1>Text post backgrounds — sober colours</h1>
<div class="sub">Each tile: the post's words (black or white by themselves) and the author pill exactly as it is everywhere else — on light backgrounds it is no longer darkened.</div>
${OPTIONS.map((o) => `<div class="opt"><h2>${o.name}</h2><p>${o.note}</p>
<div class="row"><div class="lab">Dark</div>${o.dark.map(tile).join('')}</div>
<div class="row"><div class="lab">Light</div>${o.light.map(tile).join('')}</div></div>`).join('')}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 1066, height: 800 }, deviceScaleFactor: 2 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(__dirname, 'backgrounds-sober.png'), fullPage: true });
  await browser.close();
})();
