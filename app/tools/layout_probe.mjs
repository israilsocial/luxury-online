// Layout probe: serves dist, opens the game at several phone sizes, checks the controls.
// Errors: a primary control outside the screen, two controls overlapping, sideways scroll.
// Warnings: a secondary control (links, Pause, Reset) below the fold, touch target under --min px, clipped text.
// Usage: node tools/layout_probe.mjs [--shots DIR] [--port N] [--min 40] [--games 0,1,2]   (0 = Timeless Diamonds, default all 0 to 8)     (needs `npm run build` first)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium, devices } = createRequire(import.meta.url)('@playwright/test');
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const port = arg('--port', '43971');
const shots = arg('--shots', '');
const minTarget = Number(arg('--min', '40'));
if (shots) mkdirSync(shots, { recursive: true });

const games = arg('--games', '0,1,2,3,4,5,6,7,8').split(',').map(Number);
const sizes = [[320, 544], [360, 640], [375, 667], [390, 844], [412, 915], [768, 1024]];
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: app, env: { ...process.env, GAME_PORT: port }, stdio: 'ignore' });
let bad = 0;
try {
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) break; } catch { await new Promise(r => setTimeout(r, 150)); }
  }
  const browser = await chromium.launch();
  for (const game of games) for (const [w, h] of sizes) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      localStorage.setItem('luxury-online.age.v2', 'adult');
      localStorage.setItem('luxury-online-guest-placeholder', '1');
      localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 5000, sound: false, music: false }));
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?pilot=off#game${game ? '-' + game : ''}`);
    await page.waitForSelector('.game[data-phase="ready"]', { timeout: 8000 });
    await page.waitForTimeout(600);
    const r = await page.evaluate(([minTarget, vw, vh]) => {
      const secondary = e => e.tagName === 'A' || ['pause', 'reset-balance'].includes(e.dataset.action);
      // vw and vh are the configured screen. innerWidth grows on a mobile viewport when content overflows.
      const name = e => e.getAttribute('aria-label') || e.dataset.action || e.textContent.trim().slice(0, 18) || e.className.toString().slice(0, 18);
      const els = [...document.querySelectorAll('.game button, .game a')].filter(e => {
        const s = getComputedStyle(e), b = e.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && b.width > 1 && b.height > 1;
      });
      const boxes = els.map(e => ({ e, n: name(e), b: e.getBoundingClientRect() }));
      const errors = [], warns = [];
      for (const { e, n, b } of boxes) {
        const where = `${n} (${Math.round(b.left)},${Math.round(b.top)} to ${Math.round(b.right)},${Math.round(b.bottom)}) screen ${vw}x${vh}`;
        if (b.left < -0.5 || b.right > vw + 0.5 || b.top < -0.5) errors.push(`outside screen: ${where}`);
        else if (b.bottom > vh + 0.5) (secondary(e) ? warns : errors).push(`${secondary(e) ? 'below the fold (scroll needed)' : 'outside screen'}: ${where}`);
        if (Math.min(b.width, b.height) < minTarget) warns.push(`small target: ${n} ${Math.round(b.width)}x${Math.round(b.height)}`);
        if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') warns.push(`clipped text: ${n}`);
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], c = boxes[j];
        if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
        const x = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left);
        const y = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top);
        if (x > 1 && y > 1) errors.push(`overlap: ${a.n} and ${c.n} (${Math.round(x)}x${Math.round(y)} px)`);
      }
      if (document.documentElement.scrollWidth > vw + 1) errors.push(`sideways scroll: page ${document.documentElement.scrollWidth} px wide, screen ${vw}`);
      return { n: boxes.length, errors, warns, docH: document.documentElement.scrollHeight };
    }, [minTarget, w, h]);
    if (shots) await page.screenshot({ path: `${shots}/layout-g${game}-${w}x${h}.png` });
    bad += r.errors.length;
    console.log(`game ${game}  ${w}x${h}  controls ${r.n}  errors ${r.errors.length}  warnings ${r.warns.length}  page height ${r.docH}`);
    r.errors.forEach(m => console.log('  !!', m));
    r.warns.slice(0, 8).forEach(m => console.log('  ..', m));
    await ctx.close();
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(bad ? `RESULT FAIL, ${bad} error(s)` : 'RESULT PASS, no errors (warnings are advice)');
process.exit(bad ? 1 : 0);
