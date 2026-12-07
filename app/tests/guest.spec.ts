import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// Gold frames use their own random source, so tests switch it off unless a test scripts it.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __goldRandom: () => number }).__goldRandom = () => .999; });
});

async function verifyAge(page: Page, birthDate = '1990-01-01') {
  await page.getByLabel('Date of birth').fill(birthDate);
  await page.getByRole('button', { name: 'Verify age' }).click();
}

async function enter(page: Page) {
  await verifyAge(page);
  await page.getByRole('button', { name: 'Continue as Guest' }).click();
}

async function startAuto(page: Page) {
  await page.getByRole('button', { name: 'Auto Spin', exact: true }).click();
  await page.getByRole('button', { name: 'Start Auto Spin' }).click();
}

test('direct gameplay gates age, and underage restriction survives reload', async ({ page }) => {
  await page.goto('/#game');
  await expect(page.getByRole('heading', { name: 'Age verification' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/screens/age-gate.png' });
  await page.setViewportSize({ width: 320, height: 544 });
  const underage = page.getByRole('button', { name: 'Verify age' });
  const bounds = await underage.boundingBox();
  expect(bounds && bounds.y + bounds.height).toBeLessThanOrEqual(544);
  await verifyAge(page, '2020-01-01');
  await page.screenshot({ path: 'test-results/screens/restricted.png' });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
  await page.goto('/#profile');
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue as Guest' })).toHaveCount(0);
});

test('catalog HTML entries launch every game and retain the same guest wallet', async ({ page, request }) => {
  const response = await request.get('/catalog.json');
  expect(response.ok()).toBeTruthy();
  const catalog = await response.json() as { all_games: { name: string; url: string; game_data: string }[] };
  expect(catalog.all_games).toHaveLength(9);
  const firstGame = catalog.all_games[0];
  await page.goto('/' + firstGame.url);
  await expect(page.getByRole('heading', { name: 'Age verification' })).toBeVisible();
  await enter(page);
  await expect(page).toHaveURL(/#home$/);
  await expect(page.getByRole('link', { name: 'Play Timeless Diamonds' })).toBeVisible();

  for (const entry of catalog.all_games) {
    expect((await request.get('/' + entry.game_data)).ok()).toBeTruthy();
    await page.goto('/' + entry.url);
    await expect(page.getByRole('heading', { name: entry.name, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
  }

  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  await spin.click();
  await expect(spin).toBeEnabled();
  await page.goto('/#profile');
  await expect(page.locator('.stats div').filter({ hasText: 'Completed spins' })).toContainText('1');
});

test('Pixi preserves the settled round through WebGL loss and recovery', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => .9995; });
  await page.goto('/#game');
  await enter(page);
  await expect(page).toHaveURL(/#home$/);
  await expect(page.locator('.game')).toHaveCount(0);
  await page.getByRole('link', { name: 'Play Timeless Diamonds' }).click();
  const cabinet = page.locator('.game');
  await expect(cabinet).toHaveAttribute('data-renderer', 'pixi-webgl');
  await expect(cabinet.locator('canvas')).toHaveCount(1);
  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  const controls = page.locator('.game .controls');
  const controlTop = () => controls.evaluate(node => node.getBoundingClientRect().top + window.scrollY);
  const idleTop = await controlTop();
  await spin.click();
  await expect(page.locator('#result')).toContainText('+10,080 points');
  await expect(cabinet).toHaveAttribute('data-celebration', 'big-win');
  await expect(page.locator('#result')).toContainText('Super Mega Win');
  expect(await controlTop()).toBeCloseTo(idleTop, 1);
  await expect(page.locator('#result li')).toHaveCount(0);
  await expect(page.locator('.win-total')).toHaveText('+10,080 points');
  await expect(cabinet).toHaveAttribute('data-renderer', 'pixi-webgl');
  const restoreWebGL = await cabinet.locator('canvas').evaluateHandle(canvas => {
    const target = canvas as HTMLCanvasElement;
    const context = target.getContext('webgl2') ?? target.getContext('webgl');
    const loss = context?.getExtension('WEBGL_lose_context');
    loss?.loseContext();
    return () => loss?.restoreContext();
  });
  await expect(cabinet).toHaveAttribute('data-renderer', 'canvas2d');
  await expect(cabinet.locator('canvas')).toHaveCount(1);
  await expect(spin).toBeEnabled();
  await expect(page.locator('#result')).toContainText('+10,080 points');
  await restoreWebGL.evaluate(restore => restore());
  await expect(cabinet).toHaveAttribute('data-renderer', 'pixi-webgl');
  await expect(page.locator('#game-balance')).toHaveText('10,000');
  await expect(page.locator('#result')).toContainText('+10,080 points');
  await restoreWebGL.dispose();
});

test('the browser build defaults to Pixi when opening index.html directly', async ({ page }) => {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href + '#game');
  await enter(page);
  await page.getByRole('link', { name: 'Play Timeless Diamonds' }).click();
  await expect(page.locator('.game')).toHaveAttribute('data-renderer', 'pixi-webgl');
});

test('a missing Pixi bundle leaves Canvas2D playable', async ({ page }) => {
  await page.route('**/pixi-preview.js', route => route.abort());
  await page.goto('/#game');
  await enter(page);
  await page.getByRole('link', { name: 'Play Timeless Diamonds' }).click();
  await expect(page.locator('.game')).toHaveAttribute('data-renderer', 'canvas2d');
  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  await spin.click();
  await expect(spin).toBeEnabled();
});

test('Ember accents follow real wins and respect reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 1000 }));
  });
  await page.goto('/?renderer=pixi#game');
  const cabinet = page.locator('.game');
  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  await expect(cabinet).toHaveAttribute('data-renderer', 'pixi-webgl');
  await page.evaluate(() => { Math.random = () => .1; });
  await spin.click();
  await page.waitForFunction(() => document.querySelector('.game')?.getAttribute('data-phase') === 'cascade-win', undefined, { polling: 'raf' });
  await expect(cabinet.locator('canvas')).toHaveAttribute('data-ember', 'active');
  await expect(page.locator('#result')).toContainText('+400 points');

  await page.evaluate(() => {
    const loss = [.1, .4, .6, .4, .6, .1, .4, .1, .6, .5];
    let draw = 0;
    Math.random = () => loss[draw++ % loss.length];
  });
  await spin.click();
  await expect(page.locator('#result')).toHaveText('No matching payline');
  await expect(cabinet.locator('canvas')).not.toHaveAttribute('data-ember');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { Math.random = () => .1; });
  await spin.click();
  await expect(page.locator('#result')).toContainText('+400 points');
  await expect(cabinet.locator('canvas')).not.toHaveAttribute('data-ember');
});

