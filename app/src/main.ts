import gameCatalog from '../catalog.json';
import { classic, dealTheme, resolveThemeCascades, scatterId, scatterNames, themeAward, themeName, themePayout, themePays, themeSymbolCount, themes, type Outcome } from './catalog-games.ts';
import { bets, cascadeMultipliers, chooseMultiplier, deal, dealGold, goldSource, initialGrid, jewelRanks, linePayout, lines, maxCredits, prismAward, prismFreeSpins, prismId, prismTiers, resolveCascades, wildId, startingCredits, symbols, timelessReelOrder, timelessSymbols } from './game.ts';
import { age, deleteGuest, hasGuest, loadGuest, maxHistory, newGuest, saveGuest, setAge, winExtremes } from './storage.ts';
import * as legacyAudio from './audio.ts';
import * as timelessAudio from './prototype-audio.ts';
import { celebrationDuration, mountCabinet, preloadCabinetArt, reelDuration, type CascadeMotion, type Celebration, type MotionWindow, type ReelMotion } from './cabinet.ts';
import type { Prototype } from './prototype-api.ts';
import { createRoundEvents } from './round-events.ts';
import uiBack from '../assets/ui-back.webp';
import uiSpin from '../assets/ui-spin.webp';
import uiTurbo from '../assets/ui-turbo.webp';
import uiTurboOn from '../assets/ui-turbo-on.webp';
import uiAuto from '../assets/ui-auto.webp';
import uiStop from '../assets/ui-stop.webp';
import uiSound from '../assets/ui-sound.webp';
import uiMute from '../assets/ui-mute.webp';
import uiInfo from '../assets/ui-info.webp';
import { betMultiple, clearMotion, initMotion, playBigWin, playCascade, showBetMultiple, showMultiplier, flyGold, playDiamondSweep, playPrismTrigger, preloadBigWin, preloadPrism } from './motion-pilot.ts';

function get<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

const paths = {
  back: '<path d="m15 6-6 6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  spin: '<path d="M20 4v6h-6M20 10a8 8 0 1 0 .1 4"/>',
  spinDial: '<path fill="currentColor" stroke="none" d="M2.2 10.2a10 10 0 0 1 17.5-4.7l1.1-1 .6 5.1-5.1-.3 1.4-1.3a7.6 7.6 0 0 0-13.2 2.2ZM21.8 13.8a10 10 0 0 1-17.5 4.7l-1.1 1-.6-5.1 5.1.3-1.4 1.3a7.6 7.6 0 0 0 13.2-2.2Z"/>',
  repeat: '<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4 4-4-4 4-4"/>',
  fast: '<circle cx="12" cy="12" r="9"/><path d="m7.2 8.5 3.5 3.5-3.5 3.5m5.1-7 3.5 3.5-3.5 3.5"/>',
  autoPlay: '<circle cx="12" cy="12" r="9"/><path d="M10 8.4v7.2l5.8-3.6z" fill="currentColor" stroke="none"/>',
  autoDial: '<path d="M20 5v5h-5M4 19v-5h5m11-4a8.2 8.2 0 0 0-14-4m-2 8a8.2 8.2 0 0 0 14 4"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>',
  maxBet: '<path d="M4 20h16M12 16V4m-5 5 5-5 5 5"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  settings: '<path d="m10 3-.5 2.1-2 .9-2-.8L3 8.5l1.6 1.5v3L3 14.6l2.5 3.8 2-.8 2 .9.5 2.5h4l.5-2.5 2-.9 2 .8 2.5-3.8-1.6-1.6v-3L21 8.5l-2.5-3.3-2 .8-2-.9L14 3z"/><circle cx="12" cy="12" r="3"/>',
};
// Game control icons are image glyphs (assets/ui-*.webp). The rest stay as small vector paths.
// They are embedded as data URLs so the canvas is never tainted when the page runs from file://.
const imageIcons = {
  back: uiBack, spinDial: uiSpin, fast: uiTurbo, fastOn: uiTurboOn, autoPlay: uiAuto,
  stop: uiStop, sound: uiSound, mute: uiMute, info: uiInfo,
} as const;
function icon(name: keyof typeof paths | keyof typeof imageIcons) {
  if (name in imageIcons) {
    return `<img class="control-icon" src="${imageIcons[name as keyof typeof imageIcons]}" width="64" height="64" alt="" aria-hidden="true" draggable="false">`;
  }
  return `<svg class="control-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name as keyof typeof paths]}</svg>`;
}

const screen = get('screen');
const tabs = get('tabs');
const dialog = get<HTMLDialogElement>('confirm');
const gameDialog = get<HTMLDialogElement>('game-dialog');
const balance = get('balance');
const cabinetTools = document.createElement('div');
cabinetTools.className = 'cabinet-tools';
cabinetTools.hidden = true;
get('account').prepend(cabinetTools);
const number = new Intl.NumberFormat('en-US');
const n = (amount: number) => number.format(amount);
const winAmount = (amount: number) => n(amount);
const publicRoutes = ['privacy', 'terms', 'responsible-play', 'support', 'account-deletion', 'how-to-play'];
const privateRoutes = ['home', 'game', 'leaderboard', 'profile', 'settings', 'game-settings', 'paytable', 'game-rules', 'spin-history'];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let guest = loadGuest();
let guestStarted = hasGuest();
let eligibility = age();
let currentRoute = '';
let lobbyQuery = '';
let gameIndex = 0;
let active = true;
let paused = false;
let busy = false;
let lastPrismAward: ReturnType<typeof prismAward>;
let celebration: Celebration | undefined;
let playingFreeSpin = false;
const winCelebrations = [
  { minimum: 100, title: 'Super Mega Win' },
  { minimum: 50, title: 'Mega Win' },
  { minimum: 20, title: 'Big Win' },
];
const autoCounts = [5, 10, 25] as const;
let auto: { remaining: number; startBalance: number; singleWin: number; gain: number; loss: number } | undefined;
let autoTimer: number | undefined;
let autoNotice = '';
let grid = [...initialGrid];
// Gold frame multipliers per cell (0 = none) and the multiplier bank collected so far.
let goldGrid: number[] = [];
let goldBank = 0;
let last: Outcome = { payout: 0, wins: [] };
let lastCredited = 0;
let finished = false;
let elapsed = 0;
let sessionSince: number | undefined;
let reminderAt = 0;
let balanceAnimation = 0;
let storageWarning = '';
let cabinet: ReturnType<typeof mountCabinet>;
let reelMotion: ReelMotion | undefined;
let cascadeMotion: CascadeMotion | undefined;
let cascadeClear: MotionWindow | undefined;
let cascadePhase: 'win' | 'clear' | 'drop' | 'land' | undefined;
let cascadeStep = 0;
let wonAt: number | undefined;
let enteredAt: number | undefined;
let tappedAt: number | undefined;
let prototype: Prototype | undefined;
let candidate: Prototype | undefined;
let loadingPrototype = false;
let audio = legacyAudio;
function selectAudio(next: typeof legacyAudio) {
  if (next === audio) return;
  audio.suspendAudio();
  audio = next;
  if (currentRoute === 'game' && guest.music && active && !paused && !document.hidden) void audio.unlockAudio();
}
const unlockAudio = () => audio.unlockAudio();
const stopEffect = () => audio.stopEffect();
const suspendAudio = () => audio.suspendAudio();
const roundEvents = createRoundEvents(() => audio, game =>
  gameIndex === game && route() === gameRoute(game) && guest.sound && currentRoute === 'game' &&
  active && !paused && !document.hidden);

const helpLinks = [
  ['how-to-play', 'How to Play'], ['responsible-play', 'Responsible Play'], ['privacy', 'Privacy Policy'],
  ['terms', 'Terms and Conditions'], ['support', 'Support'], ['account-deletion', 'Guest Data Deletion'],
];

const demo = [
  ['Velvet Moon', 125000], ['Golden Finch', 98500], ['Orchid Vale', 87200], ['Azure Crown', 72750],
  ['Ruby Lane', 64100], ['Pearl Dusk', 53700], ['Sapphire Bay', 46200], ['Opal Dawn', 35900],
  ['Amber Night', 28450], ['Jade Harbor', 19250],
] as const;

const selectedTheme = () => themes[gameIndex - 1];
const gameRoute = (index = gameIndex, view = 'game') => index ? `${view}-${index}` : view;
const gameHash = (route: string) => /^(game-settings|game-rules|paytable|game)(?:-([1-8]))?$/.exec(route);
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
const entriesById = new Map(gameCatalog.all_games.map(entry => [entry.game_id, entry]));
const catalog = [...gameCatalog.all_games].sort((a, b) => a.game_id - b.game_id).map(entry => escapeHtml(entry.name));
let bannerGame = gameCatalog.all_games.find(entry => entry.url === gameCatalog.banner.banner_url)!;
const cover = (index: number) => new URL(entriesById.get(index + 1)!.icon, imageBase).href;
const timelessWordmark = 'timeless-cabinet-logo';
const titleArt = () => asset(gameIndex ? 'wordmark-' + gameIndex : timelessWordmark);
const jewelArt = () => gameIndex ? symbolArt(5) : titleArt();

function symbolArt(id: number, index = gameIndex) {
  if (index === 0 && id === prismId) return new URL('assets/timeless-prism.svg', imageBase).href;
  if (index === 0 && id === wildId) return new URL('assets/timeless-wild.webp', imageBase).href;
  if (index === 0 && id > prismId) return new URL(`assets/timeless-rank-${jewelRanks[id - prismId - 1].rank}.svg`, imageBase).href;
  return index ? new URL(`assets/new-game-${index}-${id}.webp`, imageBase).href : asset('timeless-reel-' + id);
}
const activePrismBonus = () => guest.prismBonus && (guest.prismBonus.game ?? 0) === gameIndex ? guest.prismBonus : undefined;
// The idle line under the reels explains one rule at a time.
const bankTip = () => ['Gold frames pay ×2 to ×100', 'A gold frame in a win turns Wild', `3 or more ${gameIndex ? 'scatters' : 'Prisms'} start free spins`, 'Banked ×2 to ×100 multiplies your win'][guest.spins % 4];
const bonusName = () => gameIndex === 0 ? 'Prism Bonus' : scatterNames[gameIndex - 1] + ' Free Spins';
const lineRule = ' Three matching symbols in a row (counted from the left) or in a column (counted from the top) also win. A line inside a win that is already paid does not pay twice.';
const gameInstructions = () => { const theme = selectedTheme(); return theme ? theme.instructions + lineRule : classic.instructions; };
function clearRound() {
  const theme = selectedTheme();
  grid = theme ? Array.from({ length: theme.cols * theme.rows }, (_, cell) => (cell * 5 + Math.floor(cell / theme.cols)) % 6) : [...initialGrid];
  goldGrid = [];
  goldBank = 0;
  finished = false;
  lastPrismAward = undefined;
  celebration = undefined;
  last = { wins: [], payout: 0 };
  wonAt = undefined;
  cascadeMotion = undefined;
  cascadeClear = undefined;
  cascadePhase = undefined;
  cascadeStep = 0;
}
const cabinetFinishes = ['diamond', 'royal', 'royal', 'electric', 'electric', 'sky', 'electric', 'electric', 'sky'] as const;
const lobbyRoutes = ['home', 'classic'];
const detailRoutes = catalog.map((_, index) => `preview-${index}`);

