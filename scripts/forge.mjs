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
  ford: ['ford'],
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
    '159',
    '--outline',
    '#241a32',
    '--colors',
    '112',
    '--canvas',
    '204x204',
    '--canvas-anchor',
    '102,186',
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
  await sharp({ create: { width: 204 * 3, height: 204 * 4, channels: 4, background: '#00000000' } })
    .composite(
      await Promise.all(
        items.map(async (f, k) => {
          // Forge rounds the top or sole of some frames outwards by one pixel.
          // Resample only that extra row before registering to the boot line.
          const frame = dest + '/frames/' + f
          const a = await sharp(frame).extractChannel('alpha').raw().toBuffer()
          const top = Math.floor(a.findIndex((v) => v > 0) / 204)
          const bottom = Math.floor(a.findLastIndex((v) => v > 0) / 204)
          const height = bottom - top + 1
          if (Math.abs(height - 159) > 1) throw Error('Unexpected walk height ' + name + ' ' + f)
          const input = await sharp(frame)
            .extract({ left: 0, top, width: 204, height })
            .resize(204, 159, { fit: 'fill', kernel: 'nearest' })
            .png()
            .toBuffer()
          return { input, left: (k % 3) * 204, top: Math.floor(k / 3) * 204 + 27 }
        }),
      ),
    )
    .png({ palette: true })
    .toFile(out + 'hero' + i + '.png')
}
const duel = json('art/duel.json')
const cuts = {
  cast: names,
  currents: duel.effects.currents,
  skills: duel.effects.skills,
  brindle: duel.guardian.order,
  ...Object.fromEntries(names.map((n) => ['duel-' + n, duel.hero.order])),
}
for (const [name, labels] of Object.entries({ ...props, ...cuts })) {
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
    name === 'duel-dahlia' ? '114' : '42',
    '--alpha-hygiene',
    'both',
    '--art-source',
    'host_image',
    '--component-padding',
    '2',
    '--output-dir',
    dest,
  )
  const pack = json(dest + '/prop-pack.json')
  qa(name + '.png', pack.qa || {})
  if (pack.accepted.length !== labels.length || pack.qa.status === 'fail')
    throw Error('Invalid cutout pack: ' + name)
  if (name === 'cast') {
    for (const [i, label] of names.entries())
      await sharp(dest + '/' + label + '/prop.png')
        .resize({ height: 404 })
        .png({ palette: true, colours: 224, dither: 0.18 })
        .toFile(out + 'pose' + i + '.png')
    continue
  }
  if (name === 'skills' || name === 'currents') {
    const wh = duel.effects.size
    const cells = await Promise.all(
      pack.accepted.map(async (item, i) => {
        const input = await sharp(dest + '/' + item.image)
          .resize(wh, wh, { fit: 'contain', background: '#00000000' })
          .png()
          .toBuffer()
        return { input, left: (i % 3) * wh, top: Math.floor(i / 3) * wh }
      }),
    )
    await sharp({ create: { width: wh * 3, height: wh * 2, channels: 4, background: '#00000000' } })
      .composite(cells)
      .webp({ quality: 93, alphaQuality: 100 })
      .toFile(out + name + '.webp')
    continue
  }
  if (name in cuts) {
    const actor = name.replace('duel-', '')
    const { width, height, scale, feet, pivots } = actor === 'brindle' ? duel.guardian : duel.hero
    const cells = await Promise.all(
      pack.accepted.map(async (item, i) => {
        const { data, info } = await sharp(dest + '/' + item.image)
          .resize(Math.round(item.output_size[0] * scale))
          .webp({ lossless: true })
          .toBuffer({ resolveWithObject: true })
        // Align the centre of each stance, independent of the extent of a
        // cloak, weapon, tail or outstretched hand. All boot soles share a line.
        const x = Math.round(width / 2 - (pivots[actor][i] - item.source_rect[0]) * scale)
        const y = feet - Math.round(item.anchor_px[1] * scale)
        if (x < 1 || x + info.width >= width || y < 1 || y + info.height >= height)
          throw Error(name + ' ' + item.label + ' overflows its frame')
        return { input: data, left: x + (i % 3) * width, top: y + Math.floor(i / 3) * height }
      }),
    )
    await sharp({
      create: { width: width * 3, height: height * 2, channels: 4, background: '#00000000' },
    })
      .composite(cells)
      .webp({ quality: 95, alphaQuality: 100, effort: 5 })
      .toFile(out + name + '.webp')
    continue
  }
  for (const label of labels) {
    const size =
      name === 'ford'
        ? 340
        : name === 'canopy'
          ? 176
          : ['plank', 'log'].includes(label)
            ? 132
            : ['otter', 'wave', 'boat', 'raft'].includes(label)
              ? 106
              : 66
    await sharp(dest + '/' + label + '/prop.png')
      .resize(size, size, { fit: 'inside' })
      .png({ palette: true, colours: name === 'ford' ? 108 : 64, dither: 0 })
      .toFile(out + label + '.png')
  }
}
for (const name of [...zones, 'arena', 'passage', 'duel', 'duel-tall']) {
  if (!want(name)) continue
  console.log(name)
  const dest = dir + '/' + name
  exp(
    'generate2dmap/scripts/hibit_plate',
    'plate',
    '--input',
    src(name),
    '--size',
    name === 'duel'
      ? duel.stage.width + 'x' + duel.stage.height
      : name === 'duel-tall'
        ? duel.tall.width + 'x' + duel.tall.height
        : '768x512',
    '--colors',
    name.startsWith('duel') ? '224' : '104',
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
if (want('atlas'))
  await sharp(src('atlas'))
    .resize(1260, 1008)
    .webp({ quality: 91 })
    .toFile(out + 'atlas.webp')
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
if (want('arrival') || want('invitation')) {
  // The social preview uses the same local typeface and artwork as the game.
  const { chromium } = await import('@playwright/test')
  const data = (file, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
    const style = fs
      .readFileSync('src/ui/title.css', 'utf8')
      .replaceAll(/\/art\/(\w+)\.png/g, (_, id) => data(out + id + '.png', 'image/png'))
    const family = data(
      'node_modules/@fontsource-variable/alegreya/files/alegreya-latin-wght-normal.woff2',
      'font/woff2',
    )
    await page.setContent(`<!doctype html><html><head><style>
       @font-face{font-family:'Alegreya Variable';font-weight:400 900;src:url('${family}')}
       *{box-sizing:border-box;margin:0}
       html{font-size:17px}
       .titleScene{height:100vh}
       ${style}
     </style></head><body><main class="titleScene">
       <div class="forestCover"></div><div class="wordmark">
         <h1>The Boat<br>That Came Back</h1>
       </div>
     </main></body></html>`)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ type: 'jpeg', quality: 94, path: out + 'invitation.jpg' })
  } finally {
    await browser.close()
  }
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
  duel,
  cuts,
  heroes: { order: names, frame: [204, 204], height: 159, anchor: [102, 186], rowMajor: frameNames },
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
