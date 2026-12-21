import '@testing-library/jest-dom'

// Node 25 and later define a global localStorage of their own, which is undefined unless node runs
// with --localstorage-file. vitest's jsdom environment does not replace a global that Node already
// defines, so the jsdom localStorage never reaches the tests. Put the jsdom Storage back, so the
// tests get the same localStorage on every Node version as on the Node 20 of CI.
if (globalThis.jsdom && globalThis.localStorage === undefined) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: globalThis.jsdom.window.localStorage,
    configurable: true,
    writable: true,
  })
}