test('guest flow, deterministic payout, pause, leaderboard, settings, and deletion', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.9995; });
  await page.goto('/');
  await verifyAge(page);
  await page.screenshot({ path: 'test-results/screens/guest.png' });
  await page.getByRole('button', { name: 'Continue as Guest' }).click();
  await page.screenshot({ path: 'test-results/screens/lobby.png' });
  await page.getByRole('link', { name: 'Play Timeless Diamonds' }).click();
  await page.screenshot({ path: 'test-results/screens/reels.png' });
  await page.getByRole('button', { name: 'Bet 25 coins' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Resume' }).click();
  const controls = page.locator('.game .controls');
  const controlTop = () => controls.evaluate(node => node.getBoundingClientRect().top + window.scrollY);
  const idleTop = await controlTop();
  await page.getByRole('button', { name: 'Spin', exact: true }).evaluate(button => {
    (button as HTMLElement).click();
    (button as HTMLElement).click();
  });
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeDisabled();
  await expect(page.locator('#result')).toContainText('+25,200 points');
  expect(await controlTop()).toBeCloseTo(idleTop, 1);
  await expect(page.locator('#result li')).toHaveCount(0);
  await expect(page.locator('.winning')).toHaveCount(9);
  const canvas = page.locator('.game.canvas-active canvas');
  await expect(canvas).toHaveCount(1);
  await expect(page.locator('.win-coins')).toHaveText('+9,025 coins · Wallet cap');
  await expect(page.locator('.game-layout')).toHaveCSS('opacity', '0');
  await expect(page.getByRole('img', { name: 'Diamond, winning symbol' })).toHaveCount(9);
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(navigation).toBeVisible();
  expect(await navigation.evaluate(nav => nav.previousElementSibling?.tagName)).toBe('FOOTER');
  await expect(page.locator('#balance')).toHaveText('10,000');
  await page.screenshot({ path: 'test-results/screens/win.png' });
  await page.getByRole('link', { name: 'Paytable' }).click();
  await expect(page.getByRole('list', { name: 'Timeless Diamonds symbol payouts' })).toBeVisible();
  await page.getByRole('link', { name: 'Leaderboard' }).click();
  await expect(page.getByRole('heading', { name: 'Leaderboard', exact: true })).toBeVisible();
  await expect(page.locator('.rankings li')).toHaveCount(11);
  await expect(page.locator('.rankings li').first()).toContainText('125,000');
  await expect(page.locator('.own-score')).toContainText('25,200');
  await page.screenshot({ path: 'test-results/screens/leaderboard.png' });
  await page.getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page.locator('.stats div').filter({ hasText: 'Completed spins' })).toContainText('1');
  await page.screenshot({ path: 'test-results/screens/profile.png' });
  await page.getByRole('button', { name: 'Reset gameplay progress' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#balance')).toHaveText('10,000');
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await page.getByRole('checkbox', { name: 'Sound effects' }).uncheck();
  await page.getByRole('checkbox', { name: 'Reduce animations' }).check();
  await page.getByRole('combobox', { name: 'Playtime reminder' }).selectOption('15');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Sound effects' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Reduce animations' })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Playtime reminder' })).toHaveValue('15');
  await page.screenshot({ path: 'test-results/screens/settings.png' });
  await page.getByRole('link', { name: 'Responsible Play' }).click();
  await page.screenshot({ path: 'test-results/screens/responsible-play.png' });
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await page.getByRole('link', { name: 'Guest Data Deletion' }).click();
  await page.getByRole('button', { name: 'Delete local guest data' }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Age verification' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Age verification' })).toBeVisible();
});

test('public clean routes and no missing assets at narrow width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const failures: string[] = [];
  page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
  for (const [url, title] of [
    ['privacy', 'Privacy Policy'], ['terms', 'Terms and Conditions'], ['support', 'Support'],
    ['account-deletion', 'Guest Data Deletion'], ['responsible-play', 'Responsible Play'], ['how-to-play', 'How to Play'],
  ]) {
    await page.goto('/' + url);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  expect(failures).toEqual([]);
});

test('free refill and confirmed reset are local and work during a network interruption', async ({ page, context }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('luxury-online.guest.v1')) {
      localStorage.setItem('luxury-online.age.v2', 'adult');
      localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 0, spins: 8, best: 1300, sound: false }));
    }
  });
  await page.goto('/#game');
  await context.setOffline(true);
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect(page.getByText('Your balance is below this bet.')).toHaveCSS('text-align', 'center');
  await page.screenshot({ path: 'test-results/screens/insufficient-credits.png' });
  await page.getByRole('button', { name: 'Refill free credits' }).click();
  await expect(page.locator('#balance')).toHaveText('1,000');
  await page.getByRole('link', { name: 'Lobby' }).click();
  await page.getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page.locator('.stats div').filter({ hasText: 'Completed spins' })).toContainText('8');
  await page.getByRole('button', { name: 'Reset gameplay progress' }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.locator('.stats div').filter({ hasText: 'Completed spins' })).toContainText('0');
});

