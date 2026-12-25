# Tab Pet

Tab Pet is a small game about a 3D friend who lives in a browser tab. The pet has its own
island on the page, and the tab title and icon tell you when it needs something.

How it is put together:

- `game/`: the 3D side (three.js). `species.ts` describes the six friends as clay recipes,
  `sculpt.ts` turns them into meshes, `pet.ts` animates them and `stage.ts` runs the scene.
  `snackCatch.ts`, `jumpRope.ts` and `copySong.ts` hold the mini-game rules (`round.ts` is what they share,
  `games.ts` lists them) and `sound.ts` plays every sound from code.
  `decor.ts` models what coins can buy; prices are in `constants/island.ts`.
  Season events (dates, stamps and gifts) are in `constants/seasons.ts`; the lunar holidays
  are a table that needs new years added.
  `moves.ts` gives each friend its own moves, and `petFilm.ts` films them for the moving
  friend card.
- `components/` and `assets/css/game.css`: the interface on top of the island.
- `composables/` and `utils/`: game rules, saving, tab title and icon, purchases.
- `public/sw.js` and `public/manifest.webmanifest`: home-screen install, offline visits and
  notifications. `server/utils/push.ts` sends the ones for when the game is closed; it stays
  off until its keys are set (`docs/07-launch.md`).

There are no model or image source files: every icon and still picture is photographed from
the same 3D models. After changing how a pet looks, take the photos again:

```bash
npm run sprites   # set CHROMIUM_PATH to use a specific browser
```

## Development

```bash
npm install
npm run dev
```

## Checks

```bash
npm run test
npm run lint
npm run build
```

End-to-end tests (Playwright) start the dev server themselves:

```bash
npm run build:extension
npm run test:e2e
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of the above on every pull request.

## Chrome extension

```bash
npm run pack:extension   # zip for the Chrome Web Store → extension/release/
npm run store:images     # store screenshots and promo tile → extension/store/images/
```

See `docs/08-extension.md` and `docs/10-store-listing.md`.
