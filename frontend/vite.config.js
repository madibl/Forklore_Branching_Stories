import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.js',
    // The CI runner is slow, and the default 5 seconds made unchanged tests fail at random
    testTimeout: 20000,
    // Tests expect relative /api URLs; a VITE_API_BASE_URL set for deploys (e.g. a CI variable) must not leak in
    env: { VITE_API_BASE_URL: '' },
  }
})
