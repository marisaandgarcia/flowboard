// Locks in the accessibility fixes: colour contrast from the real design tokens (WCAG 2.2 AA),
// visible focus, readable idea cards, the effort picker, and reduced-motion handling.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')

// ---- reading the tokens -------------------------------------------------------------------------
const tokens = read('src/styles/tokens.css').replace(/\/\*[\s\S]*?\*\//g, '')

// `last` picks the final occurrence: the dark palette comes after a one-line color-scheme rule
// that uses the same selector.
function blockAfter(marker: string, last = false): string {
  const start = last ? tokens.lastIndexOf(marker) : tokens.indexOf(marker)
  if (start < 0) throw new Error(`tokens.css has no ${marker}`)
  const open = tokens.indexOf('{', start)
  let depth = 0
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i] === '{') depth++
    if (tokens[i] === '}' && --depth === 0) return tokens.slice(open + 1, i)
  }
  throw new Error('unbalanced braces')
}

function vars(block: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) map.set(m[1], m[2].trim())
  return map
}

const light = vars(blockAfter(':root {'))
const darkOverrides = vars(blockAfter(':root[data-theme="dark"]', true))
const autoDarkOverrides = vars(blockAfter(':root:not([data-theme="light"])'))
const dark = new Map([...light, ...darkOverrides])

function resolve(map: Map<string, string>, name: string): string {
  let v: string | undefined = map.get(name)
  if (v === undefined) throw new Error(`unknown token --${name}`)
  for (let i = 0; i < 10; i++) {
    const ref: RegExpMatchArray | null = v.match(/^var\(--([a-z0-9-]+)\)$/)
    if (!ref) break
    v = map.get(ref[1])
    if (v === undefined) throw new Error(`--${name} refers to unknown token --${ref[1]}`)
  }
  return v
}

type RGB = [number, number, number]
const hex = (h: string): RGB => {
  const s = h.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB
}
const lum = ([r, g, b]: RGB) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const mix = (a: RGB, b: RGB, pctOfA: number): RGB => a.map((v, i) => Math.round(v * pctOfA + b[i] * (1 - pctOfA))) as RGB