function route() {
  const hash = location.hash.slice(1);
  if (gameHash(hash) || [...privateRoutes, ...publicRoutes, ...lobbyRoutes, ...detailRoutes].includes(hash)) return hash;
  const path = location.pathname.split('/').filter(Boolean).at(-1);
  if (path && publicRoutes.includes(path)) return path;
  const standaloneGame = document.body.dataset.catalogGame;
  return standaloneGame ? gameRoute(Number(standaloneGame) - 1) : 'home';
}

const gameLink = (id: number) => {
  const url = new URL(entriesById.get(id)!.url, imageBase);
  return `href="${url.href}" data-game-id="${id}"`;
};
const link = (name: string, target: string, style = 'secondary') => `<a class="${style}" href="#${target}">${name}</a>`;
const button = (name: string, action: string, style = 'secondary') => `<button class="${style}" data-action="${action}">${name}</button>`;
const links = () => `<ul class="link-list">${helpLinks.map(([target, label]) => `<li><a href="#${target}">${label}<span aria-hidden="true">›</span></a></li>`).join('')}</ul>`;
const back = (target = 'home', name = 'Lobby') => `<a class="back" href="#${target}">${icon('back')} ${name}</a>`;

function page(title: string, content: string, previous = 'home', previousLabel = 'Lobby') {
  return `${back(previous, previousLabel)}<section class="panel"><h1>${title}</h1>${content}</section>`;
}

function welcome() {
  const art = `<img class="welcome-gem" src="${gemUrl}" alt="" aria-hidden="true">`;
  if (eligibility === 'underage') {
    return `<section class="welcome panel">${art}<h1>Access restricted</h1><p>Luxury Online is intended for adults aged 18 or older.</p>${link('Responsible Play', 'responsible-play')}</section>`;
  }
  if (eligibility !== 'adult') {
    return `<section class="welcome panel">${art}<p class="age-mark">18+</p><h1>Age verification</h1>
      <p>Luxury Online is a simulated casino for adults. All credits are virtual. Gameplay offers no money or prizes.</p>
      <form id="age-form" class="age-form">
        <label for="birth-date">Date of birth</label>
        <input id="birth-date" name="birth-date" type="date" required>
        <p id="age-error" role="status" hidden></p>
        <button type="submit" class="gold">Verify age</button>
      </form>
      <small>Your date is checked on this device. Only the result is saved.</small>
      ${link('Privacy Policy', 'privacy', 'text-link')}</section>`;
  }
  return `<section class="welcome panel">${art}<h1>Welcome to Luxury Online</h1><p>Play ${catalog[0]} as a guest. Your progress is stored on this device.</p>
    ${button('Continue as Guest', 'guest', 'gold')}${link('Privacy Policy', 'privacy', 'text-link')}</section>`;
}

function asset(name: string) {
  return new URL(`assets/${name}.webp`, imageBase).href;
}

function catalogCaption(index: number) {
  const theme = themes[index - 1];
  return `<span class="catalog-caption"><span>${catalog[index]}</span>
    <small>${theme?.cols ?? 3} × ${theme?.rows ?? 3} reels</small></span>`;
}

function home() {
  const classic = currentRoute === 'classic';
  const games = classic ? gameCatalog.featured_games.map(id => entriesById.get(id)!) : gameCatalog.all_games;
  return `<section class="catalog-home">
    <h1 class="feature"><a ${gameLink(bannerGame.game_id)} aria-label="Play ${escapeHtml(gameCatalog.banner.game_name)}">
      <img class="feature-poster" src="${new URL(gameCatalog.banner.banner_image, imageBase).href}" width="1027" height="1327" alt="">
    </a></h1>
    <nav class="game-filters" aria-label="Game categories">
      <a href="#home" aria-current="${classic ? 'false' : 'page'}"><img src="${symbolArt(0, 1)}" alt="">All Games</a>
      <a href="#classic" aria-current="${classic ? 'page' : 'false'}"><img src="${asset('reel-5')}" alt="">Classic Games</a>
    </nav>
    <div class="catalog-search" role="search" aria-label="Game catalog">
      <label class="visually-hidden" for="catalog-query">Search games</label>
      <input id="catalog-query" type="search" placeholder="Search games" autocomplete="off" aria-controls="catalog-results">
      <button id="catalog-clear" type="button" data-action="clear-search" hidden>Clear</button>
    </div>
    <p id="catalog-status" class="catalog-status" role="status"></p>
    <ul id="catalog-results" class="catalog-grid">${games.map(({ game_id }) => {
      const index = game_id - 1;
      return `<li data-game-title="${catalog[index]}"><a href="#preview-${index}" aria-label="${catalog[index]} Available to play">
        <img src="${cover(index)}" alt="" width="280" height="250" loading="lazy">
        ${catalogCaption(index)}
      </a></li>`;
    }).join('')}</ul>
    <div class="lobby-links">${link('How to Play', 'how-to-play')}${link('Responsible Play', 'responsible-play')}${link('Support', 'support')}</div>
  </section>`;
}

function updateCatalogSearch() {
  const query = lobbyQuery.trim().toLowerCase();
  const terms = query ? query.split(/\s+/) : [];
  let count = 0;
  get('catalog-results').querySelectorAll('li').forEach(card => {
    const title = card.dataset.gameTitle!.toLowerCase();
    const matches = terms.every(term => title.includes(term));
    card.hidden = !matches;
    if (matches) count++;
  });
  get('catalog-clear').hidden = !lobbyQuery;
  const status = get('catalog-status');
  if (!query) status.textContent = '';
  else if (count === 0) status.textContent = 'No matching games in this category.';
  else status.textContent = count === 1 ? '1 game found' : `${count} games found`;
}

function detail(index: number) {
  const name = catalog[index];
  const recommendations = [...new Set(gameCatalog.recommended_games)].filter(id => id !== index + 1).slice(0, 3);
  return `${back('home', 'Back')}<article class="game-detail">
    <h1 class="visually-hidden">${name}</h1>
    <div class="detail-panels">
      <div class="detail-cover"><img src="${cover(index)}" alt="">${catalogCaption(index)}</div>
      <div class="detail-reel-preview"><strong>Reel symbols</strong><span>${symbols.map((_, id) =>
        `<img src="${symbolArt(id, index)}" alt="${themes[index - 1]?.names[id] ?? symbols[id].name}">`).join('')}</span></div>
    </div>
    <a class="detail-play" ${gameLink(index + 1)}>Play Now</a>
    <p>${escapeHtml(entriesById.get(index + 1)!.description)}</p>
    <section class="recommendations">
    <h2>Other Games You Might Like</h2>
    <div class="related-games">${recommendations.map(id => {
      const related = id - 1;
      return `<a href="#preview-${related}"><img src="${cover(related)}" alt="${catalog[related]}"></a>`;
    }).join('')}</div>
    </section>
  </article>`;
}

function autoButtonContent() {
  return (auto
    ? `${icon('stop')}<span class="visually-hidden">Stop Auto · ${auto.remaining} left</span>`
    : `${icon('autoPlay')}<span class="visually-hidden">Auto Spin</span>`) + `<small class="ctl-label" aria-hidden="true">${auto ? 'Stop' : 'Auto'}</small>`;
}

function soundControl() {
  return `<button class="cabinet-icon" type="button" data-action="sound" aria-label="${guest.sound ? 'Mute sound' : 'Unmute sound'}">${icon(guest.sound ? 'sound' : 'mute')}</button>`;
}

function paytableControl() {
  return `<a class="cabinet-icon" href="#${gameRoute(gameIndex, 'paytable')}" aria-label="Paytable">${icon('info')}</a>`;
}

function toggleCabinetSound(target: HTMLButtonElement) {
  guest.sound = !guest.sound;
  if (!guest.sound) stopEffect();
  persist();
  target.innerHTML = icon(guest.sound ? 'sound' : 'mute');
  target.setAttribute('aria-label', guest.sound ? 'Mute sound' : 'Unmute sound');
  cabinet?.request(true);
}

cabinetTools.addEventListener('click', event => {
  const target = (event.target as Element).closest<HTMLButtonElement>('button[data-action="sound"]');
  if (target && !cabinetTools.hidden) toggleCabinetSound(target);
});

function prismBadge(name: keyof typeof prismTiers) {
  return `<div class="win-record" data-rank="${name.toLowerCase()}"><small>${name}</small>
    <strong>×${prismTiers[name].multiplier}</strong></div>`;
}

