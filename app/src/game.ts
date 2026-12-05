export const symbols = [
  { name: 'Cherries', glyph: '🍒', weight: 37, pays: 10 },
  { name: 'Lemon', glyph: '🍋', weight: 22, pays: 16 },
  { name: 'Plum', glyph: '🟣', weight: 15, pays: 25 },
  { name: 'Watermelon', glyph: '🍉', weight: 10, pays: 45 },
  { name: 'Seven', glyph: '7', weight: 7, pays: 90 },
  { name: 'Diamond', glyph: '💎', weight: 3, pays: 180 },
] as const;

export const lines = [
  { name: 'Top', cells: [0, 1, 2] },
  { name: 'Middle', cells: [3, 4, 5] },
  { name: 'Bottom', cells: [6, 7, 8] },
  { name: 'Falling diagonal', cells: [0, 4, 8] },
  { name: 'Rising diagonal', cells: [6, 4, 2] },
  { name: 'Left column', cells: [0, 3, 6] },
  { name: 'Center column', cells: [1, 4, 7] },
  { name: 'Right column', cells: [2, 5, 8] },
] as const;

export const startingCredits = 1000;
export const bets = [5, 10, 25, 50, 100] as const;
export const maxCredits = 10_000;
export const multiplierOdds = [
  { value: 1, below: 0.94 },
  { value: 2, below: 0.98 },
  { value: 3, below: 0.995 },
  { value: 4, below: 0.999 },
  { value: 5, below: 1 },
] as const;

export function chooseMultiplier(roll: number) {
  return multiplierOdds.find(option => roll < option.below)?.value ?? 5;
}
export const initialGrid = [5, 4, 2, 1, 5, 0, 3, 0, 4];
export const prismId = symbols.length;
export const jewelRanks = [
  { name: 'Jewelled J', rank: 'j', weight: 2, pays: 12 },
  { name: 'Jewelled Q', rank: 'q', weight: 2, pays: 18 },
  { name: 'Jewelled K', rank: 'k', weight: 1, pays: 28 },
  { name: 'Jewelled A', rank: 'a', weight: 1, pays: 40 },
] as const;
export const timelessSymbols = [...symbols, { name: 'Prism Scatter', weight: 0, pays: 0 }, ...jewelRanks, { name: 'Wild', weight: 0, pays: 0 }];
export const timelessReelOrder = [0, 1, 2, 3, 4, 7, 8, 9, 10, 5] as const;
export const prismChance = .06;
export const prismFreeSpins = 5;
export const prismTiers = {
  Grand: { minimum: 6, multiplier: 1000 },
  Major: { minimum: 5, multiplier: 100 },
  Minor: { minimum: 4, multiplier: 50 },
  Mini: { minimum: 3, multiplier: 10 },
} as const;

export function deal(random = Math.random, includePrisms = false): number[] {
  const weight = timelessSymbols.reduce((sum, symbol) => sum + symbol.weight, 0);
  return Array.from({ length: 9 }, () => {
    const roll = random();
    let cumulative = 0;
    const id = timelessReelOrder.find(index => {
      cumulative += timelessSymbols[index].weight;
      return roll < cumulative / weight;
    })!;
    if (!includePrisms) return id;
    const share = timelessSymbols[id].weight / weight;
    // Reserve the same share of each symbol's roll interval for Prism.
    const center = cumulative / weight - share / 2;
    return Math.abs(roll - center) < share * prismChance / 2 ? prismId : id;
  });
}

// Scales every line payout. 1 would pay about 157% over the whole game (lines, cascades, Prism awards, free spins);
// 0.56 brings that to about 95%. The Prism tier awards are multiples of the bet and are not scaled.
export const payScale = 0.32;

export function linePayout(symbolId: number, bet: number, multiplier = 1) {
  return Math.round(timelessSymbols[symbolId].pays * bet * multiplier * payScale / lines.length);
}

export function score(grid: number[], bet: number, multiplier = 1) {
  const wins = lines.flatMap(line => {
    const symbolId = grid[line.cells[0]];
    if (symbolId === prismId || !line.cells.every(cell => grid[cell] === symbolId)) return [];
    const payout = linePayout(symbolId, bet, multiplier);
    return [{ ...line, multiplier, payout }];
  });
  return { wins, payout: wins.reduce((sum, win) => sum + win.payout, 0) };
}

export function prismAward(grid: readonly number[], bet: number) {
  const count = grid.filter(id => id === prismId).length;
  for (const [name, tier] of Object.entries(prismTiers)) {
    if (count >= tier.minimum) return { name, payout: tier.multiplier * bet };
  }
  return undefined;
}

export const cascadeMultipliers = [2, 3, 4] as const;
export const maxCascadeDrops = cascadeMultipliers.length;
export type CascadeFall = { id: number; column: number; from: number; to: number; gold?: number };

// Gold frames. A frame carries a multiplier. When its symbol is part of a win, the multiplier is banked and the
// symbol cracks open into a Wild for the next drop. The bank multiplies the whole spin's win at the end. In the
// base game the bank starts at zero each spin. In free spins it carries over from spin to spin.
export const wildId = 11;
export const goldValues = [2, 3, 5, 10, 25, 100] as const;
const goldWeights = [50, 28, 14, 6, 1.8, .2];
export const goldChance = .022;
export type RandomSource = () => number;

