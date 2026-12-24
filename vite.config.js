import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: ['index.html', 'resume.html', '404.html', 'doom.html'],
    },
  },
  server: { port: 4178, strictPort: false },
});
