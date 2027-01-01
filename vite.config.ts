import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import manifest from './art/manifest.json' with { type: 'json' }

// One lazy, content-hashed chunk instead of a request per prop and pose.
// Keep the individual export files available to Tiled and other projects.
function riverSprites(): Plugin {
  const id = 'virtual:river-sprites'
  return {
    name: 'river-sprites',
    transformIndexHtml(_html, ctx) {
      // The first playable frame needs both dynamic chunks. Let the browser
      // request them while the smaller title menu is becoming interactive.
      return Object.values(ctx.bundle ?? {}).flatMap((file) =>
        file.type === 'chunk' && file.isDynamicEntry
          ? [
              {
                tag: 'link',
                attrs: {
                  rel: 'modulepreload',
                  href: '/' + file.fileName,
                  crossorigin: 'anonymous',
                  fetchpriority: 'low',
                },
              },
            ]
          : [],
      )
    },
    resolveId(name) {
      if (name === id) return '\0' + id
    },
    load(name) {
      if (name !== '\0' + id) return
      const actors = manifest.heroes.order.flatMap((_, i) => ['hero' + i, 'pose' + i])
      const names = [...Object.values(manifest.props).flat(), ...actors]
      const sprites = names.map((key) => {
        const file = resolve('public/art', key + '.png')
        this.addWatchFile(file)
        return [key, 'data:image/png;base64,' + readFileSync(file).toString('base64')]
      })
      return 'export default ' + JSON.stringify(Object.fromEntries(sprites))
    },
  }
}
export default defineConfig({
  plugins: [react(), tailwindcss(), riverSprites()],
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  test: { include: ['tests/**/*.test.ts'] },
  build: { chunkSizeWarningLimit: 1650, target: 'es2022' },
})
