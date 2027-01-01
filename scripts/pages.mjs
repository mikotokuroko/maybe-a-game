// Keep the deployment binding (including the D1 UUID) outside the asset tree.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync, cpSync, renameSync, existsSync } from 'node:fs'
const live = JSON.parse(readFileSync('wrangler.live.jsonc', 'utf8'))
if (
  live.workers_dev !== false ||
  live.name !== 'the-boat-that-came-back' ||
  !live.d1_databases[0].database_id ||
  live.d1_databases[0].database_id.startsWith('00000000-')
)
  throw Error('Check private D1 binding')
const base = '.studio/pages',
  out = base + '/site'
if (existsSync(out)) renameSync(out, base + '/previous-' + Date.now())
mkdirSync(out, { recursive: true })
cpSync('dist', out, { recursive: true })
await build({
  entryPoints: ['worker/pages.ts'],
  target: 'es2022',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  minify: true,
  outfile: out + '/_worker.js',
})
writeFileSync(out + '/_routes.json', JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }))
writeFileSync(
  base + '/wrangler.jsonc',
  JSON.stringify(
    {
      name: live.name,
      compatibility_date: live.compatibility_date,
      pages_build_output_dir: './site',
      d1_databases: live.d1_databases.map(({ binding, database_name, database_id }) => ({
        binding,
        database_name,
        database_id,
      })),
    },
    null,
    2,
  ),
)