test('playtime reminders pause spins, and lifecycle events suspend and restore controls', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await enter(page);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('combobox', { name: 'Playtime reminder' }).selectOption('15');
  await page.getByRole('link', { name: 'Home', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 544 });
  await page.getByRole('link', { name: 'Play Timeless Diamonds' }).click();
  const pause = await page.getByRole('button', { name: 'Pause' }).boundingBox();
  expect(pause && pause.y + pause.height).toBeLessThanOrEqual(544);
  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  await expect(spin).toBeEnabled();
  await page.evaluate(() => window.dispatchEvent(new Event('luxury-pause')));
  await expect(spin).toBeDisabled();
  await page.clock.fastForward(16 * 60_000);
  await page.evaluate(() => window.dispatchEvent(new Event('luxury-resume')));
  await expect(spin).toBeEnabled();
  await page.clock.fastForward(15 * 60_000 + 1_000);
  await expect(page.locator('#result')).toContainText('Playtime reminder');
  await expect(spin).toBeDisabled();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(spin).toBeEnabled();
});

test('bundled HTML runs directly from a local file', async ({ page }) => {
  const file = pathToFileURL(resolve('../assets/game/index.html')).href;
  await page.goto(file);
  await enter(page);
  await expect(page.getByRole('link', { name: 'Play Timeless Diamonds' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Play Timeless Diamonds' })).toBeVisible();
  await page.getByRole('link', { name: 'Lightning Clovers Available to play' }).click();
  await page.getByRole('link', { name: 'Play Now', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lightning Clovers' })).toBeVisible();
  await expect.poll(() => page.locator('.reel-symbol').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

for (const [source, url] of [
  ['web build', '/'],
  ['Flutter bundle', pathToFileURL(resolve('../assets/game/index.html')).href],
] as const) {
  test(`lobby search filters games in the ${source}`, async ({ page }) => {
    await page.goto(url);
    await enter(page);
    const input = page.getByRole('searchbox', { name: 'Search games' });
    const results = page.locator('#catalog-results li:visible');
    await expect(results).toHaveCount(9);

    await input.fill('  CLOV  ');
    await expect(results).toHaveCount(3);
    await expect(page.getByText('3 games found')).toBeVisible();
    await page.getByRole('link', { name: 'Classic Games', exact: true }).click();
    await expect(input).toHaveValue('  CLOV  ');
    await expect(results).toHaveCount(1);
    await input.fill('clovers the charge');
    await page.getByRole('link', { name: 'Charge the Clovers Available to play' }).click();
    await expect(page.getByRole('heading', { name: 'Charge the Clovers', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(input).toHaveValue('clovers the charge');
    await expect(results).toHaveCount(1);

    await input.fill('no such game');
    await expect(results).toHaveCount(0);
    await expect(page.getByText('No matching games in this category.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('');
    await expect(results).toHaveCount(9);
  });
}

test('every catalog detail opens its own playable game', async ({ page }) => {
  test.setTimeout(150000);
  await page.addInitScript(() => { Math.random = () => 0.05; });
  await page.goto('/#game-8');
  await expect(page.getByRole('heading', { name: 'Age verification' })).toBeVisible();
  await enter(page);
  await page.goto('/#game-8');
  await expect(page.getByRole('heading', { name: 'Wolf Power', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Lobby', exact: true }).click();
  await expect(page.locator('.catalog-grid li')).toHaveCount(9);
  await expect(page.locator('.catalog-grid img').first()).toHaveAttribute('src', /catalog-0\.webp$/);
  await page.getByRole('link', { name: 'Classic Games' }).click();
  await expect(page.locator('.catalog-grid li')).toHaveCount(4);
  const titles = [
    // A constant roll fills the board with the first symbol and every refill, so each game pays four chained boards (1x to 4x).
    ['Diamond Fortunator', 9, 'Spade', 456], ['Royal Fortunator', 9, 'Goblet', 480],
    ['Charge the Clovers', 9, 'Seed', 518], ['4 Supercharged Clovers', 15, 'Berry', 556],
    ['King of the Sky', 15, 'Feather', 34], ['Energy Coins', 15, 'Copper', 116],
    ['Lightning Clovers', 15, 'Cloud', 544], ['Wolf Power', 15, 'Paw', 608],
  ] as const;
  for (const [index, [name, cells, firstSymbol, payout]] of titles.entries()) {
    await page.getByRole('link', { name: name + ' Available to play' }).click();
    await expect(page.locator('.detail-cover img')).toHaveAttribute('src', new RegExp('catalog-' + (index + 1) + '\\.webp$'));
    await expect(page.locator('.detail-reel-preview img')).toHaveCount(6);
    await page.getByRole('link', { name: 'Play Now', exact: true }).click();
    await expect(page).toHaveURL(new RegExp('#game-' + (index + 1) + '$'));
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(page.locator('.reel-symbol')).toHaveCount(cells);
    await expect.poll(() => page.locator('.reel-symbol').first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    if (index === 0) await page.locator('.game').screenshot({ path: 'test-results/screens/diamond-fortunator-reel-art.png' });
    await page.getByRole('button', { name: 'Spin', exact: true }).click();
    await expect(page.locator('#result')).toContainText('+' + payout + ' coins', { timeout: 20000 });
    await expect(page.locator('.reel-symbol').first()).toHaveAttribute('alt', firstSymbol + ', winning symbol');
    await page.getByRole('link', { name: 'Paytable', exact: true }).click();
    await expect(page.locator('.symbol-payout strong').filter({ hasText: firstSymbol }).first()).toBeVisible();
    await expect(page.locator('.how-card').first()).toBeVisible();
    await page.getByRole('link', { name, exact: true }).click();
    await page.screenshot({ path: 'test-results/screens/catalog-' + (index + 1) + '.png' });
    await page.getByRole('link', { name: 'Lobby', exact: true }).click();
  }
  await page.getByRole('link', { name: 'Timeless Diamonds Available to play' }).click();
  await page.getByRole('link', { name: 'Play Now', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
});


test('Ember plays the existing scored wins across the eight themed cabinets', async ({ page }) => {
  test.setTimeout(150000);
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 1000, sound: false, music: false }));
  });
  const games = [
    [3, 3, 456], [3, 3, 480], [3, 3, 518], [5, 3, 556],
    [5, 3, 34], [5, 3, 116], [3, 5, 544], [5, 3, 608],
  ];
  await page.goto('/?renderer=pixi#game-1');
  const cabinet = page.locator('.game');
  for (const [offset, [cols, rows, points]] of games.entries()) {
    const route = '#game-' + (offset + 1);
    await page.evaluate(hash => {
      location.hash = hash;
      Math.random = () => .05;
    }, route);
    await expect(page).toHaveURL(new RegExp(route + '$'));
    await expect(cabinet).toHaveAttribute('data-renderer', 'pixi-webgl');
    await expect(cabinet.locator('.reels')).toHaveAttribute('data-columns', String(cols));
    await expect(cabinet.locator('.reels')).toHaveAttribute('data-rows', String(rows));
    const controls = cabinet.locator('.controls');
    const top = await controls.evaluate(node => node.getBoundingClientRect().top + scrollY);
    await page.getByRole('button', { name: 'Spin', exact: true }).click();
    await expect(page.locator('#result')).toContainText('+' + points + ' coins', { timeout: 20000 });
    await expect(cabinet.locator('canvas')).toHaveAttribute('data-ember', 'active');
    expect(await controls.evaluate(node => node.getBoundingClientRect().top + scrollY)).toBeCloseTo(top, 1);
    expect(await cabinet.locator('.reel.winning').count()).toBeGreaterThan(0);
  }
});

test('a legacy confirmation requires a DOB and exactly eighteen is eligible', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 25, 12));
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v1', 'adult');
  });
  await page.goto('/#game');
  await expect(page.getByRole('heading', { name: 'Age verification' })).toBeVisible();
  await verifyAge(page, '2027-01-01');
  await expect(page.getByText('Enter a valid date of birth.')).toBeVisible();
  await verifyAge(page, '2008-11-25');
  await expect(page.getByRole('button', { name: 'Continue as Guest' })).toBeVisible();
  expect(await page.evaluate(() => Object.values(localStorage))).not.toContain('2008-11-25');
});

test('Max Bet selects the highest affordable stake and Auto Spin deducts once per completed round', async ({ page }) => {
  await page.addInitScript(() => {
    const symbols = [0.1, 0.4, 0.6, 0.4, 0.6, 0.1, 0.4, 0.1, 0.6, 0.5];
    let draw = 0;
    Math.random = () => symbols[draw++ % symbols.length];
    localStorage.setItem('luxury-online.age.v2', 'adult');
    localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 240, sound: false }));
  });
  await page.goto('/#game');
  await page.getByRole('button', { name: 'Max Bet' }).click();
  await expect(page.locator('.info-bet strong')).toHaveText('100');
  const auto = page.locator('[data-action="auto"]');
  await startAuto(page);
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Stop Auto', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeDisabled();
  await expect(page.getByRole('group', { name: 'Three by three reel results' })).toHaveAttribute('aria-busy', 'true');
  await auto.click();
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
  await expect(page.locator('#game-balance')).toHaveText('140');
  await startAuto(page);
  await expect(page.locator('#game-balance')).toHaveText('40');
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  await expect(auto).toBeDisabled();
  await page.getByRole('button', { name: 'Max Bet' }).click();
  await expect(page.locator('.info-bet strong')).toHaveText('25');
  await expect(page.getByRole('button', { name: 'Bet 50 coins' })).toBeDisabled();
  await startAuto(page);
  await expect(page.locator('#game-balance')).toHaveText('15');
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.winning')).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('luxury-online.guest.v1')!));
  expect(stored).toMatchObject({ spins: 3, credits: 15, bet: 25 });
});

test('the Canvas reels land from left to right and redraw for portrait resize', async ({ page }) => {
  const time = new Date();
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.getTime() + 1000));
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 1000, sound: false }));
    Math.random = () => 0.9995;
  });
  await page.goto('/?renderer=canvas2d#game');
  await page.locator('.reel-symbol').evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(40);
  const canvas = page.locator('.game-canvas');
  await expect(page.locator('.game')).toHaveClass(/canvas-active/);
  const columns = () => canvas.evaluate(node => {
    const element = node as HTMLCanvasElement;
    const canvasBounds = element.getBoundingClientRect();
    const reelBounds = document.querySelector('.reels')!.getBoundingClientRect();
    const ctx = element.getContext('2d')!;
    const ratio = element.width / canvasBounds.width;
    const w = Math.floor(reelBounds.width * ratio / 3);
    const y = Math.round((reelBounds.y - canvasBounds.y) * ratio);
    return [0, 1, 2].map(column => {
      const x = Math.round((reelBounds.x - canvasBounds.x) * ratio) + column * w;
      const pixels = ctx.getImageData(x + 3, y + 3, w - 6, Math.floor(reelBounds.height * ratio) - 6).data;
      return pixels.reduce((hash, value) => Math.imul(hash, 31) + value | 0, 0);
    });
  });
  await page.getByRole('button', { name: 'Spin', exact: true }).click({ force: true });
  await page.clock.runFor(610);
  const firstStopped = await columns();
  await page.clock.runFor(60);
  const nextFrame = await columns();
  expect(nextFrame[0]).toBe(firstStopped[0]);
  expect(nextFrame[1]).not.toBe(firstStopped[1]);
  expect(nextFrame[2]).not.toBe(firstStopped[2]);
  await page.clock.runFor(100);
  const secondStopped = await columns();
  await page.clock.runFor(55);
  const beforeFinal = await columns();
  expect(beforeFinal.slice(0, 2)).toEqual(secondStopped.slice(0, 2));
  expect(beforeFinal[2]).not.toBe(secondStopped[2]);
  await page.clock.runFor(3050);
  await expect(page.getByRole('group', { name: 'Three by three reel results' })).toHaveAttribute('aria-busy', 'false');
  const originalWidth = await canvas.evaluate(element => (element as HTMLCanvasElement).width);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.clock.runFor(70);
  expect(await canvas.evaluate(element => (element as HTMLCanvasElement).width)).toBeLessThan(originalWidth);
  await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
});

