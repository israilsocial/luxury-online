// Install PlayCanvas in a tools directory, then pass its package path to this script.
// Example: node scripts/bake-diamond-reflection.mjs <tools>/node_modules/playcanvas
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

if (!process.argv[2]) throw new Error('Pass the path to the PlayCanvas package.');
const engine = resolve(process.argv[2], 'build/playcanvas/src/index.js');
const { outputFiles } = await build({
  stdin: {
    contents: `import { Application, createShaderFromCode, drawQuadWithShader } from ${JSON.stringify(engine)};
      Object.assign(window, { Application, createShaderFromCode, drawQuadWithShader });`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  minify: true,
});
const jewel = await readFile(new URL('../src/timeless-jewel.webp', import.meta.url));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: outputFiles[0].text });
  const encoded = await page.evaluate(async ({ maskUrl }) => {
    const width = 180;
    const height = 82;
    const frameCount = 12;
    const columns = 4;
    const surface = Object.assign(document.createElement('canvas'), { width, height });
    const spriteSheet = Object.assign(document.createElement('canvas'), {
      width: (width + 2) * columns, height: (height + 2) * Math.ceil(frameCount / columns),
    });
    const frame = Object.assign(document.createElement('canvas'), { width, height });
    const context = frame.getContext('2d');
    const sheetContext = spriteSheet.getContext('2d');
    const mask = new Image();
    mask.src = maskUrl;
    await mask.decode();
    const app = new window.Application(surface, {
      graphicsDeviceOptions: { alpha: true, antialias: false, preserveDrawingBuffer: true },
    });
    const device = app.graphicsDevice;
    const shader = window.createShaderFromCode(device, `
      attribute vec2 vertex_position;
      varying vec2 uv;
      void main(void) {
        uv = vec2(vertex_position.x, -vertex_position.y) * .5 + .5;
        gl_Position = vec4(vertex_position, 0.0, 1.0);
      }
    `, `
      precision mediump float;
      varying vec2 uv;
      uniform float sweep;
      void main(void) {
        vec2 p = uv - vec2(.5, .43);
        float facet = floor((atan(p.y * .7, p.x) + 3.14159) * 1.91);
        float heading = facet * .5236;
        vec3 normal = normalize(vec3(cos(heading) * .68, sin(heading) * .72, 1.0));
        vec3 light = normalize(vec3(sweep * 1.8 - .9, -.55, 1.0));
        float facing = pow(max(dot(normal, light), 0.0), 6.0);
        float diagonal = uv.x + (uv.y - .5) * .42 - mix(-.18, 1.18, sweep);
        float beam = exp(-diagonal * diagonal * 155.0);
        float rim = exp(-abs(diagonal) * 36.0);
        float intensity = (beam * facing * .67 + rim * .16) * sin(sweep * 3.14159);
        gl_FragColor = vec4(.61, .88, 1.0, intensity);
      }
    `, 'TimelessDiamondReflection');
    const progress = device.scope.resolve('sweep');
    for (let i = 0; i < frameCount; i++) {
      progress.setValue(i / (frameCount - 1));
      window.drawQuadWithShader(device, null, shader);
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = 'source-over';
      context.drawImage(surface, 0, 0);
      context.globalCompositeOperation = 'destination-in';
      context.drawImage(mask, 0, 0, width, height);
      sheetContext.drawImage(frame, i % columns * (width + 2) + 1, Math.floor(i / columns) * (height + 2) + 1);
    }
    app.destroy();
    return spriteSheet.toDataURL('image/webp', .91).split(',')[1];
  }, { maskUrl: 'data:image/webp;base64,' + jewel.toString('base64') });
  await writeFile(new URL('../src/timeless-reflection.webp', import.meta.url), Buffer.from(encoded, 'base64'));
} finally {
  await browser.close();
}
