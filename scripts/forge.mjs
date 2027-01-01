// Rebuild from the adopted ImageGen masters. All Forge calls run in the project root.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { createHash } from 'node:crypto'
import os from 'node:os'
import sharp from 'sharp'
const base = path.join(os.homedir(), '.codex')
const python = path.join(base, 'venvs/agent-sprite-forge/bin/python')
const forge =
  process.env.FORGE_SKILLS ||
  path.join(base, 'plugins/cache/agent-sprite-forge/agent-sprite-forge/1.2.2/skills')
fs.mkdirSync('.studio', { recursive: true })
const dir = fs.mkdtempSync('.studio/render-')
const out = 'public/art/'
const selected = process.argv.slice(2)
const want = (n) => !selected.length || selected.includes(n)
const hash = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const exp = (name, ...args) =>
  execFileSync(python, [path.join(forge, name + '.py'), ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
const src = (n) => 'art/originals/' + n + '.png'
const json = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const reports = {}
const frameNames = [
  'stand-south',
  'south-a',
  'south-b',
  'stand-north',
  'north-a',
  'north-b',
  'stand-east',
  'east-a',
  'east-b',
  'reach',
  'cheer',
  'seat',
]
const names = ['fern', 'dahlia', 'iris', 'rowan', 'clover', 'aster']
const props = {
  riverfolk: [
    'spirit',
    'bound',
    'shy',
    'boat',
    'otter',
    'wave',
    'frog',
    'mice',
    'moth',
    'wings',
    'fairy',
    'snail',
  ],
  things: [
    'drawing',
    'pebbles',
    'crown',
    'ribbon',
    'bottle',
    'berries',
    'finch',
    'letter',
    'apple',
    'kite',
    'bell',
    'plank',
  ],
  blooms: [
    'moonflower',
    'waterlily',
    'bellflower',
    'starbloom',
    'bud',
    'pad',
    'turtle',
    'stone',
    'light',
    'butterfly',
    'leaves',
    'raft',
  ],
  canopy: [
    'tree',
    'cherry',
    'sign',
    'log',
    'fernrock',
    'clump',
    'mushrooms',
    'irisrock',
    'branch',
    'willow',
    'wisteria',
    'teal',
  ],
}
const zones = Object.keys(json('art/maps/world.json'))
console.log(dir)
const qa = (file, record) => {
  reports[file] = record.checks?.filter((c) => ['warn', 'fail'].includes(c.status)) || []
  if (reports[file].length) console.log(file, JSON.stringify(reports[file]))
}
for (const [i, name] of names.entries()) {
  if (!want(name)) continue
  console.log(name)
  const dest = dir + '/' + name,
    reg = dest + '-reg',
    frames = dest + '-frames'
  exp(
    'generate2dsprite/scripts/generate2dsprite',
    'process',
    '--input',
    src(name),
    '--target',
    'asset',
    '--mode',
    'sheet',
    '--rows',
    '4',
    '--cols',
    '3',
    '--cell-size',
    '384',
    '--fit-scale',
    '0.82',
    '--anchor-mode',
    'bbox',
    '--align',
    'feet',
    '--background-mode',
    'native_alpha',
    '--alpha-floor',
    '44',
    '--output-dir',
    reg,
  )
  qa(name + '.png', json(reg + '/pipeline-meta.json').qa)
  fs.mkdirSync(frames)
  for (let k = 1; k <= 12; k++)
    fs.copyFileSync(reg + '/sheet-' + k + '.png', frames + '/' + String(k).padStart(2, '0') + '.png')
  exp(
    'video2dsprite/scripts/finish_frames',
    'hibit',
    '--frames',
    frames,
    '--target-height',
    '53',
    '--outline',
    '#241a32',
    '--colors',
    '28',
    '--canvas',
    '68x68',
    '--canvas-anchor',
    '34,62',
    '--loop-policy',
    'oneshot',
    '--output-dir',
    dest,
  )
  qa(name + '-pixel', json(dest + '/finish.json').qa)
  const items = fs
    .readdirSync(dest + '/frames')
    .filter((f) => f.endsWith('.png'))
    .sort()
  if (items.length !== 12) throw Error('Missing character frame')
  await sharp({ create: { width: 68 * 3, height: 68 * 4, channels: 4, background: '#00000000' } })
    .composite(
      items.map((f, k) => ({
        input: dest + '/frames/' + f,
        left: (k % 3) * 68,
        top: Math.floor(k / 3) * 68,
      })),
    )
    .png({ palette: true })
    .toFile(out + 'hero' + i + '.png')
  await sharp(dest + '/frames/' + items[0])
    .png()
    .toFile(out + 'pose' + i + '.png')
}
for (const [name, labels] of Object.entries(props)) {
  if (!want(name)) continue
  console.log(name)
  const dest = dir + '/' + name
  exp(
    'generate2dmap/scripts/extract_prop_pack',
    '--input',
    src(name),
    '--boxes-file',
    'art/boxes/' + name + '.json',
    '--component-mode',
    'all',
    '--background-mode',
    'native_alpha',
    '--alpha-floor',
    '42',
    '--alpha-hygiene',
    'both',
    '--art-source',
    'host_image',
    '--component-padding',
    '2',
    '--output-dir',
    dest,
  )
  qa(name + '.png', json(dest + '/prop-pack.json').qa || {})
  for (const label of labels) {
    const size =
      name === 'canopy'
        ? 176
        : ['plank', 'log'].includes(label)
          ? 132
          : ['otter', 'wave', 'boat', 'raft'].includes(label)
            ? 106
            : 66
    await sharp(dest + '/' + label + '/prop.png')
      .resize(size, size, { fit: 'inside' })
      .png({ palette: true, colours: 64, dither: 0 })
      .toFile(out + label + '.png')
  }
}
for (const name of [...zones, 'arena', 'passage']) {
  if (!want(name)) continue
  console.log(name)
  const dest = dir + '/' + name
  exp(
    'generate2dmap/scripts/hibit_plate',
    'plate',
    '--input',
    src(name),
    '--size',
    '768x512',
    '--colors',
    '104',
    '--smooth',
    '0',
    '--preview-scale',
    '2',
    '--output-dir',
    dest,
  )
  qa(name + '.png', json(dest + '/plate.json').qa)
  await sharp(dest + '/plate.png')
    .png({ palette: true, dither: 0 })
    .toFile(out + name + '.png')
}
if (want('portrait'))
  await sharp(src('portrait'))
    .resize(900)
    .webp({ quality: 91 })
    .toFile(out + 'portrait.webp')
if (want('cover'))
  await sharp(src('cover'))
    .resize(1420)
    .webp({ quality: 91 })
    .toFile(out + 'cover.webp')
if (want('title') && fs.existsSync(src('title')))
  await sharp(src('title'))
    .resize(1152)
    .webp({ quality: 95, alphaQuality: 99 })
    .toFile(out + 'title.webp')
if (want('cover') || want('title') || want('invitation')) {
  const title = await sharp(src('title')).resize(535).png().toBuffer()
  await sharp(src('cover'))
    .resize(1200, 630)
    .composite([{ input: title, left: 55, top: 114 }])
    .jpeg({ quality: 92 })
    .toFile(out + 'invitation.jpg')
}
const manifest = {
  source: 'host_image',
  model: 'built-in ImageGen, version not supplied',
  estimateUsd: null,
  forge: '1.2.2',
  world: [1536, 1024],
  terrain: [768, 512],
  zones,
  cinematic: ['arena', 'passage'],
  heroes: { order: names, frame: [68, 68], anchor: [34, 62], rowMajor: frameNames },
  props,
  masters: {},
  runtime: {},
  audio: {},
}
for (const entry of fs
  .readdirSync('art/originals')
  .filter((n) => n.endsWith('.png'))
  .sort()) {
  const file = 'art/originals/' + entry
  const m = await sharp(file).metadata()
  const id = entry.replace('.png', '')
  const boxes = 'boxes/' + id + '.json'
  manifest.masters[entry] = {
    art_source: 'host_image',
    sha256: hash(file),
    width: m.width,
    height: m.height,
    prompt: 'prompts/' + id + '.txt',
    ...(fs.existsSync('art/' + boxes) ? { boxes } : {}),
    ...(names.includes(id) ? { design: 'cast.png' } : {}),
  }
}
for (const entry of fs
  .readdirSync(out)
  .filter((n) => /\.(png|webp|jpg)$/.test(n))
  .sort())
  manifest.runtime[entry] = hash(out + entry)
for (const entry of fs
  .readdirSync('public/audio')
  .filter((n) => n.endsWith('.mp3'))
  .sort())
  manifest.audio[entry] = { source: 'Sound', sha256: hash('public/audio/' + entry) }
fs.writeFileSync('art/manifest.json', JSON.stringify(manifest, null, 2) + '\n')
fs.writeFileSync(dir + '/warnings.json', JSON.stringify(reports, null, 2))
