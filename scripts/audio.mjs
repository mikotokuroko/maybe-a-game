import { execFileSync } from 'node:child_process'
import ffmpeg from '@ffmpeg-installer/ffmpeg'
import { spawnSync } from 'node:child_process'
const clips = {
  score: ['score', 0, 87, -3],
  woods: ['woods', 0, 30, -5],
  spring: ['spring', 2.2, 39.8, -3],
  chirp: ['foley', 12.51, 0.72, -5],
  step: ['foley', 1.44, 0.55, -9],
  rustle: ['foley', 6.47, 1.83, -7],
  ping: ['bell', 0, 1.7, -6],
  splash: ['splash', 0, 1.8, -6],
  bow: ['duet', 0, 0.42, -5],
  lyre: ['duet', 1.86, 1.42, -8],
  ice: ['duet', 5.94, 1.18, -9],
  slash: ['duet', 8.43, 0.61, -7],
}
for (const [key, [src, start, len, desired]] of Object.entries(clips)) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) continue
  const input = ['-ss', String(start), '-t', String(len), '-i', '.studio/audio/' + src + '.wav']
  const res = spawnSync(ffmpeg.path, [...input, '-af', 'volumedetect', '-f', 'null', '-'], {
    encoding: 'utf8',
  })
  const peak = Number(res.stderr.match(/max_volume: ([-.0-9]+)/)[1])
  const fade = len < 3 ? 0.045 : 0.4
  execFileSync(ffmpeg.path, [
    '-y',
    '-v',
    'error',
    ...input,
    '-af',
    'volume=' +
      (desired - peak) +
      'dB,afade=t=in:d=' +
      (len < 3 ? 0.006 : 0.12) +
      ',afade=t=out:st=' +
      (len - fade) +
      ':d=' +
      fade,
    '-map_metadata',
    '-1',
    '-ar',
    '44100',
    '-codec:a',
    'libmp3lame',
    '-q:a',
    len < 3 ? '3' : '4',
    'public/audio/' + key + '.mp3',
  ])
  execFileSync(ffmpeg.path, ['-v', 'error', '-i', 'public/audio/' + key + '.mp3', '-f', 'null', '-'])
  console.log(key, 'decoded', len, 's', peak, 'dB →', desired, 'dB')
}
