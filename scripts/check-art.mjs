import fs from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const json = (f) => JSON.parse(fs.readFileSync(f))
const manifest = json('art/manifest.json')
const digest = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex')
for (const [file, m] of Object.entries(manifest.masters)) {
  const source = 'art/originals/' + file
  assert.equal(digest(source), m.sha256, file)
  assert(fs.readFileSync('art/' + m.prompt, 'utf8').trim().length > 20, m.prompt)
  if (m.boxes) {
    const boxes = json('art/' + m.boxes)
    assert.equal(boxes.source.sha256, m.sha256)
    assert.deepEqual(
      boxes.items.map((p) => p.id),
      manifest.cuts[file.replace('.png', '')] ?? manifest.props[file.replace('.png', '')],
    )
  }
}
for (const [file, hash] of Object.entries(manifest.runtime))
  assert.equal(digest('public/art/' + file), hash, file)
for (const [file, m] of Object.entries(manifest.audio))
  assert.equal(digest('public/audio/' + file), m.sha256, file)
for (const name of Object.values(manifest.props).flat()) {
  assert(manifest.runtime[name + '.png'])
  const data = await sharp('public/art/' + name + '.png').metadata()
  assert(data.hasAlpha, name)
}
for (const zone of [...manifest.zones, ...manifest.cinematic]) {
  const { width, height } = await sharp('public/art/' + zone + '.png').metadata()
  assert.deepEqual([width, height], manifest.terrain, zone)
}
for (const zone of manifest.zones) {
  for (const file of ['map.tmj', 'map.embedded.tmj', 'map-bundle.json'])
    assert(json('art/tiled/' + zone + '/' + file))
}
const {
  frame: [w, h],
  anchor,
  order,
  rowMajor,
} = manifest.heroes
let total = 0
for (let n = 0; n < order.length; n++) {
  const { data, info } = await sharp('public/art/hero' + n + '.png')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.deepEqual([info.width, info.height], [w * 3, h * 4])
  for (const [f, pose] of rowMajor.entries()) {
    let top = h,
      bottom = 0,
      left = w,
      right = 0
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const index = ((Math.floor(f / 3) * h + y) * info.width + (f % 3) * w + x) * 4 + 3
        if (!data[index]) continue
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
        left = Math.min(left, x)
        right = Math.max(right, x)
      }
    assert(bottom === anchor[1] - 1 && top > 0 && left > 0 && right < w - 1, order[n] + ' ' + pose)
    if (f < 9) assert.equal(bottom - top + 1, manifest.heroes.height)
    total++
  }
}
// Validate the actual packed atlases, not just the layout values.
const duel = json('art/duel.json')
assert.deepEqual(duel, manifest.duel)
for (const plate of [duel.stage, duel.tall]) {
  const image = await sharp('public/art/' + plate.key + '.png').metadata()
  assert.deepEqual([image.width, image.height], [plate.width, plate.height], plate.key)
  assert(plate.floor > 0 && plate.floor < 1)
}
for (const [i, hero] of order.entries()) {
  const pic = await sharp('public/art/pose' + i + '.png').metadata()
  assert(pic.hasAlpha && pic.height === 404, hero + ' portrait')
}
assert.deepEqual(Object.keys(duel.hero.pivots), order)
const atlas = await sharp('public/art/atlas.webp').metadata()
assert.equal(atlas.width / atlas.height, 5 / 4)
let verifiedCels = 0
async function sheet(name, w, h, labels, feet) {
  const { data, info } = await sharp('public/art/' + name + '.webp')
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.deepEqual([info.width, info.height], [w * 3, h * 2], name)
  assert.equal(labels.length, 6)
  for (const [i, label] of labels.entries()) {
    let bottom = 0,
      solid = 0
    const id = name + '/' + label
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const alpha = data[(y + Math.floor(i / 3) * h) * info.width + x + (i % 3) * w]
        if (alpha < 60) continue
        assert(x > 0 && x < w - 1 && y > 0 && y < h - 1, id + ' touches an adjacent cel')
        solid++
        bottom = y
      }
    assert(solid > w * h * 0.02, id + ' missing')
    if (feet) assert(Math.abs(bottom + 1 - feet) <= 1, id + ' is misaligned')
    verifiedCels++
  }
}
for (const group of [duel.hero, duel.guardian]) {
  for (const [name, pivots] of Object.entries(group.pivots)) {
    assert.equal(pivots.length, group.order.length)
    await sheet(
      name === 'brindle' ? name : 'duel-' + name,
      group.width,
      group.height,
      group.order,
      group.feet,
    )
  }
}
for (const key of ['skills', 'currents'])
  await sheet(key, duel.effects.size, duel.effects.size, duel.effects[key])
console.log(
  'Verified ' +
    Object.keys(manifest.masters).length +
    ' masters, ' +
    total +
    ' registered poses, ' +
    verifiedCels +
    ' duel cels, ' +
    Object.values(manifest.props).flat().length +
    ' props, ' +
    manifest.zones.length +
    ' maps and ' +
    Object.keys(manifest.audio).length +
    ' audio files.',
)
