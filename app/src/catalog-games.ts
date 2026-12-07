import gameData from 'catalog-game-data';
import { cascadeBoard, cascadeMultipliers, prismTiers, type CascadeFall, type RandomSource } from './game.ts';

type Rule = 'columns' | 'diagonals' | 'corners' | 'clusters' | 'ways' | 'scatter' | 'links' | 'wild';
type Theme = { cols: number; rows: number; rule: Rule; names: string[]; pays: number[]; instructions: string };

export const classic = gameData[0] as { cols: 3; rows: 3; instructions: string };
export const themes = gameData.slice(1) as Theme[];

// Symbol ids: 0 to 5 are the game's own symbols, 6 is the Free Spin scatter, 7 to 10 are the jewelled J, Q, K and A.
export const scatterId = 6;
export const rankIds = [7, 8, 9, 10] as const;
export const rankNames = ['Jewelled J', 'Jewelled Q', 'Jewelled K', 'Jewelled A'] as const;
export const scatterNames = ['Diamond Prism', 'Royal Crest', 'Lucky Clover', 'Super Clover', 'Sky Crown', 'Power Core', 'Storm Bolt', 'Wolf Moon'] as const;
export const themeSymbolCount = 12;
const dealOrder = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10] as const;

// Per game balance. `scale` multiplies every line payout, `scatter` is the chance a cell holds a Free Spin scatter on
// a paid spin, `weights` follows dealOrder. Values come from tools/tune_games.mjs and target about 95% return.
type Tuning = { scale: number; scatter: number; weights: readonly number[] };
const baseWeights = [24, 21, 17, 12, 7, 3, 6, 5, 3, 2] as const;
// Boards that are only three wide use fewer, more common symbols so a line lands more often.
const lineWeights = [34, 26, 15, 8, 4, 2, 5, 3, 2, 1] as const;
const heavyWeights = [38, 27, 14, 7, 3, 2, 4, 2, 2, 1] as const;
export const tuning: Tuning[] = [
  { scale: 0.7604, scatter: 0.0607, weights: heavyWeights },
  { scale: 0.4012, scatter: 0.0627, weights: lineWeights },
  { scale: 0.1656, scatter: 0.0615, weights: heavyWeights },
  { scale: 0.4635, scatter: 0.0351, weights: baseWeights },
  { scale: 0.2286, scatter: 0.0357, weights: baseWeights },
  { scale: 0.1054, scatter: 0.0355, weights: baseWeights },
  { scale: 0.675, scatter: 0.0353, weights: lineWeights },
  { scale: 0.7539, scatter: 0.0354, weights: baseWeights },
];
const tuningOf = (theme: Theme) => tuning[Math.max(0, themes.indexOf(theme))];

export const themeName = (theme: Theme, id: number) =>
  id === scatterId ? scatterNames[Math.max(0, themes.indexOf(theme))] : id > scatterId ? rankNames[id - 7] : theme.names[id];
export function themePays(theme: Theme, id: number) {
  if (id === scatterId) return 0;
  if (id < scatterId) return theme.pays[id];
  const p = theme.pays;
  return [p[1], p[2], Math.round(p[3] * .9), Math.round(p[3] * 1.2)][id - 7];
}

// One line payout in whole coins. A win always pays at least one coin.
export const themePayout = (theme: Theme, id: number, bet: number, factor = 1, multiplier = 1) =>
  Math.max(1, Math.round(bet * themePays(theme, id) * factor * multiplier * tuningOf(theme).scale / 2));
export type Outcome = { wins: { name: string; cells: readonly number[]; multiplier: number; payout: number; trace?: boolean }[]; payout: number };

export function dealTheme(theme: Theme, random = Math.random, includeScatter = false) {
  const { weights, scatter } = tuningOf(theme);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return Array.from({ length: theme.cols * theme.rows }, () => {
    const roll = random();
    let cumulative = 0;
    for (let index = 0; index < dealOrder.length; index++) {
      const share = weights[index] / total;
      cumulative += share;
      if (roll < cumulative || index === dealOrder.length - 1) {
        // Reserve a small slice of each symbol's interval for the scatter, as Timeless Diamonds does for its Prism.
        const center = cumulative - share / 2;
        return includeScatter && Math.abs(roll - center) < share * scatter / 2 ? scatterId : dealOrder[index];
      }
    }
    return dealOrder[0];
  });
}

export function themeAward(grid: readonly number[], bet: number) {
  const count = grid.filter(id => id === scatterId).length;
  for (const [name, tier] of Object.entries(prismTiers)) {
    if (count >= tier.minimum) return { name, payout: tier.multiplier * bet };
  }
  return undefined;
}

