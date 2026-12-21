// @vitest-environment node
// SMUI-BUG-1: `npm audit --json` listed 20 dev dependencies with a known advisory whose fix is
// not a major version. Every copy of those packages in package-lock.json must stay outside the
// affected range that the audit reported, so a lockfile regeneration cannot bring one back.
// The ranges are copied from the audit output; `npm audit` itself needs the network, so the
// suite checks the lockfile instead.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { compareVersions } from '../../bin/sm-portal-lock.mjs'

const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'))

const AFFECTED = {
  '@typescript-eslint/eslint-plugin': '6.16.0 - 8.72.2',
  '@typescript-eslint/parser': '6.16.0 - 8.72.2',
  '@typescript-eslint/type-utils': '6.16.0 - 8.72.2',
  '@typescript-eslint/typescript-estree': '6.16.0 - 8.72.2',
  '@typescript-eslint/utils': '6.16.0 - 8.72.2',
  '@vitest/mocker': '<=4.1.11',
  'brace-expansion': '<=1.1.20 || 3.0.0 - 5.0.11',
  'cross-spawn': '7.0.0 - 7.1.0',
  'js-yaml': '4.0.0 - 4.3.1',
  minimatch: '7.0.0 - 11.0.7',
  nanoid: '<=3.3.17',
  postcss: '<=8.5.22',
  'react-router': '6.0.0 - 7.18.4',
  'react-router-dom': '7.12.0-pre.0 - 7.18.1',
  semver: '6.0.0 - 6.3.1 || 7.0.0 - 7.8.5',
  'source-map-js': '1.0.0 - 1.2.1',
  'typescript-eslint': '<=8.72.2 || 8.76.1-alpha.0 - 8.76.1-alpha.26',
  undici: '7.0.0 - 7.30.0',
  vite: '8.0.0 - 8.1.6',
  vitest: '2.1.0-beta.1 - 4.1.10',
}

// True when the release `version` (x.y.z) is inside the audit range `range`, such as
// '<=1.1.20 || 3.0.0 - 5.0.11'. compareVersions compares numbers only, so a prerelease bound
// becomes its release: a lower bound x.y.z-pre admits x.y.z, an upper bound x.y.z-pre excludes it.
function inAuditRange(version, range) {
  return range.split('||').some((part) => {
    const p = part.trim()
    const [lo, hi] = p.startsWith('<=') ? ['0.0.0', p.slice(2)] : p.split(' - ')
    const aboveLo = compareVersions(version, lo.split('-')[0]) >= 0
    const belowHi = hi.includes('-') ? compareVersions(version, hi.split('-')[0]) < 0 : compareVersions(version, hi) <= 0
    return aboveLo && belowHi
  })
}

const nodesOf = (name) =>
  Object.entries(lock.packages).filter(([path]) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`))

describe('inAuditRange', () => {
  it('reads "<=", "a - b" and "||" ranges', () => {
    expect(inAuditRange('1.1.20', '<=1.1.20 || 3.0.0 - 5.0.11')).toBe(true)
    expect(inAuditRange('1.1.21', '<=1.1.20 || 3.0.0 - 5.0.11')).toBe(false)
    expect(inAuditRange('5.0.11', '<=1.1.20 || 3.0.0 - 5.0.11')).toBe(true)
    expect(inAuditRange('5.0.12', '<=1.1.20 || 3.0.0 - 5.0.11')).toBe(false)
  })
  it('admits a release at a prerelease lower bound and excludes one at a prerelease upper bound', () => {
    expect(inAuditRange('2.1.0', '2.1.0-beta.1 - 4.1.10')).toBe(true)
    expect(inAuditRange('8.76.1', '8.76.1-alpha.0 - 8.76.1-alpha.26')).toBe(false)
  })
})

describe('package-lock.json holds no version that the SMUI-BUG-1 audit flagged', () => {
  it('finds the listed packages in the lockfile', () => {
    expect(Object.keys(AFFECTED).flatMap(nodesOf).length).toBeGreaterThan(0)
  })
  for (const [name, range] of Object.entries(AFFECTED)) {
    it(`${name} is outside ${range}`, () => {
      for (const [path, node] of nodesOf(name)) {
        expect(node.version, `${path} is a release`).toMatch(/^\d+\.\d+\.\d+$/)
        expect(inAuditRange(node.version, range), `${path}@${node.version}`).toBe(false)
      }
    })
  }
})