function game() {
  const theme = selectedTheme();
  const timeless = gameIndex === 0;
  const cols = theme?.cols ?? 3;
  const rows = theme?.rows ?? 3;
  const wins = (finished || cascadeStep) && !paused ? last.wins : [];
  const winningCells = new Set<number>(wins.flatMap(win => [...win.cells]));
  const bonus = activePrismBonus();
  const effectiveBet = bonus?.bet ?? guest.bet;
  const betIndex = bets.findIndex(bet => bet === effectiveBet);
  const credits = guest.credits;
  const loading = timeless && !timelessArtReady;
  const disabled = loading || busy || paused || !active;
  const betDisabled = disabled || auto || bonus;
  const phase = loading ? 'loading' : cascadePhase ? 'cascade-' + cascadePhase : busy ? 'spinning' : finished ? 'result' : 'ready';
  const needsRefill = credits < bets[0];
  const winVisible = (finished || cascadePhase === 'win') && last.payout > 0 && !paused;
  const cascadeStatus = cascadePhase ? 'Cascade ' + cascadeStep + ' · ' + (
    cascadePhase === 'win' ? '×' + last.wins[0].multiplier + ' · +' + n(last.payout) + ' points'
      : cascadePhase === 'clear' ? 'Clearing the match'
        : (cascadePhase === 'drop' ? 'Dropping · ×' : 'Checking refill · ×') + cascadeMultipliers[cascadeStep - 1]
  ) : '';
  const affordableMax = [...bets].reverse().find(bet => bet <= credits);
  const autoControl = `<button class="auto-spin" data-action="auto" aria-label="${auto ? 'Stop Auto' : 'Auto Spin'}" aria-pressed="${Boolean(auto)}" ${auto ? `aria-description="${busy ? 'The current round will finish. ' : ''}${auto.remaining} more rounds queued."` : 'aria-haspopup="dialog"'} ${!auto && (disabled || bonus || credits < effectiveBet) ? 'disabled' : ''}>
    ${autoButtonContent()}</button>`;
  const maxControl = `<button class="max-bet" data-action="max-bet" ${betDisabled || affordableMax === undefined || effectiveBet === affordableMax ? 'disabled' : ''}>${icon('maxBet')}<span>Max Bet</span></button>`;
  const fastControl = `<button class="fast-spin" data-action="fast-spin" title="${bonus ? 'Turbo is off during Free Spins' : 'Turbo (Fast Spin)'}" aria-pressed="${guest.fastSpin && !bonus}" ${disabled || auto || bonus ? 'disabled' : ''}>${icon(guest.fastSpin && !bonus ? 'fastOn' : 'fast')}<span class="visually-hidden">Fast Spin</span><small class="ctl-label" aria-hidden="true">Turbo</small></button>`;
  const firstControl = fastControl;
  const secondControl = autoControl;
  const jewel = `<span class="cabinet-jewel" aria-hidden="true"><img src="${jewelArt()}" alt=""></span>`;
  const balancePanel = `<span class="cabinet-balance"><small>Balance</small><strong id="game-balance">${n(credits)}</strong></span>`;
  return `${back()}<section class="game game-modern${timeless ? ' game-timeless' : ''}"${bonus ? ' data-free-spins' : ''} data-spinning="${busy}" data-phase="${phase}"${celebration ? ` data-celebration="${celebration.kind}"` : ''}>
    <canvas class="game-canvas" aria-hidden="true"></canvas>
    <div class="game-layout">
    <div class="game-title">
      ${timeless ? `<div class="cabinet-side" role="group" aria-label="Grand and Minor Prism Bonus tiers">
        ${prismBadge('Grand')}${prismBadge('Minor')}
      </div>` : soundControl()}
      <h1><img class="cabinet-wordmark" src="${titleArt()}" width="${timeless ? 768 : 640}" height="${timeless ? 558 : 170}" alt="${catalog[gameIndex]}"></h1>
      ${timeless ? `<div class="cabinet-side" role="group" aria-label="Major and Mini Prism Bonus tiers">
        ${prismBadge('Major')}${prismBadge('Mini')}
      </div>` : paytableControl()}
    </div>
    ${timeless ? '' : jewel}
    <div class="machine">
      <div class="reels${winVisible ? ' has-win' : ''}" data-columns="${cols}" data-rows="${rows}" role="group" aria-label="${theme ? cols + ' by ' + rows : 'Three by three'} reel results" aria-busy="${busy}">
        ${grid.map((id, cell) => { const frame = busy && !cascadePhase ? 0 : goldGrid[cell] ?? 0; return `<div class="reel ${winningCells.has(cell) ? 'winning' : ''}" data-column="${cell % cols}"${frame ? ` data-gold="${frame}"` : ''}
          ${cascadePhase === 'clear' && winningCells.has(cell) ? 'data-clearing aria-hidden="true"' : ''}>
          <img class="reel-symbol" src="${symbolArt(id)}" alt="${frame ? 'Gold frame ×' + frame + ', ' : ''}${theme ? themeName(theme, id) : timelessSymbols[id].name}${winningCells.has(cell) ? ', winning symbol' : ''}"></div>`; }).join('')}
      </div>
      ${winVisible ? `<strong class="win-total" data-amount="${winAmount(last.payout)}" aria-hidden="true">+${n(last.payout)} points</strong>` : ''}
    </div>
    <div id="result" class="result" role="status">
      ${celebration && !paused ? `<span class="visually-hidden">${celebration.title}. ${celebration.detail}.</span>` : ''}
      ${loading ? 'Loading reel artwork…' : paused ? 'Game paused' : cascadePhase ? cascadeStatus + (goldBank ? ' · Bank ×' + goldBank : '') : busy ? 'Reels spinning…' : winVisible ?
        `<span class="visually-hidden">+${n(last.payout)} points</span>
        <small class="win-label">${goldBank ? 'Win · Bank ×' + goldBank : 'Win'}</small><span class="win-coins">+${n(lastCredited)} coins${lastCredited < last.payout ? ' · Wallet cap' : ''}</span>`
        : finished ? (theme ? 'No winning combination' : 'No matching payline')
          : `<small class="win-label">${bankTip()}</small><span class="win-coins">0 coins</span>`}
    </div>
    <div class="controls">
      ${guest.leftHand ? secondControl : firstControl}
      <button class="gold spin" data-action="spin"${bonus ? ' data-free' : ''} ${disabled || auto || (!bonus && credits < effectiveBet) ? 'disabled' : ''}>
        ${icon('spinDial')}<span class="spin-label${bonus ? '' : ' visually-hidden'}">${bonus && !busy ? 'Free Spin' : 'Spin'}</span><small class="spin-stake" aria-hidden="true">${busy ? 'Spinning…' : bonus ? bonus.remaining + ' left' : n(effectiveBet) + ' coins'}</small>
      </button>
      ${guest.leftHand ? firstControl : secondControl}
    </div>
    <div class="bet-row" role="group" aria-label="Bet per spin">${bets.map(bet => `<button class="bet-chip" data-action="set-bet" data-bet="${bet}" aria-pressed="${bet === effectiveBet}" aria-label="Bet ${bet} coins" ${betDisabled || bet > credits ? 'disabled' : ''}>${n(bet)}</button>`).join('')}${maxControl}</div>
    ${bonus ? `<div class="free-hud" aria-hidden="true"><small>${lastPrismAward ? `${lastPrismAward.name} Bonus · +${n(lastPrismAward.payout)} coins` : bonusName()}${goldBank ? ' · Bank ×' + goldBank : ''}</small><strong>${bonus.remaining} free ${bonus.remaining === 1 ? 'spin' : 'spins'} left</strong></div>` : ''}
    <div class="info-bar"><span class="info-cell">${balancePanel}</span><span class="info-cell info-bet"><small>Bet</small><strong>${n(effectiveBet)}</strong></span><span class="info-cell info-win"><small>Last win</small><strong>${n(finished || cascadePhase ? lastCredited : 0)}</strong></span></div>
    <p class="auto-status" role="status">${autoNotice || (bonus ? 'Turbo is off during Free Spins.' : '')}</p>
    ${bonus && !busy ? `<p class="prism-status visually-hidden" role="status">${lastPrismAward ? `${lastPrismAward.name} Bonus · ${n(lastPrismAward.payout)} coins${lastCredited < last.payout ? ' before wallet cap' : ''}<br>` : ''}
      ${bonusName()} · ${bonus.remaining} free ${bonus.remaining === 1 ? 'spin' : 'spins'} left</p>` : ''}
    ${credits < effectiveBet && !bonus && !busy ? '<p class="bet-warning" role="status">Your balance is below this bet.</p>' : ''}
    <div class="game-options">
      ${button(paused ? 'Resume' : 'Pause', 'pause', 'text-link')}
      ${needsRefill && !busy ? button('Refill free credits', 'refill', 'text-link') :
        `<button class="text-link" data-action="reset-balance" ${busy || auto ? 'disabled' : ''}>Reset Balance</button>`}
      ${link('Responsible Play', 'responsible-play', 'text-link')}
    </div>
    </div>
  </section>`;
}

function leaderboard() {
  const entries = demo.map<{ name: string; points: number; guest: boolean }>(([name, points]) => ({ name, points, guest: false }));
  entries.push({ name: 'You', points: guest.points, guest: true });
  entries.sort((first, second) => second.points - first.points);
  return page('Leaderboard', `<p>Your points are saved on this device. The other ten players and scores are fictional.</p>
    <div class="own-score"><span>Your leaderboard points</span><strong>${n(guest.points)}</strong></div>
    <ol class="rankings">${entries.map(({ name, points, guest }, index) =>
      `<li${guest ? ' class="rankings-you"' : ''}><span class="rank">${index + 1}</span><span class="avatar" aria-hidden="true">${name.split(' ').map(word => word[0]).join('')}</span><span>${name}</span><strong>${n(points)}</strong></li>`).join('')}</ol>`);
}