test('Auto Spin reaches its round limit, and the stake picker and left-hand layout persist', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(() => {
    const rolls = [0.1, 0.4, 0.6, 0.4, 0.6, 0.1, 0.4, 0.1, 0.6, 0.5];
    let draw = 0;
    Math.random = () => rolls[draw++ % rolls.length];
    localStorage.setItem('luxury-online.age.v2', 'adult');
    if (!localStorage.getItem('luxury-online.guest.v1')) {
      localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 240, sound: false }));
    }
  });
  await page.goto('/#game');
  await page.getByRole('button', { name: 'Bet 25 coins' }).click();
  await expect(page.getByRole('button', { name: 'Bet 25 coins' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Bet 25 coins' })).toBeFocused();
  const auto = page.getByRole('button', { name: 'Auto Spin', exact: true });
  await auto.click();
  await page.getByRole('radio', { name: '5', exact: true }).check();
  await page.getByRole('button', { name: 'Start Auto Spin' }).click();
  await expect(page.getByRole('button', { name: 'Stop Auto', exact: true })).toContainText('4 left');
  await page.clock.runFor(4300);
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.auto-status')).toHaveText('Auto Spin complete.');
  await expect(page.locator('#game-balance')).toHaveText('115');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('luxury-online.guest.v1')!))).toMatchObject({
    spins: 5, credits: 115, bet: 25, points: 0,
  });
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('checkbox', { name: 'Left-hand mode' }).check();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Left-hand mode' })).toBeChecked();
  await page.getByRole('link', { name: 'Paytable' }).click();
  await expect(page.locator('.payline-group')).toHaveText(['Horizontal', 'Vertical', 'Diagonal']);
  await expect(page.locator('.how-card')).toHaveCount(8);
  await expect(page.locator('.free-spin-banner')).toContainText('5 Free Spins');
  await page.getByRole('link', { name: 'Game Rules' }).click();
  await expect(page.getByRole('heading', { name: 'Game Rules' })).toBeVisible();
  await page.getByRole('link', { name: 'Timeless Diamonds', exact: true }).click();
  await expect(page.locator('.controls button')).toHaveText([/Auto SpinAuto/, /Spin/, /Fast SpinTurbo/]);
});

