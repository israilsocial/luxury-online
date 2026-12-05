import type { Prototype, RewardFrame } from './prototype-api.ts';
import type { CascadeFall } from './game.ts';

type Box = { x: number; y: number; w: number; h: number };
type Text = { text: string; box: Box; font: string; color: string; opacity: number; underline: boolean };
type Icon = { box: Box; color: string; opacity: number; stroke: Path2D; fill: Path2D };
type IconImage = { box: Box; image: HTMLImageElement; opacity: number };
type Button = { node: HTMLElement; box: Box; colors: string[]; border: string; trim?: string };

export type ReelMotion = { started: number; columns: number[][]; durationScale: number };
export type MotionWindow = { started: number; duration: number };
export type CascadeMotion = MotionWindow & { falls: CascadeFall[] };
export function cascadeProgress(now: number, motion: MotionWindow) {
  return Math.max(0, Math.min(1, (now - motion.started) / motion.duration));
}
export function cascadeClearProgress(now: number, motion: MotionWindow) {
  return Math.min(1, cascadeProgress(now, motion) / .68);
}
export const reelDuration = (column: number, durationScale = 1) => (580 + 155 * column) * durationScale;
export const reelStart = (column: number, durationScale = 1) => column * 28 * durationScale;
const reelShineDuration = 120;
export const celebrationDuration = 1900;
export type Celebration = { kind: 'scatter' | 'big-win'; title: string; amount: string; detail: string };

export type CabinetState = {
  grid: readonly number[];
  gold?: readonly number[];
  winners: readonly (readonly number[])[];
  traces: readonly (readonly number[])[];
  points: string;
  celebration?: Celebration;
  roll?: ReelMotion;
  drop?: CascadeMotion;
  clear?: MotionWindow;
  wonAt?: number;
  reduced: boolean;
  enteredAt?: number;
  tappedAt?: number;
  suspended?: boolean;
};

const images = new Map<string, HTMLImageElement>();

// Backlight and reel enamel sampled by eye from the Android cabinet previews.
const cabinetFinishes = {
  diamond: { glow: '#9629df', middle: '#3b116d', reels: ['#d9cbb6', '#fffced', '#f8f1de', '#d6c3a5'], divider: '#ac7d4566' },
  royal: { glow: '#812fc3', middle: '#3b085e', reels: ['#32104b', '#1e0836', '#170728', '#390b51'], divider: '#c59b5988' },
  electric: { glow: '#254dcc', middle: '#0e246c', reels: ['#112e78', '#09194a', '#080e30', '#142b67'], divider: '#5b94ef99' },
  sky: { glow: '#3985bc', middle: '#17365c', reels: ['#294d72', '#182d4d', '#111e38', '#2b4260'], divider: '#96bbdb80' },
};
export type CabinetFinish = keyof typeof cabinetFinishes;
export type CabinetArt = {
  index: number;
  title: string;
  jewel: string;
  background?: string;
  symbols: string[];
  cols: number;
  rows: number;
  finish: CabinetFinish;
};

function cabinetImage(url: string) {
  let image = images.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    images.set(url, image);
  }
  return image;
}

export async function preloadCabinetArt(urls: string[]) {
  await Promise.allSettled(urls.map(url => cabinetImage(url).decode()));
}

export function reelTravel(progress: number) {
  const acceleration = .22;
  const brake = .32;
  const coastEnd = 1 - brake;
  const distance = 1 - (acceleration + brake) / 2;
  if (progress < acceleration) return progress ** 2 / (2 * acceleration * distance);
  if (progress <= coastEnd) return (progress - acceleration / 2) / distance;
  return 1 - (1 - progress) ** 2 / (2 * brake * distance);
}