const LANES = ['blue', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal']

const themes = [
  ['light', light],
  ['dark', dark],
] as const

describe.each(themes)('colour contrast (%s theme)', (_name, map) => {
  const c = (token: string) => hex(resolve(map, token))
  const surfaces = ['color-bg-page', 'color-bg-surface', 'color-bg-card', 'color-bg-input']

  it('body and muted text reach 4.5:1 on every surface', () => {
    for (const s of surfaces) {
      expect(ratio(c('color-text-primary'), c(s)), `primary on ${s}`).toBeGreaterThanOrEqual(4.5)
      expect(ratio(c('color-text-muted'), c(s)), `muted on ${s}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('danger text reaches 4.5:1 on cards and surfaces', () => {
    for (const s of ['color-bg-surface', 'color-bg-card']) {
      expect(ratio(c('color-text-danger'), c(s)), s).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('input and drop-target borders reach 3:1 (WCAG 1.4.11), where sand/plum borders used to be ~1.3:1', () => {
    for (const s of surfaces) {
      expect(ratio(c('color-border-control'), c(s)), `border on ${s}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('the focus ring reaches 3:1 against every surface', () => {
    for (const s of surfaces) expect(ratio(c('color-focus'), c(s)), s).toBeGreaterThanOrEqual(3)
  })

  it('text on every lane colour (idea cards, pills, chips) reaches 4.5:1', () => {
    for (const lane of LANES) {
      expect(ratio(c('color-text-on-lane'), c(`lane-${lane}`)), lane).toBeGreaterThanOrEqual(4.5)
      expect(ratio(c('color-text-on-fill'), c(`lane-${lane}`)), lane).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('muted text stays readable on a tinted lane row (regression: dark yellow/green/teal rows were ~3.8:1)', () => {
    const tint = parseInt(resolve(map, 'lane-tint-row'), 10) / 100
    for (const lane of LANES) {
      const row = mix(c(`lane-${lane}`), c('color-bg-page'), tint)
      expect(ratio(c('color-text-muted'), row), lane).toBeGreaterThanOrEqual(4.5)
      expect(ratio(c('color-text-primary'), row), lane).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('effort tags and the toast keep readable text', () => {
    for (const size of ['xs', 's', 'm', 'l', 'xl']) {
      expect(ratio(c('color-tag-fg'), c(`color-tag-effort-${size}-bg`)), size).toBeGreaterThanOrEqual(4.5)
    }
    expect(ratio(c('color-text-toast'), c('color-bg-toast'))).toBeGreaterThanOrEqual(4.5)
    expect(ratio(c('color-text-on-action'), c('color-action-primary'))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('dark palette', () => {
  it('actually overrides the light theme (guards the parser above)', () => {
    expect(darkOverrides.size).toBeGreaterThan(15)
    expect(resolve(dark, 'color-bg-page')).not.toBe(resolve(light, 'color-bg-page'))
  })

  it('is identical whether it comes from the OS setting or the theme button', () => {
    expect(Object.fromEntries(autoDarkOverrides)).toEqual(Object.fromEntries(darkOverrides))
  })
})

describe('dark theme outlines (regression)', () => {
  it('uses the visible control colour for outlines, not near-black on near-black', () => {
    const chunky = dark.get('border-chunky')!
    expect(chunky).toContain('--color-border-control')
    expect(dark.get('border-thin')).toContain('--color-border-control')
  })

  it('declares both colour schemes so native controls follow the theme', () => {
    expect(tokens).toMatch(/color-scheme:\s*light dark/)
  })
})

describe('stylesheets', () => {
  const cssFiles = (dir: string): string[] =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : [],
    )
  const all = cssFiles('src')

  it('never removes the focus outline (regression: dark-mode inputs had no visible focus)', () => {
    for (const f of all) expect(read(f), f).not.toMatch(/outline:\s*(none|0)\b/)
  })

  it('draws input borders with the control colour, not the faint decorative one', () => {
    for (const f of ['src/ui/FormField.css', 'src/components/QuickAdd.css', 'src/components/AuthGate.css']) {
      expect(read(f), f).toContain('var(--color-border-control)')
      expect(read(f), f).not.toMatch(/border:\s*2px solid var\(--color-border-soft\)/)
    }
  })

  it('keeps idea-card secondary text on the on-lane ink', () => {
    const card = read('src/components/Card.css')
    expect(card).toMatch(/\.card--ideas \.card-due[\s\S]*?color:\s*var\(--color-text-on-lane\)/)
    expect(card).toMatch(/\.card--ideas \.card-energy/)
    expect(card).toMatch(/\.card--ideas \.card-desc/)
  })

  it('shows the effort picker as outlined when off and filled when on, without fading it', () => {
    const tag = read('src/ui/Tag.css')
    const rule = tag.match(/\.tag--button\s*\{[^}]*\}/)![0]
    expect(rule).not.toMatch(/opacity|saturate|filter/)
    expect(tag).toMatch(/\.tag--button\.selected\s*\{[^}]*background:\s*var\(--effort-color\)/)
  })

  it('tints lane rows from a token so dark mode can use less', () => {
    expect(read('src/components/LaneGrid.css')).toContain('var(--lane-tint-row)')
  })

  it('respects reduced motion where it animates', () => {
    for (const f of ['src/components/Confetti.css', 'src/components/Modal.css', 'src/components/Toast.css', 'src/components/Card.css', 'src/components/Board.css']) {
      expect(read(f), f).toContain('prefers-reduced-motion')
    }
  })

  it('provides a screen-reader-only utility for hidden text and live regions', () => {
    expect(read('src/index.css')).toMatch(/\.sr-only\s*\{[\s\S]*?clip-path/)
  })

  it('makes the card title a real button whose hit area covers the card, with a card-wide focus ring', () => {
    const css = read('src/components/Card.css')
    expect(css).toMatch(/\.card-title-btn::after\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0/)
    expect(css).toMatch(/\.card-title-btn:focus-visible::after\s*\{[^}]*outline:\s*3px solid var\(--color-focus\)/)
    expect(css).toMatch(/\.card-actions > \*\s*\{[^}]*z-index:\s*1/)
  })

  it('does not make the whole card a focusable, click-only element', () => {
    const card = read('src/components/Card.tsx')
    expect(card).not.toMatch(/tabIndex/)
    expect(card).toMatch(/aria-labelledby=\{titleId\}/)
  })

  it('keeps every small control at least 24 by 24 pixels (WCAG 2.5.8)', () => {
    const css = read('src/index.css')
    const block = css.match(/Minimum target size[\s\S]*?\{\s*min-width:\s*24px;\s*min-height:\s*24px;\s*\}/)
    expect(block, 'the shared minimum-size rule').toBeTruthy()
    for (const selector of ['.lane-order button', '.done-undo', '.done-more', '.lane-toggle', '.due-soon__today', '.cell-add', '.card-move', '.btn--small', '.filter-chip', '.toast-action']) {
      expect(block![0], selector).toContain(selector)
    }
    expect(read('src/components/LanesModal.css')).toMatch(/\.swatch \{[^}]*width: 24px;[^}]*height: 24px;/)
    expect(read('src/components/Modal.css')).toMatch(/\.thumb button \{[\s\S]*?width: 24px;\s*height: 24px;/)
  })

  it('has a skip link that stays off-screen until it is focused', () => {
    const css = read('src/index.css')
    expect(css).toMatch(/\.skip-link\s*\{[^}]*top:\s*-100px/)
    expect(css).toMatch(/\.skip-link:focus\s*\{[^}]*top:\s*var\(--space-md\)/)
  })

  it('shows keyboard focus on the colour swatch dot, since the radio itself is invisible', () => {
    expect(read('src/components/LanesModal.css')).toMatch(/\.swatch input:focus-visible \+ \.swatch__dot\s*\{[^}]*outline:\s*3px solid/)
  })

  it('locks page scrolling while a modal is open', () => {
    expect(read('src/components/Modal.css')).toMatch(/body:has\(dialog\[open\]\)\s*\{\s*overflow:\s*hidden/)
  })
})

describe('lint rules that guard accessibility (regression)', () => {
  const lint = JSON.parse(read('.oxlintrc.json'))

  it('turns on the jsx-a11y plugin', () => {
    expect(lint.plugins).toContain('jsx-a11y')
  })

  it('fails the build on the rules that catch real problems', () => {
    for (const rule of ['alt-text', 'label-has-associated-control', 'click-events-have-key-events', 'no-static-element-interactions', 'no-noninteractive-tabindex', 'aria-props', 'aria-role', 'role-has-required-aria-props', 'tabindex-no-positive', 'no-aria-hidden-on-focusable']) {
      expect(lint.rules[`jsx-a11y/${rule}`], rule).toBe('error')
    }
  })
})
