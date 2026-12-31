/**
 * Where a run's files go: the data home for the coding checkout, the repo's own
 * `.data/` for any other repo.
 *
 * Run via: npm run build && node --test dist/data-paths.test.js
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { workflowDir } from './data-paths.js';

test('workflowDir asks the checkout, and falls back to .data in a repo that is not coding', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'data-paths-'));
  try {
    assert.equal(workflowDir(root), path.join(root, '.data'));
    mkdirSync(path.join(root, 'lib', 'paths'), { recursive: true });
    writeFileSync(path.join(root, 'lib', 'paths', 'data-home.cjs'), "module.exports = { workflowDir: () => '/home/var/workflow' };");
    assert.equal(workflowDir(root), '/home/var/workflow');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
