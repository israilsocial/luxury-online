import { bets, maxCascadeDrops, maxCredits, prismFreeSpins, prismTiers, startingCredits } from './game.ts';

export const maxHistory = 30;
export type SpinRecord = { bet: number; free: boolean; credited: number; points: number; drops: number; tier?: string };

export type Guest = {
  credits: number;
  best: number;
  points: number;
  highestPayout: number;
  timelessWins: number[];
  prismBonus?: { remaining: number; bet: number; game?: number; bank?: number };
  spinHistory: SpinRecord[];
  spins: number;
  bet: number;
  sound: boolean;
  music: boolean;
  reduced: boolean;
  fastSpin: boolean;
  leftHand: boolean;
  reminder: number;
};

const guestKey = 'luxury-online.guest.v1';
const ageKey = 'luxury-online.age.v2';
const oldAgeKey = 'luxury-online.age.v1';

export const newGuest = (): Guest => ({
  credits: startingCredits, best: 0, points: 0, highestPayout: 0, timelessWins: [], spinHistory: [], spins: 0,
  bet: bets[1], sound: true, music: true, reduced: false, fastSpin: false, leftHand: false, reminder: 0,
});

export function winExtremes(values: readonly number[]) {
  const sorted = [...new Set(values.filter(value => Number.isSafeInteger(value) && value > 0))].sort((a, b) => b - a);
  return sorted.length <= 4 ? sorted : [...sorted.slice(0, 2), ...sorted.slice(-2)];
}

export function age(): 'adult' | 'underage' | null {
  try {
    const value = localStorage.getItem(ageKey);
    if (value === 'adult' || value === 'underage') return value;
    return localStorage.getItem(oldAgeKey) === 'underage' ? 'underage' : null;
  } catch { return null; }
}

export function setAge(value: 'adult' | 'underage') {
  try { localStorage.setItem(ageKey, value); return true; }
  catch { return false; }
}

export function hasGuest() {
  try { return localStorage.getItem(guestKey) !== null; }
  catch { return false; }
}

export function loadGuest(): Guest {
  const defaults = newGuest();
  try {
    const data = JSON.parse(localStorage.getItem(guestKey) ?? '{}') as Partial<Guest>;
    if (!data || typeof data !== 'object') return defaults;
    const validNumber = (value: unknown): value is number =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    for (const field of ['credits', 'best', 'highestPayout', 'spins', 'points'] as const) {
      const value = data[field];
      if (validNumber(value)) defaults[field] = value;
    }
    defaults.credits = Math.min(maxCredits, defaults.credits);
    if (Array.isArray(data.timelessWins)) defaults.timelessWins = winExtremes(data.timelessWins);
    for (const field of ['sound', 'music', 'reduced', 'fastSpin', 'leftHand'] as const) {
      const value = data[field];
      if (typeof value === 'boolean') defaults[field] = value;
    }
    if (bets.some(bet => bet === data.bet)) defaults.bet = data.bet!;
    const bonus = data.prismBonus;
    if (bonus && validNumber(bonus.remaining) && bonus.remaining > 0 && bonus.remaining <= prismFreeSpins &&
        bets.some(bet => bet === bonus.bet)) {
      const game = Number.isInteger(bonus.game) && bonus.game! >= 1 && bonus.game! <= 8 ? bonus.game : undefined;
      const bank = validNumber(bonus.bank) && bonus.bank! > 0 && bonus.bank! <= 1_000_000 ? Math.floor(bonus.bank!) : 0;
      defaults.prismBonus = { remaining: bonus.remaining, bet: bonus.bet, ...(game ? { game } : {}), ...(bank ? { bank } : {}) };
    }
    if (Array.isArray(data.spinHistory)) defaults.spinHistory = data.spinHistory.slice(0, maxHistory).flatMap(record => {
      if (!record || typeof record.free !== 'boolean' || !bets.some(bet => bet === record.bet) ||
          !validNumber(record.credited) || record.credited > maxCredits || !validNumber(record.points) ||
          !validNumber(record.drops) || record.drops > maxCascadeDrops) return [];
      const { bet, free, credited, points, drops, tier } = record;
      return [{ bet, free, credited, points, drops, tier: Object.keys(prismTiers).find(name => name === tier) }];
    });
    if ([0, 15, 30, 60].some(minutes => minutes === data.reminder)) defaults.reminder = data.reminder!;
  } catch { /* A missing or invalid record becomes a fresh guest profile. */ }
  return defaults;
}

export function saveGuest(guest: Guest) {
  try { localStorage.setItem(guestKey, JSON.stringify(guest)); return true; }
  catch { return false; }
}

export function deleteGuest() {
  try {
    localStorage.removeItem(guestKey);
    localStorage.removeItem(ageKey);
    localStorage.removeItem(oldAgeKey);
    return true;
  } catch { return false; }
}
