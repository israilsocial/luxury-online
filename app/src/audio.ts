import type { RoundEffect } from './round-events.ts';

// Sound for games 1 to 8. Every effect is synthesized and every game has its own spin roll, reel stop, win accent
// and background music, so no two games share a sound and none reuses the recorded Timeless Diamonds clips.

// Sound has its own random source. Using Math.random would consume rolls that belong to the game.
let seed = 20240607;
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

type Accent = 'glass' | 'brass' | 'marimba' | 'sparkle' | 'flute' | 'coin' | 'zap' | 'wolf';
type Voice = {
  accent: Accent;
  music: { root: number; scale: number[]; bpm: number; wave: OscillatorType; cutoff: number; melody: (number | null)[]; bass: number[]; pad: boolean; level: number };
};

const voices: Voice[] = [
  /* 0 unused (Timeless Diamonds has its own audio module) */
  { accent: 'glass', music: { root: 261.63, scale: [0, 2, 4, 7, 9], bpm: 96, wave: 'triangle', cutoff: 3200, melody: [0, 2, 4, 2, 5, 4, 2, 1], bass: [0, -3, -2, -3], pad: true, level: .06 } },
  /* 1 Diamond Fortunator */
  { accent: 'glass', music: { root: 261.63, scale: [0, 2, 4, 7, 9], bpm: 96, wave: 'triangle', cutoff: 3200, melody: [0, 2, 4, 2, 5, 4, 2, 1], bass: [0, -3, -2, -3], pad: true, level: .06 } },
  /* 2 Royal Fortunator */
  { accent: 'brass', music: { root: 220, scale: [0, 2, 3, 5, 7, 8, 11], bpm: 84, wave: 'sawtooth', cutoff: 1500, melody: [0, null, 2, 4, 5, null, 4, 2, 0, null, -1, 0], bass: [0, 0, 3, 4], pad: true, level: .05 } },
  /* 3 Charge the Clovers */
  { accent: 'marimba', music: { root: 293.66, scale: [0, 2, 4, 5, 7, 9, 11], bpm: 112, wave: 'sine', cutoff: 4200, melody: [0, 4, 2, 4, 5, 4, 2, 0, 4, 7, 5, 4], bass: [0, 4, 3, 4], pad: false, level: .075 } },
  /* 4 4 Supercharged Clovers */
  { accent: 'sparkle', music: { root: 329.63, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 104, wave: 'sine', cutoff: 5000, melody: [0, 2, 4, 7, 9, 7, 4, 2, 0, 4, 2, 7], bass: [0, 3, 4, 3], pad: true, level: .06 } },
  /* 5 King of the Sky */
  { accent: 'flute', music: { root: 196, scale: [0, 2, 4, 5, 7, 9, 10], bpm: 72, wave: 'sine', cutoff: 2600, melody: [4, null, null, 5, 7, null, 9, null, 7, null, 5, null], bass: [0, 3, 4, 3], pad: true, level: .065 } },
  /* 6 Energy Coins */
  { accent: 'coin', music: { root: 246.94, scale: [0, 3, 5, 7, 10], bpm: 128, wave: 'square', cutoff: 1800, melody: [0, null, 2, null, 3, 2, null, 4, 3, null, 2, 0], bass: [0, 0, 2, 0, 3, 3, 2, 0], pad: false, level: .04 } },
  /* 7 Lightning Clovers */
  { accent: 'zap', music: { root: 185, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 132, wave: 'sawtooth', cutoff: 1400, melody: [0, 0, 3, 0, 4, 0, 3, 2, 0, 0, 5, 4], bass: [0, 0, 0, 3, 0, 0, 4, 3], pad: false, level: .045 } },
  /* 8 Wolf Power */
  { accent: 'wolf', music: { root: 164.81, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 76, wave: 'triangle', cutoff: 2200, melody: [0, null, null, 2, null, 4, null, null, 3, null, 2, null], bass: [0, 0, 5, 4], pad: true, level: .065 } },
];