test('Auto Spin stop limits settle one round and keep its coins and points', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 9900, sound: false }));
  });
  for (const [label, reason, winning, credits, points] of [
    ['Single win', 'single-win', true, 10000, 10080],
    ['Balance gain', 'balance gain', true, 10000, 10080],
    ['Balance loss', 'balance loss', false, 9890, 0],
  ] as const) {
    await page.goto('/#game');
    await page.reload();
    await page.evaluate(winning => {
      const loss = [0.1, 0.4, 0.6, 0.4, 0.6, 0.1, 0.4, 0.1, 0.6, 0.5];
      let draw = 0;
      Math.random = () => winning ? 0.9995 : loss[draw++ % loss.length];
    }, winning);
    await page.getByRole('button', { name: 'Auto Spin', exact: true }).click();
    await page.getByLabel(label).fill('10');
    await page.getByRole('button', { name: 'Start Auto Spin' }).click();
    await page.clock.runFor(3800);
    await expect(page.locator('.auto-status')).toHaveText(`Auto Spin stopped at your ${reason} limit.`);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('luxury-online.guest.v1')!))).toMatchObject({
      spins: 1, credits, points,
    });
  }
});



test('Reset Balance confirms, persists and preserves progress and settings', async ({ page }) => {
  const saved = { credits: 1_300, spins: 8, best: 1_450, points: 900, highestPayout: 200, bet: 25, sound: false };
  await page.addInitScript(state => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    if (!localStorage.getItem('luxury-online.guest.v1')) {
      localStorage.setItem('luxury-online.guest.v1', JSON.stringify(state));
    }
  }, saved);
  await page.goto('/#game');
  const reset = page.getByRole('button', { name: 'Reset Balance', exact: true });
  await reset.click();
  const confirmation = page.getByRole('dialog', { name: 'Reset balance?' });
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#game-balance')).toHaveText('1,300');
  await reset.click();
  await confirmation.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.locator('#game-balance')).toHaveText('1,000');
  await page.reload();
  await expect(page.locator('#game-balance')).toHaveText('1,000');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('luxury-online.guest.v1')!));
  expect(stored).toMatchObject({ ...saved, credits: 1_000 });
});


