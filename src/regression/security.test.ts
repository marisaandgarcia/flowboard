// Locks in the security fixes: owner-only database policies, private images, no committed secrets,
// no unsafe DOM APIs, and a strict production Content-Security-Policy.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const rel = join(dir, name)
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out)
    else out.push(rel)
  }
  return out
}
const sourceFiles = () => walk('src').filter((f) => !/\.test\.tsx?$/.test(f) && !f.startsWith(join('src', 'test')))

const migrations = walk('supabase/migrations').map((f) => ({ file: f, sql: read(f) }))
const secure = migrations.find((m) => m.file.includes('secure_with_auth'))!.sql

describe('database policies (regression: every policy used to be "true" for anonymous visitors)', () => {
  it('has the security migration', () => {
    expect(secure).toBeTruthy()
  })

  it('never opens anything to the anon role or to everyone', () => {
    for (const { file, sql } of migrations) {
      expect(sql, file).not.toMatch(/create\s+policy[^;]*\bto\s+anon\b/i)
      expect(sql, file).not.toMatch(/using\s*\(\s*true\s*\)/i)
      expect(sql, file).not.toMatch(/with\s+check\s*\(\s*true\s*\)/i)
      expect(sql, file).not.toMatch(/grant\s+[^;]*\bto\s+anon\b/i)
    }
  })

  it('limits every policy to signed-in users and to the row owner', () => {
    const policies = secure.split(/create\s+policy/i).slice(1)
    expect(policies.length).toBeGreaterThanOrEqual(11) // 4 cards + 4 lanes + 3 images
    for (const p of policies) {
      expect(p).toMatch(/\bto\s+authenticated\b/i)
      expect(p).toContain('auth.uid()')
    }
  })

  it('covers read, add, edit and delete for cards and lanes', () => {
    for (const name of ['cards', 'projects']) {
      for (const op of ['select', 'insert', 'update', 'delete']) {
        expect(secure, `${name}_${op}`).toMatch(new RegExp(`create policy ${name}_${op} on public\\.${name} for ${op}`, 'i'))
      }
    }
  })

  it('stops a card pointing at someone else\'s lane', () => {
    expect(secure).toMatch(/project_id is null or exists[\s\S]*?p\.user_id = \(select auth\.uid\(\)\)/i)
  })

  it('makes ownership mandatory and caps images per card', () => {
    expect(secure).toMatch(/alter column user_id set not null/i)
    expect(secure).toMatch(/cardinality\(image_paths\) <= 10/i)
  })

  it('removes anonymous and unnecessary table privileges', () => {
    expect(secure).toMatch(/revoke all on public\.cards, public\.projects from anon/i)
    expect(secure).toMatch(/revoke truncate, trigger, references on public\.cards, public\.projects from authenticated/i)
  })

  it('makes the image bucket private and confines files to the owner\'s folder', () => {
    expect(secure).toMatch(/update storage\.buckets set public = false where id = 'card-images'/i)
    expect(secure.match(/\(storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)\)::text/gi)?.length).toBe(3)
  })

  it('refuses to run unless exactly one account exists', () => {
    expect(secure).toMatch(/count\(\*\) from auth\.users\) <> 1/i)
  })
})

describe('secrets and unsafe code (regression)', () => {
  it('ignores env files but keeps the example template', () => {
    const ignore = read('.gitignore').split('\n').map((l) => l.trim())
    for (const rule of ['.env', '.env.*', '!.env.example', '*.local', 'node_modules', '*.pem', '*.key']) {
      expect(ignore, rule).toContain(rule)
    }
  })

  it('keeps real keys out of the example and every source file', () => {
    const files = [...sourceFiles(), '.env.example', 'index.html', 'README.md', 'vite.config.ts']
    for (const f of files) {
      const text = read(f)
      expect(text, f).not.toMatch(/sb_secret_[A-Za-z0-9]/)
      expect(text, f).not.toMatch(/service_role/i)
      expect(text, f).not.toMatch(/sb_publishable_[A-Za-z0-9]{12,}/)
      expect(text, f).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\./) // a JWT
      expect(text, f).not.toMatch(/AKIA[0-9A-Z]{16}/)
    }
  })

  it('does not use unsafe DOM APIs', () => {
    for (const f of sourceFiles()) {
      const text = read(f)
      expect(text, f).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML\s*=|document\.write|\beval\(|new Function\(/)
    }
  })

  it('has no sign-up path in the app, and sign-in cannot create users', () => {
    const all = sourceFiles().map(read).join('\n')
    expect(all).not.toMatch(/\.signUp\(/)
    expect(read('src/supabase.ts')).toMatch(/shouldCreateUser:\s*false/)
  })

  it('does not depend on the unused @supabase/ssr package', () => {
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.dependencies).not.toHaveProperty('@supabase/ssr')
  })
})

describe('production Content-Security-Policy (regression)', () => {
  const saved = { url: process.env.VITE_SUPABASE_URL, site: process.env.VITE_SITE_URL }
  afterEach(() => {
    for (const [k, v] of [['VITE_SUPABASE_URL', saved.url], ['VITE_SITE_URL', saved.site]] as const) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  async function plugins(env: { VITE_SUPABASE_URL?: string; VITE_SITE_URL?: string }) {
    for (const [k, v] of Object.entries(env)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
    const { default: config } = await import('../../vite.config')
    const resolved = typeof config === 'function' ? await config({ mode: 'production', command: 'build', isSsrBuild: false, isPreview: false }) : config
    return (resolved.plugins as unknown[]).flat(5).filter((p): p is { name: string; apply?: string; transformIndexHtml?: () => unknown[] } => !!p && typeof p === 'object' && 'name' in p)
  }

  it('only applies to production builds (so dev tooling keeps working)', async () => {
    const csp = (await plugins({ VITE_SUPABASE_URL: 'https://abc.supabase.co' })).find((p) => p.name === 'flowboard-csp')
    expect(csp?.apply).toBe('build')
  })

  it('limits scripts, connections and images to this site and the project\'s Supabase', async () => {
    const csp = (await plugins({ VITE_SUPABASE_URL: 'https://abc.supabase.co' })).find((p) => p.name === 'flowboard-csp')!
    const tag = csp.transformIndexHtml!() as { attrs: { content: string } }[]
    const policy = tag[0].attrs.content
    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("script-src 'self'")
    expect(policy).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/)
    expect(policy).toContain('connect-src \'self\' https://abc.supabase.co wss://abc.supabase.co')
    expect(policy).toContain('img-src \'self\' data: blob: https://abc.supabase.co')
    expect(policy).toContain("object-src 'none'")
    expect(policy).toContain("base-uri 'self'")
    expect(policy).toContain("form-action 'self'")
  })

  it('allows no third-party fonts or styles (fonts are bundled)', async () => {
    const csp = (await plugins({ VITE_SUPABASE_URL: 'https://abc.supabase.co' })).find((p) => p.name === 'flowboard-csp')!
    const policy = (csp.transformIndexHtml!() as { attrs: { content: string } }[])[0].attrs.content
    expect(policy).not.toMatch(/googleapis|gstatic/)
    expect(policy).toContain("font-src 'self' data:")
  })
})
