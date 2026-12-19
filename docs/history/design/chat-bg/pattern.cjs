// Makes the doodle tile for option F4 (lucide icons, white; tinted with CSS mask).
module.paths.unshift('/home/user/SkyReels/node_modules');
const R = require('react'); const S = require('react-dom/server'); const { icons } = require('lucide-react');
const names = ['Heart', 'Music', 'Camera', 'Star', 'MessageCircle', 'Smile', 'Film', 'Sparkles', 'Coffee', 'Moon', 'Zap', 'Headphones'];
const pos = [[14,12,-12],[78,8,10],[140,20,-6],[40,66,14],[110,70,-14],[168,82,8],[10,128,6],[72,132,-10],[136,140,12],[44,186,-8],[104,196,10],[166,184,-12]];
const inner = names.map((n, i) => {
  const svg = S.renderToStaticMarkup(R.createElement(icons[n], { size: 22, strokeWidth: 1.6, color: '#fff' }));
  const [x, y, r] = pos[i];
  return `<g transform="translate(${x} ${y}) rotate(${r} 11 11)">${svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`;
}).join('');
const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="220" viewBox="0 0 200 220" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
process.stdout.write('data:image/svg+xml;base64,' + Buffer.from(tile).toString('base64'));