for (const renderer of ['pixi', 'canvas2d']) {
  test(`${renderer} clears each match and checks settled refills for new wins`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('luxury-online.age.v2', 'adult');
      if (!localStorage.getItem('luxury-online.guest.v1')) {
        localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 1000, sound: false }));
      }
    });
    await page.goto('/?renderer=' + renderer + '#game');
    const cabinet = page.locator('.game');
    const spin = page.getByRole('button', { name: 'Spin', exact: true });
    await expect(cabinet).toHaveAttribute('data-renderer', renderer === 'pixi' ? 'pixi-webgl' : 'canvas2d');
    const snapshots = await page.evaluateHandle(() => {
      // First a column of cherries. A new plum then lands beside two surviving plums.
      const draws = [.1, .4, .75, .1, .6, .6, .1, .9, .4, .5,
        .75, .1, .1, .6, .1, .1, .9, .1, .1,
        .1, .4, .75, .1, .1, .1, .1, .1, .1];
      Math.random = () => draws.shift() ?? .9;
      const states: { phase: string; winners: string[]; clearing: number; middle: string[]; spinDisabled: boolean }[] = [];
      const screen = document.querySelector('#screen')!;
      new MutationObserver(() => {
        const game = screen.querySelector<HTMLElement>('.game');
        const phase = game?.dataset.phase;
        if (!game || !phase?.startsWith('cascade-')) return;
        states.push({ phase,
          winners: [...game.querySelectorAll<HTMLImageElement>('.reel.winning img')].map(image => image.alt),
          clearing: game.querySelectorAll('[data-clearing]').length,
          middle: [...game.querySelectorAll<HTMLImageElement>('.reel img')].slice(3, 6).map(image => image.alt),
          spinDisabled: Boolean(game.querySelector('[data-action="spin"]:disabled')),
        });
      }).observe(screen, { childList: true });
      return states;
    });
    await page.getByRole('button', { name: 'Auto Spin', exact: true }).click();
    await page.getByRole('button', { name: 'Start Auto Spin' }).click();
    await page.waitForFunction(() => document.querySelector('.game[data-phase^="cascade-"]'));
    await page.getByRole('button', { name: 'Stop Auto', exact: true }).click();
    await expect(cabinet).toHaveAttribute('data-phase', 'result');
    await expect(page.locator('#result')).toContainText('+30 points');
    await expect(page.locator('#game-balance')).toHaveText('1,020');
    await expect(spin).toBeEnabled();
    const phases = (await snapshots.jsonValue()).filter((state, index, states) => state.phase !== states[index - 1]?.phase);
    expect(phases.map(state => state.phase)).toEqual([
      'cascade-win', 'cascade-clear', 'cascade-drop', 'cascade-land',
      'cascade-win', 'cascade-clear', 'cascade-drop', 'cascade-land',
    ]);
    expect(phases.every(state => state.spinDisabled)).toBe(true);
    expect(phases[0].winners).toEqual(Array(3).fill('Cherries, winning symbol'));
    expect(phases[1].clearing).toBe(3);
    expect(phases[3].middle).toEqual(['Plum', 'Plum', 'Plum']);
    expect(phases[3].winners).toHaveLength(0);
    expect(phases[4].winners).toEqual(Array(3).fill('Plum, winning symbol'));
    expect(phases[5].clearing).toBe(3);
    await snapshots.dispose();
    await page.reload();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('luxury-online.guest.v1')!)))
      .toMatchObject({ credits: 1020, spins: 1, points: 30 });
  });
}

for (const renderer of ['pixi', 'canvas2d']) {
  test(`${renderer} awards Prism free spins after cascades and charges no extra bet`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('luxury-online.age.v2', 'adult');
      if (!localStorage.getItem('luxury-online.guest.v1')) {
        localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 10, sound: false }));
      }
    });
    await page.goto('/index.html?renderer=' + renderer + '#game');
    const game = page.locator('.game');
    await expect(game).toHaveAttribute('data-renderer', renderer === 'pixi' ? 'pixi-webgl' : 'canvas2d');
    await page.evaluate(() => {
      const rolls = [.185, .4, .185, .1, .1, .1, .6, .185, .9, .5,
        .75, .6, .9, .1, .1, .1, .1, .1, .1];
      Math.random = () => rolls.shift() ?? .9;
    });
    const freeSpin = page.getByRole('button', { name: 'Free Spin', exact: true });
    await page.getByRole('button', { name: 'Spin', exact: true }).click();
    await page.waitForFunction(() => {
      const cabinet = document.querySelector<HTMLElement>('.game');
      return cabinet?.dataset.phase?.startsWith('cascade-') &&
        cabinet.querySelectorAll('img[alt="Prism Scatter"]').length === 3 &&
        cabinet.querySelector('.spin-label')?.textContent !== 'Free Spin';
    });
    await expect(game).toHaveAttribute('data-phase', 'result');
    await expect(game.locator('.prism-status')).toContainText('Mini Bonus · 100 coins');
    await expect(game).toHaveAttribute('data-celebration', 'scatter');
    await expect(game.locator('.prism-status')).toContainText('Prism Bonus · 5 free spins left');
    await expect(game.locator('#game-balance')).toHaveText('105');
    const intro = page.getByRole('dialog', { name: '5 Free Spins' });
    await expect(intro).toBeVisible();
    await intro.getByRole('button', { name: 'Start free spins' }).click();
    await expect(intro).toBeHidden();
    await expect(freeSpin).toBeFocused();
    await expect(page.getByRole('button', { name: 'Fast Spin', exact: true })).toBeDisabled();
    await expect(page.locator('.auto-status')).toHaveText('Turbo is off during Free Spins.');
    await expect(page.getByRole('group', { name: 'Bet per spin' })).toBeHidden();
    await expect(game.locator('.free-hud')).toContainText('5 free spins left');
    await expect(page.getByRole('button', { name: 'Auto Spin', exact: true })).toBeDisabled();
    if (renderer === 'pixi') await game.screenshot({ path: 'test-results/screens/timeless-prism-bonus.png' });
    await page.reload();
    await expect(freeSpin).toBeEnabled();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const loss = [.1, .4, .6, .4, .6, .1, .4, .1, .6, .5];
      let draw = 0;
      Math.random = () => loss[draw++ % loss.length];
    });
    for (let remaining = 4; remaining >= 0; remaining--) {
      await freeSpin.click();
      if (remaining) await expect(game.locator('.prism-status')).toContainText(String(remaining));
      else await expect(game.locator('.prism-status')).toHaveCount(0);
    }
    await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeEnabled();
    await expect(game.locator('#game-balance')).toHaveText('105');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('luxury-online.guest.v1')!));
    expect(saved).toMatchObject({ credits: 105, spins: 6, points: 105 });
    expect(saved.prismBonus).toBeUndefined();
    await page.getByRole('link', { name: 'Paytable' }).click();
    await page.getByRole('link', { name: 'Spin History' }).click();
    const entries = page.locator('.spin-history li');
    await expect(entries).toHaveCount(6);
    await expect(entries.first()).toContainText('Free Spin');
    await expect(entries.last()).toContainText('Paid Spin · Mini Bonus');
    await expect(entries.last()).toContainText('105 points');
    if (renderer === 'pixi') await page.screenshot({ path: 'test-results/screens/timeless-spin-history.png' });
  });
}

