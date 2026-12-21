// @vitest-environment node
// SMUI-TKT-4: eslint-plugin-react-hooks moved from 5.2.0 to 7.1.1. eslint.config.js loads the
// plugin object under the name "react-hooks" and turns on two of its rules by name, in one block
// for src/**/*.{js,jsx} and one block for src/**/*.{ts,tsx}. These tests run ESLint the way
// `npm run lint` does, so a plugin version that drops or renames the export or a rule fails here.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'

const root = fileURLToPath(new URL('../..', import.meta.url))
const installed = JSON.parse(readFileSync(join(root, 'node_modules', 'eslint-plugin-react-hooks', 'package.json'), 'utf8'))

// Line 3 calls a hook in a branch (rules-of-hooks); line 4 leaves `id` out of the deps (exhaustive-deps).
const PROBE = [
  "import { useEffect, useState } from 'react'",
  'export function Probe({ on, id }) {',
  '  if (on) { useState(0) }',
  '  useEffect(() => { console.log(id) }, [])',
  '  return null',
  '}',
  '',
].join('\n')

const EXPECTED = [
  { ruleId: 'react-hooks/rules-of-hooks', severity: 2, line: 3 },
  { ruleId: 'react-hooks/exhaustive-deps', severity: 1, line: 4 },
]

// Lints PROBE as a file under src/ with the given extension, and returns the react-hooks messages.
async function reactHooksMessages(ext) {
  const eslint = new ESLint({ cwd: root })
  const [result] = await eslint.lintText(PROBE, { filePath: join(root, 'src', 'smui-tkt-4-probe.' + ext) })
  return result.messages
    .filter((m) => m.fatal || (m.ruleId && m.ruleId.startsWith('react-hooks/')))
    .map((m) => ({ ruleId: m.ruleId, severity: m.severity, line: m.line }))
}

describe('SMUI-TKT-4 eslint.config.js with eslint-plugin-react-hooks', () => {
  it('runs on eslint-plugin-react-hooks 7 or later', () => {
    expect(Number(installed.version.split('.')[0])).toBeGreaterThanOrEqual(7)
  })

  it('src/**/*.jsx: rules-of-hooks is an error and exhaustive-deps is a warning', async () => {
    expect(await reactHooksMessages('jsx')).toEqual(EXPECTED)
  })

  it('src/**/*.tsx: rules-of-hooks is an error and exhaustive-deps is a warning', async () => {
    expect(await reactHooksMessages('tsx')).toEqual(EXPECTED)
  })
})
