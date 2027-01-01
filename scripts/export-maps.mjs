import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const forge = path.join(
  process.env.FORGE_SKILLS ||
    path.join(
      process.env.HOME ?? '',
      '.codex/plugins/cache/agent-sprite-forge/agent-sprite-forge/1.2.2/skills',
    ),
  'generate2dmap/scripts',
)
const python = path.join(process.env.HOME ?? '', '.codex/venvs/agent-sprite-forge/bin/python')
const scratch = path.join(root, '.studio/map-tools')
const destination = path.join(root, 'art/tiled')
const width = 1536
const height = 1024
const args = process.argv.slice(2)
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--no-publish') continue
  if (args[i] === '--source' && args[i + 1] && !args[i + 1].startsWith('--')) {
    i++
    continue
  }
  throw new Error('Usage: node scripts/export-maps.mjs [--source path] [--no-publish]')
}
const sourceIndex = args.indexOf('--source')
const source = path.resolve(root, sourceIndex < 0 ? 'art/maps/world.json' : (args[sourceIndex + 1] ?? ''))
const publish = !args.includes('--no-publish')
const json = async (file, value) => {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, JSON.stringify(value, null, 2) + '\n')
}
const read = async (file) => JSON.parse(await fs.readFile(file, 'utf8'))
const relative = (from, to) => path.relative(from, to).split(path.sep).join('/')
const hash = async (file) =>
  crypto
    .createHash('sha256')
    .update(await fs.readFile(file))
    .digest('hex')
function run(tool, argv) {
  const result = spawnSync(python, [path.join(forge, tool + '.py'), ...argv], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, PYTHONUTF8: '1', NODE_PATH: path.join(root, 'node_modules') },
  })
  if (result.error || result.status !== 0) {
    throw new Error(tool + ' failed: ' + (result.error?.message || result.stderr || result.stdout))
  }
  return result.stdout.trim()
}
const validId = (id) => /^[a-z][a-z0-9-]*$/.test(id)
function point(p, label) {
  if (
    !Array.isArray(p) ||
    p.length !== 2 ||
    p.some((n) => !Number.isInteger(n)) ||
    p[0] < 0 ||
    p[0] > width ||
    p[1] < 0 ||
    p[1] > height
  ) {
    throw new Error(label + ' must be an integer point within the world')
  }
}
function polygons(list, label) {
  if (!Array.isArray(list)) throw new Error(label + ' must be an array')
  return list.map((flat, i) => {
    if (!Array.isArray(flat) || flat.length < 6 || flat.length % 2)
      throw new Error(label + '[' + i + '] is not a flat polygon')
    const points = []
    for (let j = 0; j < flat.length; j += 2) {
      const p = flat.slice(j, j + 2)
      point(p, label + '[' + i + ']')
      points.push(p)
    }
    return points
  })
}
const zones = await read(source)
const layers = await read(path.join(root, 'art/maps/foliage.json'))
const ids = Object.keys(zones)
if (!ids.length || ids.some((id) => !validId(id)))
  throw new Error('Zone ids must be lowercase slug identifiers')
