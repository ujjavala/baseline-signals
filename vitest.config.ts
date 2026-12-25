import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __VERCEL_DEPLOYMENT__: 'false' },
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'] },
})
