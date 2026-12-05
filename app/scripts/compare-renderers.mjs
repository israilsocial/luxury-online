import { chromium, devices } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const output = resolve(process.argv[2] ?? '../docs/design-qa/timeless-pixi');
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const report = [];
try {
  for (const renderer of ['canvas2d', 'pixi-webgl']) {
    const page = await browser.newPage({ ...devices['Pixel 7'] });
    await page.addInitScript(() => { Math.random = () => .9995; });
    const url = pathToFileURL(resolve('dist/index.html'));
    if (renderer === 'canvas2d') url.searchParams.set('renderer', 'canvas2d');
    url.hash = 'game';
    await page.goto(url.href);
    await page.getByLabel('Date of birth').fill('1990-01-01');
    await page.getByRole('button', { name: 'Verify age' }).click();
    await page.getByRole('button', { name: 'Continue as Guest' }).click();
    const cabinet = page.locator(`.game[data-renderer="${renderer}"]`);
    await cabinet.waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await cabinet.screenshot({ path: resolve(output, `${renderer}-idle.png`) });
    const spin = page.getByRole('button', { name: 'Spin', exact: true });
    await spin.click();
    await page.waitForFunction(() => document.querySelector('#result')?.textContent?.includes('points'));
    const result = await page.locator('#result').innerText();
    await cabinet.screenshot({ path: resolve(output, `${renderer}-win.png`) });
    const gaps = await page.evaluate(async () => {
      const intervals = [];
      for (let round = 0; round < 8; round++) {
        await new Promise(resolve => setTimeout(resolve, 820));
        document.querySelector('[data-action="spin"]').click();
        await new Promise(resolve => {
          let previous;
          function frame(now) {
            const spinning = document.querySelector('.game')?.dataset.phase;
            if (spinning !== 'spinning' && spinning !== 'stopping') {
              resolve();
              return;
            }
            if (previous !== undefined) intervals.push(now - previous);
            previous = now;
            requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
        });
      }
      return intervals;
    });
    gaps.sort((a, b) => a - b);
    if (!gaps.length) throw new Error('No spin frames collected for ' + renderer);
    const graphicsDriver = renderer === 'pixi-webgl' ? await cabinet.locator('canvas').evaluate(canvas => {
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    }) : undefined;
    report.push({
      renderer,
      result,
      viewport: page.viewportSize(),
      graphicsDriver,
      sampledIntervals: gaps.length,
      medianMs: gaps[Math.floor(gaps.length / 2)],
      p95Ms: gaps[Math.floor(gaps.length * .95)],
      framesAbove20ms: gaps.filter(ms => ms > 20).length,
    });
    await page.close();
  }
} finally {
  await browser.close();
}
if (report[0].result !== report[1].result) throw new Error('Deterministic payouts differ');
await writeFile(resolve(output, 'browser-timing.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
