import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __VERCEL_DEPLOYMENT__: JSON.stringify(process.env.VERCEL === '1'),
  },
  server: { proxy: { '/api': 'http://127.0.0.1:4174' } },
  build: {
    rollupOptions: {
      onwarn(warning, defaultHandler) {
        // Zod 4.6.7 ships misplaced PURE annotations; Rollup safely drops those comments.
        // Keep every other warning visible so new build issues are not hidden.
        if (warning.code === 'INVALID_ANNOTATION' && /(?:^|\/)node_modules\/zod\//.test(warning.id ?? '')) return
        defaultHandler(warning)
      },
    },
  },
})
