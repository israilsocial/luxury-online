import { Howl, Howler } from 'howler';
import spinClip from './sfx/timeless-reel-roll.mp3';
import stopClip from './sfx/timeless-reel-stop.mp3';
import winClip from './sfx/timeless-win.mp3';
import celebrationClip from './sfx/timeless-celebrate.mp3';
import musicClip from './sfx/timeless-cafe.mp3';
import freeMusicClip from './sfx/timeless-free-spins.mp3';
import type { RoundEffect } from './round-events.ts';

function audioUrl(bytes: Uint8Array) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return 'data:audio/mpeg;base64,' + btoa(binary);
}
const clip = (bytes: Uint8Array, volume: number, loop = false) => new Howl({
  src: [audioUrl(bytes)],
  format: ['mp3'],
  volume,
  loop,
});
let effects: Record<RoundEffect, Howl> | undefined;
let music: Howl | undefined;
let freeMusic: Howl | undefined;
let activeMusic: Howl | undefined;
let musicId: number | undefined;
let musicRequested = false;
let freeMusicRequested = false;
let unlocked = false;

function musicLoop(bytes: Uint8Array) {
  const track = clip(bytes, .17, true);
  track.on('playerror', (id: number) => {
    if (activeMusic === track && musicId === id) musicId = undefined;
  });
  return track;
}

export function preloadAudio() {
  effects ??= { spin: clip(spinClip, .36), stop: clip(stopClip, .45), win: clip(winClip, .35), celebrate: clip(celebrationClip, .45) };
  music ??= musicLoop(musicClip);
}

export async function unlockAudio() {
  try {
    preloadAudio();
    if (Howler.ctx?.state !== 'running') await Howler.ctx?.resume();
    unlocked = true;
    setMusic(musicRequested, freeMusicRequested);
  } catch { /* Audio can be disabled by the browser. */ }
}

export function playEffect(kind: RoundEffect) {
  if (!unlocked || !effects) return;
  if (kind === 'stop') effects.stop.stop();
  else stopEffect();
  effects[kind].play();
}

export function stopEffect() {
  if (effects) for (const effect of Object.values(effects)) effect.stop();
}

export function setMusic(active: boolean, freeSpins = false) {
  musicRequested = active;
  freeMusicRequested = freeSpins;
  if (active && unlocked && freeSpins) freeMusic ??= musicLoop(freeMusicClip);
  const wanted = active && unlocked ? (freeSpins ? freeMusic : music) : undefined;
  if (wanted !== activeMusic) {
    if (musicId !== undefined) activeMusic?.stop(musicId);
    activeMusic = wanted;
    musicId = undefined;
  }
  if (activeMusic && musicId === undefined) musicId = activeMusic.play();
}

export function suspendAudio() {
  setMusic(false);
  stopEffect();
}

// Timeless Diamonds has a single voice. The shared audio interface expects this function.
export function setVoice(_game: number) {}
