import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base, so the built site works from any address, including a GitHub Pages sub-folder.
// Hold the first paint until the page is drawn. Needed for the animation between tabs.
const drawFirst = { name: 'draw-first', transformIndexHtml: { order: 'post', handler: (html) => html.replace('<script type="module"', '<script type="module" blocking="render"') } }

export default defineConfig({
  base: './',
  plugins: [react(), drawFirst],
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: { home: 'index.html', supplySignal: 'supply-signal/index.html' } },
  },
})
