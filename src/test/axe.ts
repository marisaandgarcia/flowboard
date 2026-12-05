import axe from 'axe-core'
import { expect } from 'vitest'

interface Options {
  /** True for a whole page (needs a main landmark and an h1). Off when only a dialog or part is rendered. */
  page?: boolean
}

/**
 * Runs axe-core (the engine behind most accessibility checkers) over the current document against the
 * WCAG 2.0/2.1/2.2 A and AA rules plus best practices, and fails with a readable list of problems.
 * Colour contrast can't be measured in jsdom (no layout), so it is covered by the design-token tests.
 */
export async function expectNoAccessibilityViolations({ page = true }: Options = {}) {
  document.documentElement.lang = 'en'
  document.title = 'Flowboard'
  const disabled = ['color-contrast', ...(page ? [] : ['landmark-one-main', 'page-has-heading-one', 'region'])]
  const results = await axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    rules: Object.fromEntries(disabled.map((id) => [id, { enabled: false }])),
  })
  const report = results.violations.map(
    (v) =>
      `[${v.impact}] ${v.id}: ${v.help}\n` +
      v.nodes.map((n) => `    ${n.target.join(' ')}\n      ${n.html.slice(0, 140)}`).join('\n'),
  )
  expect(report, `Accessibility problems found:\n${report.join('\n')}`).toEqual([])
}
