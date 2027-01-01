# The Boat That Came Back · release log

- Built a playable route from the landing to the First Spring, then added the other branches, ten connected clearings, checkpoints, the story map and opt-in records.
- Adopted original paintings and key poses through ImageGen and Agent Sprite Forge. Sound supplied the original music, ambience and effects. Runtime assets and editable sources are separate.
- Repaired a missing Mushroom Hollow entrance, a pathfinding snag at concave banks, the phone rotation canvas size, incomplete board saves and the return boat’s draw order.
- Verified all five endings and the 1,000-point path with real browser controls. Checked the six silhouettes, both phone orientations, Canvas fallback, D1 writes in isolation and both WebKit mobile routes. Production build, 38 unit tests, art audit and SQLite checks passed.
- Published the [game](https://the-boat-that-came-back.pages.dev/) using Cloudflare Pages, an advanced-mode Worker and the migrated D1 database. The private deployment configuration stays outside version control. Verified the original upload byte for byte, tested the six public reads and completed four journeys in fresh Chromium and WebKit sessions.
- Reworked loading after a cold connection stalled on late-game scenery. The starting image, Phaser and a shared sprite pack now load in parallel. Both browser engines recovered from a simulated missing riverbank without losing the traveller or starting the clock early. See [verification notes](docs/verification.md).
