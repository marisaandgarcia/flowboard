import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Tests run in jsdom with Supabase replaced by an in-memory fake (src/test/setup.ts),
// so they never reach the real database.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
    clearMocks: true,
  },
})