// The gold layer has its own random source so it never disturbs the symbol rolls. Tests may set `__goldRandom`.
export function goldSource(): RandomSource {
  const hook = (globalThis as { __goldRandom?: RandomSource }).__goldRandom;
  if (hook) return hook;
  let state = crypto.getRandomValues(new Uint32Array(1))[0];
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function dealGold(grid: readonly number[], random: RandomSource): number[] {
  const total = goldWeights.reduce((sum, weight) => sum + weight, 0);
  return grid.map(id => {
    if (id === prismId || id === wildId || random() >= goldChance) return 0;
    let roll = random() * total;
    return goldValues[goldWeights.findIndex(weight => (roll -= weight) < 0)] ?? goldValues[0];
  });
}

type Scored = { wins: readonly { cells: readonly number[]; payout: number }[]; payout: number };

// A Wild takes the symbol that pays most. Unused Wilds count as a symbol that matches nothing.
function withWilds<R extends Scored>(score: (grid: number[], multiplier: number) => R, candidates: readonly number[]) {
  return (grid: number[], multiplier: number): R => {
    const wilds = grid.flatMap((id, cell) => id === wildId ? [cell] : []);
    if (!wilds.length) return score(grid, multiplier);
    const work = grid.map((id, cell) => id === wildId ? -1 - cell : id);
    for (const cell of wilds) {
      let best = -1 - cell;
      let top = score(work, multiplier).payout;
      for (const candidate of candidates) {
        work[cell] = candidate;
        const payout = score(work, multiplier).payout;
        if (payout > top) { top = payout; best = candidate; }
      }
      work[cell] = best;
    }
    return score(work, multiplier);
  };
}

export type CascadeBoard<R extends Scored> = {
  cols: number; rows: number; initial: number[]; openingMultiplier: number;
  score: (grid: number[], multiplier: number) => R;
  refill: () => number[];
  candidates: readonly number[];
  gold?: number[]; bank?: number; goldRandom?: RandomSource;
};

export function cascadeBoard<R extends Scored>(board: CascadeBoard<R>) {
  const { cols, rows } = board;
  const score = withWilds(board.score, board.candidates);
  const steps: { grid: number[]; gold: number[]; result: R; falls: CascadeFall[]; converted: number[]; bank: number }[] = [];
  let grid = board.initial;
  let gold = board.gold ?? grid.map(() => 0);
  let bank = board.bank ?? 0;
  let result = score(grid, board.openingMultiplier);
  let base = result.payout;
  while (result.wins.length && steps.length < maxCascadeDrops) {
    const cleared = new Set<number>(result.wins.flatMap(win => [...win.cells]));
    const converted = [...cleared].filter(cell => gold[cell] > 0);
    for (const cell of converted) {
      bank += gold[cell];
      cleared.delete(cell);
    }
    const next = [...grid];
    const nextGold = [...gold];
    const falls: CascadeFall[] = [];
    const refill = board.refill();
    const refillGold = board.goldRandom ? dealGold(refill, board.goldRandom) : refill.map(() => 0);
    for (let column = 0; column < cols; column++) {
      let to = rows - 1;
      for (let from = rows - 1; from >= 0; from--) {
        const cell = from * cols + column;
        if (cleared.has(cell)) continue;
        const wild = converted.includes(cell);
        const id = wild ? wildId : grid[cell];
        const frame = wild ? 0 : gold[cell];
        next[to * cols + column] = id;
        nextGold[to * cols + column] = frame;
        falls.push(frame ? { id, column, from, to, gold: frame } : { id, column, from, to });
        to--;
      }
      const vacancies = to + 1;
      for (; to >= 0; to--) {
        const cell = to * cols + column;
        next[cell] = refill[cell];
        nextGold[cell] = refillGold[cell];
        falls.push(nextGold[cell] ? { id: next[cell], column, from: to - vacancies, to, gold: nextGold[cell] } : { id: next[cell], column, from: to - vacancies, to });
      }
    }
    steps.push({ grid, gold, result, falls, converted, bank });
    grid = next;
    gold = nextGold;
    result = score(grid, cascadeMultipliers[steps.length - 1]);
    base += result.payout;
  }
  const payout = bank > 0 ? Math.round(base * bank) : base;
  return { steps, grid, gold, bank, base, outcome: { wins: result.wins as R['wins'], payout } };
}

export function resolveCascades(initial: number[], bet: number, multiplier: number, random = Math.random,
  gold?: { gold: number[]; bank: number; random: RandomSource }) {
  return cascadeBoard<ReturnType<typeof score>>({
    cols: 3, rows: 3, initial, openingMultiplier: multiplier,
    score: (grid, factor) => score(grid, bet, factor),
    refill: () => deal(random),
    candidates: timelessReelOrder,
    gold: gold?.gold, bank: gold?.bank, goldRandom: gold?.random,
  });
}
