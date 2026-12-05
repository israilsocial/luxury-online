import { BlurFilter, Container, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { gsap } from 'gsap';
import { PixiPlugin } from 'gsap/PixiPlugin';
import type { ReelBox } from './prototype-api.ts';

gsap.registerPlugin(PixiPlugin);
PixiPlugin.registerPIXI({ Container, Sprite });

const tile = 64;
const sparkFrames = 4;

// Paint original transparent light sprites once, then share one texture across all rounds.
export function createLightAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = tile * (2 + sparkFrames);
  canvas.height = tile;
  const ctx = canvas.getContext('2d')!;
  const glint = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glint.addColorStop(0, '#ffffffdc');
  glint.addColorStop(.25, '#ffffff6a');
  glint.addColorStop(1, '#ffffff00');
  ctx.fillStyle = glint;
  ctx.fillRect(0, 0, tile, tile);
  const light = ctx.createRadialGradient(96, 32, 0, 96, 32, 31);
  light.addColorStop(0, '#fff');
  light.addColorStop(.2, '#ffffff90');
  light.addColorStop(1, '#ffffff00');
  ctx.fillStyle = light;
  ctx.fillRect(tile, 0, tile, tile);
  for (let frame = 0; frame < sparkFrames; frame++) {
    ctx.save();
    ctx.translate(tile * (frame + 2.5), 32);
    ctx.rotate((frame - 1.5) * .19);
    const reach = 13 + frame * 3;
    ctx.shadowColor = '#fff1b7';
    ctx.shadowBlur = 7;
    ctx.fillStyle = '#fffce4';
    ctx.beginPath();
    ctx.moveTo(0, -reach);
    ctx.lineTo(2.4, -2.4);
    ctx.lineTo(reach * .67, 0);
    ctx.lineTo(2.4, 2.4);
    ctx.lineTo(0, reach);
    ctx.lineTo(-2.4, 2.4);
    ctx.lineTo(-reach * .67, 0);
    ctx.lineTo(-2.4, -2.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  const source = new ImageSource({ resource: canvas, scaleMode: 'linear' });
  return Array.from({ length: 2 + sparkFrames }, (_, i) =>
    new Texture({ source, frame: new Rectangle(i * tile, 0, tile, tile) }));
}

export function createReelSmearAtlas(sheet: HTMLImageElement, frames: number[][]) {
  const canvas = document.createElement('canvas');
  canvas.width = sheet.width / 2;
  canvas.height = sheet.height / 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(.5, .5);
  for (const [x, y, w, h] of frames) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    for (let sample = 4; sample > 0; sample--) {
      ctx.globalAlpha = .12;
      ctx.drawImage(sheet, x, y, w, h, x, y - sample * h * .033, w, h);
    }
    ctx.globalAlpha = .76;
    ctx.drawImage(sheet, x, y, w, h, x, y, w, h);
    ctx.restore();
  }
  const source = new ImageSource({ resource: canvas, scaleMode: 'linear', resolution: .5 });
  return frames.map(([x, y, w, h]) => new Texture({ source, frame: new Rectangle(x, y, w, h) }));
}

export function createQualityController() {
  let level = 1;
  let slow = 0;
  let sampled = 0;
  let steady = 0;
  let previous = 0;
  return {
    level: () => level,
    observe(now: number, rolling: boolean) {
      const dt = now - previous;
      previous = rolling ? now : 0;
      if (!rolling || dt < 5 || dt > 100) return;
      sampled++;
      if (dt > 20) slow++;
      if (sampled < 48) return;
      if (slow >= 3) {
        level = Math.max(0, level - 1);
        steady = 0;
      } else {
        steady = slow === 0 ? steady + 1 : 0;
        if (steady >= 5) {
          level = Math.min(2, level + 1);
          steady = 0;
        }
      }
      sampled = slow = 0;
    },
  };
}

function lightSprite(texture: Texture, tint: number) {
  const sprite = new Sprite(texture);
  sprite.anchor.set(.5);
  sprite.blendMode = 'add';
  sprite.tint = tint;
  return sprite;
}

export function createLightPool(atlas: Texture[], capacity: number) {
  return Array.from({ length: capacity }, () => lightSprite(atlas[2], 0xffdf8d));
}

export function createCabinetLights(atlas: Texture[], stage: Container, reelLayer: Container, columns: number, quality: number) {
  const ambient = lightSprite(atlas[0], 0x985bff);
  const reflection = lightSprite(atlas[1], 0xffc66e);
  const jewel = lightSprite(atlas[0], 0x75ccff);
  const refraction = lightSprite(atlas[1], 0x9df6ff);
  const press = lightSprite(atlas[0], 0xff8ddd);
  const sweeps = Array.from({ length: columns }, () => lightSprite(atlas[1], 0xffe2a2));
  const bloom = quality === 2 ? new BlurFilter({ strengthX: 1, strengthY: 2, quality: 1, resolution: .5 }) : undefined;
  if (bloom) reflection.filters = [bloom];
  stage.addChild(ambient, jewel, refraction, reflection, press);
  reelLayer.addChild(...sweeps);

  const pressTimeline = gsap.timeline({ paused: true })
    .fromTo(press, { pixi: { alpha: .42 } }, { pixi: { alpha: 0 }, duration: .27, ease: 'power2.out' });
  const place = (sprite: Sprite, x: number, y: number, width: number, height: number, alpha: number) => {
    sprite.position.set(x, y);
    sprite.setSize(width, height);
    sprite.alpha = alpha;
  };
  return {
    draw(box: ReelBox, gem: ReelBox, button: ReelBox, entry: number, win: number, tap: number, reduced: boolean) {
      const gemX = gem.x + gem.w / 2;
      const gemY = gem.y + gem.h / 2;
      place(ambient, gemX, gemY, box.w * .72, gem.h * 2.1, quality ? .18 : .1);
      place(jewel, gemX, gemY, gem.w * 1.42, gem.h * 1.5, .29 + win * .22);
      place(refraction, gemX - gem.w * (.17 - win * .26), gemY - gem.h * .15, gem.w * .46, gem.h * .28, .15 + win * .24);
      place(reflection, box.x + box.w * (.3 + entry * .4), box.y - 5, box.w * .55, 8, .26 + win * .28);
      press.position.set(button.x + button.w / 2, button.y + button.h / 2);
      press.setSize(button.w * .9, button.h * .85);
      press.visible = !reduced && tap < 1;
      if (press.visible) pressTimeline.progress(tap);
    },
    sweep(column: number, box: ReelBox, progress: number, active: boolean) {
      const light = sweeps[column];
      light.visible = active && quality > 0 && progress >= 0 && progress < 1;
      if (light.visible) {
        const width = box.w / columns;
        place(light, box.x + (column + .5) * width, box.y + progress * box.h,
          width * .96, 23, Math.sin(progress * Math.PI) * .36);
      }
    },
    dispose() {
      pressTimeline.kill();
      bloom?.destroy();
    },
  };
}
