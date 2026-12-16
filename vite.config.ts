import { defineConfig } from 'vite'
import { resolve } from 'path'

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@core': resolve(__dirname, 'src/core'),
      '@games': resolve(__dirname, 'src/games'),
      '@components': resolve(__dirname, 'src/components')
    }
  },
  server: {
    port: 3000,
    host: true
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  },
  // Debug logs stay in dev; the production build drops console.log (warnings and errors stay).
  esbuild: {
    pure: command === 'build' ? ['console.log'] : []
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts']
  }
}))
