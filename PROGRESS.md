# The Boat That Came Back · release log

## The open forest

- Opened all ten clearings from the first step. Added the southern ford, live minimap, illustrated forest atlas and a gold star that leads to the next story action. The journal retains Journey and Memories.
- Added map travel to nearby landmarks, adjacent open exits and connected visited clearings. Teleports preserve story gates and exclude only the Fastest record. Saves continue to use the existing score API.
- Used the same riverside scene and Alegreya title before and after the menu loads. Trimmed both creation steps, replaced the forward labels with arrows, removed overlapping trees and cleared place names from the playing field.
- Re-exported the walking poses with three times the vertical detail and anchored them at the boots. Built six fighting styles on a horizontal causeway with distinct effects, weapons, timing and reach. [Watch the six moves](docs/duel-preview.mp4).
- Passed a clean build comparison, 57 unit tests, 28 local Chromium scenarios, 16 WebKit scenarios, isolated database checks, all ten map exports and the art audit. See the [verification notes](docs/verification.md).

## Original release

- Built a playable route from the landing to the First Spring, then added the other branches, ten connected clearings, checkpoints, the story map and opt-in records.
- Adopted original paintings and key poses through ImageGen and Agent Sprite Forge. Sound supplied the original music, ambience and effects. Runtime assets and editable sources are separate.
- Repaired a missing Mushroom Hollow entrance, a pathfinding snag at concave banks, the phone rotation canvas size, incomplete board saves and the return boat’s draw order.
- Verified all five endings and the 1,000-point path with real browser controls. Checked the six silhouettes, both phone orientations, Canvas fallback, D1 writes in isolation and both WebKit mobile routes. Production build, 39 unit tests, art audit and SQLite checks passed.
- Published the [game](https://the-boat-that-came-back.pages.dev/) using Cloudflare Pages, an advanced-mode Worker and the migrated D1 database. The private deployment configuration stays outside version control. Verified all 104 delivered files byte for byte and tested the six public reads. The final 14 Chromium scenarios and both production WebKit mobile journeys passed. A reading-paced full-score journey on the public site took 9:38.
- Reworked loading after a cold connection stalled on late-game scenery. The starting image, Phaser and a shared sprite pack now load in parallel. Both browser engines recovered from a simulated missing riverbank without losing the traveller or starting the clock early. The illustrated title renders before the scripts arrive.
- A keyboard-only trip caught a pinch point at Silver Rapids. Adjusted four arrival positions, validated 16 directions at every entrance and matched the log instructions to the Strong build. A second run reached The Promise using keyboard input from character creation through the last choice. See [verification notes](docs/verification.md).
