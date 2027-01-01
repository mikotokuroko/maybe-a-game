# Verification notes

## Game and rules

The production build includes strict TypeScript checks. Vitest ran 38 tests. The story tests exercise all 512 combinations of the four route decisions, four guardian resolutions and 32 subsets of five companion interactions. Each combination has an exact expected ending set and is also checked against every individual ending. Other tests cover the 31 legal attribute builds, all six appearances, score bounds, full-score opportunities, duplicate events, impossible sequences, damaged saves, checkpoint isolation, navigation, rendering scale and API validation.

All 12 Chromium scenarios passed. Playwright reached every ending through the visible controls. The journey tests used Local paths in the journal to walk to landmarks with the game’s own collision checks. They also exercised keyboard movement, a multi-touch sprint, phone rotation, keyboard navigation, dialogue, refresh, victory after defeat, skipping and surrendering before and during combat, replay across the fork and collecting all 1,000 blooms. The scripted water game measures outcomes. Its difficulty for new players will vary.

The orthographic rendering check captured two 940 × 700 frames with the hero facing up, more than 100 world units apart. The visible sprite outline was **106 pixels high in both**. Foreground occlusion and depth are evaluated at the boots. Screen size can change scale.

## Screens and accessibility

Desktop Chromium, phone-sized Chromium in portrait and landscape, and Playwright WebKit with 390 × 844 and 844 × 390 mobile viewports. A separate Chromium pass disabled WebGL and blocked the API, selected 145% text, high contrast, reduced motion and mute, read a letter with a Chinese name, and walked into the grove. Mobile tests use emulated viewports and input. No physical iPhone or Android device was used.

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
| All 1,000 points with optional encounters | 10:15 | 40 |

The last two timings were taken with multiple browser sessions running. The completionist run went 15 seconds over the ten-minute target.

## Deployment

The game uses a dedicated Cloudflare Pages address, static assets, a Worker and D1. Only local test databases receive test scores and flowers.
