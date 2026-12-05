// Simulates games 1 to 8 and solves each game's `scatter` chance and payout `scale` (src/catalog-games.ts)
// so the full return (lines, cascades, scatter awards and free spins) lands on the target.
// Usage: node tools/tune_games.mjs [--target 0.95] [--spins 200000] [--write]
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..') + '/';
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : fallback; };
const target = opt('--target', 0.95);
const spins = opt('--spins', 200000);
const write = args.includes('--write');
const triggerTarget = opt('--trigger', 0.015);

const catalog = JSON.parse(readFileSync(root + 'catalog.json', 'utf8'));
const data = [...catalog.all_games].sort((a, b) => a.game_id - b.game_id).map(g => JSON.parse(readFileSync(root + g.game_data, 'utf8')));
const out = join(tmpdir(), 'tune-games-bundle.mjs');
mkdirSync(dirname(out), { recursive: true });
await build({
  stdin: {
    contents: `export * from ${JSON.stringify(root + 'src/catalog-games.ts')}; export { chooseMultiplier, prismFreeSpins, dealGold } from ${JSON.stringify(root + 'src/game.ts')};`,
    resolveDir: root, sourcefile: 'entry.ts', loader: 'ts',
  },
  bundle: true, format: 'esm', outfile: out, platform: 'node', logLevel: 'error',
  plugins: [{ name: 'catalog-game-data', setup(b) {
    b.onResolve({ filter: /^catalog-game-data$/ }, () => ({ path: 'game-data', namespace: 'catalog' }));
    b.onLoad({ filter: /.*/, namespace: 'catalog' }, () => ({ contents: `export default ${JSON.stringify(data)};` }));
  } }],
});
const E = await import(pathToFileURL(out).href);
const { themes, tuning, dealTheme, themeAward, resolveThemeCascades, chooseMultiplier, prismFreeSpins, scatterId, dealGold } = E;

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}
let BET = 10;

function simulate(index, count, seed = 11) {
  const theme = themes[index];
  const random = rng(seed + index * 977);
  let staked = 0, paid = 0, hits = 0, triggers = 0, awards = 0, freePaid = 0, drops = 0, wins = 0, big = 0;
  // Gold frames use their own random stream, as in the game. The bank carries over between free spins.
  const goldRandom = rng(seed * 31 + index);
  const round = (free, bank = 0) => {
    const grid = dealTheme(theme, random, !free);
    const award = free ? undefined : themeAward(grid, BET);
    const gold = dealGold(grid, goldRandom);
    const chain = resolveThemeCascades(theme, grid, BET, chooseMultiplier(random()), random, { gold, bank, random: goldRandom });
    return { award, chain };
  };
  for (let i = 0; i < count; i++) {
    staked += BET;
    const { award, chain } = round(false);
    paid += chain.outcome.payout;
    if (chain.outcome.payout > 0) hits++;
    drops += chain.steps.length;
    if (chain.outcome.payout >= BET * 20) big++;
    if (award) {
      triggers++; paid += award.payout; awards += award.payout;
      let bank = 0;
      for (let f = 0; f < prismFreeSpins; f++) { const r = round(true, bank).chain; bank = r.bank; paid += r.outcome.payout; freePaid += r.outcome.payout; }
    }
  }
  return { rtp: paid / staked, hit: hits / count, trigger: triggers / count, awards: awards / staked, free: freePaid / staked, drops: drops / count, big: big / count };
}

// 1. scatter chance for the trigger target
function triggerRate(index, chance, count = 60000) {
  const theme = themes[index];
  const random = rng(5 + index);
  tuning[index].scatter = chance;
  let hits = 0;
  for (let i = 0; i < count; i++) if (dealTheme(theme, random, true).filter(id => id === scatterId).length >= 3) hits++;
  return hits / count;
}
if (args.includes('--verify')) {
  // Check the saved tuning at several bets (payouts round to whole coins) and with a fresh seed.
  for (let index = 0; index < themes.length; index++) {
    const row = [5, 10, 25, 100].map(bet => { BET = bet; return `bet ${bet}: ${simulate(index, spins, 321).rtp.toFixed(3)}`; });
    console.log(`game ${index + 1} ${themes[index].rule.padEnd(9)} ${row.join('  ')}`);
  }
  process.exit(0);
}
const results = [];
for (let index = 0; index < themes.length; index++) {
  let lo = 0.005, hi = 0.2;
  for (let step = 0; step < 14; step++) {
    const mid = (lo + hi) / 2;
    if (triggerRate(index, mid) < triggerTarget) lo = mid; else hi = mid;
  }
  tuning[index].scatter = Math.round(((lo + hi) / 2) * 10000) / 10000;
  // 2. payout scale. Scatter awards do not depend on the scale, so solve the line part: scale = (target - awards) / lines.
  tuning[index].scale = 1;
  for (let pass = 0; pass < 4; pass++) {
    const r1 = simulate(index, Math.min(spins, 300000), 7), r2 = simulate(index, Math.min(spins, 300000), 8);
    const r = { rtp: (r1.rtp + r2.rtp) / 2, awards: (r1.awards + r2.awards) / 2 };
    const lines = r.rtp - r.awards;
    tuning[index].scale = Math.max(0.01, tuning[index].scale * (target - r.awards) / lines);
  }
  tuning[index].scale = Math.round(tuning[index].scale * 10000) / 10000;
  const final = simulate(index, spins, 99);
  results.push({ index, ...final });
  console.log(`game ${index + 1} ${themes[index].rule.padEnd(9)} ${themes[index].cols}x${themes[index].rows}  scale ${tuning[index].scale}  scatter ${tuning[index].scatter}  ` +
    `RTP ${final.rtp.toFixed(3)}  hit ${(final.hit * 100).toFixed(1)}%  trigger ${(final.trigger * 100).toFixed(2)}%  awards ${final.awards.toFixed(3)}  free ${final.free.toFixed(3)}  drops/spin ${final.drops.toFixed(2)}  20x+ ${(final.big * 100).toFixed(2)}%`);
}
if (write) {
  const file = root + 'src/catalog-games.ts';
  let text = readFileSync(file, 'utf8');
  // Keep each game's weights table name, only the numbers change.
  const block = text.match(/export const tuning: Tuning\[\] = \[([\s\S]*?)\n\];/)[1];
  const names = [...block.matchAll(/weights: (\w+)/g)].map(m => m[1]);
  const lines = tuning.map((t, i) => `  { scale: ${t.scale}, scatter: ${t.scatter}, weights: ${names[i]} },`).join('\n');
  text = text.replace(/export const tuning: Tuning\[\] = \[[\s\S]*?\n\];/, `export const tuning: Tuning[] = [\n${lines}\n];`);
  writeFileSync(file, text);
  console.log('wrote src/catalog-games.ts');
}
