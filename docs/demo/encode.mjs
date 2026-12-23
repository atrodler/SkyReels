// Draws a montage page picture by picture and makes the video (60 pictures a second).
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/** `html` has window.setup(data) and window.render(picture). `every` > 1: only some pictures and no video, for checking. */
export async function encode({ html, data, total, dir, outFile, every = 1, first = 0 }) {
  if (first === 0) fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--disable-lcd-text', '--allow-file-access-from-files'] });
  const jobs = []; for (let f = first; f < total; f += every) jobs.push(f);
  const WORKERS = 4, size = Math.ceil(jobs.length / WORKERS);
  await Promise.all([...Array(WORKERS).keys()].map(async (w) => {
    const page = await (await browser.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
    await page.goto(new URL('./' + html, import.meta.url).href); await page.evaluate((t) => window.setup(t), data); await page.evaluate(() => document.fonts.load('800 40px Inter'));
    const cdp = await page.context().newCDPSession(page);
    for (const f of jobs.slice(w * size, (w + 1) * size)) {
      await page.evaluate((n) => window.render(n), f);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96 });
      fs.writeFileSync(path.join(dir, String(f).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'));
    }
  }));
  await browser.close();
  if (every === 1) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', path.join(dir, '%05d.jpg'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-map_metadata', '-1', '-movflags', '+faststart', outFile]);
}
