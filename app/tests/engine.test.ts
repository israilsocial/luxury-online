import assert from 'node:assert/strict';
import test from 'node:test';
import { bets, chooseMultiplier, deal, dealGold, goldValues, lines, maxCascadeDrops, multiplierOdds, payScale, prismAward, prismId, resolveCascades, score, symbols, timelessReelOrder, timelessSymbols, wildId } from '../src/game.ts';

test('Prisms trigger across the opening board, exclude paylines and stay out of refills', () => {
  const board = [prismId, 1, prismId, 0, 0, 0, 2, prismId, 4];
  assert.deepEqual(prismAward(board, 10), { name: 'Mini', payout: 100 });
  assert.equal(prismAward(board.slice(0, 7), 10), undefined);
  assert.equal(score(Array(9).fill(prismId), 10).payout, 0);
  assert.deepEqual(deal(() => .185, true), Array(9).fill(prismId));
  assert(resolveCascades(board, 10, 1, () => .185).steps.every(step =>
    step.falls.every(fall => fall.from >= 0 || fall.id !== prismId)));
});

test('each Prism count pays only the highest eligible tier at the triggering bet', () => {
  for (const [count, name, payout] of [
    [3, 'Mini', 250], [4, 'Minor', 1250], [5, 'Major', 2500], [6, 'Grand', 25000], [9, 'Grand', 25000],
  ] as const) {
    assert.deepEqual(prismAward([...Array(count).fill(prismId), ...Array(9 - count).fill(0)], 25), { name, payout });
  }
});

test('cascades clear shared cells once, preserve column order, and settle on a losing refill', () => {
  const initial = [0, 0, 0, 1, 0, 2, 2, 0, 1];
  const rolls = [.4, .6, .75, .9, .75, .9, .4, .12, .6];
  const chain = resolveCascades(initial, 10, 2, () => rolls.shift()!);
  assert.equal(chain.steps.length, 1);
  assert.deepEqual(chain.grid, [1, 2, 3, 1, 3, 2, 2, 0, 1]);
  assert.deepEqual(chain.steps[0].falls.filter(fall => fall.from < 0).map(fall => fall.to * 3 + fall.column).sort(), [0, 1, 2, 4, 7]);
  assert.equal(chain.outcome.payout, score(initial, 10, 2).payout);
  assert.deepEqual(chain.outcome.wins, []);
});

test('cascades drop survivors, pay refills at increasing multipliers, and bound repeated wins', () => {
  const initial = [1, 2, 3, 0, 0, 0, 2, 3, 4];
  const rolls = [.1, .1, .1, .4, .6, .75, .9, .4, .6, .4, .6, .75, .4, .6, .75, .4, .6, .75];
  const chain = resolveCascades(initial, 10, 3, () => rolls.shift()!);
  assert.equal(chain.steps.length, 2);
  assert.deepEqual(chain.steps[0].falls.find(fall => fall.column === 0 && fall.from === 0), { id: 1, column: 0, from: 0, to: 1 });
  assert.equal(chain.outcome.payout, chain.steps[0].result.payout + chain.steps[1].result.payout);
  assert.equal(chain.steps[1].result.wins[0].multiplier, 2);
  const capped = resolveCascades(Array(9).fill(0), 10, 1, () => .1);
  assert.equal(capped.steps.length, maxCascadeDrops);
  assert.deepEqual(capped.steps.map(step => step.result.wins[0].multiplier), [1, 2, 3]);
  assert.equal(capped.outcome.wins[0].multiplier, 4);
  assert.equal(capped.outcome.payout, 320);
});

test('scores only complete rows, columns and diagonals and stacks payouts', () => {
  const result = score([5, 0, 5, 1, 5, 1, 5, 0, 5], 25, 2);
  assert.equal(result.payout, 720);
  assert.deepEqual(result.wins.map(win => win.cells), [[0, 4, 8], [6, 4, 2]]);
  assert.deepEqual(result.wins.map(win => win.multiplier), [2, 2]);
  assert.equal(score([0, 1, 2, 1, 2, 0, 1, 0, 2], 10).payout, 0);
  for (const bet of bets) {
    const win = score(Array(9).fill(0), bet);
    assert.equal(win.wins.length, lines.length);
    assert.equal(win.payout, Math.round(bet * symbols[0].pays * payScale / lines.length) * lines.length);
  }
});

