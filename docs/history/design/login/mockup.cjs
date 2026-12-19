// Login: where the "Sign in with Bluesky" button goes. Draws three options over the real login screen.
// Run (with `npx vite preview --host 127.0.0.1 --port 4317` serving a build): node docs/history/design/login/mockup.cjs
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const { chromium } = require('playwright');

// Bluesky's butterfly (its public logo, as other atproto apps use it on their sign-in buttons).
const fly = (size, color) => `<svg width="${size}" height="${size * 530 / 600}" viewBox="0 0 600 530" fill="${color}"><path d="m135.72 44.03c66.496 49.921 138.02 151.14 164.28 205.46 26.262-54.316 97.782-155.54 164.28-205.46 47.98-36.021 125.72-63.892 125.72 24.795 0 17.712-10.155 148.79-16.111 170.07-20.703 73.984-96.144 92.854-163.25 81.433 117.3 19.964 147.14 86.092 82.697 152.22-122.39 125.59-175.91-31.511-189.63-71.766-2.514-7.3797-3.6904-10.832-3.7077-7.8964-0.0174-2.9357-1.1937 0.51669-3.7077 7.8964-13.714 40.255-67.233 197.36-189.63 71.766-64.444-66.128-34.605-132.26 82.697-152.22-67.108 11.421-142.55-7.4491-163.25-81.433-5.9562-21.282-16.111-152.36-16.111-170.07 0-88.687 77.742-60.816 125.72-24.795z"/></svg>`;

const OPTIONS = {
  // A: an "or" line and a glass button the width of Sign In.
  A: `<div style="display:flex;align-items:center;gap:12px;margin-top:20px;color:rgba(255,255,255,0.3);font-size:10px;font-weight:800;letter-spacing:0.2em;text-transform:uppercase">
        <div style="flex:1;height:1px;background:rgba(255,255,255,0.1)"></div>or<div style="flex:1;height:1px;background:rgba(255,255,255,0.1)"></div></div>
      <div style="margin-top:16px;height:56px;border-radius:16px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:center;gap:10px;color:#fff;font-weight:800;font-size:15px">${fly(20, '#0085ff')}Sign in with Bluesky</div>`,
  // B: a small blue pill under Sign In.
  B: `<div style="display:flex;justify-content:center;margin-top:18px"><div style="height:40px;padding:0 18px;border-radius:999px;background:#0085ff;display:flex;align-items:center;gap:8px;color:#fff;font-weight:800;font-size:13px;box-shadow:0 8px 24px rgba(0,133,255,0.35)">${fly(16, '#fff')}Sign in with Bluesky</div></div>`,
  // C: a round butterfly button beside Sign In.
  C: null,
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const [name, html] of Object.entries(OPTIONS)) {
    await page.goto('http://127.0.0.1:4317/');
    const signIn = page.getByRole('button', { name: 'Sign In' }).first();
    await signIn.waitFor();
    await signIn.evaluate((button, { html, round }) => {
      if (round) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:10px;margin-top:16px';
        button.parentNode.insertBefore(row, button);
        button.classList.remove('mt-4');
        button.style.flex = '1';
        row.appendChild(button);
        const fly = document.createElement('div');
        fly.style.cssText = 'width:56px;height:56px;border-radius:16px;background:#0085ff;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 24px rgba(0,133,255,0.35);flex-shrink:0';
        fly.innerHTML = round;
        row.appendChild(fly);
      } else {
        button.insertAdjacentHTML('afterend', html);
      }
    }, { html, round: html ? null : fly(24, '#fff') });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(__dirname, `option-${name}.png`) });
  }
  await browser.close();
})();