export function scoreTheme(theme: Theme, grid: number[], bet: number, openingMultiplier = 1): Outcome {
  const { cols, rows, rule } = theme;
  const wins: Outcome['wins'] = [];
  // `factor` is the rule's own multiple (cluster size, reels, extra symbols). `multiplier` is the board multiplier shown to the player.
  const add = (name: string, cells: number[], id: number, factor = 1, trace = true) => {
    wins.push({ name, cells, multiplier: openingMultiplier, payout: themePayout(theme, id, bet, factor, openingMultiplier), trace });
  };
  const line = (name: string, cells: number[], trace = rule !== 'corners') => {
    const id = rule === 'wild' ? cells.map(cell => grid[cell]).find(symbol => symbol !== 5) ?? 5 : grid[cells[0]];
    if (id !== scatterId && id >= 0 && cells.every(cell => grid[cell] === id || (rule === 'wild' && grid[cell] === 5))) {
      add(name, cells, id, 1, trace);
    }
  };
  if (rule === 'columns') {
    for (let x = 0; x < cols; x++) line('Column ' + (x + 1), Array.from({ length: rows }, (_, y) => y * cols + x));
  } else if (rule === 'diagonals') {
    line('Falling diagonal', [0, 4, 8]);
    line('Rising diagonal', [6, 4, 2]);
  } else if (rule === 'corners') {
    line('Four corners', [0, 2, 6, 8]);
  } else if (rule === 'links' || rule === 'wild') {
    for (let y = 0; y < rows; y++) line('Row ' + (y + 1), Array.from({ length: cols }, (_, x) => y * cols + x));
  } else if (rule === 'clusters') {
    const visited = new Set<number>();
    for (let start = 0; start < grid.length; start++) {
      if (visited.has(start)) continue;
      const id = grid[start];
      if (id === scatterId) continue;
      const group = [start];
      visited.add(start);
      for (const cell of group) {
        const neighbors = [
          cell % cols > 0 ? cell - 1 : -1,
          cell % cols < cols - 1 ? cell + 1 : -1,
          cell - cols, cell + cols,
        ];
        for (const next of neighbors) {
          if (grid[next] !== id || visited.has(next)) continue;
          visited.add(next);
          group.push(next);
        }
      }
      if (group.length >= 4) add(themeName(theme, id) + ' cluster', group, id, group.length - 3, false);
    }
  } else {
    dealOrder.forEach(id => {
      const name = themeName(theme, id);
      const cells = grid.flatMap((symbol, cell) => symbol === id ? [cell] : []);
      if (rule === 'scatter') {
        if (cells.length >= 5) add(name + ' scatter', cells, id, cells.length - 4, false);
        return;
      }
      let consecutive = 0;
      while (consecutive < cols && cells.some(cell => cell % cols === consecutive)) consecutive++;
      if (consecutive >= 3) add(name + ' trail', cells.filter(cell => cell % cols < consecutive), id, consecutive - 2, false);
    });
  }
  // Every game also pays three matching symbols in a row (counted from the left) and in a column (counted from
  // the top). A line that sits inside a win the game rule already paid is skipped, so cells never pay twice.
  const already = wins.slice();
  const extra = (name: string, cells: number[]) => {
    if (!already.some(win => cells.every(cell => win.cells.includes(cell)))) line(name, cells, true);
  };
  for (let y = 0; y < rows; y++) extra('Row ' + (y + 1), [0, 1, 2].map(x => y * cols + x));
  for (let x = 0; x < cols; x++) extra('Column ' + (x + 1), [0, 1, 2].map(y => y * cols + x));
  return { wins, payout: wins.reduce((sum, win) => sum + win.payout, 0) };
}


export type ThemeStep = { grid: number[]; gold: number[]; result: Outcome; falls: CascadeFall[]; converted: number[]; bank: number };

// Winning cells clear, the columns drop and refill, and the board is scored again at 2x, 3x and 4x.
// Gold frames bank their multiplier and turn into Wilds (see cascadeBoard in game.ts).
export function resolveThemeCascades(theme: Theme, initial: number[], bet: number, multiplier: number, random = Math.random,
  gold?: { gold: number[]; bank: number; random: RandomSource }) {
  return cascadeBoard<Outcome>({
    cols: theme.cols, rows: theme.rows, initial, openingMultiplier: multiplier,
    score: (grid, factor) => scoreTheme(theme, grid, bet, factor),
    refill: () => dealTheme(theme, random),
    candidates: dealOrder,
    gold: gold?.gold, bank: gold?.bank, goldRandom: gold?.random,
  });
}
