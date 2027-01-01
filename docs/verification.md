# Verification notes

## Game and rules

The production build includes strict TypeScript checks. Vitest ran 39 tests. The story tests exercise all 512 combinations of the four route decisions, four guardian resolutions and 32 subsets of five companion interactions. Each combination has an exact expected ending set and is also checked against every individual ending. Other tests cover the 31 legal attribute builds, all six appearances, score bounds, full-score opportunities, duplicate events, impossible sequences, damaged saves, checkpoint isolation, navigation, rendering scale and API validation.

All 14 Chromium scenarios passed. Playwright reached every ending through the visible controls. The journey tests used Local paths in the journal to walk to landmarks with the game’s own collision checks. They also exercised keyboard movement, a multi-touch sprint, phone rotation, keyboard navigation, dialogue, refresh, victory after defeat, skipping and surrendering before and during combat, replay across the fork and collecting all 1,000 blooms. The scripted water game measures outcomes. Its difficulty for new players will vary.

A separate scripted keyboard journey on both the local and public releases chose the Strong build, navigated six clearings with WASD, used E to interact and the arrow keys and Enter for responses. It followed the spirit, rolled the log, kept the boat, helped the moth, surrendered and watched The Promise without opening the journal. The script read the saved position to steer and never modified the save.

The orthographic rendering check captured two 940 × 700 frames with the hero facing up, more than 100 world units apart. The visible sprite outline was **106 pixels high in both**. Foreground occlusion and depth are evaluated at the boots. Screen size can change scale.

A separate movement check covers all 22 directed entrances to the ten clearings. Each arrival position is clear of its own exit prompt and leaves 36 world units of walking room in each of 16 directions. At Silver Rapids it also checks that the first 120 units straight north of the meadow entrance are open.

## Screens and accessibility

Desktop Chromium, phone-sized Chromium in portrait and landscape, and Playwright WebKit with 390 × 844 and 844 × 390 mobile viewports. A separate Chromium pass disabled WebGL and blocked the API, selected 145% text, high contrast, reduced motion and mute, read a letter with a Chinese name, and walked into the grove. Mobile tests use emulated viewports and input. No physical iPhone or Android device was used.

The connection tests withheld the menu script while checking the title layout and cut off access to the starting image and four later paintings. Chromium and WebKit retried the starting image in place, kept the same character and left the speed clock stopped until movement became possible.

Scene captures covered the arrival bank, grove, crossing, orchard, hidden village, hollow, meadow, rapids, waterfall route, spring, water game, endings and story map. Forge also verified the ten bundles, reciprocal navigation, browser previews and Tiled exports. See [asset QA](art-qa.json).

## Shared data

The standalone SQLite test applies the real migration in memory. Two independent browser contexts used the local Wrangler D1 instance. One posted a result after a failed offline attempt and planted a flower. The other saw the score on its boards and the named flower and message in the world. An invalid score submission returned 400. The public release check uses only reads and private playthroughs.

## Timing

The game clock starts when the player first controls the traveller and stops at the ending decision. Creation and the closing scene are excluded. The timing scenario waits 60 seconds per 170 words of visible dialogue and choices. It includes normal movement, journal navigation and screenshot overhead. These are automated runs. Human playtesting is still outstanding. Direct and exploratory times depend on the route, reading habits and device.

| Journey | Clock | Unique events |
| --- | --- | --- |
| Direct crossing and surrender | 4:58 | 10 |
| Three boards, refresh and waterfall | 5:05 | 12 |
| Rescue, side encounters and negotiation | 6:35 | 17 |
| All 1,000 points, local run | 10:15 | 40 |
| All 1,000 points, public run | 9:38 | 40 |

The direct routes and rescue were timed locally. The full-score journey took 577,966 ms on the public site. It reached Two Travellers after completing Mushroom Hollow, finding every memory and light, and helping all three creatures. The local full-score run went 15 seconds over the ten-minute target. The runs overlapped with other browser tests.

## Deployment

The [public game](https://the-boat-that-came-back.pages.dev/) uses a dedicated Cloudflare Pages address, static assets, a Worker and D1. Only local test databases receive test scores and flowers. A clean installation with the committed dependency lock produced byte-identical build files. The production checks compared all 104 delivered files against the build and read database health, flowers and the four scoreboards. They also verified the home page’s content security, referrer and content-type headers.

The title paints before the menu script runs, the engine and sprite downloads start in parallel, and later scenery loads independently of the starting area. Immediately after publishing, the first asset check took 98.6 seconds to receive the scene script. A later fresh Chromium session on the same connection received it in 0.43 seconds, showed an interactive menu 0.47 seconds after navigation and accepted movement 0.81 seconds after Set out. These are individual measurements. First visits depend on network and Cloudflare cache conditions.
