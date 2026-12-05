import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const supabaseUrl = env.VITE_SUPABASE_URL
  // The public address of the deployed site, e.g. https://flowboard.example.com (optional).
  const siteUrl = env.VITE_SITE_URL?.replace(/\/+$/, '')

  return {
    plugins: [
      react(),
      // Social previews and the canonical link need an absolute URL, so they are only added once
      // the site's address is known (VITE_SITE_URL). Until then the page carries no broken tags.
      {
        name: 'flowboard-site-meta',
        transformIndexHtml() {
          if (!siteUrl) return []
          const meta = (attrs: Record<string, string>) => ({ tag: 'meta', attrs, injectTo: 'head' as const })
          return [
            { tag: 'link', attrs: { rel: 'canonical', href: `${siteUrl}/` }, injectTo: 'head' as const },
            meta({ property: 'og:url', content: `${siteUrl}/` }),
            meta({ property: 'og:image', content: `${siteUrl}/og-image.png` }),
            meta({ property: 'og:image:width', content: '1200' }),
            meta({ property: 'og:image:height', content: '630' }),
            meta({ property: 'og:image:alt', content: 'Flowboard: catch everything, do three things.' }),
            meta({ name: 'twitter:card', content: 'summary_large_image' }),
            meta({ name: 'twitter:image', content: `${siteUrl}/og-image.png` }),
          ]
        },
      },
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
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self' data:",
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
