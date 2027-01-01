# The Boat That Came Back

[**Play in your browser**](https://the-boat-that-came-back.pages.dev/) · [Verification notes](docs/verification.md) · [Art and audio](docs/art.md)

[![A white water spirit in a paper boat on the sunlit river](public/art/invitation.jpg)](https://the-boat-that-came-back.pages.dev/)

A boat bumps your boot. The letter inside knows your name. Somewhere upriver, a friend has been keeping a promise for seven summers.

Follow the river through ten outdoor clearings. Play as any of six travellers and discover five endings. No installation or account is needed. The world and ending gallery save in this browser. A white moonflower marks a save.

## Controls

| Action | Keyboard | Pointer or touch |
| --- | --- | --- |
| Walk | WASD or arrows | Tap the ground or use the thumbstick |
| Interact | E or Space | Tap a person, object, sign or the action button |
| Advance or choose | Enter, arrows | Tap a response |
| Run or dash | Shift | Wind button |
| Journal | Tab | Book button |
| Pause or return | Escape | Pause or back button |

The spirit looks back when you fall behind. If you lose the trail, open **Journal → Local paths** to walk to a landmark. The pause menu includes independent music and effect volumes, mute, reduced motion, high contrast and text size.

## Journeys and records

The story map appears after finishing. Zoom, drag or use the list. **Reveal** shows the undiscovered branches. **Replay** restores the chosen moonflower and replaces later decisions for this journey. Discovered paths, endings and personal bests remain in the gallery.

You can finish privately. Posting a score and planting a flower are separate choices. The public boards use a random browser identity, so two people can choose the same name. Clearing site data removes this browser’s saves and identity. The server retains previously shared results. [Records, privacy and limits](docs/records.md)

* **Bloom** adds 300 points for three encounters, 250 for five memories, 150 for three kindnesses, 200 for ten lights and 100 for one ending. Ties share rank. Reading speed never affects Bloom.
* **Fastest** counts real time from first control at the landing to the final choice, including conversations, pauses and time away. Rewinds are excluded.
* **Guardian** ranks victorious water games by accuracy (40%), deflections (40%) and clean dodges (20%). Eight deflections and six dodges fill their respective categories. Other resolutions leave this record alone.
* **Endings** counts distinct endings you have chosen to post from this browser.

<details>
<summary>Ending spoilers</summary>

Every choice requires reaching the First Spring and seeing the reflection. The spring offers all the endings earned in this run.

| Ending | Conditions |
| --- | --- |
| 01 · The Promise | Always available |
| 02 · The New Guardian | Win the water game or finish negotiating |
| 03 · A Gentle Goodbye | Explore alone and read the letter |
| 04 · Two Travellers | Follow the spirit, keep the boat and make at least three different gestures of trust |
| 05 · Where Summer Never Ends | Follow the spirit, give away the boat and finish negotiating |

Wait under the leaves, share a blueberry, offer a shoulder, answer the lights or shelter your friend from spray. Each counts once. A combat win earns respect. Brindle shares the river secret during negotiation.

</details>

## Run locally

Use Node 24 and npm. The repository includes the exported images, self-hosted fonts through npm and original audio. Playing and building need no generation credentials.

```sh
npm ci
npm run build
npm run db:local
npm run preview -- --port 8787
```

Open [the local Worker](http://localhost:8787/). Wrangler serves the production assets, API and an isolated local D1 database. For live frontend edits, leave Wrangler running and run `npm run dev` in another terminal. Vite proxies `/api` to port 8787. The journal and story still work when the API is unavailable.

## Check a change

```sh
npm run typecheck
npm test
npm run art:check
npm run records:check
npx playwright install chromium webkit
npm run e2e -- --workers=2
npm run e2e -- --browser=webkit --grep 'portrait phone|landscape phone' --workers=1
```

The browser suite expects a freshly built local Worker on port 8787. It writes test records only to a loopback server. The scenario that exercises opt-in posting skips public origins. Tests use fresh browser contexts. To simulate reading time, set `READ_WPM=170` and select a journey with `--grep`.

## Edit the game

| File | What it controls |
| --- | --- |
| [Story graph](src/shared/story.ts) | Stable events, conditions, attributes, ending sets, scores and server checks |
| [Encounters](src/game/encounters.ts) | Dialogue, tasks, choices, character responses and clues |
| [World geometry](art/maps/world.json) and [foliage](art/maps/foliage.json) | Walkable polygons, water, exits, object positions and canopy |
| [Forest scene](src/game/forest.ts) and [water game](src/game/Rapids.ts) | Phaser rendering, camera, animation, combat and closing sequences |
| [Saves](src/shared/saves.ts) and [session](src/game/session.ts) | Versioned snapshots, decision branches and the Zustand bridge |
| [Interface](src/ui/App.tsx) and [story map](src/ui/StoryMap.tsx) | React, Tailwind and GSAP |
| [Asset manifest](art/manifest.json) | Painted masters, prompts, measured boxes, atlas layout and checksums |
| [Worker](worker/index.ts) and [migrations](migrations/) | Public board and flower API, validation and D1 storage |

## Deploy an update

Production uses a dedicated Cloudflare Pages address, static files and an advanced-mode Worker for `/api/*`. The game URL contains only the project name. The local [Workers Static Assets configuration](wrangler.jsonc) disables account-based public endpoints and uses a placeholder database ID.

1. Authenticate Wrangler with an account that can manage the dedicated Pages project and D1. The existing game project and database are both named `the-boat-that-came-back`. For a fork, reserve your own Pages project and database, then update the name in the configuration, staging check, deploy command and social metadata.
2. On a new development machine, make a private copy of `wrangler.jsonc` named `wrangler.live.jsonc`. Replace the placeholder database ID in that copy only. Keep the binding named `DB`. The live configuration and staging directory are ignored by Git.
3. Run the checks above and apply any outstanding migrations with `npm run db:remote`. Confirm that Wrangler has selected the intended D1 database.
4. Run `npm run deploy`. This builds the game, stages a fresh static directory, bundles [the Pages entry point](worker/pages.ts) as `_worker.js` and uploads the main branch with Wrangler. The D1 binding is outside the static directory.
5. Check [database health](https://the-boat-that-came-back.pages.dev/api/health), a fresh journey and both read endpoints. Keep test scores and flowers local.

Publishing uses direct uploads. Pushing to GitHub alone does not deploy. See Cloudflare’s [direct upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) and [advanced Worker](https://developers.cloudflare.com/pages/functions/advanced-mode/) documentation.

[Third-party notices](public/notices.txt)
