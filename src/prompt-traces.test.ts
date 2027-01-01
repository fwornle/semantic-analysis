/** Prompt traces go to the data home, and a trace that cannot be written stops nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { writeTrace } from './data-paths.js';

test('a trace lands in prompt-traces of the data home', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'traces-'));
  const before = { home: process.env.CODING_DATA_HOME, root: process.env.REPOSITORY_PATH };
  try {
    process.env.CODING_DATA_HOME = home;
    delete process.env.REPOSITORY_PATH;
    const file = await writeTrace('t.txt', 'prompt');
    assert.ok(file, 'written');
    assert.equal(fs.readFileSync(file, 'utf8'), 'prompt');
    assert.equal(path.basename(path.dirname(file)), 'prompt-traces');
    assert.ok(file.startsWith(home), file);

    const blocked = path.join(home, 'a-file');
    fs.writeFileSync(blocked, '');
    process.env.CODING_DATA_HOME = blocked;
    assert.equal(await writeTrace('t.txt', 'prompt'), null);
  } finally {
    for (const [key, value] of [['CODING_DATA_HOME', before.home], ['REPOSITORY_PATH', before.root]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(home, { recursive: true, force: true });
  }
});
