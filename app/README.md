# Luxury Online guest game

This project contains nine mobile-first HTML5 games, including Timeless Diamonds. They are free simulated slot games for adults. Guest play uses on-device storage and requires no credentials or backend.

## Run locally

From this directory with Node.js 24 and npm installed:

```sh
npm ci
npm run build -- --mobile
npm run serve
```

Open http://127.0.0.1:43917/. Use `npm run build` to refresh the browser build alone. Pass `--mobile` to refresh the Flutter asset bundle from the same source.

From this directory, verify with:

```sh
npm run typecheck
npm test
npx playwright install chromium
npm run test:browser
```

The browser suite expects the web build and bundled Flutter assets to exist. Screenshots go to `test-results/screens`.

## Edit the WebView game catalog

- `catalog.json` defines the banner, the IDs shown under Classic Games (`featured_games`), the order of related games (`recommended_games`), and the lobby cards (`all_games`). Keep each existing `game_id` stable. Each entry links to a local `games/<slug>/index.html`, `games/<slug>/game.json`, and an image under `assets/`.
- Edit each game's configuration in `games/<slug>/game.json`. Timeless Diamonds uses the dedicated scoring engine in `src/game.ts`. The other titles use the rules, grid, symbols and pays in their own JSON files with the shared engine.
- Run `npm run build -- --mobile` after edits. It generates playable HTML, copies each game's JSON, and publishes the catalog under both `dist/` and `../assets/game/`. If a folder is renamed, update its entry in `../pubspec.yaml` as well.
- Opening a game's HTML URL directly starts that game after the age and guest checks. Lobby taps launch the catalog-selected game inside the existing WebView page, preserving the guest session and wallet.

## Layout and hosting

| Purpose | Path |
| --- | --- |
| Main site | `F:\htmls\luxury-online` |
| Web game source | `F:\flutter\social-casino-app\luxury-online-app\app` |
| Flutter shell | `F:\flutter\social-casino-app\luxury-online-app` |
| Read-only reference | `F:\flutter\social-casino-app\socialadsignals-miragemillions-flutter-76fcab1f1558` |
| Future game document root | Contents of `app/dist/` |
| Future game origin | `https://app.[domain]/` |

The game is served from the root of its own origin. For example, the diamond asset is at `https://app.[domain]/assets/diamond.webp`. The legal and support URLs are `/privacy/`, `/terms/`, `/responsible-play/`, `/support/`, `/account-deletion/`, and `/how-to-play/`. Configure the host to serve directory indexes, redirect directory URLs to trailing slashes, and enforce HTTPS. Set `X-Content-Type-Options: nosniff` and use a response CSP that preserves the HTML policy and sets `frame-ancestors 'none'`. Configure short cache lifetimes for unversioned HTML, JS and CSS so the files update together.

Upload only the build output after approval. Exclude the `app`, `mobile-app`, and `docs` development directories from any unrelated main-site publish job. Hosted storage belongs to the hostname and browser profile. The bundled and hosted copies have separate guest profiles.

## Architecture and game math

### Timeless Diamonds WebGL preview

Open the generated `dist/index.html` directly in a browser or use `/#game` on the local preview server. Both use PixiJS WebGL by default. To force Canvas2D, use `/?renderer=canvas2d#game` or append `?renderer=canvas2d#game` to the file URL. For a bundled Android debug preview, run `npm run build -- --mobile` here and use `flutter build apk --debug --dart-define=LUXURY_PIXI_PROTOTYPE=true` from the Flutter root. The bundled Flutter assets default to Canvas2D without the define.

The preview reuses the current cabinet and accessible controls. PixiJS composites the cabinet, original reel atlas, balance, masks and win effects into one WebGL canvas. GSAP advances the reels from the existing spin clock. Howler uses the existing spin and win cues and an offline music loop. Game math, rules, guest progress and audio preferences are shared with the standard build. WebGL startup failure or context loss returns the game to Canvas2D.

Run `node scripts/compare-renderers.mjs` after a web build to generate paired captures and browser frame intervals in `../docs/design-qa/timeless-pixi/`. The timings measure browser animation-frame intervals and vary by graphics driver and refresh rate.

### Default renderer and game math

- TypeScript builds the standard Canvas2D renderer and a separately loaded WebGL preview bundle. Semantic HTML keeps the instructions, controls, and paytable accessible in both modes.
- PixiJS provides GPU-oriented scene rendering. Phaser adds a game framework and multiple renderers. The 3×3 grid and one overlay fit the lighter Canvas and DOM approach. There is no measured requirement for a C# WebAssembly or Unity runtime. Reviewed the official [PixiJS renderer guide](https://pixijs.com/8.x/guides/components/renderers), [Phaser renderer reference](https://docs.phaser.io/api-documentation/function/core), [Flutter WebView package](https://pub.dev/packages/webview_flutter), [community discussion](https://www.reddit.com/r/vuejs/comments/1dq3b6j), and a [public PixiJS slots implementation](https://github.com/BoraaroB/slot-machine-example) for reference.
- `src/game.ts` defines the six symbol weights, eight paylines, five bet levels, 1,000 starting coins, and a 10,000-coin cap. Each cell is sampled independently. Three identical symbols on a row, column, or diagonal win. Each line pays the symbol value × bet ÷ eight × the spin multiplier, rounded to the nearest coin. Line payouts add together.
- The calculated chance of at least one winning line is approximately 35%. The 1×, 2×, 3×, 4× and 5× multipliers occur with probabilities of 94%, 4%, 1.5%, 0.4%, and 0.1%, respectively, independent of the reel outcome. Each payout coin earns one local leaderboard point even when the wallet is capped. Older saves begin with zero points because they did not record cumulative payouts. The demo leaderboard compares your local total to ten labeled fictional scores.
- Progress, preferences, and the result of the date-of-birth check stay in local storage. The entered date is used only to calculate 18+ eligibility and is not saved. A spin commits its complete balance and stats before animation begins. Clearing browser or app data removes the local age-check result. This is self-declaration and is subject to launch-market age-assurance review.
- Artwork comes from this site's original logo and phone mockup. The launcher artwork and optimized WebP files can be regenerated with `python app/scripts/prepare_assets.py` from the project root when Pillow is installed. The reel uses the brand diamond and platform glyphs for the other symbols. Body and display fonts use local platform fonts. See the release checklist for original Figma exports and visual sign-off.

See [mobile build instructions](../README.md) and the [release checklist](../docs/RELEASE.md).
