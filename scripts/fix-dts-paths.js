#!/usr/bin/env node
// scripts/fix-dts-paths.js
// Post-build fixup for dist/src/*.d.ts: rewrites .tsx/.ts import paths to .js
// so TypeScript's bundler moduleResolution resolves to adjacent .d.ts files
// instead of source. vite-plugin-dts writes the hand-written declarations of
// the .jsx modules (Icons, DocumentDetail, FileViewer) to dist/src/ itself.

import { readFileSync, writeFileSync, readdirSync } from 'fs'
import { join } from 'path'

const distSrc = join(process.cwd(), 'dist', 'src')

for (const file of readdirSync(distSrc)) {
  if (!file.endsWith('.d.ts')) continue
  const p = join(distSrc, file)
  const original = readFileSync(p, 'utf8')
  const fixed = original
    .replace(/(from\s+['"])([^'"]+)\.tsx(['"])/g, '$1$2.js$3')
    .replace(/(from\s+['"])([^'"]+)\.ts(['"])/g, '$1$2.js$3')
    .replace(/(import\s+['"])([^'"]+)\.tsx(['"])/g, '$1$2.js$3')
    .replace(/(import\s+['"])([^'"]+)\.ts(['"])/g, '$1$2.js$3')
  if (fixed !== original) {
    writeFileSync(p, fixed)
    console.log('fixed paths:', file)
  }
}

console.log('done')
