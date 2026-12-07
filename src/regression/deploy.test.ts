// Locks in the deployment pipeline: tests gate every Vercel deploy, GitHub Actions runs the same checks,
// and the deployed site sends security headers and stays out of search results.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const vercel = JSON.parse(read('vercel.json'))
const ci = read('.github/workflows/ci.yml')
const pkg = JSON.parse(read('package.json'))

type Header = { key: string; value: string }
const headersFor = (source: string): Header[] =>
  vercel.headers.find((h: { source: string }) => h.source === source)?.headers ?? []
const header = (source: string, key: string) => headersFor(source).find((h) => h.key === key)?.value

describe('Vercel deploy gate (regression: tests must pass before anything ships)', () => {
  it('runs the whole test suite before building, so a failing test fails the deployment', () => {
    expect(vercel.buildCommand).toBe('npm test && npm run build')
  })

  it('installs exactly what the lockfile says', () => {
    expect(vercel.installCommand).toBe('npm ci')
  })

  it('builds the Vite app into dist', () => {
    expect(vercel.framework).toBe('vite')
    expect(vercel.outputDirectory).toBe('dist')
  })

  it('has an npm test script that exits non-zero on failure (vitest run, not watch mode)', () => {
    expect(pkg.scripts.test).toBe('vitest run')
    expect(pkg.scripts.build).toMatch(/^tsc -b && vite build$/)
  })

  it('keeps secrets out of vercel.json (environment variables live in Vercel)', () => {
    expect(vercel).not.toHaveProperty('env')
    expect(vercel).not.toHaveProperty('build.env')
    expect(JSON.stringify(vercel)).not.toMatch(/sb_(publishable|secret)_|service_role|eyJ[A-Za-z0-9_-]{20,}/)
  })
})

describe('deployed site headers (regression)', () => {
  it('keeps the private app out of search results', () => {
    expect(header('/(.*)', 'X-Robots-Tag')).toBe('noindex, nofollow')
  })

  it('stops MIME sniffing, framing and referrer leaks', () => {
    expect(header('/(.*)', 'X-Content-Type-Options')).toBe('nosniff')
    expect(header('/(.*)', 'X-Frame-Options')).toBe('DENY')
    expect(header('/(.*)', 'Referrer-Policy')).toBe('strict-origin-when-cross-origin')
  })

  it('turns off browser features the app never uses', () => {
    const policy = header('/(.*)', 'Permissions-Policy')!
    for (const feature of ['camera', 'geolocation', 'payment']) expect(policy).toContain(`${feature}=()`)
    // Voice input in the quick-add box needs the mic, for this site only (no embedded third parties).
    expect(policy).toContain('microphone=(self)')
  })

  it('caches the hashed asset files for a year', () => {
    expect(header('/assets/(.*)', 'Cache-Control')).toBe('public, max-age=31536000, immutable')
  })
})

describe('GitHub Actions pipeline (regression)', () => {
  it('runs on every push to main and every pull request', () => {
    expect(ci).toMatch(/on:\s*\n\s*push:\s*\n\s*branches: \[main\]\s*\n\s*pull_request:/)
  })

  it('lints, tests and builds, in that order, with a clean install', () => {
    const steps = ['npm ci', 'npm run lint', 'npm test', 'npm run build'].map((cmd) => ci.indexOf(`run: ${cmd}`))
    expect(steps.every((i) => i > 0), 'every step is present').toBe(true)
    expect([...steps].sort((a, b) => a - b)).toEqual(steps)
  })

  it('needs no secrets (the tests use an in-memory fake, never the real database)', () => {
    expect(ci).not.toMatch(/secrets\./)
  })

  it('tells the reader that Vercel runs the tests too', () => {
    expect(ci).toMatch(/npm test && npm run build/)
  })
})

describe('deployment docs', () => {
  it('explain the deploy flow, the env variables and the sign-in redirect step', () => {
    const readme = read('README.md')
    expect(readme).toMatch(/## Deploying/)
    expect(readme).toContain('npm test && npm run build')
    for (const v of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SITE_URL']) expect(readme).toContain(v)
    expect(readme).toMatch(/Redirect URLs/)
  })
})
