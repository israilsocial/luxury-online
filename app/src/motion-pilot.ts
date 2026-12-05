// Pilot motion layers (preview copy only). Plays pre-rendered sprite-sheet clips on two overlay canvases:
// one normal, one with mix-blend-mode: screen for the additive clips. Not part of the shipped game.
import manifest from './motion-manifest.json';

type ClipId = keyof typeof manifest;
type Box = { x: number; y: number; w: number; h: number };
type Run = { id: ClipId; box: Box; start: number; rate: number };

const enabled = !new URLSearchParams(location.search).get('pilot')?.match(/^(off|0|false)$/);  // ?pilot=banner shows a notice
const runs = new Set<Run>();
const sheets = new Map<ClipId, HTMLImageElement>();
let base: URL | undefined;
let normal: HTMLCanvasElement | undefined;
let add: HTMLCanvasElement | undefined;
let frame = 0;
let epoch = 0;

function makeLayer(blend: boolean) {
  const canvas = document.createElement('canvas');
  canvas.className = 'motion-pilot';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '40',
    mixBlendMode: blend ? 'screen' : 'normal',
  });
  document.body.append(canvas);
  return canvas;
}

function load(id: ClipId) {
  let image = sheets.get(id);
  if (!image) {
    image = new Image();
    image.src = new URL(`assets/motion-${id}.webp`, base).href;
    sheets.set(id, image);
  }
  return image;
}

export function initMotion(imageBase: URL) {
  if (!enabled || base) return;
  base = imageBase;
  if (new URLSearchParams(location.search).get('pilot') === 'banner') {
    const notice = document.createElement('div');
    notice.textContent = 'Motion pilot preview. Add ?pilot=off to compare.';
    Object.assign(notice.style, {
      position: 'fixed', left: '0', right: '0', bottom: '0', textAlign: 'center', font: '600 10px system-ui',
      color: '#ffe9a8', background: 'rgba(20,16,40,.72)', padding: '2px 0', pointerEvents: 'none', zIndex: '60',
    });
    document.body.append(notice);
  }
  for (const id of ['diamond-sweep', 'cascade-clear-drop'] as ClipId[]) load(id);
  addEventListener('visibilitychange', () => { if (document.hidden) clearMotion(); });
}

const bigWinTier = (multiple: number): ClipId => multiple >= 100 ? 'bigwin-100x' : multiple >= 50 ? 'bigwin-50x' : 'bigwin-20x';

// Warm the Prism sheet only on a round that awards a tier (about 9 MB decoded).
export function preloadPrism() {
  if (enabled && base) load('prism-trigger');
}

// Warm only the tier this round will use. Each Big Win sheet is about 13 MB decoded.
export function preloadBigWin(multiple: number) {
  if (!enabled || !base || multiple < 20) return;
  load(bigWinTier(multiple));
}

function paint(now: number) {
  frame = 0;
  if (!normal || !add) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(innerWidth * dpr);
  const h = Math.round(innerHeight * dpr);
  const contexts = [normal, add].map(canvas => {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, w, h);
    return context;
  });
  for (const run of [...runs]) {
    const clip = manifest[run.id];
    const index = Math.floor((now - run.start) / 1000 * clip.fps * run.rate);
    if (index >= clip.frames) {
      runs.delete(run);
      // Release a finished Big Win or Prism sheet so its decoded pixels can be freed.
      if (/^(bigwin|prism)/.test(run.id) && ![...runs].some(other => other.id === run.id)) sheets.delete(run.id);
      continue;
    }
    const sheet = sheets.get(run.id);
    if (index < 0 || !sheet?.complete || !sheet.naturalWidth) continue;
    const size = clip.size;
    contexts[clip.add ? 1 : 0].drawImage(sheet, index % clip.cols * size, Math.floor(index / clip.cols) * size, size, size,
      run.box.x * dpr, run.box.y * dpr, run.box.w * dpr, run.box.h * dpr);
  }
  if (runs.size) frame = requestAnimationFrame(paint);
}

function start(id: ClipId, box: Box, rate = 1) {
  if (!enabled || !base) return;
  const image = load(id);
  normal ??= makeLayer(false);
  add ??= makeLayer(true);
  const begin = () => {
    runs.add({ id, box, start: performance.now(), rate });
    if (!frame) frame = requestAnimationFrame(paint);
  };
  if (image.complete && image.naturalWidth) {
    begin();
    return;
  }
  // The sheet is still loading: start the clip when it arrives, unless the round was cleared meanwhile.
  const generation = epoch;
  image.addEventListener('load', () => { if (generation === epoch) begin(); }, { once: true });
}

export function clearMotion() {
  epoch++;
  runs.clear();
  if (badge) badge.style.display = 'none';
  if (betPill) betPill.style.display = 'none';
}

const centered = (rect: DOMRect, size: number): Box => ({
  x: rect.left + rect.width / 2 - size / 2, y: rect.top + rect.height / 2 - size / 2, w: size, h: size,
});

export function playDiamondSweep(cell: DOMRect) {
  start('diamond-sweep', centered(cell, 280 * Math.min(cell.width * .87 / 280, cell.height * .9 / 226)));
}

export function playPrismTrigger(cell: DOMRect) {
  start('prism-trigger', centered(cell, 400 * Math.min(cell.width * .87, cell.height * .9) / 280));
}

