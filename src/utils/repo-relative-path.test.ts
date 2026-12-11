/**
 * Tests for toRepoRelative / resolveRepoPath — stored paths carry no account.
 *
 * Runner: node --test dist/utils/repo-relative-path.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { toRepoRelative, resolveRepoPath } from './repo-relative-path.js';

describe('toRepoRelative', () => {
  const root = '/Users/Q999999/Agentic/coding';

  it('makes a path inside the coding repo relative to it', () => {
    assert.equal(
      toRepoRelative(`${root}/knowledge-management/insights/Foo.md`, root),
      'knowledge-management/insights/Foo.md',
    );
  });

  it('leaves a relative path alone', () => {
    assert.equal(toRepoRelative('knowledge-management/insights/Foo.md', root), 'knowledge-management/insights/Foo.md');
  });

  it('falls back to the nearest git checkout when the root is unknown', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relpath-'));
    try {
      fs.mkdirSync(path.join(dir, '.git'));
      fs.mkdirSync(path.join(dir, 'docs'));
      assert.equal(toRepoRelative(path.join(dir, 'docs', 'a.md'), undefined), 'docs/a.md');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('does not climb out of the root', () => {
    assert.equal(toRepoRelative('/Users/Q999999/elsewhere/x.md', root).startsWith('..'), false);
  });
});

describe('resolveRepoPath', () => {
  it('resolves a relative path against the root and keeps an absolute one', () => {
    assert.equal(resolveRepoPath('knowledge-management/insights/Foo.md', '/r'), '/r/knowledge-management/insights/Foo.md');
    assert.equal(resolveRepoPath('/abs/x.md', '/r'), '/abs/x.md');
  });
});
