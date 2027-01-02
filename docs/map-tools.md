# Map exports

`art/maps/world.json` is the source of truth for gameplay geometry. Each key is a
zone id matching `art/originals/<id>.png`. The exporter expects a name, flat
integer-coordinate polygons in `walk` and `water`, a `spawn` point, and
`exits` and `spots` records mapping ids to points. Coordinates use the
1536 × 1024 world, with the origin at the upper left. Zone and object ids use
lowercase letters, digits and hyphens, beginning with a letter.

Run from the project root with Node and the Agent Sprite Forge Python
environment installed. The script uses the Forge 1.2.2 installation under
`~/.codex/plugins/cache` and the Python interpreter under
`~/.codex/venvs/agent-sprite-forge/bin/python`.

```sh
node scripts/export-maps.mjs
```

For a validation-only run or a different source file

```sh
node scripts/export-maps.mjs --no-publish
node scripts/export-maps.mjs --source .studio/map-tools/fixture.json --no-publish
```

The script builds a new `.studio/map-tools/run-*/` directory on each run.
Each zone contains a Forge bundle, bundle QA, navigation report and debug
image, a playable HTML preview and preview QA, and a Tiled export with its
re-render report. Chromium verification also produces screenshots and a
scene snapshot when it can launch. The summary records browser verification
separately from the preview build status. On macOS a restricted shell can
prevent Chromium from launching. Run the command in an environment that
permits headless Chromium to obtain browser verification. Inspect the
per-zone QA reports for warnings and skipped checks.

A successful publishing run writes `art/tiled/<id>/map-bundle.json`,
`map.tmj`, and `map.embedded.tmj`. The published files reference the
existing originals through relative paths, and contain no copied plates.
Both TMJ variants are checked again against the published bundle. Forge
copies images into its staging exports for verification only. If an original
needs resizing, the script creates a resized staging plate for inspection
and stops before publishing. Supply a 1536 × 1024 original to publish without
duplicating art.

## Geometry and engine integration

The union of the walk polygons defines traversable space. Water polygons
are annotations and may overlap a walkable bridge. The Forge check uses an
8 px actor radius and 0.5 vertical squash for clearance. Each spot has a
115 px interaction reach, so a spot can sit in water if the actor can reach
it from a walkable position. Each exit becomes a 4 px portal, pointing to
the destination's spawn. Linked navigation checks validate reciprocal
links, arrival positions and reachable targets.

The Tiled `collision` object layer records walk regions, and
`interactions` records spawns, portals and interaction points. The hidden
`water` layer records water polygons. The hidden `accents` and `foreground` groups hold the anchors from `art/maps/foliage.json`. Their image, size, depth, horizontal flip and scroll factor properties let an editor distinguish the cover layers from the background. Each source entry is an array containing the texture key, x, y and maximum dimension in world units. The plate is an image layer referencing
the original PNG. Phaser's tilemap parser does not render this image layer
automatically. Render the plate as an image in the game and use the authored
world geometry for gameplay. Lily Crossing's completed bridge remains in the
walk union for static validation. The game opens the central walk region after the bridge puzzle. The lower stepping stones connect the banks on foot from the start.

The [forest map](../src/ui/ForestMap.tsx) uses this geometry for both its thumbnail and the local pin view. The overview uses the painted atlas. [Travel rules](../src/game/travel.ts) check every leg of a teleport and resolve a walkable landing on the correct bank. A new adjacent clearing can be the destination of a jump. Longer jumps require a connected route through visited clearings. Teleports across a broken bridge are unavailable even when the player can walk over the stones. The map closes for the duel, and [encounters](../src/game/encounters.ts) determine which actions exist on an early visit.

The [world controller](../src/game/world.ts) calculates the player's landing from the incoming exit and spawn. Its `landings` table contains the exceptions for bends in the river, the falls and the far side of Lily Crossing. Keep the landing outside the return prompt and on the correct bank. The movement tests cover all 22 directed entrances.

After editing geometry or art, rerun the exporter. The Forge preview checks
the declared geometry and routes, while visual alignment with painted terrain
still requires inspection of the debug previews. The game controller and
bridge state require their own tests.