let context: AudioContext | undefined;
let room: ConvolverNode | undefined;
let voice = voices[1];
let musicTimer: number | undefined;
let musicBus: GainNode | undefined;
let musicRequested = false;
let spinBus: GainNode | undefined;
let step = 0;

function impulse(audioContext: AudioContext) {
  const length = Math.floor(audioContext.sampleRate * .9);
  const buffer = audioContext.createBuffer(2, length, audioContext.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index++) data[index] = (rand() * 2 - 1) * Math.pow(1 - index / length, 2.6);
  }
  const convolver = audioContext.createConvolver();
  convolver.buffer = buffer;
  convolver.connect(audioContext.destination);
  return convolver;
}

export async function unlockAudio() {
  try {
    if (!context) {
      context = new AudioContext();
      context.addEventListener('statechange', syncMusic);
      room = impulse(context);
    }
    await context.resume();
  } catch { /* The game also works without audio. */ }
}

export function setVoice(game: number) {
  const next = voices[Math.min(Math.max(game, 1), voices.length - 1)];
  if (next === voice) return;
  voice = next;
  if (musicRequested) {
    stopMusic();
    syncMusic();
  }
}

// One oscillator note with an exponential envelope. The frequency can glide from f0 to f1.
function osc(type: OscillatorType, f0: number, f1: number, start: number, length: number, volume: number, output?: AudioNode, attack = .012) {
  if (context?.state !== 'running') return;
  const now = context.currentTime + start;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(f0, now);
  if (f1 !== f0) oscillator.frequency.exponentialRampToValueAtTime(f1, now + length);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + attack);
  gain.gain.exponentialRampToValueAtTime(.0001, now + length);
  oscillator.connect(gain).connect(output ?? context.destination);
  oscillator.start(now);
  oscillator.stop(now + length + .02);
}

function noise(start: number, length: number, volume: number, cutoff: number, type: BiquadFilterType = 'lowpass', output?: AudioNode) {
  if (context?.state !== 'running') return;
  const now = context.currentTime + start;
  const frames = Math.floor(context.sampleRate * length);
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < frames; index++) data[index] = rand() * 2 - 1;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = type;
  filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + .03);
  gain.gain.exponentialRampToValueAtTime(.0001, now + length);
  source.connect(filter).connect(gain).connect(output ?? room ?? context.destination);
  source.start(now);
}

const semitone = (root: number, interval: number) => root * Math.pow(2, interval / 12);
const pent = [0, 2, 4, 7, 9];
const climb = (count: number, root: number, scale = pent) =>
  Array.from({ length: count }, (_, index) => semitone(root, scale[index % scale.length] + 12 * Math.floor(index / scale.length)));

// Short synthesized accent that gives each game its own win sound. `big` is used for celebrations.
function accent(kind: Accent, big: boolean) {
  const count = big ? 7 : 4;
  if (kind === 'glass') {
    climb(count, 783.99).forEach((f, i) => [1, 2.76, 5.4].forEach((p, k) => osc('sine', f * p, f * p, i * .09, .7, .11 / (k + 1))));
  } else if (kind === 'brass') {
    const chord = [0, 4, 7, 12];
    (big ? [0, .28] : [0]).forEach(t => chord.forEach(c => osc('sawtooth', semitone(293.66, c), semitone(293.66, c), t, .55, .09)));
  } else if (kind === 'marimba') {
    climb(count, 523.25, [0, 2, 4, 7, 9]).forEach((f, i) => { osc('sine', f, f, i * .08, .28, .16); osc('sine', f * 4, f * 4, i * .08, .08, .05); });
  } else if (kind === 'sparkle') {
    for (let i = 0; i < (big ? 18 : 9); i++) osc('sine', 1400 + rand() * 2200, 1400 + rand() * 2200, i * .055, .25, .11);
  } else if (kind === 'flute') {
    const f = 392;
    osc('sine', f, f * 1.5, 0, big ? 1.5 : .9, .13, undefined, .12);
    osc('sine', f * 2.005, f * 3.01, 0, big ? 1.5 : .9, .035, undefined, .12);
  } else if (kind === 'coin') {
    for (let i = 0; i < (big ? 8 : 3); i++) { osc('square', 2637, 2637, i * .09, .09, .08); osc('sine', 3951, 3951, i * .09 + .03, .16, .11); }
    osc('sawtooth', 1200, 200, 0, .2, .04);
  } else if (kind === 'zap') {
    osc('sawtooth', 2200, 140, 0, .3, .13);
    osc('square', 90, 90, .05, big ? 1.2 : .4, .06);
    noise(.02, big ? 1.3 : .4, big ? .5 : .3, big ? 420 : 900, 'lowpass', context?.destination);
  } else {
    osc('sine', 120, 52, 0, .4, .35);
    if (big) { osc('sine', 330, 520, .25, .8, .09, undefined, .2); osc('sine', 520, 380, 1.05, .8, .08, undefined, .1); }
    else osc('sine', 330, 440, .2, .5, .05, undefined, .15);
  }
}

