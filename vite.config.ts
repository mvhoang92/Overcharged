import { defineConfig } from 'vite';

export default defineConfig({
  server: { host: true },
  build: {
    rollupOptions: { input: ['index.html', 'legacy.html', 'map1.html', 'bep-xanh.html', 'docs/concepts/bep-xanh-preview.html'] },
  },
});
