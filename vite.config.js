import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative paths, so the built game works on Cloudflare, itch.io or any sub-folder
  server: { port: 5173 },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  // Prepared before the first page load. Add any new three/addons import here, or the page reloads itself mid-game once.
  optimizeDeps: {
    include: [
      'three',
      'three/addons/loaders/GLTFLoader.js',
      'three/addons/libs/meshopt_decoder.module.js',
      'three/addons/utils/SkeletonUtils.js',
    ],
  },
});