const SPIN_LENGTH = 3;

// One mechanical reel tick: a very short filtered noise click.
function tick(start: number, volume: number, cutoff: number, output: AudioNode) {
  if (context?.state !== 'running') return;
  const now = context.currentTime + start;
  const frames = Math.floor(context.sampleRate * .03);
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < frames; index++) data[index] = (rand() * 2 - 1) * Math.pow(1 - index / frames, 3);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 1.4;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(output);
  source.start(now);
}

// Slot-machine reel roll: ticks that speed up from a slow start, over a rising whirr. Each game pitches the
// ticks differently, uses its own whirr tone and adds a flavour sound.
const rolls: Record<Accent, { tick: number; level: number; whirr: [OscillatorType, number, number, number]; flavour: (bus: GainNode, at: number, i: number) => void }> = {
  glass: { tick: 4200, level: .55, whirr: ['triangle', 220, 440, .05], flavour: (bus, at, i) => { if (i % 6 === 0) osc('sine', 2400 + (i % 4) * 300, 2400 + (i % 4) * 300, at, .35, .05, bus); } },
  brass: { tick: 1800, level: .8, whirr: ['sawtooth', 80, 170, .035], flavour: () => {} },
  marimba: { tick: 2600, level: .45, whirr: ['sine', 260, 390, .04], flavour: (bus, at, i) => { if (i % 3 === 0) osc('sine', 523.25 * Math.pow(2, pent[i % 5] / 12), 523.25 * Math.pow(2, pent[i % 5] / 12), at, .09, .06, bus); } },
  sparkle: { tick: 5200, level: .5, whirr: ['sine', 330, 660, .035], flavour: (bus, at, i) => { if (i % 2 === 0) { const f = 2400 + rand() * 2800; osc('sine', f, f, at, .1, .04, bus); } } },
  flute: { tick: 2200, level: .4, whirr: ['sine', 196, 330, .05], flavour: () => {} },
  coin: { tick: 3400, level: .6, whirr: ['square', 140, 280, .02], flavour: (bus, at, i) => { if (i % 5 === 0) osc('sine', 3951, 3951, at, .14, .05, bus); } },
  zap: { tick: 3000, level: .7, whirr: ['sawtooth', 100, 220, .03], flavour: (bus, at, i) => { if (i % 9 === 0) osc('sawtooth', 2000, 300, at, .18, .035, bus); } },
  wolf: { tick: 1400, level: 1, whirr: ['triangle', 70, 150, .08], flavour: (bus, at, i) => { if (i % 8 === 0) osc('sine', 110, 55, at, .25, .18, bus); } },
};

function spinRoll(kind: Accent, bus: GainNode) {
  const roll = rolls[kind];
  osc(roll.whirr[0], roll.whirr[1], roll.whirr[2], 0, SPIN_LENGTH, roll.whirr[3], bus, .35);
  let at = 0, i = 0, gap = .11;
  while (at < SPIN_LENGTH) {
    tick(at, roll.level * (.8 + rand() * .4), roll.tick * (.92 + rand() * .16), bus);
    roll.flavour(bus, at, i++);
    at += gap;
    gap = Math.max(.045, gap * .93);
  }
}

