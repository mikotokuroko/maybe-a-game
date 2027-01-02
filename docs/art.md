# River art and sound

The visual direction is a lightly angled, orthographic woodland. Jade and honey deepen into turquoise and blue twilight. The 16-bit-style silhouettes, luminous water and overlapping branches use separate layers. The hero’s height depends on the viewport. Walking farther up the river only changes position, facing, camera framing and which objects draw in front.

## Asset lineage

* The [manifest](../art/manifest.json) records 39 painted sources, their prompts and SHA-256 digests, the six atlas identities, the measured prop rectangles and hashes for exported art and audio. Image masters were made with built-in ImageGen through the host image route, labelled `host_image`. The tool did not provide a model version or generation price.
* [Original PNGs](../art/originals/) and [generation briefs](../art/prompts/) are separate from [runtime files](../public/art/). The three-by-two cast study anchors the six individual character designs. The first bank anchors the forest. The title painting anchors the portrait composition and the spirit’s design. The restored passage is a variation on the First Spring. The title and invitation share the arrival bank painting, tiny paper boat and locally hosted Alegreya type. The two illustrated duel stages share the same causeway and character designs.
* Agent Sprite Forge 1.2.2 processes the hand-painted key poses, cuts out the props, indexes the plates and validates the level exports. No motion-video service is required. Frame sequences use painted key drawings and left-facing profiles mirror the right-facing art.
* Each of the six hero sheets has twelve 204 × 204 cels in three columns and four rows. Each walking pose has 159 pixels of vertical detail and a boot anchor at (102, 186). The palette budget is 112 colours. The selection screen uses separate 404-pixel-tall portraits. The canvas uses up to twice the viewport resolution on high-density screens. Down, up and right each have a rest and two contacts. The last row is reach, celebrate and sit. The renderer cycles through rest and contact poses and draws a short blink on a south-facing idle. The companion uses separate rest, bound and shy poses.
* Ten scenery plates, the original arena and the restored spring are indexed at 768 × 512 with 104 colours. Phaser displays them in a 1536 × 1024 world. Foreground cover softens over the player. Water glints, ripples, trails, blooms, pollen, drifting petals and shafts of light are runtime effects.

* The [duel layout](../art/duel.json) registers the hero and guardian pivots and the frame order for 42 fighter poses and 12 skill and current effects. The 224-colour backgrounds are 1152 × 648 and 648 × 1152. Rotation switches the art while preserving the duel clock and each fighter’s position along the causeway. The [preview](duel-preview.mp4) shows all six attacks in the running game.

## Loading the forest

[Vite](../vite.config.ts) reads the manifest and builds one cacheable chunk with all 49 transparent props and creatures, the six character sheets and six portraits. The original PNG bytes are preserved. The [art loader](../src/game/assets.ts) requests that chunk, the current clearing and Phaser together. It then prefetches other scenery two pictures at a time. The duel loads the chosen hero’s combat sheet, Brindle, effects and the appropriate stage separately. A missing landscape offers a retry in the same journey. The retry gives just that picture a fresh URL to clear failed browser image caches. The player clock starts once control becomes available. Changing a source image and rebuilding automatically updates the sprite chunk.

## Rebuild or replace art

Install the [Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge) skills and their Python dependencies. The scripts use the interpreter at `$HOME/.codex/venvs/agent-sprite-forge/bin/python` and run from the project root. The default skill tree is the installed 1.2.2 package. Set `FORGE_SKILLS` to the skills folder if its location differs.

Rebuilding the arrival painting or social preview also uses Playwright Chromium to render the local title type.

```sh
npx playwright install chromium
npm run art -- fern
npm run art -- duel-fern skills
npm run art -- riverfolk blooms
npm run art
npm run maps
npm run art:check
```

To create a replacement, use the matching prompt and reference art to generate a new master. Save the approved PNG under its original base name. Recheck the 3 × 4 hero grid or update the [measured boxes](../art/boxes/) for a prop pack, including its source digest. The 49 prop bounds are independent of grid spacing. Keep existing labels and check the frame order in the game. The art command re-exports selected entries or the entire set and updates the manifest. It does not request an image or spend API credits.

Edit [world geometry](../art/maps/world.json) and [foreground placements](../art/maps/foliage.json) before rebuilding maps. The [map guide](map-tools.md) describes the native bundles, navigation checks and editable Tiled files. Each run puts raw tool output and review images in a new ignored directory under `.studio`.

The [QA log](art-qa.json) keeps the tool statuses and original warning records. The initial cast study and equal-grid prop extraction touched source cell edges. The measured boxes replaced those cuts. The first map bundles also included a custom water field that the validator ignored. The final revisions use the Tiled water layer and the world file for this geometry. The final hero exports and both stages retain more resolution than the Forge reduction heuristic recommends. Inspection at game scale confirmed the boot alignment, outlines and finer face detail. Recheck palette reduction and silhouette quality after replacing a master. Inspect the game-sized screenshots and try all three walk directions and the mirrored profile.

## Audio

The Sound tool produced an original woodland score, a spring reprise, river and bird ambience, and effects. All twelve [runtime MP3s](../public/audio/) are included, including bow, lyre, ice and blade effects. Music starts after input. Music and effects have separate mixer levels. The duel and the moth puzzle can be played silently.

To replace sounds, create your own WAV masters in `.studio/audio/`. [The audio export script](../scripts/audio.mjs) lists the required source names, cut times, gain targets and fades. Update those cuts for new material. Run `node scripts/audio.mjs`, then `npm run art -- invitation` to refresh hashes. Source WAVs, temporary delivery links and generation sessions are excluded from the repository. The exported MP3s are ready to use.
