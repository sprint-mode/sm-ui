// @vitest-environment node
//
// SMUI-TKT-6: `@eslint/js` 10 needs `eslint` 10, and `eslint` 10 needs
// `eslint-plugin-react-hooks` 7.1 or later. These tests lint source text with
// the ESLint Node API and the repository's own eslint.config.js, the same
// config and engine that `npm run lint` (`eslint src/`) runs. `lintText` with a
// `filePath` under src/ picks the config block of that file type; the file
// does not need to exist.
import { describe, it, expect } from 'vitest'
import { ESLint } from 'eslint'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url))
const eslint = new ESLint({ cwd: root })

async function ruleIds(code, filePath) {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.map((m) => m.ruleId)
}

describe('eslint.config.js under ESLint 10', () => {
  it('reports the rules that @eslint/js 10 adds to recommended in a JS file', async () => {
    const code = [
      'let total',
      'export function sum() { return total }',
      'export function load(read) {',
      '  try { return read() } catch (err) { throw new Error("load failed: " + err.message) }',
      '}',
      '',
    ].join('\n')
    const ids = await ruleIds(code, 'src/example.js')
    expect(ids).toContain('no-unassigned-vars')
    expect(ids).toContain('preserve-caught-error')
  }, 30000)

  it('keeps no-useless-assignment off, as the config sets it', async () => {
    const config = await eslint.calculateConfigForFile('src/example.js')
    expect(config.rules['no-useless-assignment']).toEqual([0])
  }, 30000)

  it('runs the react and react-hooks rules in a JSX file', async () => {
    const code = [
      'import { useState } from "react"',
      'export function List({ items, open }) {',
      '  if (open) { useState(0) }',
      '  return <ul>{items.map((item) => <li>{item}</li>)}</ul>',
      '}',
      '',
    ].join('\n')
    const ids = await ruleIds(code, 'src/example.jsx')
    expect(ids).toContain('react/jsx-key')
    expect(ids).toContain('react-hooks/rules-of-hooks')
  }, 30000)

  it('runs the typescript-eslint, react and react-hooks rules in a TSX file', async () => {
    const code = [
      'import { useEffect, useState } from "react"',
      'export function Count({ start }: { start: number }) {',
      '  const unused = 1',
      '  const [n, setN] = useState(start)',
      '  useEffect(() => { setN(start) }, [])',
      '  return <ul>{[n].map((v) => <li>{v}</li>)}</ul>',
      '}',
      '',
    ].join('\n')
    const ids = await ruleIds(code, 'src/example.tsx')
    expect(ids).toContain('@typescript-eslint/no-unused-vars')
    expect(ids).toContain('react/jsx-key')
    expect(ids).toContain('react-hooks/exhaustive-deps')
  }, 30000)
})
