import { Container } from 'pixi.js';
import { createEffectRuntime } from './ember/runtime.js';
import manifest from './ember/manifest.json';
import crystalAtlas from './ember/crystal-shards.json';
import goldAtlas from './ember/gold-burst.json';
import crystal from './ember/crystal-shards.webp';
import gold from './ember/gold-burst.webp';
import shard from './ember/shard.webp';
import ember from './ember/ember.webp';
import type { ReelBox } from './prototype-api.ts';

const metadata = new Map<string, unknown>([
  ['manifest.json', manifest], ['crystal-shards.json', crystalAtlas], ['gold-burst.json', goldAtlas],
]);
const images = new Map([
  ['crystal-shards.webp', crystal], ['gold-burst.webp', gold], ['shard.webp', shard], ['ember.webp', ember],
]);
const filename = (url: URL) => url.pathname.split('/').at(-1)!;

export async function createWinAccents() {
  const layer = new Container();
  const runtime = await createEffectRuntime(layer, {
    quality: 'low',
    async readJson(url) {
      const data = metadata.get(filename(url));
      if (!data) throw new Error('Missing Ember metadata');
      return data;
    },
    imageUrl(url) {
      const data = images.get(filename(url));
      if (!data) throw new Error('Missing Ember texture');
      return new URL(data);
    },
  });
  try {
    await runtime.preloadEffects(['crystal-shards', 'gold-burst']);
  } catch (error) {
    runtime.dispose();
    throw error;
  }
  return {
    mount(parent: Container, canvas: HTMLCanvasElement, winners: number[], { cols, rows }: { cols: number; rows: number },
      effectFor: (cell: number) => 'crystal-shards' | 'gold-burst') {
      parent.addChild(layer);
      const items = winners.map(cell => ({ cell, id: undefined as string | undefined }));
      let started = false;
      let disposed = false;
      let phase = 0;
      let bounds: ReelBox;
      function placement(cell: number) {
        const w = bounds.w / cols;
        const h = bounds.h / rows;
        return { position: { x: bounds.x + (cell % cols + .5) * w, y: bounds.y + (Math.floor(cell / cols) + .5) * h },
          size: Math.min(w, h) * .91 };
      }
      return {
        draw(box: ReelBox, progress: number) {
          const resized = bounds !== box;
          bounds = box;
          phase = progress;
          if (!started && progress < .55) {
            started = true;
            for (const item of items) {
              const { position, size } = placement(item.cell);
              void runtime.playEffect(effectFor(item.cell), position, { manual: true, size, particles: 0, glow: 0 }).then(id => {
                if (disposed || phase >= 1) { runtime.stopEffect(id); return; }
                item.id = id;
                canvas.dataset.ember = 'active';
                runtime.seekEffect(id, phase);
              }).catch(error => {
                if (!disposed) console.warn('Ember win accent unavailable.', error);
              });
            }
          }
          for (const item of items) {
            if (!item.id) continue;
            if (progress >= 1) {
              runtime.stopEffect(item.id);
              item.id = undefined;
              delete canvas.dataset.ember;
            } else {
              if (resized) runtime.updateEffect(item.id, placement(item.cell));
              runtime.seekEffect(item.id, progress);
            }
          }
        },
        dispose() {
          disposed = true;
          delete canvas.dataset.ember;
          runtime.clearEffects();
          layer.removeFromParent();
        },
      };
    },
  };
}