test('Grand awards 1000× the triggering bet once and applies the wallet cap', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    if (!localStorage.getItem('luxury-online.guest.v1')) {
      localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 1000, bet: 25, sound: false, reduced: true }));
    }
  });
  await page.goto('/index.html?renderer=canvas2d#game');
  await page.evaluate(() => {
    const rolls = [.185, .185, .185, .185, .185, .185, .1, .4, .6, .5];
    Math.random = () => rolls.shift() ?? .9;
  });
  await page.getByRole('button', { name: 'Spin', exact: true }).click();
  await expect(page.locator('.prism-status')).toContainText('Grand Bonus · 25,000 coins before wallet cap');
  await expect(page.locator('.win-coins')).toHaveText('+9,025 coins · Wallet cap');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Free Spin', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('luxury-online.guest.v1')!))).toMatchObject({
    credits: 10000, points: 25000, spins: 1, prismBonus: { remaining: 5, bet: 25 },
  });
});

test('Timeless Diamonds paytable reflects the current bet and illustrates all cascade steps', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 1000, sound: false }));
  });
  await page.goto('/index.html#game');
  await page.getByRole('link', { name: 'Paytable', exact: true }).click();
  const cards = page.getByRole('list', { name: 'Timeless Diamonds symbol payouts' });
  const diamond = cards.getByRole('listitem').filter({ hasText: 'Diamond' });
  await expect(cards.getByRole('listitem')).toHaveCount(10);
  await expect(cards.getByText('Jewelled A')).toBeVisible();
  await page.getByLabel('Multiplier').selectOption('2');
  await expect(diamond).toHaveText(/Diamond\s*180 coins/);
  await page.getByLabel('Multiplier').selectOption('1');
  await expect(diamond).toHaveText(/Diamond\s*90 coins/);
  await page.getByRole('link', { name: 'Timeless Diamonds', exact: true }).click();
  await page.getByRole('button', { name: 'Bet 25 coins' }).click();
  await page.getByRole('link', { name: 'Paytable', exact: true }).click();
  await expect(diamond).toHaveText(/Diamond\s*225 coins/);
  const guide = page.getByRole('region', { name: 'How cascades work' });
  await expect(guide.getByRole('heading', { level: 3 })).toHaveText(['Match', 'Clear', 'Refill']);
  await expect(guide.locator('.cascade-empty')).toHaveCount(3);
  await expect(page.locator('.payline-group')).toHaveText(['Horizontal', 'Vertical', 'Diagonal']);
  await expect(page.locator('.how-card')).toHaveCount(8);
  await expect(page.locator('.free-spin-banner')).toContainText('5 Free Spins');
  await page.locator('.symbol-payouts img, .cascade-board img')
    .evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
  await cards.screenshot({ path: 'test-results/screens/timeless-paytable.png' });
  await guide.screenshot({ path: 'test-results/screens/timeless-cascade-guide.png' });
});

test('a vertical win credits the wallet and saves leaderboard points', async ({ page }) => {
  await page.addInitScript(() => {
    const rolls = [.1, .4, .6, .1, .6, .4, .1, .4, .6, .997, .75, .1, .1, .1, .1, .1, .9, .1, .1];
    let draw = 0;
    Math.random = () => rolls[draw++ % rolls.length];
    localStorage.setItem('luxury-online.age.v2', 'adult');
  });
  await page.goto('/#game');
  await page.getByRole('button', { name: 'Continue as Guest' }).click();
  await page.getByRole('link', { name: 'Play Timeless Diamonds' }).click();
  await page.getByRole('button', { name: 'Spin', exact: true }).click();
  // The win phase lasts about 330 ms, so poll every frame instead of at expect's default intervals.
  await page.waitForFunction(() => document.querySelector('.game')?.getAttribute('data-phase') === 'cascade-win', undefined, { polling: 'raf' });
  await expect(page.locator('.reel.winning[data-column="0"]')).toHaveCount(3);
  await expect(page.locator('.reel.winning')).toHaveCount(3);
  await expect(page.locator('.game')).toHaveAttribute('data-phase', 'result');
  await expect(page.locator('#result')).toContainText('+20 points');
  await expect(page.locator('#game-balance')).toHaveText('1,010');
  await page.getByRole('link', { name: 'Leaderboard' }).click();
  await page.reload();
  await expect(page.locator('.rankings-you strong')).toHaveText('20');
});

