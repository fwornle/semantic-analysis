/** Run: npm run build && node --test dist/utils/evidence-files.test.js */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { excerptFor, isUnproven, nameTokens, rankEvidenceFiles, withParentFiles } from './evidence-files.js';
import { augmentWithCanonical } from '../agents/canonical-mapper.js';

const AGENTS = 'integrations/semantic-analysis/src/agents';
const FILES = [
  'integrations/system-health-dashboard/src/components/insights.tsx',
  'integrations/unified-viewer/src/graph/attribution.ts',
  'integrations/unified-viewer/src/graph/events.ts',
  `${AGENTS}/git-history-agent.ts`,
  `${AGENTS}/semantic-analysis-agent.ts`,
  `${AGENTS}/wave1-project-agent.ts`,
  'scripts/health-coordinator.js',
  'tests/integration/health-coordinator-etm-expected.test.mjs',
];

describe('rankEvidenceFiles', () => {
  it('finds a kebab-case file from a PascalCase name, ahead of keyword matches', () => {
    const ranked = rankEvidenceFiles(FILES, { name: 'GitHistoryAgent', keywords: ['dashboard', 'insights', 'graph'] });
    assert.equal(ranked[0], `${AGENTS}/git-history-agent.ts`);
  });

  it('prefers the implementation over its test', () => {
    assert.equal(rankEvidenceFiles(FILES, { name: 'HealthCoordinator' })[0], 'scripts/health-coordinator.js');
  });

  it('puts the file that defines the symbol first whatever its name', () => {
    const definingFiles = ['integrations/unified-viewer/src/graph/events.ts'];
    assert.equal(rankEvidenceFiles(FILES, { name: 'MakeEventHandlers', definingFiles })[0], definingFiles[0]);
  });

  it('leaves out files that share nothing, and honours the limit', () => {
    assert.deepEqual(rankEvidenceFiles(FILES, { name: 'ZebraCrossing' }), []);
    assert.equal(rankEvidenceFiles(FILES, { name: 'WaveAgent' }, 2).length, 2);
  });

  it('splits acronyms and digits sensibly', () => {
    assert.deepEqual(nameTokens('LLMProxyAndCost'), ['llm', 'proxy', 'and', 'cost']);
    assert.deepEqual(nameTokens('git-history-agent'), ['git', 'history', 'agent']);
  });
});

describe('withParentFiles', () => {
  it('keeps the own best matches first, then the parent files, without duplicates', () => {
    assert.deepEqual(withParentFiles(['a', 'b', 'c', 'd'], ['b', 'p']), ['a', 'b', 'c', 'p', 'd']);
    assert.deepEqual(withParentFiles([], ['p']), ['p']);
  });
});

describe('excerptFor', () => {
  const long = Array.from({ length: 1000 }, (_, i) => (i === 800 ? 'export function makeEventHandlers() {' : `line ${i}`)).join('\n');

  it('shows the part of a long file that names the entity', () => {
    const text = excerptFor(long, 'MakeEventHandlers', 300);
    assert.match(text, /makeEventHandlers/);
    assert.match(text, /^line 0\n/);
    assert.ok(text.split('\n').length <= 302);
  });

  it('shows the top when the name is absent, and short files whole', () => {
    assert.match(excerptFor(long, 'Absent', 300), /^line 0[\s\S]*line 299\n\/\/ \.\.\. truncated/);
    assert.equal(excerptFor('a\nb', 'Absent', 300), 'a\nb');
  });
});

describe('unproven entities', () => {
  it('needs a reported gap and no symbol of that name in the code graph', () => {
    assert.equal(isUnproven(true, 'PhantomIdResolution', ['resolveToVisibleAncestor']), true);
    assert.equal(isUnproven(true, 'MakeEventHandlers', ['makeEventHandlers']), false);
    assert.equal(isUnproven(false, 'PhantomIdResolution', []), false);
  });

  it('keeps the evidence gap through the canonical emit, where wave 4 reads it', () => {
    const entity = {
      id: 'x', name: 'Thing', type: 'SubComponent', observations: ['One. Two.'], significance: 5, level: 2,
      metadata: { evidenceGap: true, evidenceGapReason: 'not supplied' },
    } as unknown as Parameters<typeof augmentWithCanonical>[0];
    const meta = augmentWithCanonical(entity, 'SubComponent', 'run', { team: 'coding', project: 'coding' }).metadata as Record<string, unknown>;
    assert.equal(meta.evidenceGap, true);
    assert.equal(meta.evidenceGapReason, 'not supplied');
  });
});