export function mountCabinet(
  canvas: HTMLCanvasElement,
  state: CabinetState,
  art: CabinetArt,
  prototype?: Prototype,
  onPrototypeFailure?: () => void,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const root = canvas.parentElement!;
  const finish = cabinetFinishes[art.finish];
  const timeless = art.finish === 'diamond';
  let paint = ctx;
  let backdropDirty = true;
  const layout = root.querySelector<HTMLElement>('.game-layout')!;
  let gpu = prototype?.mount(canvas, state, art);
  const backdrop = timeless || gpu ? document.createElement('canvas') : undefined;
  const backdropContext = backdrop?.getContext('2d');
  if (prototype && !gpu) onPrototypeFailure?.();
  let gpuFocus: HTMLElement | null | undefined;
  const embedded = gpu && !timeless ? prototype?.art(art.index) : undefined;
  let titleArt = cabinetImage(embedded?.title ?? art.title);
  let jewelArt = cabinetImage(embedded?.jewel ?? art.jewel);
  const backgroundUrl = embedded?.background ?? art.background;
  let backgroundArt = backgroundUrl ? cabinetImage(backgroundUrl) : undefined;
  const sprites = art.symbols.map(cabinetImage);
  const balance = layout.querySelector<HTMLElement>('#game-balance')!;
  const winningCells = new Set(state.winners.flat());
  const controller = new AbortController();
  let frame = 0;
  let disposed = false;
  let dirty = true;
  let focused: HTMLElement | null = null;
  let width = 0;
  let height = 0;
  let ratioX = 1;
  let ratioY = 1;
  let rewardImage: HTMLCanvasElement | undefined;
  let machine: Box;
  let reels: Box;
  let title: Box;
  let jewel: Box;
  let spinButton: Box;
  let wallet: Box;
  let bet: Box;
  let walletValue: Box;
  let labels: Text[] = [];
  let icons: Icon[] = [];
  let iconImages: IconImage[] = [];
  let buttons: Button[] = [];

  function request(remeasure = false) {
    if (disposed || document.hidden) return;
    dirty ||= remeasure;
    backdropDirty ||= remeasure;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function measure() {
    const bounds = root.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    if (!width || !height) return;
    const pixelBudget = gpu?.pixelBudget ?? 1_500_000;
    const ratio = Math.min(gpu ? 1.5 : 2, devicePixelRatio || 1, Math.sqrt(pixelBudget / (width * height)));
    const pixelsWide = Math.max(1, Math.round(width * ratio));
    const pixelsHigh = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    if (backdrop) {
      if (backdrop.width !== pixelsWide) backdrop.width = pixelsWide;
      if (backdrop.height !== pixelsHigh) backdrop.height = pixelsHigh;
    }
    ratioX = canvas.width / width;
    ratioY = canvas.height / height;
    const box = (rect: DOMRect): Box => ({ x: rect.x - bounds.x, y: rect.y - bounds.y, w: rect.width, h: rect.height });
    function find(selector: string) {
      return box(layout.querySelector(selector)!.getBoundingClientRect());
    }
    machine = find('.machine');
    reels = find('.reels');
    rewardImage = undefined;
    title = find('.cabinet-wordmark');
    // The upper portion of the transparent lockup is the diamond's lighting region.
    jewel = timeless ? { x: title.x + title.w * .12, y: title.y + title.h * .04, w: title.w * .76, h: title.h * .53 }
      : find('.cabinet-jewel img');
    spinButton = find('.spin');
    wallet = find('.info-bar');
    bet = wallet;
    walletValue = box(balance.getBoundingClientRect());

    buttons = [...layout.querySelectorAll<HTMLElement>('button, a, .win-record, .free-hud')].flatMap(node => {
      const bounds = box(node.getBoundingClientRect());
      if (bounds.w < 1 || bounds.h < 1) return [];   // hidden controls, such as the bet chips during free spins
      if (timeless) {
        if (node.classList.contains('win-record')) {
          return [{ node, box: bounds, colors: ['#2c1c62', '#170d39'], border: '#cba357' }];
        }
        if (node.classList.contains('free-hud')) {
          return [{ node, box: bounds, colors: ['#5a2a92', '#2a1050'], border: '#f1c15e' }];
        }
        if (node.classList.contains('spin')) {
          const free = node.hasAttribute('data-free');
          return [{ node, box: bounds, colors: free ? ['#b073ff', '#8244e8', '#5b29b9'] : ['#ff701f', '#fb5b14', '#eb4d0d'], border: free ? '#f6cf72' : '#ff8c41' }];
        }
        if (node.classList.contains('bet-chip')) {
          const chosen = node.getAttribute('aria-pressed') === 'true';
          return [{ node, box: bounds, colors: chosen ? ['#5a2a70', '#3b1a52'] : ['#3f1951', '#211031'], border: chosen ? '#f1c15e' : '#6d466e' }];
        }
        if (node.matches('.cabinet-icon, .auto-spin, .fast-spin, .max-bet')) {
          const stopping = node.getAttribute('aria-pressed') === 'true';
          return [{ node, box: bounds, colors: stopping ? ['#7a3146', '#41182f'] : ['#3f1951', '#211031'],
            border: stopping ? '#ffc07c' : '#ad79b4' }];
        }
        return [];
      }
      if (node.classList.contains('cabinet-icon')) return [{ node, box: bounds, colors: ['#46225c', '#0e0720'], border: '#e7ba5d' }];
      if (node.classList.contains('free-hud')) return [{ node, box: bounds, colors: ['#5a2a92', '#2a1050'], border: '#f1c15e' }];
      if (node.classList.contains('spin') && node.hasAttribute('data-free')) return [{ node, box: bounds, colors: ['#b073ff', '#8244e8', '#5b29b9'], border: '#f6cf72', trim: '#d9b5ff' }];
      if (node.classList.contains('spin')) return [{ node, box: bounds, colors: ['#db31c0', '#790061', '#400949'], border: '#fce0a2', trim: '#ef7fd5' }];
      if (node.classList.contains('bet-chip')) {
        const chosen = node.getAttribute('aria-pressed') === 'true';
        return [{ node, box: bounds, colors: chosen ? ['#2c58b0', '#113070'] : ['#143071', '#071636'], border: chosen ? '#f6d27a' : '#4f86c6' }];
      }
      if (!node.matches('.auto-spin, .fast-spin, .max-bet')) return [];
      const stopping = node.getAttribute('aria-pressed') === 'true';
      return [{ node, box: bounds, colors: stopping ? ['#aa283b', '#4a1023'] : ['#1256be', '#072758', '#06142f'],
        border: '#e6ba57', trim: stopping ? '#ff8994' : '#69aee7' }];
    });

    icons = [...layout.querySelectorAll('svg.control-icon')].map(svg => {
      const stroke = new Path2D();
      const fill = new Path2D();
      for (const node of svg.children) {
        const d = node.getAttribute('d');
        if (d) {
          const path = new Path2D(d);
          if (node.getAttribute('fill') === 'currentColor') fill.addPath(path);
          if (node.getAttribute('stroke') !== 'none') stroke.addPath(path);
        }
        if (node.tagName === 'circle') {
          const radius = Number(node.getAttribute('r'));
          stroke.moveTo(12 + radius, 12);
          stroke.arc(12, 12, radius, 0, Math.PI * 2);
        }
        if (node.tagName === 'rect') fill.addPath(new Path2D('M8.5 7h7Q17 7 17 8.5v7Q17 17 15.5 17h-7Q7 17 7 15.5v-7Q7 7 8.5 7Z'));
      }
      const control = svg.closest('button, a');
      return { box: box(svg.getBoundingClientRect()), color: getComputedStyle(svg).color,
        opacity: control?.matches(':disabled') ? .45 : 1, stroke, fill };
    });

    iconImages = [...layout.querySelectorAll<HTMLImageElement>('img.control-icon')].map(img => ({
      box: box(img.getBoundingClientRect()), image: cabinetImage(img.src),
      opacity: img.closest('button, a')?.matches(':disabled') ? .45 : 1,
    }));

    labels = [];
    const walker = document.createTreeWalker(layout, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = node.textContent!;
      const parent = node.parentElement!;
      if (!value.trim() || parent.closest('.visually-hidden, #game-balance, .reels, .win-total')) continue;
      const style = getComputedStyle(parent);
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const control = parent.closest('button, a');
      const opacity = control?.matches(':disabled') ? .45 : 1;
      const underline = control?.classList.contains('text-link') ?? false;
      for (const match of value.matchAll(/\S+/g)) {
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const bounds = box(range.getBoundingClientRect());
        if (!bounds.w || !bounds.h) continue;
        const text = style.textTransform === 'uppercase' ? match[0].toUpperCase() : match[0];
        labels.push({ text, box: bounds, font, color: style.color, opacity, underline });
      }
    }
    focused = layout.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
  }

  function rounded(box: Box, radius: number, context = paint!) {
    const { x, y, w, h } = box;
    const r = Math.min(radius, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function gradient(box: Box, colors: string[]) {
    const fill = paint!.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
    colors.forEach((color, index) => fill.addColorStop(index / (colors.length - 1), color));
    return fill;
  }

  function panel(box: Box, radius: number, colors: string[], border: string, weight = 1) {
    rounded(box, radius);
    paint!.fillStyle = gradient(box, colors);
    paint!.fill();
    paint!.strokeStyle = border;
    paint!.lineWidth = weight;
    paint!.stroke();
  }

  function image(image: HTMLImageElement, box: Box) {
    if (!image.complete || !image.naturalWidth || !box.w || !box.h) return;
    const scale = Math.min(box.w / image.naturalWidth, box.h / image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    paint!.drawImage(image, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
  }

  function sparkle(x: number, y: number, radius: number, opacity: number) {
    const context = paint!;
    context.save();
    context.globalAlpha = opacity;
    context.fillStyle = '#fff6b2';
    context.beginPath();
    context.moveTo(x, y - radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.quadraticCurveTo(x, y, x, y + radius);
    context.quadraticCurveTo(x, y, x - radius, y);
    context.quadraticCurveTo(x, y, x, y - radius);
    context.fill();
    context.restore();
  }

  // Gold frame: a bright tile outline with the multiplier in a red pill.
  function goldFrame(value: number, cx: number, cy: number, w: number, h: number) {
    const context = paint!;
    const fw = w * .9;
    const fh = h * .9;
    context.save();
    rounded({ x: cx - fw / 2, y: cy - fh / 2, w: fw, h: fh }, 7);
    context.fillStyle = '#2aa8ff33';
    context.fill();
    context.shadowColor = '#ffd35a';
    context.shadowBlur = 8;
    context.strokeStyle = '#ffd35a';
    context.lineWidth = 3;
    context.stroke();
    context.shadowBlur = 0;
    const pill = { x: cx - fw * .3, y: cy + fh * .5 - fh * .27, w: fw * .6, h: fh * .27 };
    panel(pill, pill.h / 2, ['#ff6a5f', '#b3121a'], '#ffe18b', 1.5);
    context.fillStyle = '#fff';
    context.font = `900 ${Math.round(pill.h * .72)}px Inter, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('×' + value, pill.x + pill.w / 2, pill.y + pill.h / 2 + 1, pill.w - 4);
    context.restore();
  }

  function drawReelBed() {
    const context = paint!;
    context.save();
    if (timeless) {
      panel(machine, 6, ['#f2d28c', '#aa743c', '#ffdf9c'], '#e4b968');
    } else {
      context.shadowColor = '#db37ee';
      context.shadowBlur = 10;
      panel(machine, 13, ['#ffdc65', '#763920', '#ffe587', '#9b511d'], '#ffdb6f', 3);
    }
    context.restore();
    context.save();
    rounded(reels, timeless ? 5 : 8);
    context.clip();
    const w = reels.w / art.cols;
    for (let column = 0; column < art.cols; column++) {
      const x = reels.x + column * w;
      context.fillStyle = gradient(reels, finish.reels);
      context.fillRect(x, reels.y, w, reels.h);
      if (timeless) {
        const curve = context.createLinearGradient(x, 0, x + w, 0);
        curve.addColorStop(0, '#6e35112a');
        curve.addColorStop(.24, '#ffffff38');
        curve.addColorStop(.65, '#ffffff00');
        curve.addColorStop(1, '#6e35112c');
        context.fillStyle = curve;
        context.fillRect(x, reels.y, w, reels.h);
      }
    }
    context.strokeStyle = finish.divider;
    if (timeless) {
      context.beginPath();
      for (let column = 1; column < art.cols; column++) {
        const x = reels.x + column * w;
        context.moveTo(x, reels.y);
        context.lineTo(x, reels.y + reels.h);
      }
      context.stroke();
    } else {
      const h = reels.h / art.rows;
      for (let cell = 0; cell < state.grid.length; cell++) {
        context.strokeRect(reels.x + cell % art.cols * w, reels.y + Math.floor(cell / art.cols) * h, w, h);
      }
    }
    context.restore();
  }

  function drawReels(now: number, winProgress: number) {
    const context = paint!;
    context.save();
    rounded(reels, 8);
    context.clip();
    const w = reels.w / art.cols;
    const h = reels.h / art.rows;
    const remaining = state.clear ? 1 - cascadeClearProgress(now, state.clear) : 1;
    function sprite(id: number, x: number, y: number, winning = false, gold = 0) {
      const scale = winning ? (1.12 + .1 * Math.sin(winProgress * Math.PI)) * (.68 + .32 * remaining) : 1;
      const sw = w * (timeless ? .85 : .78) * scale;
      const sh = h * .88 * scale;
      image(sprites[id], { x: x + (w - sw) / 2, y: y + (h - sh) / 2, w: sw, h: sh });
      if (gold) goldFrame(gold, x + w / 2, y + h / 2, w * scale, h * scale);
    }
    for (let cell = 0; cell < state.grid.length; cell++) {
      const x = reels.x + cell % art.cols * w;
      const y = reels.y + Math.floor(cell / art.cols) * h;
      const winning = winningCells.has(cell);
      if (winning && remaining > 0) {
        context.save();
        context.globalAlpha = remaining;
        context.fillStyle = '#ffdc7f48';
        context.fillRect(x, y, w, h);
        context.strokeStyle = '#eab34b';
        context.lineWidth = 2;
        context.strokeRect(x + 1, y + 1, w - 2, h - 2);
        context.restore();
      }
      if (!state.roll && !state.drop) {
        context.save();
        context.globalAlpha = winning ? remaining : winningCells.size && !state.clear ? .5 : 1;
        context.shadowColor = winning ? '#ffad0e' : 'transparent';
        context.shadowBlur = winning ? 7 : 0;
        sprite(state.grid[cell], x, y, winning, state.gold?.[cell]);
        context.restore();
        if (timeless && winning && !state.clear && winProgress < 1) {
          const opacity = Math.sin(winProgress * Math.PI);
          sparkle(x + w * (.72 + winProgress * .16), y + h * .22, h * .16, opacity);
          sparkle(x + w * .24, y + h * (.76 + winProgress * .12), h * .10, opacity * .8);
        }
      }
    }
    if (state.drop) {
      const progress = cascadeProgress(now, state.drop) ** 2;
      for (const { id, column, from, to, gold } of state.drop.falls) {
        sprite(id, reels.x + column * w, reels.y + (from + (to - from) * progress) * h, false, gold);
      }
    }
    if (state.roll) {
      state.roll.columns.forEach((strip, column) => {
        const delay = timeless ? reelStart(column, state.roll!.durationScale) : 0;
        const elapsed = Math.max(0, now - state.roll!.started - delay);
        const duration = reelDuration(column, state.roll!.durationScale) - delay;
        const t = Math.min(1, elapsed / duration);
        const progress = timeless ? reelTravel(t) : t * t * (3 - 2 * t);
        const shift = -(strip.length - art.rows) * (1 - progress);
        const x = reels.x + column * w;
        context.save();
        context.beginPath();
        context.rect(x, reels.y, w, reels.h);
        context.clip();
        for (let i = Math.max(0, Math.floor(-shift)); i < strip.length && shift + i < art.rows; i++) {
          sprite(strip[i], x, reels.y + (shift + i) * h, false, i < art.rows ? state.gold?.[i * art.cols + column] : 0);
        }
        if (timeless && !state.reduced) {
          const shineElapsed = elapsed - duration + reelShineDuration;
          if (shineElapsed >= 0 && shineElapsed < reelShineDuration) {
            const progress = shineElapsed / reelShineDuration;
            const band = { x, y: reels.y + progress * (reels.h + h) - h, w, h };
            context.globalAlpha = Math.sin(progress * Math.PI) * .33;
            context.fillStyle = gradient(band, ['#fff9cf00', '#fff9cf', '#fff9cf00']);
            context.fillRect(band.x, band.y, band.w, band.h);
          }
        }
        context.restore();
      });
    }
    context.strokeStyle = '#ffce63';
    context.shadowBlur = 8;
    context.shadowColor = '#ffda68';
    context.globalAlpha = remaining * Math.min(1, winProgress * 2 + .2);
    context.lineWidth = 2;
    for (const line of state.traces) {
      context.beginPath();
      line.forEach((cell, index) => {
        const x = reels.x + (cell % art.cols + .5) * w;
        const y = reels.y + (Math.floor(cell / art.cols) + .5) * h;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
    }
    context.restore();
  }

  function drawBackground() {
    const context = paint!;
    const background = context.createRadialGradient(width / 2, height * .28, 0, width / 2, height * .28, height * .73);
    const backgroundColors = timeless ? ['#943781', '#6f205f', '#391748', '#170a25']
      : [finish.glow, finish.middle, '#120c24', '#080714'];
    backgroundColors.forEach((color, index) => background.addColorStop([0, .3, .58, .85][index], color));
    rounded({ x: 0, y: 0, w: width, h: height }, 16);
    context.fillStyle = background;
    context.fill();
    if (backgroundArt?.complete && backgroundArt.naturalWidth) {
      // Themed backdrop, scaled to cover the cabinet, with a dark fade behind the controls.
      context.save();
      context.clip();
      const scale = Math.max(width / backgroundArt.naturalWidth, height / backgroundArt.naturalHeight);
      const bw = backgroundArt.naturalWidth * scale;
      const bh = backgroundArt.naturalHeight * scale;
      context.drawImage(backgroundArt, (width - bw) / 2, 0, bw, bh);
      const fade = context.createLinearGradient(0, height * .42, 0, height);
      fade.addColorStop(0, '#08071400');
      fade.addColorStop(.35, '#08071488');
      fade.addColorStop(1, '#080714d8');
      context.fillStyle = fade;
      context.fillRect(0, 0, width, height);
      context.restore();
    }
    if (timeless) {
      context.save();
      context.clip();
      const facets = [
        { points: [[0, 0], [.45, 0], [.24, .25], [0, .17]], tint: '#eb8bb52c' },
        { points: [[.45, 0], [1, .05], [.77, .25], [.24, .25]], tint: '#430d5740' },
        { points: [[1, .50], [.48, .74], [1, .93]], tint: '#a456a426' },
        { points: [[0, .59], [.48, .74], [.28, .94], [0, .86]], tint: '#672b822e' },
      ];
      for (const { points, tint } of facets) {
        context.beginPath();
        points.forEach(([x, y], index) => {
          if (index === 0) context.moveTo(x * width, y * height);
          else context.lineTo(x * width, y * height);
        });
        context.closePath();
        context.fillStyle = tint;
        context.fill();
      }
      context.restore();
    }
    if (!timeless) {
      image(titleArt, title);
      context.save();
      context.shadowColor = '#83e9ffaa';
      context.shadowBlur = 10;
      image(jewelArt, jewel);
      context.restore();
    } else if (!gpu) image(titleArt, title);
    drawReelBed();
  }

  function drawControls() {
    const context = paint!;
    const consoleColors = timeless ? ['#301641', '#210d2f'] : ['#311751', '#10071d'];
    panel(wallet, timeless ? 9 : 12, consoleColors, timeless ? '#6d466e' : '#edb855');
    if (bet !== wallet) panel(bet, timeless ? 9 : 12, consoleColors, timeless ? '#6d466e' : '#edb855');
    for (const button of buttons) {
      const { x, y, w, h } = button.box;
      context.save();
      context.globalAlpha = button.node.matches(':disabled') ? .45 : 1;
      const radius = button.node.classList.contains('win-record') ? 5
        : button.node.matches('.spin, .fast-spin, .auto-spin') ? h / 2 : Math.min(h / 2, button.trim ? 15 : 24);
      panel(button.box, radius, button.colors, button.border, button.trim ? 2 : 1);
      if (button.trim) {
        rounded({ x: x + 3, y: y + 3, w: w - 6, h: h - 6 }, radius - 2);
        context.strokeStyle = button.trim;
        context.lineWidth = 1.5;
        context.stroke();
      }
      context.restore();
    }
    for (const { box, image, opacity } of iconImages) {
      if (!image.complete || !image.naturalWidth) continue;
      context.save();
      context.globalAlpha = opacity;
      context.drawImage(image, box.x, box.y, box.w, box.h);
      context.restore();
    }
    for (const icon of icons) {
      context.save();
      context.globalAlpha = icon.opacity;
      context.translate(icon.box.x, icon.box.y);
      context.scale(icon.box.w / 24, icon.box.h / 24);
      context.strokeStyle = context.fillStyle = icon.color;
      context.lineWidth = 1.8;
      context.lineCap = context.lineJoin = 'round';
      context.stroke(icon.stroke);
      context.fill(icon.fill);
      context.restore();
    }
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    for (const { text, box, font, color, opacity, underline } of labels) {
      context.font = font;
      context.fillStyle = color;
      context.globalAlpha = opacity;
      context.fillText(text, box.x, box.y + box.h / 2, box.w + 1);
      if (underline) context.fillRect(box.x, box.y + box.h - 1, box.w, 1);
    }
    context.globalAlpha = 1;
  }

  function rewardFrame(progress: number): RewardFrame | undefined {
    if (!state.points) return;
    if (!rewardImage) {
      const image = document.createElement('canvas');
      const w = Math.max(1, Math.floor(reels.w - (timeless ? 0 : 18)));
      const h = 66;
      image.width = w * 2;
      image.height = h * 2;
      const context = image.getContext('2d')!;
      context.scale(2, 2);
      const fontSize = timeless ? Math.min(44, Math.max(28, width * .106)) : Math.min(40, Math.max(21, width * .072));
      const center = h / 2;
      const textWidth = Math.max(1, w - 22);
      if (timeless) {
        const band = context.createLinearGradient(0, 0, w, 0);
        band.addColorStop(0, 'rgba(55, 21, 76, 0)');
        band.addColorStop(.32, 'rgba(55, 21, 76, .55)');
        band.addColorStop(.68, 'rgba(55, 21, 76, .55)');
        band.addColorStop(1, 'rgba(55, 21, 76, 0)');
        context.fillStyle = band;
        const bandHeight = Math.round(fontSize * .83);
        context.fillRect(0, center - bandHeight / 2, w, bandHeight);
      }
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.font = `900 ${fontSize}px ${timeless ? 'Inter, sans-serif' : 'Cinzel, serif'}`;
      context.lineJoin = 'round';
      context.strokeStyle = '#2e0d32';
      context.lineWidth = 6;
      context.shadowColor = timeless ? '#22092d' : '#f687ee';
      context.shadowBlur = timeless ? 4 : 14;
      context.strokeText(state.points, w / 2, center, textWidth);
      context.shadowBlur = 0;
      const gold = context.createLinearGradient(0, center - fontSize / 2, 0, center + fontSize / 2);
      gold.addColorStop(0, '#fffef2');
      gold.addColorStop(.48, timeless ? '#ffe971' : '#fff0a0');
      gold.addColorStop(1, timeless ? '#ffc93b' : '#ffaf38');
      context.fillStyle = gold;
      context.fillText(state.points, w / 2, center, textWidth);
      rewardImage = image;
    }
    const entrance = Math.min(1, progress * 2.8);
    const scale = timeless ? 1 : .82 + .18 * entrance + .11 * Math.sin(Math.PI * entrance);
    const w = rewardImage.width / 2 * scale;
    const h = rewardImage.height / 2 * scale;
    return {
      image: rewardImage,
      bounds: { x: reels.x + (reels.w - w) / 2, y: reels.y + (reels.h - h) / 2, w, h },
      opacity: .45 + .55 * entrance,
    };
  }

  let celebrationImage: HTMLCanvasElement | undefined;
  function celebrationFrame(progress: number): RewardFrame | undefined {
    const celebration = state.celebration;
    if (!celebration || progress >= 1) return undefined;
    const scatter = celebration.kind === 'scatter';
    if (!celebrationImage && scatter) {
      const image = document.createElement('canvas');
      const w = 288;
      const h = 62;
      image.width = w * 2;
      image.height = h * 2;
      const context = image.getContext('2d')!;
      context.scale(2, 2);
      const fill = context.createLinearGradient(0, 4, 0, h - 4);
      fill.addColorStop(0, '#5b2a92');
      fill.addColorStop(1, '#1d0d3d');
      rounded({ x: 4, y: 4, w: w - 8, h: h - 8 }, 14, context);
      context.shadowColor = '#ffd36b';
      context.shadowBlur = 10;
      context.fillStyle = fill;
      context.fill();
      context.shadowBlur = 0;
      const rim = context.createLinearGradient(0, 4, 0, h - 4);
      rim.addColorStop(0, '#fff0b8');
      rim.addColorStop(1, '#c88a24');
      context.strokeStyle = rim;
      context.lineWidth = 2;
      context.stroke();
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = '#ffe9a8';
      context.font = '800 10.5px Inter, sans-serif';
      context.fillText(celebration.title.replace(/ Scatter$/, '').toUpperCase() + ' · ' + celebration.detail, w / 2, 17, w - 36);
      const gold = context.createLinearGradient(0, 24, 0, 48);
      gold.addColorStop(0, '#fffbe0');
      gold.addColorStop(1, '#ffc94a');
      context.save();
      context.shadowColor = 'rgba(20,6,40,.8)';
      context.shadowBlur = 5;
      context.shadowOffsetY = 2;
      context.fillStyle = gold;
      context.font = '900 26px Inter, sans-serif';
      context.fillText(celebration.amount, w / 2, 37, w - 40);
      context.restore();
      celebrationImage = image;
    }
    if (!celebrationImage) {
      const image = document.createElement('canvas');
      const w = 288;
      const h = 154;
      image.width = w * 2;
      image.height = h * 2;
      const context = image.getContext('2d')!;
      context.scale(2, 2);
      const light = scatter ? '#95edff' : '#ffdb7d';
      const fill = context.createLinearGradient(0, 15, 0, h - 15);
      fill.addColorStop(0, scatter ? '#4c2577' : '#58345e');
      fill.addColorStop(1, '#170c30');
      rounded({ x: 14, y: 14, w: w - 28, h: h - 28 }, 16, context);
      context.shadowColor = light;
      context.shadowBlur = 17;
      context.fillStyle = fill;
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = light;
      context.lineWidth = 2;
      context.stroke();
      for (const [x, y, size] of [[32, 32, 8], [w - 32, 32, 8], [24, 99, 5], [w - 24, 99, 5]]) {
        context.beginPath();
        context.moveTo(x, y - size);
        context.quadraticCurveTo(x + 1, y - 1, x + size, y);
        context.quadraticCurveTo(x + 1, y + 1, x, y + size);
        context.quadraticCurveTo(x - 1, y + 1, x - size, y);
        context.quadraticCurveTo(x - 1, y - 1, x, y - size);
        context.fillStyle = light;
        context.fill();
      }
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = light;
      context.font = '800 21px Inter, sans-serif';
      context.fillText(celebration.title, w / 2, 43, w - 54);
      context.fillStyle = '#fff2bd';
      context.font = '900 31px Inter, sans-serif';
      context.fillText(celebration.amount, w / 2, 79, w - 44);
      context.font = '700 15px Inter, sans-serif';
      context.fillStyle = '#f1e9ff';
      context.fillText(celebration.detail, w / 2, 110, w - 44);
      celebrationImage = image;
    }
    const entrance = Math.min(1, progress * 7);
    const scale = state.reduced ? 1 : .76 + .24 * entrance + .12 * Math.sin(entrance * Math.PI);
    const w = Math.min(reels.w, celebrationImage.width / 2) * scale;
    const h = w * celebrationImage.height / celebrationImage.width;
    // Scatter banner sits in the strip above the reels, below the tier badges, so the Prisms stay visible.
    const centerY = scatter ? reels.y + 4 - h / 2 : reels.y + reels.h / 2;
    return {
      image: celebrationImage,
      bounds: { x: reels.x + (reels.w - w) / 2, y: centerY - h / 2, w, h },
      opacity: state.reduced ? 1 : Math.min(1, .2 + entrance, (1 - progress) * 8),
    };
  }

  function paintCabinet(now: number, winProgress: number, drawSymbols: boolean, reward?: RewardFrame) {
    const context = ctx!;
    context.setTransform(ratioX, 0, 0, ratioY, 0, 0);
    context.clearRect(0, 0, width, height);
    if (backdrop && backdropContext) {
      if (backdropDirty) {
        paint = backdropContext;
        paint.setTransform(ratioX, 0, 0, ratioY, 0, 0);
        paint.clearRect(0, 0, width, height);
        drawBackground();
        drawControls();
        backdropDirty = false;
        paint = context;
      }
      context.drawImage(backdrop, 0, 0, width, height);
    } else {
      drawBackground();
      drawControls();
    }
    if (drawSymbols) drawReels(now, winProgress);
    // The cached controls and the live balance use different canvas contexts.
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    context.font = '700 16px Inter, sans-serif';
    context.fillStyle = '#fff9ed';
    if (drawSymbols) {
      context.fillText(balance.textContent ?? '', walletValue.x + walletValue.w / 2, walletValue.y + walletValue.h / 2, wallet.w - 6);
    }
    if (reward) {
      context.save();
      context.globalAlpha = reward.opacity;
      const { x, y, w, h } = reward.bounds;
      context.drawImage(reward.image, x, y, w, h);
      context.restore();
    }
    if (focused?.matches(':focus-visible')) {
      const target = focused.getBoundingClientRect();
      const base = root.getBoundingClientRect();
      rounded({ x: target.x - base.x, y: target.y - base.y, w: target.width, h: target.height }, 7);
      context.strokeStyle = '#f3d2ff';
      context.lineWidth = 2;
      context.stroke();
    }
  }

  function draw(now: number) {
    frame = 0;
    if (document.hidden) return;
    if (dirty) {
      dirty = false;
      measure();
    }
    if (!width || !height) return;
    const progress = (start: number | undefined, duration: number) =>
      state.reduced || state.suspended || start === undefined ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
    const winProgress = progress(state.wonAt, 750);
    const celebrationProgress = state.celebration && state.wonAt !== undefined && !state.suspended
      ? Math.min(1, Math.max(0, now - state.wonAt) / celebrationDuration) : 1;
    const reward = celebrationFrame(celebrationProgress) ?? rewardFrame(winProgress);
    const entry = progress(state.enteredAt, 220);
    const tap = progress(state.tappedAt, 270);
    if (gpu) {
      const changed = backdropDirty || gpuFocus !== focused;
      if (changed) {
        paintCabinet(now, 1, false);
        gpuFocus = focused;
      }
      try {
        gpu.draw(now, changed, {
          reels, width, height,
          title, jewel, spinButton, entry, tap,
          balance: {
            text: balance.textContent ?? '',
            x: walletValue.x + walletValue.w / 2,
            y: walletValue.y + walletValue.h / 2,
            maxWidth: wallet.w - 6,
          },
          reward,
        });
        if (canvas.parentElement === root) canvas.replaceWith(gpu.canvas);
        root.dataset.renderer = 'pixi-webgl';
      } catch (error) {
        console.warn('Timeless Diamonds WebGL prototype returned to Canvas2D.', error);
        if (gpu.canvas.parentElement === root) gpu.canvas.replaceWith(canvas);
        gpu.dispose();
        gpu = undefined;
        titleArt = cabinetImage(art.title);
        jewelArt = cabinetImage(art.jewel);
        backgroundArt = art.background ? cabinetImage(art.background) : undefined;
        backdropDirty = true;
        measure();
        onPrototypeFailure?.();
      }
    }
    if (!gpu) {
      paintCabinet(now, winProgress, true, reward);
      root.dataset.renderer = 'canvas2d';
    }
    if (state.roll && now - state.roll.started >= reelDuration(0, state.roll.durationScale) && root.dataset.phase === 'spinning') {
      root.dataset.phase = 'stopping';
    }
    root.classList.add('canvas-active');
    const rollEnd = reelDuration(art.cols - 1, state.roll?.durationScale);
    if (!state.suspended && ((state.roll && now - state.roll.started < rollEnd) ||
        (state.drop && cascadeProgress(now, state.drop) < 1) ||
        (state.clear && cascadeProgress(now, state.clear) < 1) ||
        (!state.reduced && celebrationProgress < 1) ||
        winProgress < 1 || (gpu && (entry < 1 || tap < 1)))) request();
  }

  const resize = new ResizeObserver(() => request(true));
  resize.observe(root);
  gpu?.canvas.addEventListener('webglcontextlost', () => request(), { signal: controller.signal });
  function focusChanged() {
    focused = layout.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    request();
  }
  layout.addEventListener('focusin', focusChanged, { signal: controller.signal });
  layout.addEventListener('focusout', () => queueMicrotask(focusChanged), { signal: controller.signal });
  for (const image of [titleArt, jewelArt, ...sprites, ...(backgroundArt ? [backgroundArt] : [])]) {
    if (!image.complete) image.addEventListener('load', () => request(true), { once: true, signal: controller.signal });
  }
  void document.fonts.ready.then(() => request(true));
  request();
  const celebrationEnd = state.reduced && state.celebration && state.wonAt !== undefined
    ? window.setTimeout(() => request(), Math.max(0, state.wonAt + celebrationDuration - performance.now()) + 20)
    : undefined;

  return {
    request,
    dispose() {
      disposed = true;
      window.clearTimeout(celebrationEnd);
      cancelAnimationFrame(frame);
      resize.disconnect();
      gpu?.dispose();
      if (backdrop) backdrop.width = backdrop.height = 0;
      controller.abort();
    },
  };
}

