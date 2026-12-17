import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const PUBLIC_TEXTURES = {
  '/garden/atlas.webp': { mime: 'image/webp', width: null },
  '/night/daynight-atlas.png': { mime: 'image/png', width: 768 },
  '/night/night-atlas.png': { mime: 'image/png', width: 512 },
}

function readTextureBase64(urlPath, width) {
  const filePath = path.resolve(process.cwd(), 'public', urlPath.slice(1))
  if (!width) return fs.readFileSync(filePath).toString('base64')
  const tmpOut = path.join(os.tmpdir(), `her-garden-${width}-${path.basename(urlPath)}`)
  try {
    execFileSync('sips', ['--resampleWidth', String(width), filePath, '--out', tmpOut], { stdio: 'ignore' })
    const b64 = fs.readFileSync(tmpOut).toString('base64')
    fs.unlinkSync(tmpOut)
    return b64
  } catch {
    return fs.readFileSync(filePath).toString('base64')
  }
}

/** Optimizes fonts and inlines resized public textures for a compact standalone `dist-single/index.html`. */
function compactSingleAssets() {
  return {
    name: 'compact-single-assets',
    enforce: 'pre',
    transform(code, id) {
      if (id.includes('/@fontsource/') && id.endsWith('.css')) {
        const latin = code.match(/\/\*\s*[^*]*-latin-\d+-[^*]*\*\/\s*@font-face\s*\{[^}]*\}/g)
        if (!latin) return null
        const slim = latin
          .join('\n')
          .replace(/,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/g, '')
        return { code: slim, map: null }
      }
      if (!id.includes('/src/')) return null
      let out = code
      let changed = false
      for (const [urlPath, { mime, width }] of Object.entries(PUBLIC_TEXTURES)) {
        for (const q of ["'", '"']) {
          const quoted = `${q}${urlPath}${q}`
          if (!out.includes(quoted)) continue
          const b64 = readTextureBase64(urlPath, width)
          out = out.replaceAll(quoted, `${q}data:${mime};base64,${b64}${q}`)
          changed = true
        }
      }
      return changed ? { code: out, map: null } : null
    },
  }
}

// `npm run build:single` -> one compact self-contained HTML file (Latin woff2 fonts & textures inlined)
export default defineConfig(({ mode }) => ({
  publicDir: mode === 'single' ? false : 'public',
  plugins: [react(), ...(mode === 'single' ? [compactSingleAssets(), viteSingleFile()] : [])],
  build: { assetsInlineLimit: mode === 'single' ? 100_000_000 : 4096 },
}))
