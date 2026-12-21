# AGENTS.md

## Proving a change

### Test strategy

**Kinds of test**

| Kind | What it proves | Where its tests are | Cost of one test |
| --- | --- | --- | --- |
| Component | A React component of `src/` renders and behaves in jsdom with Testing Library, with `fetch` stubbed. | `src/__tests__/*.test.jsx` | At most `0.06 s`. |
| Distribution | The committed `dist/` bundles and the `files` of `package.json` keep the public contract. | `src/__tests__/distribution.test.jsx`, `src/__tests__/site-distribution.test.js`, `src/__tests__/task-4748-package-css-files.test.js` | At most `0.05 s`; it reads the committed `dist/`. |
| Bin and portal lock | `bin/sm-portal-lock.mjs`, `bin/sm-portal-permkeys.mjs` and `bin/sm-portal-sections-sync.mjs`, called in process on the fixtures of `test/fixtures/`. | `src/__tests__/bin-*.test.js`, `src/__tests__/portal-lock-*.test.js`, `src/__tests__/portal-standard-schema.test.js` | Under `0.01 s`; a portal-lock test copies `test/fixtures/portal-lock/standard-portal` into a new temporary directory. |
| Runtime | `runtime/middleware.js` and `runtime/api-proxy.js` with a synthetic `Request` and a stubbed `fetch`. | `src/__tests__/runtime-*.test.js` | Under `0.01 s`. |
| Unit | The helpers of `src/api.ts`, `getSession` of `src/auth.ts`, and the tokens of `src/tokens.css`. | `src/__tests__/api.test.js`, `src/__tests__/auth-getsession.test.js`, `src/__tests__/tokens.test.js` | Under `0.01 s`. |

**Commands**

- Full suite: `npm test` (`vitest run` from the repository root), `8 s` on a factory machine (macOS), measured on `2026-12-21`.
- One file: `npx vitest run src/__tests__/api.test.js`.
- One test: `npx vitest run src/__tests__/api.test.js -t 'returns \$0 for null'`.

Only the maintenance job `tests` changes this measure; a ticket leaves it as it is.

**Time limit**

The suite runs in `.github/workflows/ci.yml`, job `test`, step `Run npm test` (the unnamed step `run: npm test`). Neither the step nor the job has `timeout-minutes`. The rule of the limit: twice the slowest of that step in the last 20 runs on the default branch, rounded up to a whole minute, and at least 2 minutes. A new repository starts with 5 minutes.

**Parallel run**

`vitest.config.js` sets no pool, so Vitest runs the test files in parallel, each file in its own worker, and runs the tests of one file one after another. A test shares no port, no path and no home directory:

- It starts no server.
- It writes only in its own directory from `mkdtempSync(join(tmpdir(), 'portal-lock-'))` and removes it in `afterEach`, as `cloneFixture()` and `cleanup()` of `src/__tests__/portal-lock-helpers.js` do.
- It never writes under `test/fixtures/`, `dist/` or the home directory.
- It restores a stubbed `fetch` or a changed `process.env` value before it ends.

**Rules of cost**

1. A test makes no network call: it stubs `fetch` with `vi.spyOn(window, 'fetch')` or `vi.stubGlobal('fetch', ...)`.
2. A test of `bin/` or `runtime/` calls the exported function in process, such as `runChecks`, `run`, `createApiProxy` or `createAppGate`, under `// @vitest-environment node`, and starts no child process.
3. A test starts no server, no browser and no build: a distribution test reads the committed `dist/`.
4. A test waits only for a stubbed response, with `waitFor` or `findBy*`, never for a real delay.
5. One test takes less than `1 s` on a factory machine.

A test helper, such as `src/__tests__/portal-lock-helpers.js`, is described in its own comment, not in this part.
