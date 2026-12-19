import { defineConfig } from 'vite';

// Kort commit-hash visas i spelet så att man ser vilken version som laddats på telefonen.
const commit = (process.env.GITHUB_SHA ?? 'lokal').slice(0, 7);

export default defineConfig({
  // GitHub Pages serverar sidan under /mobile-rts/
  base: process.env.GITHUB_ACTIONS ? '/mobile-rts/' : '/',
  define: {
    __BUILD_ID__: JSON.stringify(commit),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
});
