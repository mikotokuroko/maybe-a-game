# Verification notes

## Forest and story

The release builds with strict TypeScript. A clean installation from the lockfile reproduced the same production files byte for byte. All 57 Vitest tests passed.

The story tests check the ending set and each individual ending across 512 combinations of route decisions, guardian resolutions and five companion interactions. Further checks cover the 31 legal attribute builds, six travellers, duplicate or impossible events, full-score opportunities, damaged saves, checkpoint isolation and validation of submitted journeys.

The movement checks test all 22 directed entrances, with 36 units of walking room in each of 16 directions. A browser journey visited all ten clearings before opening the paper boat, then returned and started the story after reloading. Other tests checked both branches of the guide, interrupted walks, a missing painting during a crossing and continuing after a retry.

Map tests covered a nearby encounter, adjacent exits, returning through a chain of visited clearings and reloading. They rejected invalid pins, an unvisited distant clearing, a teleport across the broken bridge, active conversations and unfinished fights. Walking over the lower ford is available immediately. Both the assisted-run flag and ordinary, speed-eligible saves survived a round trip. The existing submission format and D1 schema are unchanged.

## Duel

Skill tests covered all six travellers, each preset, three simulation rates, near and far positions, and reactions up to 350 milliseconds after a cue. Real keyboard and touch controls triggered all six moves, reflected both blue currents and escaped the orange ring. The tests also checked that the minimap stayed hidden, the pause button stopped the clock and rotating a phone preserved a hit. One full journey lost, retried, broke all three seals with nine returns in nine attempts and dodged five rings. Other routes exercised negotiation, surrender and skipping.

The [silent gameplay preview](duel-preview.mp4) cuts together one attack from each traveller in selection order. Each short recording starts from a private save before Brindle. Chromium rendered the game at 1280 × 720 in steps of 32 milliseconds. No test score or flower was shared.

## Browser and input checks

All 28 Chromium scenarios passed. Playwright reached all five endings through the visible controls, collected 1,000 Bloom and replayed the fork. The runs selected map pins and used **Walk here**. A separate keyboard journey chose the Strong preset, navigated six clearings using WASD, used E to interact and chose responses with the arrows and Enter. The script read the saved position to steer and left all state changes to the game.

Two 940 × 700 captures with the hero facing north, over 200 world units apart, measured **106 pixels high in both**. Foreground sorting uses the boots. Tests covered a high-density screen, simultaneous joystick and sprint input and rotation without stuck movement.

The WebKit suite passed all 16 selected scenarios, including complete journeys at 390 × 844 and 844 × 390, all six combat skills, map travel and a missing starting image. A Chromium pass disabled WebGL and blocked the API, selected 145% text, high contrast, reduced motion and mute, read a letter with a Chinese name and walked to the grove. These are emulated viewports and touch events. Physical iPhone and Android testing and human playtesting remain outstanding.

The connection tests delayed the menu script to inspect the HTML title, then released it to check the interactive version. Both Chromium and WebKit recovered from a failed starting painting in place without losing the character or starting the timer early. Four later images were unavailable during this check.

Screenshots covered the title, character creation, all ten clearings, the duel, both map views, endings and the story map. Agent Sprite Forge verified all ten bundles, navigation, browser previews and Tiled exports. The [art audit](art-qa.json) records the export checks and reduction warnings.

## Shared data

The SQLite smoke test applied the real migration in memory. Two independent browser contexts used an isolated local Wrangler D1 instance. One posted a result after a failed offline attempt and planted a flower. The other saw the score and flower. An invalid submission returned HTTP 400. The opt-in posting test skips public origins.

## Timing

The clock starts at first control and stops at the ending choice. Creation and the closing scene are excluded. For timing tests, Playwright waits one minute per 170 words of visible dialogue and choices. The clock includes walking, map use and screenshots. These automated local measurements preceded the final trim to continuation buttons and crossing hints.

| Journey | Clock | Unique events |
| --- | --- | --- |
| Direct crossing and surrender | 4:41 | 10 |
| Rescue, side encounters and negotiation | 6:23 | 17 |
| All 1,000 points | 9:33 | 40 |

## Deployment

The [game](https://the-boat-that-came-back.pages.dev/) uses the existing Cloudflare Pages project and D1 binding. Public verification uses private journeys, read-only API calls and asset comparisons. Only isolated databases receive test entries.