function profile() {
  const stats = [
    ['Leaderboard points', guest.points], ['Highest coin balance', guest.best], ['Highest spin payout', guest.highestPayout],
    ['Completed spins', guest.spins], ['Virtual credit balance', guest.credits],
  ] as const;
  return page('Guest Profile', `<p>Earn one leaderboard point for each coin of a winning payout. Points stay on this device.</p>
    <dl class="stats">${stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${n(value)}</dd></div>`).join('')}</dl>
    <div class="stack">${link('Settings', 'settings', 'gold')}${button('Reset gameplay progress', 'reset')}</div>`);
}

function settings() {
  const inGame = currentRoute === 'game-settings';
  return page('Settings', `<div class="toggles">
    <label>Sound effects <input type="checkbox" name="sound" ${guest.sound ? 'checked' : ''}></label>
    <label>Music <input type="checkbox" name="music" ${guest.music ? 'checked' : ''}></label>
    <label>Reduce animations <input type="checkbox" name="reduced" ${guest.reduced || reducedMotion.matches ? 'checked' : ''} ${reducedMotion.matches ? 'disabled' : ''}></label>
    <label>Left-hand mode <input type="checkbox" name="leftHand" ${guest.leftHand ? 'checked' : ''}></label>
    <label>Playtime reminder <select name="reminder">${[0, 15, 30, 60].map(minutes =>
      `<option value="${minutes}" ${minutes === guest.reminder ? 'selected' : ''}>${minutes ? minutes + ' min' : 'Off'}</option>`).join('')}</select></label>
    </div>${inGame ? `<div class="stack">${link('Paytable', gameRoute(gameIndex, 'paytable'))}${link('Game Rules', gameRoute(gameIndex, 'game-rules'))}${gameIndex === 0 ? link('Spin History', 'spin-history') : ''}</div>` : ''}${links()}`,
    inGame ? gameRoute() : 'profile', inGame ? catalog[gameIndex] : 'Profile');
}

function payoutTable() {
  return `<table><caption>Payout per credit on a winning line</caption><thead><tr><th>Symbol</th><th>Credits</th></tr></thead>
    <tbody>${timelessReelOrder.map(id => timelessSymbols[id]).map(symbol => `<tr><th scope="row">${symbol.name}</th><td>${symbol.pays}</td></tr>`).join('')}</tbody></table>
    <p>Divide the bet by eight, then multiply by the symbol value and the board multiplier. Each winning line rounds to the nearest coin before the lines are added.</p>
    <p>The opening board can pay 1× to 5×. Refill wins use ${cascadeMultipliers.map(value => value + '×').join(', ')} in order. Each calculated coin earns one leaderboard point, including amounts above the ${n(maxCredits)}-coin wallet cap.</p>`;
}

function timelessSymbolCards() {
  const bet = activePrismBonus()?.bet ?? guest.bet;
  return `<section class="timeless-paytable" aria-labelledby="symbol-payouts">
    <h2 id="symbol-payouts">Symbol payouts</h2>
    <p>Three matching symbols on a payline. Preview the reward for one line without changing your bet.</p>
    <div class="paytable-controls">
      <label>Preview bet<select id="paytable-bet">${bets.map(value => `<option value="${value}" ${value === bet ? 'selected' : ''}>${value} coins</option>`).join('')}</select></label>
      <label>Multiplier<select id="paytable-multiplier">${[1, 2, 3, 4, 5].map(value => `<option value="${value}">×${value}</option>`).join('')}</select></label>
    </div>
    <ul class="symbol-payouts" role="list" aria-label="Timeless Diamonds symbol payouts">
      ${[...timelessReelOrder].sort((a,b) => timelessSymbols[b].pays - timelessSymbols[a].pays).map(id => {
        const symbol = timelessSymbols[id];
        return `<li class="symbol-payout">
          <div class="payout-art"><img src="${symbolArt(id, 0)}" alt="" width="96" height="96"></div>
          <strong>${symbol.name}</strong>
          <span data-pay-symbol="${id}">${n(linePayout(id, bet))} coins</span>
        </li>`;
      }).join('')}
    </ul>
    <p>The opening board can pay at 1× to 5×. Each calculated payout coin earns one leaderboard point. The wallet holds up to ${n(maxCredits)} virtual coins.</p>
  </section>`;
}

function cascadeGuide(index = 0) {
  const theme = index ? 'matching symbols' : 'cherries';
  const opening = [1, 2, 3, 0, 0, 0, 2, 3, 4];
  const examples = [
    { name: 'Match', grid: opening, mark: [3, 4, 5], caption: index ? 'Three matching symbols win on the middle row.' : 'Three cherries win on the middle line.' },
    { name: 'Clear', grid: [1, 2, 3, null, null, null, 2, 3, 4], mark: [3, 4, 5], caption: `The winning ${theme} leave the board.` },
    { name: 'Refill', grid: [3, 0, 4, 1, 2, 3, 2, 3, 4], mark: [0, 1, 2], caption: 'The top row drops and new symbols fill the gaps.' },
  ];
  return `<section class="timeless-cascades" aria-labelledby="cascade-guide">
    <h2 id="cascade-guide">How cascades work</h2>
    <ol class="cascade-guide" role="list">
      ${examples.map(({ name, grid, mark, caption }) => `<li>
        <h3>${name}</h3>
        <div class="cascade-board" aria-hidden="true">${grid.map((id, cell) =>
          `<span class="${mark.includes(cell) ? 'cascade-mark' : ''} ${id === null ? 'cascade-empty' : ''}">${id === null ? '' :
            `<img src="${symbolArt(id, index)}" alt="" width="48" height="48">`}</span>`).join('')}</div>
        <p>${caption}</p>
      </li>`).join('')}
    </ol>
    <p>After the symbols land, ${index ? 'every winning pattern' : 'all eight paylines'} is checked again. A new match can combine surviving and newly dropped symbols. The three drops pay at ${cascadeMultipliers.map(value => value + '×').join(', ')} in order. The opening board pays at 1× and, rarely, up to 5×. One bet covers the whole chain.</p>
  </section>`;
}

type GameTheme = NonNullable<ReturnType<typeof selectedTheme>>;
type BoardCell = { src: string; hit: boolean; wild?: boolean };

// A small board with the winning cells lit. Used by the paytable to show how each game pays.
function howBoard(cols: number, cells: BoardCell[]) {
  return `<div class="how-board" data-cols="${cols}" aria-hidden="true">${cells.map(cell =>
    `<span${cell.hit ? ` class="hit${cell.wild ? ' wild' : ''}"` : ''}><img src="${cell.src}" alt="" width="64" height="64"></span>`).join('')}</div>`;
}

function themeExamples(theme: GameTheme) {
  const { cols, rows, rule } = theme;
  const col = (x: number) => Array.from({ length: rows }, (_, y) => y * cols + x);
  const row = (y: number) => Array.from({ length: cols }, (_, x) => y * cols + x);
  type Example = { title: string; tag: string; hit: number[]; wild?: number[] };
  const examples: Example[] =
    rule === 'columns' ? [0, 1, 2].map(x => ({ title: ['Left column', 'Center column', 'Right column'][x], tag: 'Vertical', hit: col(x) })) :
    rule === 'diagonals' ? [{ title: 'Falling diagonal', tag: 'Diagonal', hit: [0, 4, 8] }, { title: 'Rising diagonal', tag: 'Diagonal', hit: [6, 4, 2] }] :
    rule === 'corners' ? [{ title: 'Four corners', tag: 'Corners', hit: [0, 2, 6, 8] }] :
    rule === 'links' ? [{ title: 'Top row', tag: 'Horizontal', hit: row(0) }, { title: 'Middle row', tag: 'Horizontal', hit: row(2) }] :
    rule === 'wild' ? [{ title: 'Five across', tag: 'Horizontal', hit: row(0) }, { title: 'Wild Stars fill in', tag: 'Horizontal', hit: row(1), wild: [1, 3].map(x => cols + x) }] :
    rule === 'ways' ? [{ title: '3 reels from the left', tag: 'Ways', hit: [0, 6, 12] }, { title: '5 reels pays more', tag: 'Ways', hit: [0, 6, 12, 8, 4] }] :
    rule === 'clusters' ? [{ title: '4 touching', tag: 'Cluster', hit: [0, 1, 5, 6] }, { title: 'Bigger cluster pays more', tag: 'Cluster', hit: [2, 3, 7, 8, 12, 13] }] :
    [{ title: '5 anywhere', tag: 'Scatter', hit: [0, 3, 6, 9, 14] }, { title: '6 anywhere pays more', tag: 'Scatter', hit: [1, 4, 7, 10, 12, 14] }];
  // Every game also pays three in a row and three in a column. The rule's own examples already show them when they match.
  if (rule !== 'links' && rule !== 'ways') examples.push({ title: '3 in a row', tag: 'Horizontal', hit: [0, 1, 2].map(x => cols + x) });
  if (rule !== 'columns') examples.push({ title: '3 in a column', tag: 'Vertical', hit: [0, 1, 2].map(y => y * cols + 1) });
  const hero = rule === 'wild' ? 4 : 3;
  const filler = [0, 1, 2, 3, 4].filter(id => id !== hero);
  return examples.map(example => {
    const cells = Array.from({ length: cols * rows }, (_, cell): BoardCell => {
      const wild = example.wild?.includes(cell);
      const hit = example.hit.includes(cell);
      return { src: symbolArt(wild ? 5 : hit ? hero : filler[(cell * 3 + Math.floor(cell / cols)) % filler.length]), hit, wild };
    });
    return `<figure class="how-card"><span class="how-tag">${example.tag}</span>${howBoard(cols, cells)}<figcaption>${example.title}</figcaption></figure>`;
  }).join('');
}

function themeTiers(theme: GameTheme, id: number, bet: number) {
  const pay = (factor: number) => n(themePayout(theme, id, bet, factor));
  const tier = (label: string, value: string) => `<span class="pay-tier"><i>${label}</i><b>${value}</b></span>`;
  switch (theme.rule) {
    case 'ways': return [3, 4, 5].map(reels => tier(reels + ' reels', pay(reels - 2))).join('');
    case 'clusters': return [4, 5, 6].map(size => tier(size + (size === 6 ? '+' : '') + ' touching', pay(size - 3))).join('');
    case 'scatter': return [5, 6, 7].map(count => tier(count + (count === 7 ? '+' : '') + ' anywhere', pay(count - 4))).join('');
    default: return tier(theme.rule === 'corners' ? '4 corners' : 'Per match', pay(1));
  }
}

function themePaytable(theme: GameTheme) {
  const bet = guest.bet;
  const order = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10].sort((a, b) => themePays(theme, b) - themePays(theme, a));
  const wildId = theme.rule === 'wild' ? 5 : -1;
  return page('Paytable', `<img class="paytable-logo" src="${new URL(`assets/wordmark-${gameIndex}.webp`, imageBase).href}" alt="${catalog[gameIndex]}">
    <section class="how-to-win" aria-labelledby="how-to-win"><h2 id="how-to-win">How to win</h2>
      <p>${gameInstructions()}</p>
      <div class="how-grid">${themeExamples(theme)}</div>
      <p class="how-note">Lit cells show a winning pattern. A round can contain several wins, and all of them are paid.</p>
    </section>
    <section aria-labelledby="symbol-values"><h2 id="symbol-values">Symbol payouts</h2>
      <p>Prizes shown at your bet of ${n(bet)} coins. Higher symbols pay more.</p>
      <ul class="symbol-payouts" role="list" aria-label="Symbol payouts">${order.map(id => `<li class="symbol-payout${id === order[0] ? ' top' : ''}">
        <div class="payout-art"><img src="${symbolArt(id)}" alt="" width="96" height="96"></div>
        <strong>${themeName(theme, id)}${id === wildId ? ' (Wild)' : ''}</strong>
        <div class="pay-tiers">${themeTiers(theme, id, bet)}</div>
      </li>`).join('')}</ul>
      <p>Jewelled J, Q, K and A are extra symbols that pay like the others. A win always pays at least one coin, and each coin of a payout earns one point.</p>
    </section>
    ${cascadeGuide(gameIndex)}
    ${goldGuide(gameIndex)}
    ${freeSpinBanner(gameIndex)}
    <section aria-labelledby="scatter-rules"><h2 id="scatter-rules">Free Spin scatter</h2><ul class="scatter-rules">
      <li>The ${scatterNames[gameIndex - 1]} is a scatter. It does not need to sit on a line. Count every one on the board.</li>
      <li>Only the paid opening board counts. Cascade refills and free spins do not add or retrigger scatters.</li>
      <li>The highest matching tier pays once: 3 scatters Mini ×${prismTiers.Mini.multiplier}, 4 Minor ×${prismTiers.Minor.multiplier}, 5 Major ×${prismTiers.Major.multiplier}, 6 or more Grand ×${prismTiers.Grand.multiplier}. The multiplier applies to the bet.</li>
      <li>Each tier also starts ${prismFreeSpins} free spins at the triggering bet. Free spins cost no coins. The ${n(maxCredits)}-coin wallet cap applies.</li>
    </ul></section>
    ${link('Game Rules', gameRoute(gameIndex, 'game-rules'))}`, gameRoute(), catalog[gameIndex]);
}

function paylineBoards() {
  const groups = [
    { title: 'Horizontal', lines: [0, 1, 2] },
    { title: 'Vertical', lines: [5, 6, 7] },
    { title: 'Diagonal', lines: [3, 4] },
  ];
  const filler = [1, 2, 3, 4];
  return groups.map(group => `<h3 class="payline-group">${group.title}</h3><div class="how-grid">${group.lines.map(index => {
    const line = lines[index];
    const cells = Array.from({ length: 9 }, (_, cell): BoardCell => {
      const hit = line.cells.some(value => value === cell);
      return { src: symbolArt(hit ? 0 : filler[cell % filler.length], 0), hit };
    });
    return `<figure class="how-card">${howBoard(3, cells)}<figcaption>${line.name}</figcaption></figure>`;
  }).join('')}</div>`).join('');
}

function goldGuide(index = 0) {
  const hero = symbolArt(index ? 3 : 4, index);
  return `<section class="gold-guide" aria-labelledby="gold-guide-title">
    <h2 id="gold-guide-title">Gold frames</h2>
    <ol class="gold-steps">
      <li><span class="gold-cell" data-value="×5"><img src="${hero}" alt="" width="44" height="44"></span><p>A gold frame carries ×2 to ×100.</p></li>
      <li><span class="gold-cell gold-hit" data-value="×5"><img src="${hero}" alt="" width="44" height="44"></span><p>When it is part of a win, its multiplier goes into the bank.</p></li>
      <li><span class="gold-cell gold-wild"><img src="${symbolArt(wildId, index)}" alt="" width="44" height="44"></span><p>The frame cracks open and turns Wild for the next drop. A Wild counts as the symbol that pays most.</p></li>
      <li><span class="gold-bank">Bank ×5</span><p>At the end of the spin the bank multiplies the whole win. In free spins the bank stays for every spin.</p></li>
    </ol>
  </section>`;
}

function freeSpinBanner(index = 0) {
  const art = index ? symbolArt(scatterId, index) : symbolArt(prismId, 0);
  const label = index ? scatterNames[index - 1] : 'Prism';
  return `<section class="free-spin-banner" aria-labelledby="free-spin-title">
    <div class="fs-art"><span class="fs-rays" aria-hidden="true"></span><img src="${art}" width="96" height="96" alt="${label} Free Spin scatter symbol"></div>
    <div><h2 id="free-spin-title">${prismFreeSpins} Free Spins</h2>
    <p>Land 3 or more ${label} symbols anywhere on the paid opening board to win a bonus prize and ${prismFreeSpins} free spins. Free spins cost no coins.</p>
    <ul class="fs-tiers">${Object.entries(prismTiers).reverse().map(([name, tier]) =>
      `<li><span class="fs-count">${Array.from({ length: tier.minimum }, () => `<img src="${art}" alt="" width="22" height="22">`).join('')}${name === 'Grand' ? '+' : ''}</span>
      <b>${name}</b><small>${tier.minimum}${name === 'Grand' ? '+' : ''} ${label}s · ×${tier.multiplier} bet</small></li>`).join('')}</ul></div>
  </section>`;
}

function paytable() {
  const theme = selectedTheme();
  if (theme) return themePaytable(theme);
  return page('Paytable', `${timelessSymbolCards()}
    ${cascadeGuide()}
    ${goldGuide(0)}
    ${freeSpinBanner()}
    <section class="prism-paytable" aria-labelledby="prism-guide">
      <img src="${symbolArt(prismId, 0)}" width="72" height="72" alt="">
      <div><h2 id="prism-guide">Prism Scatter</h2>
      <p>Count Prisms anywhere on the paid opening board. The highest matching tier pays once at the triggering bet after cascades, plus ${prismFreeSpins} free spins. The ${n(maxCredits)}-coin wallet cap applies. Free spins use the triggering bet for payouts and cost zero coins.</p>
      <h3>Scatter rules</h3>
      <ul class="scatter-rules">
        <li>A Prism is a scatter. It does not need to sit on a payline. Count every Prism on the board.</li>
        <li>Only the paid opening board counts. Cascade refills and free spins do not add or retrigger Prisms.</li>
        <li>The highest matching tier pays once: 3 Prisms Mini ×${prismTiers.Mini.multiplier}, 4 Minor ×${prismTiers.Minor.multiplier}, 5 Major ×${prismTiers.Major.multiplier}, 6 or more Grand ×${prismTiers.Grand.multiplier}. The multiplier applies to the bet.</li>
        <li>Each tier also queues ${prismFreeSpins} free spins at the triggering bet. Free spins cost no coins.</li>
        <li>Prisms never form a payline match. Six matching fruit do not pay an extra multiplier. Only three matching symbols on one of the eight paylines pay.</li>
      </ul></div>
    </section>
    <h2>Eight paylines</h2>
    <p>Three matching symbols on any lit line win. All eight lines play every spin.</p>
    ${paylineBoards()}
    <div class="stack">${link('Game Rules', gameRoute(gameIndex, 'game-rules'))}${link('Spin History', 'spin-history')}</div>`, gameRoute(), catalog[gameIndex]);
}

function spinHistory() {
  const records = guest.spinHistory;
  return page('Spin History', `<p>Your last ${maxHistory} Timeless Diamonds spins on this device.</p>
    ${records.length ? `<ul class="spin-history" role="list">${records.map(record => `<li>
      <strong>${record.free ? 'Free Spin' : 'Paid Spin'}${record.tier ? ' · ' + record.tier + ' Bonus' : ''}</strong>
      <span>${record.credited ? '+' + n(record.credited) + ' coins' : '0 coins won'}</span>
      <small>${record.free ? 'Payout bet ' : 'Bet '}${n(record.bet)} · ${record.drops} ${record.drops === 1 ? 'drop' : 'drops'}</small>
      <small>${n(record.points)} points${record.credited < record.points ? ' · Wallet cap' : ''}</small>
    </li>`).join('')}</ul>` : '<p>Your completed spins will appear here.</p>'}`,
    'game', catalog[0]);
}

function gameRules() {
  return page('Game Rules', `<p>${gameInstructions()}</p>
    ${gameIndex === 0 ? '<p>Turbo (Fast Spin) shortens the reel animation. The cabinet shows the four Prism Bonus multipliers. The Paytable lists the number of Prisms needed for each tier.</p><p>Gold frames carry ×2 to ×100. A gold frame inside a win banks its multiplier and turns Wild for the next drop. The bank multiplies the whole spin win. In free spins the bank is kept from spin to spin. Turbo is off during free spins.</p>'
      : `<p>Turbo (Fast Spin) shortens the reel animation. After a win the winning symbols clear and new ones drop in. The opening board pays at 1× and, rarely, up to 5×. The next three drops pay at ${cascadeMultipliers.map(value => value + '×').join(', ')}.</p>
      <p>Gold frames carry ×2 to ×100. A gold frame inside a win banks its multiplier and turns Wild for the next drop. The bank multiplies the whole spin win. In free spins the bank is kept from spin to spin. Turbo is off during free spins.</p>
      <p>Three or more ${scatterNames[gameIndex - 1]} scatters award a bonus prize and ${prismFreeSpins} free spins. Big Win, Mega Win and Super Mega Win celebrate wins of 20×, 50× and 100× your bet.</p>`}
    <p>Auto Spin runs the selected number of rounds. Tap Stop Auto to finish the current round and cancel the rest. Optional limits stop Auto Spin when a completed round reaches a single-win limit or a balance change limit. Balance changes are measured from the start of the run.</p>
    <p>If your balance falls below the smallest bet, you can refill to ${n(startingCredits)} free virtual coins.</p>
    ${link('Paytable', gameRoute(gameIndex, 'paytable'))}`, gameRoute(), catalog[gameIndex]);
}

function publicPage(name: string) {
  switch (name) {
    case 'how-to-play':
      return page('How to Play', `<p>Choose a virtual bet and tap Spin. Three matching symbols across any row, column or diagonal win. All eight paylines play every spin.</p>
      ${payoutTable()}
      <p>If your balance falls below the smallest bet, refill to ${n(startingCredits)} free credits. A refill preserves your stats.</p>
      ${eligibility === 'adult' && guestStarted ? link('Open ' + catalog[0], 'game', 'gold') : ''}`);
    case 'responsible-play':
      return page('Responsible Play', `<p>Luxury Online offers entertainment for adults aged 18 and older. Credits have no monetary value. There is no real-money gambling, and you cannot win money or prizes. Success here does not predict success in real-money gambling.</p>
      <p>Time playing in this session: <strong id="playtime">${formatTime(playtime())}</strong>.</p>
      <p>Leave the game to take a break. You can pause while playing and choose a playtime reminder, sound and motion preferences in Settings.</p>
      ${eligibility === 'adult' && guestStarted ? link('Settings', 'settings', 'gold') : ''}`);
    case 'privacy':
      return page('Privacy Policy', `<p>This guest edition checks your self-entered date of birth locally. It saves only the age-check result, virtual balance, gameplay statistics and preferences on this device.</p>
      <p>The game does not request your name, email, contacts or location. It has no registration, analytics, advertising SDK or cloud sync. If you access a hosted copy, its hosting provider can receive network request data such as an IP address.</p>
      <p>You can clear the game data from this device using Guest Data Deletion. The browser or operating system can also remove its own app storage.</p>${link('Guest Data Deletion', 'account-deletion')}`);
    case 'terms':
      return page('Terms and Conditions', `<p>You must be at least 18 years old and meet any higher legal age that applies to you. Use this game for personal entertainment.</p><p>Credits and scores have no monetary value. They cannot be purchased, transferred or exchanged for money or prizes. Guest progress is stored on your device and can be lost when app or browser data is cleared.</p>${link('Responsible Play', 'responsible-play')}`);
    case 'support':
      return page('Support', `<h2>Game help</h2><ul><li>To check matches and payouts, open How to Play.</li><li>To recover from a loading error, retry from the app or refresh the browser.</li><li>Progress stays with the browser profile or app on this device.</li></ul>
      <p>A support contact will be available before public release.</p>${link('How to Play', 'how-to-play')}`);
    case 'account-deletion':
      return page('Guest Data Deletion', `<p>Guest play creates no online account. Delete the local guest profile to remove its balance, statistics, preferences and adult confirmation from this device.</p>
      ${eligibility === 'adult' && guestStarted ? button('Delete local guest data', 'delete') : '<p>No guest profile is available to delete here.</p>'}`);
    default:
      return '';
  }
}

const imageBase = new URL('.', document.querySelector<HTMLScriptElement>('script[src]')!.src);
initMotion(imageBase);
const reelRect = (cell: number) => document.querySelectorAll('.reels .reel')[cell]?.getBoundingClientRect();
const timelessReelArt = timelessSymbols.map((_, id) => symbolArt(id, 0));
const gemUrl = asset('reel-5');
function loadPrototype() {
  if (loadingPrototype) return;
  loadingPrototype = true;
  const script = document.createElement('script');
  script.src = new URL('pixi-preview.js', imageBase).href;
  script.onload = () => {
    void window.createLuxuryPrototype?.().then(result => {
      candidate = result;
      result.onRestore(() => {
        candidate = result;
        if (currentRoute === 'game' && !busy && active && !document.hidden) render();
      });
      if (currentRoute === 'game' && !busy) render();
    }).catch(error => console.warn('WebGL preview unavailable.', error));
  };
  document.head.append(script);
}
const requestedRenderer = new URLSearchParams(location.search).get('renderer');
if (requestedRenderer !== 'canvas2d') {
  window.addEventListener('luxury-pixi-preview', loadPrototype, { once: true });
  if (requestedRenderer === 'pixi' || !document.documentElement.hasAttribute('data-flutter-bundle')) {
    loadPrototype();
  }
}
void preloadCabinetArt(Object.values(imageIcons));
let timelessArtReady = false;
void preloadCabinetArt([asset(timelessWordmark), ...timelessReelArt])
  .then(() => {
    timelessArtReady = true;
    if (currentRoute === 'game' && gameIndex === 0) render();
  });

function render(focus = false) {
  const previousRoute = currentRoute;
  const requested = route();
  const allowed = eligibility === 'adult' && guestStarted;
  const gameMatch = gameHash(requested);
  if (allowed && gameMatch) {
    const index = Number(gameMatch[2] ?? 0);
    if (index !== gameIndex) {
      gameIndex = index;
      clearRound();
      reelMotion = undefined;
    }
  }
  currentRoute = publicRoutes.includes(requested) ? requested : allowed ? gameMatch?.[1] ?? requested : 'welcome';
  if (currentRoute === 'game' && previousRoute !== 'game') enteredAt = performance.now();
  if (currentRoute !== 'game') clearMotion();
  if (!busy && currentRoute === 'game' && candidate && !prototype) {
    prototype = candidate;
  }
  if (gameIndex > 0) legacyAudio.setVoice(gameIndex);
  selectAudio(currentRoute === 'game' && gameIndex === 0 ? timelessAudio : legacyAudio);
  document.documentElement.classList.toggle('reduced', guest.reduced);
  get('account').hidden = !allowed;
  const showCabinetTools = currentRoute === 'game' && gameIndex === 0;
  if (cabinetTools.hidden === showCabinetTools) {
    cabinetTools.hidden = !showCabinetTools;
    if (showCabinetTools) cabinetTools.innerHTML = soundControl() + paytableControl();
  }
  const settingsLink = document.querySelector<HTMLAnchorElement>('.masthead .settings');
  if (settingsLink) {
    settingsLink.innerHTML = lobbyRoutes.includes(currentRoute)
      ? `<img src="${asset('lobby-settings')}" width="22" height="22" alt="">` : icon('settings');
    settingsLink.hash = ['game', 'game-settings', 'paytable', 'game-rules'].includes(currentRoute) ? gameRoute(gameIndex, 'game-settings') : 'settings';
  }
  document.body.dataset.view = lobbyRoutes.includes(currentRoute) ? 'lobby' : detailRoutes.includes(currentRoute) ? 'detail' : currentRoute;
  tabs.hidden = !allowed;
  tabs.querySelectorAll('a').forEach(anchor => {
    if (anchor.getAttribute('href') === '#' + currentRoute) anchor.setAttribute('aria-current', 'page');
    else anchor.removeAttribute('aria-current');
  });
  cancelAnimationFrame(balanceAnimation);
  balance.textContent = n(guest.credits);
  const views: Record<string, () => string> = {
    welcome, home, classic: home, game, leaderboard, profile, settings, 'game-settings': settings, paytable, 'game-rules': gameRules, 'spin-history': spinHistory,
  };
  cabinet?.dispose();
  cabinet = undefined;
  // A late render (art or renderer finished loading) must not drop keyboard focus from the control in use.
  const focused = document.activeElement instanceof HTMLElement && screen.contains(document.activeElement) ? document.activeElement : undefined;
  const refocus = !focus && previousRoute === currentRoute && focused?.dataset.action
    ? `[data-action="${focused.dataset.action}"]${focused.dataset.bet ? `[data-bet="${focused.dataset.bet}"]` : ''}:enabled` : '';
  screen.innerHTML = views[currentRoute]?.() ?? (detailRoutes.includes(currentRoute) ? detail(detailRoutes.indexOf(currentRoute)) : publicPage(currentRoute));
  if (refocus) screen.querySelector<HTMLElement>(refocus)?.focus();
  if (lobbyRoutes.includes(currentRoute)) {
    get<HTMLInputElement>('catalog-query').value = lobbyQuery;
    updateCatalogSearch();
  }
  if (storageWarning) {
    const message = document.createElement('p');
    message.setAttribute('role', 'status');
    message.className = 'notice';
    message.textContent = storageWarning;
    screen.append(message);
  }

  if (currentRoute === 'game') {
    const wins = (finished || cascadeStep) && !paused ? last.wins : [];
    cabinet = mountCabinet(screen.querySelector('.game-canvas')!, {
      grid,
      gold: goldGrid,
      winners: wins.map(win => win.cells),
      // No strike line through winning cells. The cells light up instead.
      traces: [],
      points: (finished || cascadePhase === 'win') && !paused && last.payout > 0
        ? (gameIndex === 0 ? winAmount(last.payout) : `+${n(last.payout)} points`) : '',
      celebration: finished && !paused ? celebration : undefined,
      roll: busy && active && !paused ? reelMotion : undefined,
      drop: busy && active && !paused ? cascadeMotion : undefined,
      clear: busy && active && !paused ? cascadeClear : undefined,
      wonAt,
      reduced: guest.reduced || reducedMotion.matches,
      enteredAt,
      tappedAt,
      suspended: !active,
    }, {
      index: gameIndex,
      title: titleArt(),
      jewel: jewelArt(),
      background: gameIndex ? asset('bg-' + gameIndex) : undefined,
      symbols: gameIndex === 0 ? timelessReelArt : Array.from({ length: themeSymbolCount }, (_, id) => symbolArt(id)),
      cols: selectedTheme()?.cols ?? 3,
      rows: selectedTheme()?.rows ?? 3,
      finish: cabinetFinishes[gameIndex],
    }, prototype, () => {
      prototype = candidate = undefined;
      updateSession();
    });
  }
  updateSession();
  if (focus) screen.focus({ preventScroll: true });
}

function persist() {
  storageWarning = saveGuest(guest) ? '' : 'Device storage is unavailable. Progress may be lost when you close this session.';
}

function showBalance(value: number) {
  balance.textContent = n(value);
  const wallet = document.getElementById('game-balance');
  if (wallet) wallet.textContent = n(value);
  cabinet?.request();
}

function stopAuto(reason = '') {
  if (reason) autoNotice = reason;
  auto = undefined;
  window.clearTimeout(autoTimer);
  autoTimer = undefined;
  const control = screen.querySelector<HTMLButtonElement>('[data-action="auto"]');
  control?.setAttribute('aria-pressed', 'false');
  if (control) {
    control.setAttribute('aria-label', 'Auto Spin');
    control.removeAttribute('aria-description');
    control.setAttribute('aria-haspopup', 'dialog');
    control.disabled = busy || paused || !active || Boolean(activePrismBonus()) || guest.credits < guest.bet;
    control.innerHTML = autoButtonContent();
  }
  const status = screen.querySelector('.auto-status');
  if (status) status.textContent = autoNotice;
  cabinet?.request(true);
}

function checkAutoStop(payout: number) {
  if (!auto) return;
  const change = guest.credits - auto.startBalance;
  if (auto.singleWin && payout >= auto.singleWin) stopAuto('Auto Spin stopped at your single-win limit.');
  else if (auto.gain && change >= auto.gain) stopAuto('Auto Spin stopped at your balance gain limit.');
  else if (auto.loss && -change >= auto.loss) stopAuto('Auto Spin stopped at your balance loss limit.');
  else if (auto.remaining === 0) stopAuto('Auto Spin complete.');
  else if (guest.credits < guest.bet) stopAuto('Auto Spin stopped. Your balance is below this bet.');
}

function canSpin() {
  return currentRoute === 'game' && route() === gameRoute() && (gameIndex !== 0 || timelessArtReady) &&
    !busy && !paused && active && !document.hidden;
}

function animateBalance(from: number, to: number) {
  if (guest.reduced || reducedMotion.matches || from === to) return;
  showBalance(from);
  const start = performance.now();
  const tick = (now: number) => {
    const fraction = Math.min(1, (now - start) / 450);
    showBalance(Math.round(from + (to - from) * fraction));
    if (fraction < 1) balanceAnimation = requestAnimationFrame(tick);
  };
  balanceAnimation = requestAnimationFrame(tick);
}

function spin() {
  const bonus = activePrismBonus();
  const stake = bonus?.bet ?? guest.bet;
  if (!canSpin() || gameDialog.open || (!bonus && guest.credits < stake)) return;
  if (auto) auto.remaining--;
  else autoNotice = '';
  busy = true;
  playingFreeSpin = Boolean(bonus);
  finished = false;
  lastPrismAward = undefined;
  celebration = undefined;
  const spinGame = gameIndex;
  const theme = selectedTheme();
  const cols = theme?.cols ?? 3;
  const rows = theme?.rows ?? 3;
  const finalGrid = theme ? dealTheme(theme, Math.random, !bonus) : deal(Math.random, !bonus);
  const award = bonus ? undefined : theme ? themeAward(finalGrid, stake) : prismAward(finalGrid, stake);
  const motion = !guest.reduced && !reducedMotion.matches;
  // Turbo is off during free spins so the bonus keeps its pace.
  const durationScale = guest.fastSpin && !bonus ? .55 : 1;
  const round = roundEvents.start(spinGame);
  tappedAt = round.startedAt;
  reelMotion = motion ? {
    started: round.startedAt,
    durationScale,
    columns: Array.from({ length: cols }, (_, column) => {
      const cells = Array.from({ length: rows }, (_, row) => column + row * cols);
      const filler = theme ? cells.map(cell => grid[(cell + 1) % grid.length]) :
        Array.from({ length: 10 + column * 3 }, (_, index) =>
          timelessReelOrder[(guest.spins + column * 3 + index * 3 + Math.floor(index / 4)) % timelessReelOrder.length]);
      return [...cells.map(cell => finalGrid[cell]), ...filler, ...cells.map(cell => grid[cell])];
    }),
  } : undefined;
  const openingMultiplier = chooseMultiplier(Math.random());
  const goldRandom = goldSource();
  const openingGold = dealGold(finalGrid, goldRandom);
  const goldState = { gold: openingGold, bank: bonus?.bank ?? 0, random: goldRandom };
  const chain = theme ? resolveThemeCascades(theme, finalGrid, stake, openingMultiplier, Math.random, goldState)
    : resolveCascades(finalGrid, stake, openingMultiplier, Math.random, goldState);
  goldGrid = openingGold;
  goldBank = goldState.bank;
  const normalOutcome = chain.outcome;
  const outcome = award ? { ...normalOutcome, payout: normalOutcome.payout + award.payout } : normalOutcome;
  const afterBet = guest.credits - (bonus ? 0 : stake);
  guest.credits = Math.min(maxCredits, afterBet + outcome.payout);
  const credited = guest.credits - afterBet;
  guest.points += outcome.payout;
  guest.best = Math.max(guest.best, guest.credits);
  guest.highestPayout = Math.max(guest.highestPayout, outcome.payout);
  if (spinGame === 0 && outcome.payout > 0) {
    guest.timelessWins = winExtremes([...guest.timelessWins, outcome.payout]);
  }
  if (spinGame === 0) {
    guest.spinHistory = [{ bet: stake, free: Boolean(bonus), credited, points: outcome.payout,
      drops: chain.steps.length, tier: award?.name }, ...guest.spinHistory].slice(0, maxHistory);
  }
  if (award) guest.prismBonus = { remaining: prismFreeSpins, bet: stake, game: spinGame };
  else if (bonus) guest.prismBonus = bonus.remaining > 1 ? { ...bonus, remaining: bonus.remaining - 1, ...(chain.bank ? { bank: chain.bank } : {}) } : undefined;
  guest.spins++;
  persist();
  const focusedAction = (document.activeElement as HTMLElement | null)?.dataset.action;
  roundEvents.playSpin(round);
  clearMotion();
  preloadBigWin(credited / stake);
  if (award && spinGame === 0) preloadPrism();
  if (motion) {
    for (let column = 0; column < cols; column++) {
      window.setTimeout(() => roundEvents.reelStopped(round, column === cols - 1), reelDuration(column, durationScale));
    }
  }
  render();
  showBalance(afterBet);
  if (focusedAction === 'auto') screen.querySelector<HTMLButtonElement>('[data-action="auto"]')?.focus();
  function settle() {
    busy = false;
    playingFreeSpin = false;
    reelMotion = undefined;
    cascadeMotion = undefined;
    cascadeClear = undefined;
    cascadePhase = undefined;
    cascadeStep = 0;
    if (gameIndex !== spinGame) {
      render();
      return;
    }
    grid = chain.grid;
    goldGrid = chain.gold;
    goldBank = chain.bank;
    last = outcome;
    lastPrismAward = award;
    lastCredited = credited;
    finished = true;
    const largeWin = winCelebrations.find(tier => credited >= stake * tier.minimum);
    if (award) {
      celebration = { kind: 'scatter', title: award.name + (spinGame === 0 ? ' Prism Scatter' : ' ' + scatterNames[spinGame - 1]), amount: prismFreeSpins + ' FREE SPINS',
        detail: n(award.payout) + (credited < outcome.payout ? ' points · wallet capped' : ' virtual coins') + ' · ' + betMultiple(outcome.payout, stake) + ' bet' };
    } else if (largeWin) {
      celebration = { kind: 'big-win', title: largeWin.title, amount: n(credited), detail: 'Virtual coins won · ' + betMultiple(outcome.payout, stake) + ' bet' };
    }
    wonAt = roundEvents.settle(round, celebration ? 'celebrate' : outcome.payout > 0 ? 'win' : undefined);
    const restoreAutoFocus = document.activeElement === screen.querySelector('[data-action="auto"]');
    if (award) {
      if (auto) stopAuto('Auto Spin stopped for the ' + (spinGame === 0 ? 'Prism Bonus' : 'Free Spins') + '.');
    } else checkAutoStop(outcome.payout);
    render();
    if (award && currentRoute === 'game' && active && !paused) openFreeSpinIntro(spinGame);
    const reelsBox = document.querySelector('.reels')?.getBoundingClientRect();
    const settledMiddle = reelRect(Math.floor(cols * rows / 2));
    if (!celebration && outcome.payout > 0 && motion && settledMiddle && currentRoute === 'game') showBetMultiple(outcome.payout, stake, settledMiddle, 0, true);
    if (largeWin && motion && reelsBox && currentRoute === 'game' && active && !paused) playBigWin(credited / stake, reelsBox);
    if (restoreAutoFocus) screen.querySelector<HTMLButtonElement>('[data-action="auto"]:enabled')?.focus();
    if (currentRoute === 'game' && active && !paused) {
      animateBalance(afterBet, guest.credits);
      if ((focusedAction === 'spin' || focusedAction === 'auto') && document.activeElement === document.body) {
        screen.querySelector<HTMLButtonElement>('[data-action="' + focusedAction + '"]:enabled')?.focus();
      }
    }
    if (auto) autoTimer = window.setTimeout(() => {
      if (auto) spin();
    }, celebration ? celebrationDuration + 60 : outcome.payout ? 1450 : 600);
  }
  function canPresentCascade() {
    return motion && gameIndex === spinGame && currentRoute === 'game' && active && !paused && !document.hidden &&
      !guest.reduced && !reducedMotion.matches;
  }
  function advanceCascade(duration: number, advance: () => void) {
    window.setTimeout(() => {
      if (canPresentCascade()) advance();
      else settle();
    }, duration);
  }
  function presentCascade(index: number) {
    const step = chain.steps[index];
    if (!step || !canPresentCascade()) {
      settle();
      return;
    }
    reelMotion = undefined;
    cascadeMotion = undefined;
    cascadePhase = 'win';
    cascadeStep = index + 1;
    grid = step.grid;
    goldGrid = step.gold;
    goldBank = step.bank;
    last = step.result;
    wonAt = performance.now();
    renderCascade();
    for (const cell of step.converted) {
      const from = reelRect(cell);
      const to = document.getElementById('result')?.getBoundingClientRect();
      if (from && to && motion) flyGold(step.gold[cell], from, to, 520 * durationScale);
    }
    if (motion) {
      const middle = reelRect(Math.floor(cols * rows / 2));
      if (middle) {
        showMultiplier(step.result.wins[0].multiplier, middle, (360 + 150) * durationScale);
        showBetMultiple(step.result.payout, stake, middle, (360 + 150) * durationScale, false);
      }
    }
    {
      const cells = new Set(step.result.wins.flatMap(win => [...win.cells]));
      for (const cell of cells) {
        const rect = reelRect(cell);
        if (!rect) continue;
        playCascade(rect, 1 / durationScale);
        if (spinGame === 0 && grid[cell] === 5) playDiamondSweep(rect);
      }
    }
    advanceCascade(360 * durationScale, () => {
      const clearDuration = 150 * durationScale;
      cascadePhase = 'clear';
      cascadeClear = { started: performance.now(), duration: clearDuration };
      renderCascade();
      advanceCascade(clearDuration, () => {
        grid = chain.steps[index + 1]?.grid ?? chain.grid;
        goldGrid = chain.steps[index + 1]?.gold ?? chain.gold;
        last = { wins: [], payout: 0 };
        wonAt = undefined;
        cascadeClear = undefined;
        cascadePhase = 'drop';
        const fallDuration = 285 * durationScale;
        cascadeMotion = { started: performance.now(), duration: fallDuration, falls: step.falls };
        renderCascade();
        advanceCascade(fallDuration, () => {
          cascadeMotion = undefined;
          cascadePhase = 'land';
          renderCascade();
          advanceCascade(105 * durationScale, () => presentCascade(index + 1));
        });
      });
    });
  }
  function renderCascade() {
    const autoFocused = document.activeElement === screen.querySelector('[data-action="auto"]');
    render();
    showBalance(afterBet);
    if (autoFocused) screen.querySelector<HTMLButtonElement>('[data-action="auto"]:enabled')?.focus();
  }
  window.setTimeout(() => {
    if (award && motion && spinGame === 0 && gameIndex === 0 && currentRoute === 'game' && !paused) {
      finalGrid.forEach((id, cell) => {
        const rect = id === prismId ? reelRect(cell) : undefined;
        if (rect) playPrismTrigger(rect);
      });
    }
    presentCascade(0);
  }, motion ? reelDuration(cols - 1, durationScale) + 35 : 80);
}

function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ' min ' + String(seconds % 60).padStart(2, '0') + ' sec';
}

function playtime() {
  return elapsed + (sessionSince === undefined ? 0 : performance.now() - sessionSince);
}

function updateSession() {
  const playing = currentRoute === 'game' && active && !paused && !document.hidden;
  if (playing) sessionSince ??= performance.now();
  else if (sessionSince !== undefined) {
    elapsed = playtime();
    sessionSince = undefined;
  }
  if (audio === timelessAudio) timelessAudio.setMusic(playing && guest.music, playingFreeSpin || (!busy && Boolean(activePrismBonus())));
  else audio.setMusic(playing && guest.music);
  if (!playing || !guest.sound) stopEffect();
}

function confirmAction(title: string, body: string, operation: () => void) {
  get('confirm-title').textContent = title;
  get('confirm-text').textContent = body;
  dialog.returnValue = '';
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'confirm') operation();
  }, { once: true });
  dialog.showModal();
}

function openGameDialog(kind: 'auto' | 'bet') {
  const isAuto = kind === 'auto';
  const choices = isAuto ? autoCounts : bets;
  const current = isAuto ? 10 : guest.bet;
  gameDialog.innerHTML = `<h2 id="game-dialog-title">${isAuto ? 'Auto Spin' : 'Choose bet'}</h2>
    <form class="game-dialog-form" data-kind="${kind}">
      <fieldset class="choice-group"><legend>${isAuto ? 'Number of rounds' : 'Virtual coins per spin'}</legend>
        <div class="choice-options">${choices.map(amount => `<label><input type="radio" name="amount" value="${amount}"
          ${amount === current ? 'checked autofocus' : ''} ${!isAuto && amount > guest.credits && amount !== current ? 'disabled' : ''}>
          <span>${n(amount)}</span></label>`).join('')}</div>
      </fieldset>
      ${isAuto ? `<fieldset class="spin-limits"><legend>Optional stop limits in coins</legend>
        <label for="single-win">Single win</label><input id="single-win" name="singleWin" type="number" inputmode="numeric" min="1" max="${Number.MAX_SAFE_INTEGER}" placeholder="Off">
        <label for="balance-gain">Balance gain</label><input id="balance-gain" name="gain" type="number" inputmode="numeric" min="1" max="${maxCredits}" placeholder="Off">
        <label for="balance-loss">Balance loss</label><input id="balance-loss" name="loss" type="number" inputmode="numeric" min="1" max="${maxCredits}" placeholder="Off">
      </fieldset>` : ''}
      <div class="dialog-actions"><button class="secondary" type="button" data-dismiss>Cancel</button>
        <button class="gold" type="submit">${isAuto ? 'Start Auto Spin' : 'Set bet'}</button></div>
    </form>`;
  gameDialog.showModal();
}

// Free spin start card. It starts on its own after six seconds, or at once on Start.
const introSeconds = 6;
let introTimer = 0;
function openFreeSpinIntro(index: number) {
  clearTimeout(introTimer);
  gameDialog.innerHTML = `<h2 id="game-dialog-title">${prismFreeSpins} Free Spins</h2>
    <div class="fs-intro"><img src="${symbolArt(index ? scatterId : prismId, index)}" alt="" width="96" height="96">
      <p>Gold frames carry ×2 to ×100. Each one in a win turns Wild and banks its multiplier. The bank stays for every free spin. Turbo is off.</p>
      <button class="gold fs-start" type="button" data-dismiss data-start aria-label="Start free spins"><svg class="fs-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16"/></svg><span>Start</span></button></div>`;
  gameDialog.showModal();
  introTimer = window.setTimeout(() => { if (gameDialog.open && gameDialog.querySelector('.fs-intro')) gameDialog.close(); }, introSeconds * 1000);
}
gameDialog.addEventListener('close', () => {
  clearTimeout(introTimer);
  if (gameDialog.querySelector('.fs-intro')) screen.querySelector<HTMLButtonElement>('[data-action="spin"]:enabled')?.focus();
});

gameDialog.addEventListener('click', event => {
  if ((event.target as HTMLElement).closest('[data-dismiss]')) gameDialog.close();
});

gameDialog.addEventListener('submit', event => {
  event.preventDefault();
  if (!(event.target instanceof HTMLFormElement) || !gameDialog.open || !canSpin() || auto || activePrismBonus()) return;
  const data = new FormData(event.target);
  const amount = Number(data.get('amount'));
  if (event.target.dataset.kind === 'auto') {
    if (!autoCounts.some(count => count === amount) || guest.credits < guest.bet) return;
    autoNotice = '';
    auto = {
      remaining: amount,
      startBalance: guest.credits,
      singleWin: Number(data.get('singleWin')),
      gain: Number(data.get('gain')),
      loss: Number(data.get('loss')),
    };
    gameDialog.close();
    screen.querySelector<HTMLButtonElement>('[data-action="auto"]')?.focus();
    spin();
  } else if (bets.some(bet => bet === amount) && (amount <= guest.credits || amount === guest.bet)) {
    gameDialog.close();
    guest.bet = amount;
    persist();
    render();
    screen.querySelector<HTMLButtonElement>('[data-action="pick-bet"]')?.focus();
  }
});

screen.addEventListener('submit', event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || form.id !== 'age-form') return;
  event.preventDefault();
  if (eligibility !== null) return;
  const value = get<HTMLInputElement>('birth-date').value;
  const localToday = new Date();
  const today = Date.UTC(localToday.getFullYear(), localToday.getMonth(), localToday.getDate());
  const birthday = new Date(value + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(birthday.getTime()) ||
      birthday.toISOString().slice(0, 10) !== value || birthday.getTime() > today) {
    const error = get('age-error');
    error.textContent = 'Enter a valid date of birth.';
    error.hidden = false;
    return;
  }
  const yearDifference = localToday.getFullYear() - birthday.getUTCFullYear();
  const beforeBirthday = localToday.getMonth() < birthday.getUTCMonth() ||
    (localToday.getMonth() === birthday.getUTCMonth() && localToday.getDate() < birthday.getUTCDate());
  eligibility = yearDifference - Number(beforeBirthday) >= 18 ? 'adult' : 'underage';
  if (!setAge(eligibility)) storageWarning = 'This device cannot save the age check between sessions.';
  if (eligibility === 'adult') history.replaceState(history.state, '', '#home');
  render(true);
});

screen.addEventListener('input', event => {
  if (!(event.target instanceof HTMLInputElement) || event.target.id !== 'catalog-query') return;
  lobbyQuery = event.target.value;
  updateCatalogSearch();
});

screen.addEventListener('click', event => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  if (!target) {
    const launch = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[data-game-id]');
    if (launch && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (guest.music) void unlockAudio();
      location.hash = gameRoute(Number(launch.dataset.gameId) - 1);
      return;
    }
    if (guest.music && (event.target as HTMLElement).closest('a[href="#game"], a[href^="#game-"]:not([href^="#game-settings"]):not([href^="#game-rules"])')) void unlockAudio();
    return;
  }
  const action = target.dataset.action;
  if (eligibility !== 'adult') return;
  if (action === 'guest') {
    guestStarted = true;
    persist();
    history.replaceState(history.state, '', '#home');
    render(true);
    return;
  }
  if (!guestStarted) return;
  if (action === 'clear-search') {
    const input = get<HTMLInputElement>('catalog-query');
    input.value = '';
    lobbyQuery = '';
    input.focus();
    updateCatalogSearch();
    return;
  }
  if (action === 'spin' && !auto) spin();
  if (action === 'fast-spin' && canSpin() && !auto) {
    guest.fastSpin = !guest.fastSpin;
    persist();
    target.setAttribute('aria-pressed', String(guest.fastSpin));
    target.querySelector('img.control-icon')?.setAttribute('src', guest.fastSpin ? uiTurboOn : uiTurbo);
    cabinet?.request(true);
  }
  if (currentRoute === 'game' && action === 'auto') {
    if (auto) {
      stopAuto('Auto Spin stopped.');
      if (!busy) {
        render();
        screen.querySelector<HTMLButtonElement>('[data-action="auto"]:enabled')?.focus();
      }
    } else if (!activePrismBonus() && canSpin() && guest.credits >= guest.bet) openGameDialog('auto');
  }
  if (action === 'pick-bet' && canSpin() && !auto && !activePrismBonus()) openGameDialog('bet');
  if (currentRoute === 'game' && action === 'sound') {
    toggleCabinetSound(target);
  }
  if (currentRoute === 'game' && action === 'max-bet' && !auto && !activePrismBonus() && !busy && !paused && active) {
    const maximum = [...bets].reverse().find(bet => bet <= guest.credits);
    if (maximum !== undefined) {
      guest.bet = maximum;
      persist();
      render();
    }
  }
  if (action === 'set-bet' && canSpin() && !auto && !activePrismBonus()) {
    const nextBet = Number(target.dataset.bet);
    if (!bets.includes(nextBet as (typeof bets)[number]) || nextBet > guest.credits) return;
    guest.bet = nextBet;
    persist();
    render();
    screen.querySelector<HTMLButtonElement>(`[data-action="set-bet"][data-bet="${nextBet}"]`)?.focus();
  }
  if ((action === 'bet-up' || action === 'bet-down') && canSpin() && !auto && !activePrismBonus()) {
    const index = bets.findIndex(bet => bet === guest.bet) + (action === 'bet-up' ? 1 : -1);
    const nextBet = bets[index];
    if (nextBet === undefined || (action === 'bet-up' && nextBet > guest.credits)) return;
    guest.bet = nextBet;
    persist();
    render();
    screen.querySelector<HTMLButtonElement>(`[data-action="${action}"]:enabled`)?.focus();
  }
  if (action === 'pause') {
    stopAuto();
    paused = !paused;
    if (!paused) unlockAudio();
    render();
    screen.querySelector<HTMLButtonElement>('[data-action="pause"]')?.focus();
  }
  if (action === 'refill' && !busy && guest.credits < bets[0]) {
    guest.credits = startingCredits;
    persist();
    render();
  }
  if (currentRoute === 'game' && action === 'reset-balance' && !busy && !auto) {
    confirmAction('Reset balance?', `Your balance will reset to ${n(startingCredits)} virtual coins. Your stats and settings stay saved.`, () => {
      guest.credits = startingCredits;
      persist();
      render();
      screen.querySelector<HTMLButtonElement>('[data-action="reset-balance"]')?.focus();
    });
  }
  if (action === 'reset' && !busy) confirmAction('Reset gameplay progress?', 'Your balance and all gameplay statistics will reset. Your settings will stay saved.', () => {
    const fresh = newGuest();
    Object.assign(guest, { credits: fresh.credits, best: fresh.best, points: fresh.points, highestPayout: fresh.highestPayout,
      timelessWins: fresh.timelessWins, spinHistory: fresh.spinHistory, prismBonus: fresh.prismBonus, spins: fresh.spins, bet: fresh.bet });
    clearRound();
    persist();
    render(true);
  });
  if (action === 'delete' && !busy) confirmAction('Delete local guest data?', 'This clears your saved game, preferences and adult confirmation from this device.', () => {
    if (!deleteGuest()) {
      storageWarning = 'Local data could not be cleared. Use your browser or device settings to clear it.';
      render(true);
      return;
    }
    guest = newGuest();
    guestStarted = false;
    lobbyQuery = '';
    eligibility = null;
    clearRound();
    paused = false;
    elapsed = 0;
    reminderAt = 0;
    storageWarning = '';
    location.hash = 'home';
    render(true);
  });
});

screen.addEventListener('change', event => {
  if (currentRoute === 'paytable' && gameIndex === 0) {
    const bet = Number(get<HTMLSelectElement>('paytable-bet').value);
    const multiplier = Number(get<HTMLSelectElement>('paytable-multiplier').value);
    screen.querySelectorAll<HTMLElement>('[data-pay-symbol]').forEach(label => {
      label.textContent = n(linePayout(Number(label.dataset.paySymbol), bet, multiplier)) + ' coins';
    });
    return;
  }
  if (currentRoute !== 'settings' && currentRoute !== 'game-settings') return;
  const field = event.target as HTMLInputElement;
  if (field.name === 'reminder') {
    const minutes = Number(field.value);
    if (![0, 15, 30, 60].includes(minutes)) return;
    guest.reminder = minutes;
    reminderAt = playtime();
  }
  if (field.name === 'sound' || field.name === 'music' || field.name === 'reduced' || field.name === 'leftHand') guest[field.name] = field.checked;
  if (field.name === 'music') {
    if (field.checked) void unlockAudio();
    updateSession();
  }
  persist();
  document.documentElement.classList.toggle('reduced', guest.reduced);
});

window.addEventListener('hashchange', () => {
  if (dialog.open) dialog.close();
  if (gameDialog.open) gameDialog.close();
  if (route() !== gameRoute()) {
    autoNotice = '';
    stopAuto();
    paused = false;
  }
  if (gameHash(route())?.[1] === 'game' && guest.music) unlockAudio();
  render(true);
  window.scrollTo(0, 0);
});
window.addEventListener('luxury-pause', () => {
  if (gameDialog.open) gameDialog.close();
  active = false;
  stopAuto();
  updateSession();
  suspendAudio();
  if (currentRoute === 'game') render();
});
window.addEventListener('luxury-resume', () => {
  active = true;
  if (currentRoute === 'game' && guest.music && !paused) void unlockAudio();
  if (currentRoute === 'game') render();
  else updateSession();
});
document.addEventListener('visibilitychange', () => {
  updateSession();
  if (document.hidden) {
    if (gameDialog.open) gameDialog.close();
    stopAuto();
    suspendAudio();
    if (currentRoute === 'game' && !busy) render();
  }
  else if (currentRoute === 'game' && active) {
    if (guest.music && !paused) void unlockAudio();
    render();
  }
});
window.setInterval(() => {
  const time = playtime();
  const display = document.getElementById('playtime');
  if (display) display.textContent = formatTime(time);
  if (sessionSince === undefined || busy || dialog.open || gameDialog.open || !guest.reminder || time - reminderAt < guest.reminder * 60000) return;
  reminderAt = time;
  stopAuto();
  paused = true;
  render();
  get('result').textContent = 'Playtime reminder · ' + formatTime(time) + ' played. Resume when you are ready.';
  cabinet?.request(true);
}, 1000);
render();

// Remote lobby file, served from the same origin as the page (android-luxuryonline-vX-Y-Z.json).
// It may change names, descriptions, icons, banner and lobby order only. Game IDs and URLs stay bundled.
declare const __CATALOG_FILE__: string;
const artPath = /^assets\/[a-z0-9][a-z0-9._-]*\.(png|webp)$/i;
function acceptRemoteCatalog(remote: any) {
  const known = new Set(entriesById.keys());
  const ids = (list: unknown) => Array.isArray(list) && list.length <= 12 && list.every(id => known.has(id));
  const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  const games: any[] = remote?.all_games;
  if (!Array.isArray(games) || games.length !== known.size || !ids(remote.featured_games) || !ids(remote.recommended_games)) return false;
  const bannerOk = text(remote.banner?.game_name, 40) && artPath.test(remote.banner?.banner_image ?? '')
    && gameCatalog.all_games.some(entry => entry.url === remote.banner?.banner_url);
  const gamesOk = games.every(game => {
    const bundled = entriesById.get(game.game_id);
    return bundled && game.url === bundled.url && game.game_data === bundled.game_data
      && text(game.name, 40) && text(game.description, 400) && artPath.test(game.icon ?? '');
  }) && new Set(games.map(game => game.game_id)).size === known.size;
  if (!bannerOk || !gamesOk) return false;
  for (const game of games) Object.assign(entriesById.get(game.game_id)!, { name: game.name, description: game.description, icon: game.icon });
  Object.assign(gameCatalog.banner, { banner_image: remote.banner.banner_image, banner_url: remote.banner.banner_url, game_name: remote.banner.game_name });
  gameCatalog.featured_games = remote.featured_games;
  gameCatalog.recommended_games = remote.recommended_games;
  catalog.splice(0, catalog.length, ...[...gameCatalog.all_games].sort((a, b) => a.game_id - b.game_id).map(entry => escapeHtml(entry.name)));
  bannerGame = gameCatalog.all_games.find(entry => entry.url === gameCatalog.banner.banner_url)!;
  return true;
}
async function loadRemoteCatalog() {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const response = await fetch(new URL(__CATALOG_FILE__, imageBase), { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
    if (!response.ok) return;
    const before = JSON.stringify(gameCatalog);
    if (acceptRemoteCatalog(await response.json()) && JSON.stringify(gameCatalog) !== before
      && (currentRoute === 'home' || currentRoute === 'classic')) render();
  } catch {
    // Offline or invalid file: the bundled catalog stays in use.
  }
}
void loadRemoteCatalog();