// Short sound for each reel stopping, also specific to the game.
function reelStop(kind: Accent) {
  osc('sine', 150, 60, 0, .14, .22);
  noise(0, .06, .12, 2200, 'bandpass');
  if (kind === 'glass') { osc('sine', 1568, 1568, 0, .35, .12); osc('sine', 4326, 4326, 0, .2, .04); }
  else if (kind === 'brass') { osc('sawtooth', 160, 90, 0, .18, .1); osc('triangle', 320, 320, 0, .1, .06); }
  else if (kind === 'marimba') { osc('sine', 784, 784, 0, .2, .17); osc('sine', 3136, 3136, 0, .06, .05); }
  else if (kind === 'sparkle') { osc('sine', 3000, 3000, 0, .15, .09); osc('sine', 4500, 4500, .03, .1, .05); }
  else if (kind === 'flute') osc('sine', 523.25, 523.25, 0, .35, .1, undefined, .05);
  else if (kind === 'coin') { osc('square', 2637, 2637, 0, .05, .05); osc('sine', 3951, 3951, .02, .12, .07); }
  else if (kind === 'zap') { noise(0, .12, .2, 1500); osc('sawtooth', 500, 90, 0, .12, .07); }
  else { osc('sine', 110, 50, 0, .3, .3); noise(0, .1, .1, 200); }
}

export function playEffect(kind: RoundEffect) {
  if (context?.state !== 'running') return;
  if (kind === 'spin') {
    stopEffect();
    const bus = context.createGain();
    bus.connect(context.destination);
    spinBus = bus;
    spinRoll(voice.accent, bus);
  } else if (kind === 'stop') {
    reelStop(voice.accent);
  } else {
    stopEffect();
    accent(voice.accent, kind === 'celebrate');
  }
}

export function stopEffect() {
  const bus = spinBus;
  spinBus = undefined;
  if (!bus || !context) return;
  const now = context.currentTime;
  bus.gain.setValueAtTime(bus.gain.value, now);
  bus.gain.linearRampToValueAtTime(0, now + .06);
  window.setTimeout(() => bus.disconnect(), 200);
}

export function setMusic(active: boolean) {
  musicRequested = active;
  syncMusic();
}

function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = undefined;
  musicBus?.disconnect();
  musicBus = undefined;
}

function syncMusic() {
  if (!musicRequested || context?.state !== 'running') {
    stopMusic();
    return;
  }
  if (musicTimer !== undefined) return;
  const { root, scale, bpm, wave, cutoff, melody, bass, pad, level } = voice.music;
  const bus = context.createGain();
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = cutoff;
  bus.connect(lowpass).connect(context.destination);
  musicBus = bus;
  step = 0;
  const degree = (value: number) => semitone(root, scale[((value % scale.length) + scale.length) % scale.length] + 12 * Math.floor(value / scale.length));
  const eighth = 30 / bpm;
  const tick = () => {
    const beat = step++;
    const note = melody[beat % melody.length];
    if (note !== null) osc(wave, degree(note), degree(note), 0, eighth * 3.2, level, bus);
    if (beat % 4 === 0) osc(wave === 'square' ? 'triangle' : wave, degree(bass[(beat / 4) % bass.length]) / 2, degree(bass[(beat / 4) % bass.length]) / 2, 0, eighth * 4, level * .9, bus);
    if (pad && beat % 8 === 0) [0, 2, 4].forEach(offset => osc('triangle', degree(bass[(beat / 8) % bass.length] + offset), degree(bass[(beat / 8) % bass.length] + offset), 0, eighth * 8.5, level * .35, bus, .5));
  };
  tick();
  musicTimer = window.setInterval(tick, eighth * 1000);
}

export function suspendAudio() {
  setMusic(false);
  stopEffect();
  void context?.suspend().catch(() => {});
}
