import type { Container } from 'pixi.js';

type Point = { x: number; y: number };
type Options = { manual: boolean; size: number; particles: number; glow: number };

export function createEffectRuntime(root: Container, options: {
  quality: 'low';
  readJson(url: URL): Promise<unknown>;
  imageUrl(url: URL): URL;
}): Promise<{
  preloadEffects(ids: string[]): Promise<void>;
  playEffect(id: string, position: Point, options: Options): Promise<string>;
  updateEffect(id: string, options: { position: Point; size: number }): void;
  seekEffect(id: string, phase: number): void;
  stopEffect(id: string): boolean;
  clearEffects(): void;
  dispose(): void;
}>;