test('a gold frame in a win banks its multiplier, turns Wild and multiplies the spin win', async ({ page }) => {
  await page.addInitScript(() => {
    const rolls = [.1, .4, .6, .1, .6, .4, .1, .4, .6, .997, .75, .1, .1, .1, .1, .1, .9, .1, .1];
    let draw = 0;
    Math.random = () => rolls[draw++ % rolls.length];
    // Cell 0 gets a ×5 gold frame (a low roll, then a value roll in the ×5 band). Every other roll is no frame.
    const gold = [.001, .8];
    (window as unknown as { __goldRandom: () => number }).__goldRandom = () => gold.shift() ?? .999;
    localStorage.setItem('luxury-online.age.v2', 'adult');
  });
  await page.goto('/?renderer=canvas2d#game');
  await page.getByRole('button', { name: 'Continue as Guest' }).click();
  await page.getByRole('link', { name: 'Play Timeless Diamonds' }).click();
  await page.getByRole('button', { name: 'Spin', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.game')?.getAttribute('data-phase') === 'cascade-win', undefined, { polling: 'raf' });
  await expect(page.locator('.reel[data-gold="5"]')).toHaveCount(1);
  await expect(page.getByRole('img', { name: /Gold frame ×5, Cherries/ })).toHaveCount(1);
  await expect(page.locator('.game')).toHaveAttribute('data-phase', 'result');
  await expect(page.locator('.win-label')).toContainText('Bank ×5');
  // The plain win pays 16 coins, so ×5 pays at least 80.
  const paid = Number((await page.locator('.win-coins').innerText()).replace(/[^\d]/g, ''));
  expect(paid).toBeGreaterThanOrEqual(80);
});

test('Fast Spin changes only timing and keeps the Prism bonus badges fixed', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    if (!localStorage.getItem('luxury-online.guest.v1')) {
      localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 1000, timelessWins: [125, 90, 80, 60], sound: false }));
    }
    const rolls = [.1, .4, .6, .1, .6, .4, .1, .4, .6, .997, .75, .1, .1, .1, .1, .1, .9, .1, .1];
    let draw = 0;
    Math.random = () => rolls[draw++ % rolls.length];
  });
  await page.goto('/?renderer=canvas2d#game');
  const fast = page.getByRole('button', { name: 'Fast Spin', exact: true });
  const spin = page.getByRole('button', { name: 'Spin', exact: true });
  const ranks = () => page.locator('.win-record strong');
  await expect(page.locator('.controls button')).toHaveText([/Fast SpinTurbo/, /Spin/, /Auto SpinAuto/]);
  await fast.click();
  await expect(fast).toHaveAttribute('aria-pressed', 'true');
  await spin.click();
  await expect(ranks()).toHaveText(['×1000', '×50', '×100', '×10']);
  await page.clock.runFor(620);
  await expect(page.locator('.win-total')).toHaveAttribute('data-amount', '20');
  await page.clock.runFor(450);
  await expect(ranks()).toHaveText(['×1000', '×50', '×100', '×10']);
  await page.clock.runFor(600);
  await expect(page.locator('#game-balance')).toHaveText('1,010');
  await page.reload();
  await expect(fast).toHaveAttribute('aria-pressed', 'true');
  await expect(ranks()).toHaveText(['×1000', '×50', '×100', '×10']);
  await fast.click();
  await spin.click();
  await page.clock.runFor(620);
  await expect(page.locator('.reels')).toHaveAttribute('aria-busy', 'true');
});

test('every catalog game uses the shared bet chips, info bar, Turbo and image symbols', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('luxury-online.age.v2', 'adult');
    localStorage.setItem('luxury-online.guest.v1', JSON.stringify({ credits: 5000, sound: false, music: false }));
  });
  for (let game = 1; game <= 8; game++) {
    await page.goto(`/?pilot=off#game-${game}`);
    await expect(page.locator('.game[data-phase="ready"]')).toBeVisible();
    await page.getByRole('button', { name: 'Bet 25 coins' }).click();
    await expect(page.locator('.info-bet strong')).toHaveText('25');
    const turbo = page.locator('[data-action="fast-spin"]');
    await turbo.click();
    await expect(turbo).toHaveAttribute('aria-pressed', 'true');
    await turbo.click();
    await expect(turbo).toHaveAttribute('aria-pressed', 'false');
    const symbols = await page.locator('.reel-symbol').evaluateAll(images => images.map(image => (image as HTMLImageElement).src));
    expect(symbols.length).toBeGreaterThan(8);
    expect(symbols.every(src => src.endsWith('.webp'))).toBe(true);
    await expect(page.locator('.cabinet-wordmark')).toHaveAttribute('src', new RegExp(`wordmark-${game}\.webp`));
  }
});

test('every catalog game also pays a lone horizontal row and a lone vertical column', async ({ page }) => {
  await page.goto('/#game-2');
  await enter(page);
  // Royal Fortunator's own rule is diagonals. Symbol ids by roll: 0 below .34, 1 below .60, 2 below .75, 3 below .83.
  // After the win, the next rolls refill the cleared cells with symbols that make no new line.
  const spinWith = async (rolls: number[], cells: number[]) => {
    await page.evaluate(values => { let i = 0; Math.random = () => values[i++ % values.length]; }, rolls);
    await page.getByRole('button', { name: 'Spin', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.game')?.getAttribute('data-phase') === 'cascade-win', undefined, { polling: 'raf' });
    await expect(page.locator('.reel.winning')).toHaveCount(3);
    for (const cell of cells) await expect(page.locator('.reel').nth(cell)).toHaveClass(/winning/);
    await expect(page.locator('.game')).toHaveAttribute('data-phase', 'result', { timeout: 15000 });
    await expect(page.locator('#result')).toContainText('+6 coins');
  };
  await page.goto('/#game-2');
  await expect(page.getByRole('heading', { name: 'Royal Fortunator', exact: true })).toBeVisible();
  // Top row 0 0 0, nothing else lines up.
  await spinWith([.1, .1, .1, .4, .65, .8, .7, .81, .5, .1, .1, .4, .1], [0, 1, 2]);
  // Left column 0 0 0, nothing else lines up.
  await spinWith([.1, .4, .65, .1, .8, .5, .1, .7, .81, .1, .4, .1, .1, .65, .1, .1, .4, .1, .1], [0, 3, 6]);
});
