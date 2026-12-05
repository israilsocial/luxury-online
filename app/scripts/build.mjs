import { build } from 'esbuild';
import { cp, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const sourceArt = new URL('../assets/', import.meta.url);
const source = new URL('../', import.meta.url);
const catalogFile = new URL('catalog.json', source);
// Remote lobby file name: android-luxuryonline-v<major>-<minor>-<patch>.json, version from pubspec.yaml.
const appVersion = /^version:\s*(\d+)\.(\d+)\.(\d+)/m.exec(await readFile(new URL('../pubspec.yaml', source), 'utf8'));
if (!appVersion) throw new Error('pubspec.yaml has no x.y.z version');
const catalogName = `android-luxuryonline-v${appVersion.slice(1).join('-')}.json`;
const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
const games = [...catalog.all_games].sort((a, b) => a.game_id - b.game_id);
const gamePaths = new Set(games.map(game => game.url));
const gameIds = new Set(games.map(game => game.game_id));
const catalogArt = [catalog.banner.banner_image, ...games.map(game => game.icon)];
for (const [index, game] of games.entries()) {
  if (game.game_id !== index + 1 || !/^games\/[a-z0-9-]+\/index\.html$/.test(game.url) ||
      game.game_data !== game.url.replace(/index\.html$/, 'game.json')) {
    throw new Error(`Invalid catalog game entry at ID ${game.game_id}`);
  }
}
if (games.length !== 9 || gamePaths.size !== games.length || !gamePaths.has(catalog.banner.banner_url) ||
    ![...catalog.featured_games, ...catalog.recommended_games].every(id => gameIds.has(id)) ||
    !catalogArt.every(path => /^assets\/[a-z0-9][a-z0-9._-]*\.(png|webp|svg)$/i.test(path))) {
  throw new Error('Invalid game catalog links, IDs or image paths');
}
const gameData = await Promise.all(games.map(async ({ game_data }) =>
  JSON.parse(await readFile(new URL(game_data, source), 'utf8'))));
const artwork = [
  'logo.webp', 'lobby-wordmark.webp', 'lobby-settings.webp', 'loading-logo.webp', 'icon.png', 'inter.ttf', 'cinzel.ttf',
  ...catalogArt.map(path => path.slice('assets/'.length)),
  'inter-OFL.txt', 'cinzel-OFL.txt', 'uisfx-license.txt', 'timeless-audio-credits.txt',
  'timeless-cabinet-logo.webp', 'timeless-cabinet-wordmark.webp', 'timeless-jewel.webp', 'timeless-prism.svg', 'timeless-wild.webp',
  ...['j', 'q', 'k', 'a'].map(rank => `timeless-rank-${rank}.svg`),
  ...Array.from({ length: 6 }, (_, id) => `timeless-reel-${id}.webp`),
  ...['diamond-sweep', 'prism-trigger', 'cascade-clear-drop', 'bigwin-20x', 'bigwin-50x', 'bigwin-100x'].map(id => `motion-${id}.webp`),
  ...Array.from({ length: 9 }, (_, index) => [
    `catalog-${index}.webp`, `wordmark-${index}.webp`, ...(index ? [`bg-${index}.webp`] : []),
    ...Array.from({ length: index ? 12 : 6 }, (_, symbol) =>
      index ? `new-game-${index}-${symbol}.webp` : `reel-${symbol}.webp`),
  ]).flat(),
];
const shippedArt = new Set(artwork);

async function syncArtwork(target) {
  await mkdir(target, { recursive: true });
  const existing = await readdir(target, { withFileTypes: true });
  await Promise.all([...shippedArt].map(name => {
    const input = name === 'timeless-jewel.webp' ? new URL('src/' + name, source) : new URL(name, sourceArt);
    return cp(input, new URL(name, target));
  }));
  await Promise.all(existing.filter(file => file.isFile() && !shippedArt.has(file.name))
    .map(file => unlink(new URL(file.name, target))));
}

async function publishCatalog(target, index) {
  const shell = index.replaceAll('="./', '="../../');
  await cp(catalogFile, new URL('catalog.json', target));
  await cp(catalogFile, new URL(catalogName, target));
  for (const game of games) {
    const entry = new URL(game.url, target);
    await mkdir(new URL('.', entry), { recursive: true });
    await writeFile(entry, shell.replace('<body>', `<body data-catalog-game="${game.game_id}">`));
    await cp(new URL(game.game_data, source), new URL(game.game_data, target));
  }
}

function embeddedCabinetArt() {
  return {
    name: 'embedded-cabinet-art',
    setup(builder) {
      builder.onResolve({ filter: /^embedded-cabinet-art$/ }, () =>
        ({ path: 'catalog-art', namespace: 'embedded-art' }));
      builder.onLoad({ filter: /.*/, namespace: 'embedded-art' }, async () => {
        const dataUrl = async file => {
          const bytes = await readFile(new URL(file, sourceArt));
          const type = file.endsWith('.svg') ? 'image/svg+xml' : 'image/webp';
          return `data:${type};base64,${bytes.toString('base64')}`;
        };
        const art = await Promise.all(Array.from({ length: games.length - 1 }, async (_, offset) => {
          const index = offset + 1;
          return {
            title: await dataUrl(`wordmark-${index}.webp`),
            background: await dataUrl(`bg-${index}.webp`),
            symbols: await Promise.all(Array.from({ length: 12 }, (_, id) => dataUrl(id === 5 ? `new-game-${index}-${id}.webp` : `new-game-${index}-${id}-s.webp`))),
          };
        }));
        return { contents: `export default ${JSON.stringify(art)};` };
      });
    },
  };
}

await mkdir(dist, { recursive: true });
await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/game.js',
  bundle: true,
  minify: true,
  loader: { '.mp3': 'binary', '.webp': 'dataurl' },
  define: { __CATALOG_FILE__: JSON.stringify(catalogName) },
  target: ['chrome100', 'safari15'],
  plugins: [{
    name: 'catalog-game-data',
    setup(builder) {
      builder.onResolve({ filter: /^catalog-game-data$/ }, () =>
        ({ path: 'game-data', namespace: 'catalog' }));
      builder.onLoad({ filter: /.*/, namespace: 'catalog' }, () =>
        ({ contents: `export default ${JSON.stringify(gameData)};` }));
    },
  }],
});
await build({
  entryPoints: ['src/prototype.ts'],
  outfile: 'dist/pixi-preview.js',
  bundle: true,
  minify: true,
  loader: { '.mp3': 'binary', '.webp': 'dataurl', '.svg': 'dataurl', '.frag': 'text' },
  target: ['chrome100', 'safari15'],
  plugins: [embeddedCabinetArt()],
});
await Promise.all(['index.html', 'styles.css'].map(entry =>
  cp(new URL('../' + entry, import.meta.url), new URL(entry, dist), { recursive: true })));
await syncArtwork(new URL('assets/', dist));
const index = await readFile(new URL('index.html', dist), 'utf8');
await publishCatalog(dist, index);
for (const route of ['privacy', 'terms', 'responsible-play', 'support', 'account-deletion', 'how-to-play']) {
  const directory = new URL(route + '/', dist);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), index.replaceAll('="./', '="../'));
}
if (process.argv.includes('--mobile')) {
  const mobile = new URL('../../assets/game/', import.meta.url);
  await mkdir(mobile, { recursive: true });
  const mobileIndex = index.replace('<html lang="en">', '<html lang="en" data-flutter-bundle>');
  await writeFile(new URL('index.html', mobile), mobileIndex);
  await Promise.all(['styles.css', 'game.js', 'pixi-preview.js'].map(entry =>
    cp(new URL(entry, dist), new URL(entry, mobile), { recursive: true })));
  await syncArtwork(new URL('assets/', mobile));
  await publishCatalog(mobile, mobileIndex);
}