export function playCascade(cell: DOMRect, rate: number) {
  start('cascade-clear-drop', centered(cell, 256 * cell.width / 123), rate);
}

export function playBigWin(multiple: number, reels: DOMRect) {
  start(bigWinTier(multiple), centered(reels, reels.width * 1.25));
}

let badge: HTMLDivElement | undefined;
let badgeTimer = 0;
const badgeLook = (level: number) => level >= 4
  ? ['linear-gradient(180deg,#f27bff,#9a2fe0)', '#fff', '#3d0f6e', '#e07bff']
  : level === 3 ? ['linear-gradient(180deg,#ff9a5a,#e2452b)', '#fff7ee', '#6e1a10', '#ff7a4a']
    : ['linear-gradient(180deg,#ffcf4a,#e8892b)', '#3a1206', '#7a3a10', '#ffb84d'];

// Multiplier badge above the win amount while a match pays (win plus clear phases).
export function showMultiplier(level: number, middleCell: DOMRect, holdMs: number) {
  if (!enabled) return;
  if (!badge) {
    badge = document.createElement('div');
    badge.setAttribute('aria-hidden', 'true');
    Object.assign(badge.style, {
      position: 'fixed', zIndex: '45', pointerEvents: 'none', padding: '.06em .55em .1em', borderRadius: '999px',
      border: '2px solid #fff3b0', font: '900 clamp(18px,5.6vw,30px)/1.1 Cinzel, serif', display: 'none',
    });
    document.body.append(badge);
  }
  const [background, color, edge, glow] = badgeLook(level);
  badge.textContent = '×' + level;
  Object.assign(badge.style, {
    background, color, boxShadow: `0 2px 0 ${edge}, 0 0 14px ${glow}`, display: 'block',
    left: middleCell.left + middleCell.width / 2 + 'px', top: middleCell.top + middleCell.height / 2 - 30 + 'px',
    transform: 'translate(-50%,-100%)', animation: 'none',
  });
  void badge.offsetWidth;
  badge.style.animation = 'pilot-mult .26s cubic-bezier(.2,1.5,.4,1)';
  clearTimeout(badgeTimer);
  badgeTimer = window.setTimeout(() => { if (badge) badge.style.display = 'none'; }, holdMs);
}

export function betMultiple(payout: number, stake: number) {
  const ratio = payout / stake;
  const text = ratio >= 10 ? Math.round(ratio).toString() : ratio.toFixed(1).replace(/\.0$/, '');
  return text + '×';
}

let betPill: HTMLDivElement | undefined;
let betTimer = 0;

// Win-to-bet multiple under the win amount. holdMs 0 keeps it until the next spin.
export function showBetMultiple(payout: number, stake: number, middleCell: DOMRect, holdMs: number, total: boolean) {
  if (!enabled || payout <= 0) return;
  if (!betPill) {
    betPill = document.createElement('div');
    betPill.setAttribute('aria-hidden', 'true');
    Object.assign(betPill.style, {
      position: 'fixed', zIndex: '45', pointerEvents: 'none', padding: '.12em .7em', borderRadius: '999px',
      background: 'rgba(26,12,48,.88)', border: '1.5px solid #ffe18b', color: '#fff3c4',
      font: '800 clamp(12px,3.6vw,16px)/1.2 Inter, system-ui, sans-serif', letterSpacing: '.04em', display: 'none',
      whiteSpace: 'nowrap',
    });
    document.body.append(betPill);
  }
  betPill.textContent = (total ? 'TOTAL ' : '') + betMultiple(payout, stake) + ' BET';
  Object.assign(betPill.style, {
    display: 'block', left: middleCell.left + middleCell.width / 2 + 'px', top: middleCell.top + middleCell.height / 2 + 30 + 'px',
    transform: 'translate(-50%,0)',
  });
  clearTimeout(betTimer);
  if (holdMs) betTimer = window.setTimeout(() => { if (betPill) betPill.style.display = 'none'; }, holdMs);
}

// A gold frame multiplier flies from its cell to the win line, where it joins the bank.
export function flyGold(value: number, from: DOMRect, to: DOMRect, ms: number) {
  if (!enabled) return;
  const pill = document.createElement('div');
  pill.setAttribute('aria-hidden', 'true');
  pill.textContent = '×' + value;
  Object.assign(pill.style, {
    position: 'fixed', zIndex: '46', pointerEvents: 'none', padding: '.08em .6em .12em', borderRadius: '999px',
    background: 'linear-gradient(180deg,#ff5a52,#b3121a)', border: '2px solid #ffe18b', color: '#fff',
    font: '900 clamp(16px,5vw,26px)/1.1 Inter, system-ui, sans-serif', boxShadow: '0 0 16px #ffb84d',
    left: from.left + from.width / 2 + 'px', top: from.top + from.height / 2 + 'px',
  });
  document.body.append(pill);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const run = pill.animate([
    { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.25)', opacity: 1, offset: .22 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7)`, opacity: .9 },
  ], { duration: Math.max(200, ms), easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  const remove = () => pill.remove();
  run.onfinish = remove;
  run.oncancel = remove;
  window.setTimeout(remove, Math.max(200, ms) + 400);
}

// Test hook for the preview copy.
Object.assign(window, { __motion: { playBigWin, playCascade, playDiamondSweep, playPrismTrigger } });
