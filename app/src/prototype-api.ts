import type { CabinetArt, CabinetState } from './cabinet.ts';

export type ReelBox = { x: number; y: number; w: number; h: number };
export type RewardFrame = { image: HTMLCanvasElement; bounds: ReelBox; opacity: number };
export type PrototypeLayout = {
  reels: ReelBox;
  width: number;
  height: number;
  title: ReelBox;
  jewel: ReelBox;
  spinButton: ReelBox;
  tap: number;
  entry: number;
  balance: { text: string; x: number; y: number; maxWidth: number };
  reward?: RewardFrame;
};
export type PrototypeScene = {
  canvas: HTMLCanvasElement;
  pixelBudget: number;
  draw(now: number, backdropChanged: boolean, layout: PrototypeLayout): void;
  dispose(): void;
};
export type Prototype = {
  art(index: number): { title: string; jewel: string; background?: string };
  mount(backdrop: HTMLCanvasElement, state: CabinetState, art: CabinetArt): PrototypeScene | undefined;
  onRestore(callback: () => void): void;
};

declare global {
  interface Window {
    createLuxuryPrototype?: () => Promise<Prototype>;
  }
}
