// Locks in the SEO / sharing / privacy-of-search fixes for the page shell and repo files.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const doc = new DOMParser().parseFromString(read('index.html'), 'text/html')
const meta = (sel: string) => doc.querySelector(`meta[${sel}]`)?.getAttribute('content') ?? null

function pngSize(path: string): [number, number] {
  const b = readFileSync(join(root, path))
  expect(b.subarray(1, 4).toString()).toBe('PNG')
  return [b.readUInt32BE(16), b.readUInt32BE(20)]
}

describe('page head', () => {
  it('has a language, charset, viewport that allows zoom, and a descriptive title', () => {
    expect(doc.documentElement.lang).toBe('en')
    expect(doc.querySelector('meta[charset]')).toBeTruthy()
    expect(meta('name="viewport"')).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/)
    expect(doc.title.length).toBeGreaterThan(15)
    expect(doc.title).toContain('Flowboard')
  })

  it('has a meta description of a sensible length', () => {
    const d = meta('name="description"')!
    expect(d.length).toBeGreaterThanOrEqual(70)
    expect(d.length).toBeLessThanOrEqual(160)
    expect(d).toMatch(/creative ADHD mind/)
    expect(d).not.toMatch(/\bcalm\b/i)
  })

  it('asks search engines not to index the private app', () => {
    expect(meta('name="robots"')).toMatch(/noindex/)
    expect(meta('name="robots"')).toMatch(/nofollow/)
  })

  it('sets Open Graph and Twitter text for link previews', () => {
    expect(meta('property="og:type"')).toBe('website')
    expect(meta('property="og:site_name"')).toBe('Flowboard')
    expect(meta('property="og:title"')).toBe(doc.title)
    expect(meta('property="og:description"')).toMatch(/creative ADHD mind/)
    expect(meta('name="twitter:title"')).toBe(doc.title)
    expect(meta('name="twitter:description"')).toBeTruthy()
  })

  it('has theme colours for light and dark', () => {
    const colors = [...doc.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('media'))
    expect(colors).toEqual(['(prefers-color-scheme: light)', '(prefers-color-scheme: dark)'])
  })

  it('gives non-JavaScript visitors a message', () => {
    expect(doc.querySelector('noscript')?.textContent).toMatch(/javascript/i)
  })

  it('does not load anything from Google Fonts (fonts are bundled)', () => {
    expect(read('index.html')).not.toMatch(/fonts\.(googleapis|gstatic)\.com/)
    const main = read('src/main.tsx')
    for (const f of ['dm-sans/latin-400', 'dm-sans/latin-600', 'dm-sans/latin-700', 'bricolage-grotesque/latin-600', 'bricolage-grotesque/latin-800']) {
      expect(main).toContain(`@fontsource/${f}.css`)
    }
  })

  it('leaves the absolute-URL tags out until VITE_SITE_URL is set', () => {
    for (const sel of ['link[rel="canonical"]', 'meta[property="og:url"]', 'meta[property="og:image"]', 'meta[name="twitter:image"]', 'meta[name="twitter:card"]']) {
      expect(doc.querySelector(sel), sel).toBeNull()
    }
    expect(read('.env.example')).toContain('VITE_SITE_URL')
  })
})

describe('icons and images', () => {
  it('links the favicon and a home-screen icon that exist', () => {
    expect(doc.querySelector('link[rel="icon"]')?.getAttribute('href')).toBe('/favicon.svg')
    expect(doc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe('/apple-touch-icon.png')
    expect(existsSync(join(root, 'public/favicon.svg'))).toBe(true)
    expect(pngSize('public/apple-touch-icon.png')).toEqual([180, 180])
  })

  it('ships a 1200x630 share image', () => {
    expect(pngSize('public/og-image.png')).toEqual([1200, 630])
  })

  it('no longer uses the Vite template logo or ships its unused icon sheet', () => {
    expect(read('public/favicon.svg')).not.toMatch(/863bff/i)
    expect(existsSync(join(root, 'public/icons.svg'))).toBe(false)
  })
})

describe('robots.txt', () => {
  const text = read('public/robots.txt')
  const groups = text
    .split(/\n\s*\n/)
    .map((g) => g.split('\n').filter((l) => l.trim() && !l.startsWith('#')))
    .filter((g) => g.length > 0)
  const rules = (agent: string) => groups.find((g) => g[0] === `User-agent: ${agent}`)

  it('is valid: every group starts with a User-agent line', () => {
    expect(groups.length).toBeGreaterThan(1)
    for (const g of groups) {
      expect(g[0]).toMatch(/^User-agent: \S+$/)
      for (const line of g.slice(1)) expect(line).toMatch(/^(Allow|Disallow): \S*$/)
    }
  })

  it('lets search engines fetch the page so they can read its noindex tag', () => {
    expect(rules('*')).toEqual(['User-agent: *', 'Allow: /'])
  })

  it('asks AI crawlers to stay out', () => {
    for (const bot of ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'CCBot', 'Google-Extended', 'PerplexityBot', 'Applebot-Extended', 'Bytespider']) {
      expect(rules(bot), bot).toEqual([`User-agent: ${bot}`, 'Disallow: /'])
    }
  })
})

describe('repository', () => {
  it('has an MIT license', () => {
    expect(read('LICENSE')).toMatch(/^MIT License/)
  })

  it('has a real README, not the Vite template', () => {
    const readme = read('README.md')
    expect(readme).not.toMatch(/This template provides a minimal setup/)
    expect(readme).toMatch(/^# Flowboard/)
    expect(readme).toMatch(/creative ADHD mind/)
    expect(readme).not.toMatch(/\bcalm personal task board\b/i)
    expect(readme).toContain('VITE_SUPABASE_URL')
    expect(readme).toContain('npm test')
  })
})
