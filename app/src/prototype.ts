import 'pixi.js/unsafe-eval';
import { autoDetectRenderer, Container, Graphics, ImageSource, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { gsap } from 'gsap';
import title from '../assets/timeless-cabinet-logo.webp';
import reflectionAtlas from './timeless-reflection.webp';
import atlas from './timeless-atlas.webp';
import prism from '../assets/timeless-prism.svg';
import rankJ from '../assets/timeless-rank-j.svg';
import rankQ from '../assets/timeless-rank-q.svg';
import rankK from '../assets/timeless-rank-k.svg';
import rankA from '../assets/timeless-rank-a.svg';
import wild from '../assets/timeless-wild.webp';
import { cascadeClearProgress, cascadeProgress, preloadCabinetArt, reelDuration, reelStart, reelTravel } from './cabinet.ts';
import type { Prototype, ReelBox } from './prototype-api.ts';
import { createCabinetLights, createLightAtlas, createLightPool, createQualityController, createReelSmearAtlas } from './pixi-vfx.ts';
import { createWinAccents } from './ember-win.ts';
import embeddedArt from 'embedded-cabinet-art';

// Frames of the original 1536 × 1024 artwork, with room for the soft edges.
const frames = [
  [67, 72, 402, 412], [557, 112, 413, 352], [1085, 81, 373, 405],
  [50, 632, 434, 305], [566, 567, 408, 395], [1046, 588, 447, 360],
];
const assetSize = 96;

async function prepareStockCabinet(art: typeof embeddedArt[number]) {
  const atlas = document.createElement('canvas');
  atlas.width = (assetSize + 2) * art.symbols.length;
  atlas.height = assetSize + 2;
  const context = atlas.getContext('2d')!;
  await Promise.all([
    preloadCabinetArt([art.title, art.symbols[5], art.background]),
    ...art.symbols.map(async (url, id) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      context.drawImage(image, id * (assetSize + 2) + 1, 1, assetSize, assetSize);
    }),
  ]);
  const source = new ImageSource({ resource: atlas, scaleMode: 'linear' });
  return {
    title: art.title,
    background: art.background,
    jewel: art.symbols[5],
    textures: art.symbols.map((_, id) => new Texture({
      source, frame: new Rectangle(id * (assetSize + 2) + 1, 1, assetSize, assetSize),
    })),
  };
}