const normalized = {}
for (const id of ids) {
  const z = zones[id]
  if (typeof z.name !== 'string' || !z.name.trim()) throw new Error(id + ' needs a name')
  const walk = polygons(z.walk, id + '.walk')
  if (!walk.length) throw new Error(id + ' has no walk regions')
  const water = polygons(z.water, id + '.water')
  point(z.spawn, id + '.spawn')
  for (const group of ['exits', 'spots']) {
    if (!z[group] || typeof z[group] !== 'object' || Array.isArray(z[group]))
      throw new Error(id + '.' + group + ' must be a record')
    for (const [key, p] of Object.entries(z[group])) {
      if (!validId(key)) throw new Error(id + '.' + group + ' has invalid id ' + key)
      point(p, id + '.' + group + '.' + key)
      if (group === 'exits' && (!zones[key] || key === id))
        throw new Error(id + ' has unknown or self exit ' + key)
    }
  }
  normalized[id] = { ...z, walk, water }
}
await fs.mkdir(scratch, { recursive: true })
const stage = await fs.mkdtemp(path.join(scratch, 'run-'))
const bundles = {}
let resized = false
for (const id of ids) {
  const z = normalized[id]
  const original = path.join(root, 'art/originals', id + '.png')
  const meta = await sharp(original).metadata()
  let plate = original
  if (meta.width !== width || meta.height !== height) {
    resized = true
    plate = path.join(stage, id, 'plate.png')
    await fs.mkdir(path.dirname(plate), { recursive: true })
    await sharp(original).resize(width, height, { fit: 'fill' }).png().toFile(plate)
  }
  const folder = path.join(stage, id)
  await fs.mkdir(folder, { recursive: true })
  const arrivals = Object.fromEntries(
    ids.filter((from) => Object.hasOwn(normalized[from].exits, id)).map((from) => [from, 'spawn']),
  )
  const bundle = {
    schema: 'generate2dmap.map_bundle.v2',
    id,
    name: z.name,
    world: { width, height, unit: 'px' },
    layers: [{ name: 'plate', kind: 'image', image: relative(folder, plate), sha256: await hash(plate) }],
    collision: {
      actorRadius: 8,
      ySquash: 0.5,
      walkRegions: z.walk.map((polygon) => ({ polygon })),
      solids: [],
    },
    spawns: [{ id: 'spawn', x: z.spawn[0], y: z.spawn[1] }],
    portals: Object.entries(z.exits).map(([to, [x, y]]) => ({
      id: 'to-' + to,
      to: to + ':spawn',
      circle: [x, y, 4],
      entranceByFrom: arrivals,
      reciprocal: Object.hasOwn(normalized[to].exits, id),
    })),
    interactions: Object.entries(z.spots).map(([key, [x, y]]) => ({ id: key, x, y, reach: 115 })),
  }
  bundles[id] = path.join(folder, 'map-bundle.json')
  await json(bundles[id], bundle)
}
const summary = {
  schema: 'boat.map-tools-report.v1',
  zones: {},
  browserVerification: 'see per-zone preview-qa.json',
}
for (const id of ids) {
  const folder = path.join(stage, id)
  const bundle = bundles[id]
  run('map_bundle', ['validate', '--bundle', bundle, '--report', path.join(folder, 'bundle-qa.json')])
  run('map_nav', [
    'check',
    '--bundle',
    bundle,
    '--output-dir',
    path.join(folder, 'nav'),
    ...ids.filter((other) => other !== id).flatMap((other) => ['--link', bundles[other]]),
  ])
  run('build_scene_preview', [
    '--bundle',
    bundle,
    '--output-dir',
    path.join(folder, 'preview'),
    '--verify',
    '--strict',
    '--max-bytes',
    '64000000',
  ])
  run('export_tiled', [
    'export',
    '--bundle',
    bundle,
    '--output-dir',
    path.join(folder, 'tiled'),
    '--embedded-variant',
  ])
  const document = await read(path.join(folder, 'bundle-qa.json'))
  const nav = await read(path.join(folder, 'nav/nav-report.json'))
  const preview = await read(path.join(folder, 'preview/preview-qa.json'))
  summary.zones[id] = {
    document: document.status,
    navigation: nav.status,
    preview: preview.status,
    browser: preview.verify?.status ?? 'unknown',
    warnings: preview.warnings ?? [],
    exits: Object.keys(zones[id].exits).length,
    interactions: Object.keys(zones[id].spots).length,
  }
}
// Forge copies plates into the Tiled export. Repoint the release at the
// existing plate and retain the Forge copies and QA artifacts in scratch.
async function writeRelease(folder, id, plate) {
  const image = relative(folder, plate)
  const bundle = await read(bundles[id])
  bundle.layers[0].image = image
  const tiledMaps = {}
  for (const filename of ['map.tmj', 'map.embedded.tmj']) {
    const tiled = await read(path.join(stage, id, 'tiled', filename))
    for (const layer of tiled.layers) if (layer.type === 'imagelayer') layer.image = image
    // Water is an annotation. Walk regions remain the sole collision authority,
    // including a bridge that can overlap water.
    if (normalized[id].water.length) {
      const objects = normalized[id].water.map((poly, i) => {
        const [x, y] = poly[0]
        return {
          id: tiled.nextobjectid++,
          name: 'water-' + i,
          type: 'waterRegion',
          x,
          y,
          width: 0,
          height: 0,
          rotation: 0,
          visible: true,
          polygon: poly.map(([px, py]) => ({ x: px - x, y: py - y })),
        }
      })
      tiled.layers.push({
        id: tiled.nextlayerid++,
        name: 'water',
        type: 'objectgroup',
        draworder: 'index',
        visible: false,
        opacity: 1,
        x: 0,
        y: 0,
        objects,
      })
    }
    // Keep front foliage editable independently from the raster plate.
    if (layers[id])
      for (const key of ['accents', 'foreground']) {
        const objects = []
        for (const [i, [art, x, y, size]] of layers[id][key].entries()) {
          const image = path.join(root, 'public/art', art + '.png')
          await fs.access(image)
          point([x, y], id + '.' + key)
          objects.push({
            id: tiled.nextobjectid++,
            name: art,
            type: 'foliage',
            x,
            y,
            visible: true,
            point: true,
            properties: [
              { name: 'image', type: 'file', value: relative(folder, image) },
              { name: 'size', type: 'int', value: size },
              { name: 'depth', type: 'int', value: key === 'foreground' ? 1510 + i : y },
              { name: 'flipX', type: 'bool', value: key === 'foreground' && i % 2 === 0 },
              { name: 'scrollFactor', type: 'float', value: key === 'foreground' ? 0.963 : 1 },
            ],
          })
        }
        tiled.layers.push({
          id: tiled.nextlayerid++,
          name: key,
          type: 'objectgroup',
          draworder: 'index',
          visible: false,
          opacity: 1,
          x: 0,
          y: 0,
          objects,
        })
      }
    tiledMaps[filename] = tiled
  }
  await json(path.join(folder, 'map-bundle.json'), bundle)
  for (const [filename, tiled] of Object.entries(tiledMaps))
    await json(path.join(folder, filename), tiled)
  const releaseBundle = path.join(folder, 'map-bundle.json')
  run('map_bundle', ['validate', '--bundle', releaseBundle])
  for (const filename of Object.keys(tiledMaps)) {
    run('export_tiled', ['verify', '--bundle', releaseBundle, '--map', path.join(folder, filename)])
  }
}
for (const id of ids) {
  const original = path.join(root, 'art/originals', id + '.png')
  const stagedPlate = path.join(stage, id, 'plate.png')
  const plate = await fs.stat(stagedPlate).then(
    () => stagedPlate,
    () => original,
  )
  await writeRelease(path.join(stage, id, 'release'), id, plate)
}
if (publish && resized)
  throw new Error(
    'A plate needed resizing. Staged previews are available, but publishing requires originals at 1536x1024 to avoid duplicating art.',
  )
if (publish) {
  for (const id of ids) {
    await writeRelease(path.join(destination, id), id, path.join(root, 'art/originals', id + '.png'))
  }
}
await json(path.join(stage, 'summary.json'), summary)
console.log(JSON.stringify({ stage: relative(root, stage), published: publish, ...summary }, null, 2))
