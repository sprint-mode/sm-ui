// Shared localStorage stub for the component tests.
// Not itself a test file -- vitest only collects src/__tests__/**/*.test.{js,jsx}.

import { vi } from 'vitest'

// installLocalStorage replaces the global localStorage with an empty
// in-memory store for the current test, so the sm-theme and the sidebar
// storage contracts run the way the browser runs them. Some Node runtimes
// leave jsdom's localStorage undefined, and vitest 5 exposes jsdom's as a
// getter only, so a plain assignment to globalThis.localStorage fails;
// vi.stubGlobal redefines the property in both cases. Call
// vi.unstubAllGlobals() in afterEach to restore the original.
export function installLocalStorage() {
  var store = new Map()
  vi.stubGlobal('localStorage', {
    getItem: function(k) { return store.has(k) ? store.get(k) : null },
    setItem: function(k, v) { store.set(k, String(v)) },
    removeItem: function(k) { store.delete(k) },
    clear: function() { store.clear() },
  })
}
