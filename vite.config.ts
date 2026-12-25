import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import type { Plugin } from 'vite'

// The public Lybi site is static HTML in public/lybi-site/, served at clean
// URLs by Firebase rewrites (firebase.json). Mirror those rewrites in dev so
// /lybi and /lybi/team load the same files instead of the SPA.
const STATIC_PAGES: Record<string, string> = {
  '/lybi': '/lybi-site/index.html',
  '/lybi/team': '/lybi-site/team/index.html',
  '/lybi/immersive': '/lybi-site/immersive/index.html',
  '/lybi/why-lybi': '/lybi-site/why-lybi/index.html',
  '/lybi/cco': '/lybi-site/cco/index.html',
}

function staticPages(): Plugin {
  return {
    name: 'static-pages',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const pathname = (req.url || '').split('?')[0].replace(/\/$/, '')
        if (STATIC_PAGES[pathname]) req.url = STATIC_PAGES[pathname]
        next()
      })
    },
  }
}

// A Lybi build must say which server it talks to. Without VITE_API_URL the
// client falls back to api.ts's default — Aspect's server — and a Lybi site
// built that way loads nothing (2026-12-08: two staging builds from a clean
// worktree had no .env.staging, since it is not in git). Aspect modes untouched.
const LYBI_MODES = ['staging', 'freeda', 'lybi-prod']

function lybiServerGuard(): Plugin {
  return {
    name: 'lybi-server-guard',
    configResolved(config) {
      if (config.command !== 'build' || !LYBI_MODES.includes(config.mode)) return
      const url = config.env.VITE_API_URL || ''
      // .env (in git) says localhost:3000, which api.ts ignores in a build → the Aspect default.
      if (!/^https:\/\//.test(url) || url.includes('aspect-agent-server')) {
        throw new Error(`Lybi build (--mode ${config.mode}) has no Lybi server: VITE_API_URL is "${url}". `
          + `Put .env.${config.mode} next to package.json (it is not in git) and build again.`)
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), staticPages(), lybiServerGuard()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@components': path.resolve(__dirname, './src/components'),
      '@hooks': path.resolve(__dirname, './src/hooks'),
      '@context': path.resolve(__dirname, './src/context'),
      '@services': path.resolve(__dirname, './src/services'),
      '@agents': path.resolve(__dirname, './src/agents'),
      '@styles': path.resolve(__dirname, './src/styles'),
      '@types': path.resolve(__dirname, './src/types'),
      '@utils': path.resolve(__dirname, './src/utils'),
      '@pages': path.resolve(__dirname, './src/pages'),
      // Shared addon descriptors — the JSON files in
      // aspect-agent-server/builder/addons/ are imported by both the
      // server (via require) and the client (via this alias). Single
      // source of truth for default lane / context / outputType /
      // promptTemplate / config across the React UI, the runtime,
      // and Alfred's patch generator.
      '@addons': path.resolve(__dirname, '../aspect-agent-server/builder/addons'),
      // Same one-source-of-truth trick as @addons: a trigger type's
      // descriptor JSON is read by the server AND the client, so the two
      // halves can't drift on names, icons or defaults.
      '@triggers': path.resolve(__dirname, '../aspect-agent-server/builder/triggers'),
      // Same trick, for CODE (task #986): the data protection detectors
      // (builder/protection/detectors.mjs) — the browser runs the exact
      // rules the server gate runs, so the two sides can never disagree.
      '@protection': path.resolve(__dirname, '../aspect-agent-server/builder/protection'),
      // Same trick (board #1072): an agent's voice setting — defaults, checks and
      // the stored form are builder/voice/voiceSettings.mjs, read by both sides.
      '@voice': path.resolve(__dirname, '../aspect-agent-server/builder/voice'),
      // Same trick again, for prose rather than code: the agent-building
      // instructions the "Work with your AI" wizard hands out are the
      // SAME file a developer reads in the server repo. Imported with
      // `?raw` so the wizard can never serve a stale copy of it.
      '@guides': path.resolve(__dirname, '../aspect-agent-server/docs/guides'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Allow imports from the workspace parent so `@addons/...` resolves
    // into the sibling `aspect-agent-server/` package. Vite's default
    // is restricted to the project root.
    fs: {
      allow: ['..'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