async function create(): Promise<Prototype> {
  const sheet = new Image();
  sheet.src = atlas;
  const wordmarkImage = new Image();
  wordmarkImage.src = title;
  const extraSymbols = [prism, rankJ, rankQ, rankK, rankA, wild].map(url => {
    const image = new Image();
    image.src = url;
    return image;
  });
  const reflectionImage = new Image();
  reflectionImage.src = reflectionAtlas;
  const [stock] = await Promise.all([
    Promise.all(embeddedArt.map(prepareStockCabinet)), sheet.decode(), wordmarkImage.decode(), ...extraSymbols.map(image => image.decode()),
    reflectionImage.decode().catch(() => undefined),
  ]);
  const renderer = await autoDetectRenderer({
    preference: ['webgl'], width: 1, height: 1, backgroundAlpha: 0, antialias: false,
  });
  // Keep the batch small for Android WebView drivers.
  renderer.limits.maxBatchableTextures = Math.min(4, renderer.limits.maxBatchableTextures);
  const canvas = renderer.canvas as HTMLCanvasElement;
  canvas.className = 'game-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const source = new ImageSource({ resource: sheet, scaleMode: 'linear' });
  const wordmarkTexture = new Texture({ source: new ImageSource({ resource: wordmarkImage, scaleMode: 'linear' }) });
  const reflectionSource = reflectionImage.naturalWidth
    ? new ImageSource({ resource: reflectionImage, scaleMode: 'linear' }) : undefined;
  // Twelve padded frames from scripts/bake-diamond-reflection.mjs.
  const reflectionFrames = reflectionSource ? Array.from({ length: 12 }, (_, i) => new Texture({
    source: reflectionSource, frame: new Rectangle(i % 4 * 182 + 1, Math.floor(i / 4) * 84 + 1, 180, 82),
  })) : [];
  const symbols = frames.map(([x, y, w, h]) => new Texture({ source, frame: new Rectangle(x, y, w, h) }));
  for (const image of extraSymbols) symbols.push(new Texture({ source: new ImageSource({ resource: image, scaleMode: 'linear' }) }));
  const blurred = createReelSmearAtlas(sheet, frames);
  const lightAtlas = createLightAtlas();
  const pool = createLightPool(lightAtlas, 5 * 3 * 2);
  const adaptiveQuality = createQualityController();
  const accents = await createWinAccents().catch(error => {
    console.warn('Ember win accents unavailable.', error);
    return undefined;
  });
  let failed = false;
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    failed = true;
  });
  canvas.addEventListener('webglcontextrestored', () => { failed = false; });

  return {
    art(index) { return index === 0 ? { title, jewel: title } : stock[index - 1]; },
    onRestore(callback) { canvas.addEventListener('webglcontextrestored', callback); },
    mount(backdrop, state, art) {
      if (failed) return;
      const { cols, rows, index } = art;
      const timeless = index === 0;
      const reelArt = timeless ? symbols : stock[index - 1].textures;
      const ease = timeless ? reelTravel : (t: number) => t * t * (3 - 2 * t);
      const stage = new Container();
      const lights = new Container();
      const reelLayer = new Container();
      const mask = new Graphics();
      const highlights = new Graphics();
      const traces = new Graphics();
      const base = new Sprite();
      const rewardLayer = new Sprite();
      const header = timeless ? new Sprite({ texture: wordmarkTexture, label: 'Timeless Diamonds logo' }) : undefined;
      const diamondReflection = header && reflectionFrames.length && !state.reduced
        ? new Sprite({ texture: reflectionFrames[0], blendMode: 'add', label: 'Diamond facet reflection' }) : undefined;
      const wallet = new Text({
        resolution: 2,
        style: { fontFamily: ['Inter', 'sans-serif'], fontWeight: '700', fontSize: 16, fill: 0xfff9ed },
      });
      wallet.anchor.set(.5);
      stage.addChild(base);
      if (header) stage.addChild(header);
      stage.addChild(lights);
      if (diamondReflection) stage.addChild(diamondReflection);
      stage.addChild(reelLayer, mask, wallet, rewardLayer);
      reelLayer.mask = mask;
      reelLayer.addChild(highlights);
      const winners = new Set(state.winners.flat());
      const quality = adaptiveQuality.level();
      const strips = state.roll?.columns ?? Array.from({ length: cols }, (_, column) =>
        state.grid.filter((_, cell) => cell % cols === column));
      const dropColumns = state.drop ? strips.map((_, column) =>
        state.drop!.falls.filter(fall => fall.column === column).sort((a, b) => a.to - b.to)) : undefined;
      const sprites = strips.map(strip => strip.map(id => {
        const sprite = new Sprite(reelArt[id]);
        sprite.anchor.set(.5);
        reelLayer.addChild(sprite);
        return { sprite, id };
      }));
      // Gold frames ride on their symbols: an outline with the multiplier in a red pill.
      const goldOf = (x: number, y: number) => state.roll ? (y < rows ? state.gold?.[y * cols + x] ?? 0 : 0)
        : state.drop ? dropColumns?.[x][y]?.gold ?? 0 : state.gold?.[y * cols + x] ?? 0;
      const marks = sprites.flatMap((column, x) => column.flatMap((_, y) => {
        const value = goldOf(x, y);
        if (!value) return [];
        const node = new Container();
        const frame = new Graphics();
        const pill = new Graphics();
        const label = new Text({ text: '×' + value, resolution: 2, style: { fontFamily: ['Inter', 'sans-serif'], fontWeight: '900', fontSize: 14, fill: 0xffffff } });
        label.anchor.set(.5);
        node.addChild(frame, pill, label);
        reelLayer.addChild(node);
        return [{ node, frame, pill, label, x, y, size: '' }];
      }));
      const effects = timeless ? createCabinetLights(lightAtlas, lights, reelLayer, cols, quality) : undefined;
      const ember = winners.size && state.wonAt !== undefined && !state.clear && !state.reduced && !state.suspended
        ? accents?.mount(reelLayer, canvas, [...winners].slice(0, quality === 0 ? 1 : 2), { cols, rows },
          cell => (index <= 1 ? state.grid[cell] === 5 : [3, 4, 7, 8].includes(index)) ? 'crystal-shards' : 'gold-burst')
        : undefined;
      const particles = (state.reduced || state.suspended || state.clear ? [] : [...winners]).flatMap((cell, index) =>
        Array.from({ length: quality === 0 ? 1 : 2 }, (_, offset) => {
          const node = pool[index * 2 + offset];
          reelLayer.addChild(node);
          return { cell, index: offset, node };
        }));
      reelLayer.addChild(traces);

      const travel = strips.map(strip => ({ rows: -(strip.length - rows) }));
      const durationScale = state.roll?.durationScale;
      const spin = gsap.timeline({ paused: true });
      if (state.roll) travel.forEach((position, column) => {
        const delay = timeless ? reelStart(column, durationScale) : 0;
        spin.to(position, { rows: 0, duration: (reelDuration(column, durationScale) - delay) / 1000, ease }, delay / 1000);
      });
      const shine = { progress: 0 };
      const win = gsap.to(shine, { progress: 1, paused: true, duration: .75, ease: 'none' });
      let texture: Texture | undefined;
      let rewardTexture: Texture | undefined;
      let rewardImage: HTMLCanvasElement | undefined;
      let previousBox: ReelBox | undefined;

      return {
        canvas,
        pixelBudget: quality === 0 ? 360_000 : 520_000,
        draw(now, backdropChanged, { reels: box, width, height, title: wordmark, jewel, spinButton, entry, tap, balance, reward }) {
          if (failed) throw new Error('The WebGL context was lost');
          if (!texture || texture.width !== backdrop.width || texture.height !== backdrop.height) {
            texture?.destroy(true);
            texture = new Texture({ source: new ImageSource({ resource: backdrop, scaleMode: 'linear' }) });
            base.texture = texture;
            if (renderer.canvas.width !== backdrop.width || renderer.canvas.height !== backdrop.height) {
              renderer.resize(backdrop.width, backdrop.height);
            }
          } else if (backdropChanged) texture.source.update();
          stage.scale.set(backdrop.width / width, backdrop.height / height);
          if (header && backdropChanged) {
            header.position.set(wordmark.x, wordmark.y);
            header.setSize(wordmark.w, wordmark.h);
            diamondReflection?.position.set(jewel.x, jewel.y);
            diamondReflection?.setSize(jewel.w, jewel.h);
          }
          if (wallet.text !== balance.text) wallet.text = balance.text;
          wallet.position.set(balance.x, balance.y);
          wallet.scale.set(1);
          if (wallet.width > balance.maxWidth) wallet.scale.x = balance.maxWidth / wallet.width;
          rewardLayer.visible = reward !== undefined;
          if (reward) {
            if (rewardImage !== reward.image) {
              rewardTexture?.destroy(true);
              rewardImage = reward.image;
              rewardTexture = new Texture({ source: new ImageSource({ resource: rewardImage }) });
              rewardLayer.texture = rewardTexture;
            }
            const { x, y, w, h } = reward.bounds;
            rewardLayer.position.set(x, y);
            rewardLayer.setSize(w, h);
            rewardLayer.alpha = reward.opacity;
          }

          const w = box.w / cols;
          const h = box.h / rows;
          const centerX = (cell: number) => box.x + (cell % cols + .5) * w;
          const centerY = (cell: number) => box.y + (Math.floor(cell / cols) + .5) * h;
          if (!previousBox || previousBox.x !== box.x || previousBox.y !== box.y ||
              previousBox.w !== box.w || previousBox.h !== box.h) {
            mask.clear().rect(box.x + 1, box.y + 1, box.w - 2, box.h - 2).fill(0xffffff);
            previousBox = box;
            highlights.clear();
            for (const cell of winners) {
              highlights.roundRect(centerX(cell) - w / 2 + 2, centerY(cell) - h / 2 + 2, w - 4, h - 4, 5)
                .fill({ color: 0xffcf64, alpha: timeless ? .16 : .27 })
                .stroke({ color: 0xecac39, width: timeless ? 1.5 : 2, alpha: .87 });
            }
            traces.clear();
            // Payline trace removed in this preview copy.
          }

          const elapsed = state.roll ? Math.max(0, now - state.roll.started) : 0;
          adaptiveQuality.observe(now, Boolean(state.roll && elapsed < reelDuration(cols - 1, durationScale)));
          if (state.roll) spin.time(Math.min(spin.duration(), elapsed / 1000));
          win.progress(state.reduced || state.suspended || state.wonAt === undefined ? 1 : Math.min(1, Math.max(0, now - state.wonAt) / 750));
          const pulse = Math.sin(shine.progress * Math.PI);
          const dropProgress = state.drop ? cascadeProgress(now, state.drop) ** 2 : 0;
          const remaining = state.clear ? 1 - cascadeClearProgress(now, state.clear) : 1;
          highlights.alpha = remaining;
          if (diamondReflection) {
            const frame = Math.floor(shine.progress * (reflectionFrames.length - 1));
            diamondReflection.visible = winners.size > 0 && !state.suspended && frame > 0 && frame < reflectionFrames.length - 1;
            if (diamondReflection.visible) diamondReflection.texture = reflectionFrames[frame];
          }
          ember?.draw(box, shine.progress);
          effects?.draw(box, jewel, spinButton, entry, pulse, tap, state.reduced || Boolean(state.suspended));
          sprites.forEach((column, x) => {
            const duration = reelDuration(x, durationScale);
            const rolling = state.roll !== undefined && elapsed < duration;
            const delay = timeless ? reelStart(x, durationScale) : 0;
            const travelTime = duration - delay;
            const t = Math.max(0, Math.min(1, (elapsed - delay) / travelTime));
            const previous = Math.max(0, (elapsed - delay - 16.7) / travelTime);
            const velocity = timeless && rolling ? (ease(t) - ease(previous)) * (column.length - rows) * h : 0;
            effects?.sweep(x, box, (elapsed - duration + 145) / 145, rolling);
            column.forEach(({ sprite, id }, y) => {
              const fall = dropColumns?.[x][y];
              const row = fall ? fall.from + (fall.to - fall.from) * dropProgress : y + travel[x].rows;
              const winning = winners.has(y * cols + x);
              sprite.visible = row >= -1 && row <= rows;
              if (!sprite.visible) return;
              const texture = (velocity > 7 ? blurred[id] : undefined) ?? reelArt[id];
              if (sprite.texture !== texture) sprite.texture = texture;
              sprite.position.set(box.x + w * (x + .5), box.y + h * (row + .5));
              sprite.scale.set(Math.min(w * (timeless ? .87 : .78) / sprite.texture.width, h * .9 / sprite.texture.height) *
                (winning ? (1.09 + pulse * .085) * (.68 + .32 * remaining) : 1));
              sprite.alpha = winning ? remaining : winners.size && !state.clear ? .5 : 1;
            });
          });
          for (const mark of marks) {
            const { sprite } = sprites[mark.x][mark.y];
            mark.node.visible = sprite.visible;
            if (!sprite.visible) continue;
            const size = w + 'x' + h;
            if (mark.size !== size) {
              mark.size = size;
              const fw = w * .9, fh = h * .9;
              mark.frame.clear().roundRect(-fw / 2, -fh / 2, fw, fh, 7)
                .fill({ color: 0x2aa8ff, alpha: .2 }).stroke({ color: 0xffd35a, width: 3 });
              mark.pill.clear().roundRect(-fw * .3, fh * .23, fw * .6, fh * .27, fh * .135)
                .fill(0xc01a22).stroke({ color: 0xffe18b, width: 1.5 });
              mark.label.position.set(0, fh * .365);
              mark.label.style.fontSize = Math.round(fh * .27 * .72);
            }
            const winning = winners.has(mark.y * cols + mark.x);
            mark.node.position.copyFrom(sprite.position);
            mark.node.scale.set(winning ? (1.09 + pulse * .085) * (.68 + .32 * remaining) : 1);
            mark.node.alpha = sprite.alpha;
          }
          traces.alpha = winners.size ? remaining * (.72 + pulse * .28) : 0;
          for (const { cell, index, node } of particles) {
            node.position.set(centerX(cell) + w * (index ? -.26 : .2 + shine.progress * .19),
              centerY(cell) + h * (index ? .23 : -.23));
            node.alpha = pulse * (index ? .65 : .96);
            node.setSize(14 + pulse * 17, 14 + pulse * 17);
            node.texture = lightAtlas[2 + Math.min(3, Math.floor((shine.progress + index * .12) * 4))];
          }
          // The Canvas2D cabinet layer is already at physical pixel resolution.
          base.scale.set(1 / stage.scale.x, 1 / stage.scale.y);
          renderer.render({ container: stage });
        },
        dispose() {
          spin.kill();
          win.kill();
          effects?.dispose();
          ember?.dispose();
          for (const { node } of particles) node.removeFromParent();
          stage.destroy({ children: true });
          texture?.destroy(true);
          rewardTexture?.destroy(true);
        },
      };
    },
  };
}

window.createLuxuryPrototype = create;
