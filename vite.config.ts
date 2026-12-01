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

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), staticPages()],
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