test('weighted selection covers each exact symbol boundary', () => {
  let boundary = 0;
  for (const index of timelessReelOrder) {
    const { weight } = timelessSymbols[index];
    assert.deepEqual(deal(() => boundary / 100), Array(9).fill(index));
    boundary += weight;
    assert.deepEqual(deal(() => (boundary - 0.01) / 100), Array(9).fill(index));
  }
  assert.equal(boundary, 100);
});

test('multiplier boundaries and left column payouts', () => {
  assert.deepEqual([0, .94, .98, .995, .999].map(chooseMultiplier), [1, 2, 3, 4, 5]);
  for (const { value } of multiplierOdds) {
    const result = score([0, 1, 2, 0, 2, 1, 0, 1, 2], 100, value);
    assert.deepEqual(result.wins.map(win => win.name), ['Left column']);
    assert.equal(result.payout, 40 * value);
  }
});

test('fixed-seed simulation matches theoretical return and expected hit frequency', t => {
  let seed = 391;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const count = 300000;
  const bet = 10;
  let payouts = 0;
  let wins = 0;
  let paidWins = 0;
  let scatterTriggers = 0;
  for (let spin = 0; spin < count; spin++) {
    const { payout } = score(deal(random), bet, chooseMultiplier(random()));
    payouts += payout;
    if (payout) wins++;
    const opening = deal(random, true);
    if (score(opening, bet).payout) paidWins++;
    if (prismAward(opening, bet)) scatterTriggers++;
  }
  const expected = timelessSymbols.reduce((sum, symbol) => sum + (symbol.weight / 100) ** 3 *
    multiplierOdds.reduce((total, option, index) => {
      const probability = option.below - (multiplierOdds[index - 1]?.below ?? 0);
      return total + probability * Math.round(symbol.pays * bet * option.value * payScale / lines.length);
    }, 0) * lines.length / bet, 0);
  const actual = payouts / (count * bet);
  const hitRate = wins / count;
  t.diagnostic(`Payout ratio ${actual.toFixed(4)} (theoretical ${expected.toFixed(4)}); hit rate ${hitRate.toFixed(4)}`);
  assert.ok(Math.abs(actual - expected) < 0.04);
  assert.ok(hitRate > .37 && hitRate < .41);
  assert.ok(paidWins / count > .32 && paidWins / count < .35);
  assert.ok(scatterTriggers / count > .012 && scatterTriggers / count < .016);
});

test('gold frames never sit on a scatter or a Wild, and carry a listed multiplier', () => {
  assert.deepEqual(dealGold([prismId, wildId, 0], () => 0), [0, 0, goldValues[0]]);
  assert.deepEqual(dealGold([0, 1, 2], () => .99), [0, 0, 0]);
});

test('a gold frame inside a win banks its multiplier, turns Wild and multiplies the spin win', () => {
  const board = [0, 0, 0, 1, 2, 3, 4, 1, 2];
  const plain = resolveCascades(board, 10, 1, () => .99);
  const gold = resolveCascades(board, 10, 1, () => .99, { gold: [0, 5, 0, 0, 0, 0, 0, 0, 0], bank: 0, random: () => .99 });
  assert.equal(gold.bank, 5);
  assert.deepEqual(gold.steps[0].converted, [1]);
  assert.equal(gold.steps[1].grid[1], wildId);
  assert.ok(gold.steps[1].result.wins.some(win => win.cells.includes(1)), 'the Wild joins the next win');
  assert.equal(gold.outcome.payout, Math.round(gold.base * 5));
  assert.ok(gold.outcome.payout > plain.outcome.payout * 5 - 1);
  assert.equal(plain.bank, 0);
  assert.equal(plain.outcome.payout, plain.base);
});

test('a gold frame outside a win does nothing, and a carried bank still multiplies a free spin win', () => {
  const board = [0, 0, 0, 1, 2, 3, 4, 1, 2];
  const off = resolveCascades(board, 10, 1, () => .99, { gold: [0, 0, 0, 0, 0, 0, 25, 0, 0], bank: 0, random: () => .99 });
  assert.equal(off.bank, 0);
  assert.equal(off.steps[0].converted.length, 0);
  const carried = resolveCascades(board, 10, 1, () => .99, { gold: Array(9).fill(0), bank: 3, random: () => .99 });
  assert.equal(carried.bank, 3);
  assert.equal(carried.outcome.payout, Math.round(carried.base * 3));
});
