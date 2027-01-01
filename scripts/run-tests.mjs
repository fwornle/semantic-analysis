#!/usr/bin/env node
/**
 * Runs every src/**\/*.test.ts in its compiled form (dist/). The list comes from
 * src, not from dist: dist keeps the output of deleted tests, and it cannot be
 * emptied first because the running services container mounts it.
 *
 *   npm test                     build, then all tests
 *   npm test -- wave-controller  only tests with that in their path
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');

// statSync follows links: src/ontology is one, into the coding repo.
const testsIn = (dir) => fs.readdirSync(dir).flatMap((name) => {
  const p = path.join(dir, name);
  if (fs.statSync(p).isDirectory()) return testsIn(p);
  return name.endsWith('.test.ts') ? [path.relative(src, p)] : [];
});

const only = process.argv.slice(2);
const files = testsIn(src).sort()
  .filter((f) => only.length === 0 || only.some((o) => f.includes(o)))
  .map((f) => path.join('dist', f.replace(/\.ts$/, '.js')));

const missing = files.filter((f) => !fs.existsSync(path.join(root, f)));
if (files.length === 0 || missing.length > 0) {
  process.stderr.write(files.length === 0
    ? 'run-tests: no test matches\n'
    : `run-tests: not built, run "npm run build" first:\n  ${missing.join('\n  ')}\n`);
  process.exit(1);
}

const r = spawnSync(process.execPath, ['--test', ...files], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
