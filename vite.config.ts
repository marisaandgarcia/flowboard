import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const supabaseUrl = loadEnv(mode, process.cwd(), '').VITE_SUPABASE_URL

  return {
    plugins: [
      react(),
      // Production builds only (dev tooling needs inline scripts): restrict what the page may load or call.
      {
        name: 'flowboard-csp',
        apply: 'build' as const,
        transformIndexHtml() {
          if (!supabaseUrl) return []
          const host = new URL(supabaseUrl).host
          const csp = [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src https://fonts.gstatic.com",
            `img-src 'self' data: blob: https://${host}`,
            `connect-src 'self' https://${host} wss://${host}`,
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
          ].join('; ')
          return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' as const }]
        },
      },
    ],
  }
})
