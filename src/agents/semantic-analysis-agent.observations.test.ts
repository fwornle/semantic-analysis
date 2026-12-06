/**
 * How an LLM-returned observation becomes the string the graph stores.
 *
 * The prompt asks for "multi-paragraph observations"; a model sometimes answers
 * each one as `{title, body, details}` rather than a string. Those objects used
 * to fall through to JSON.stringify, so insight documents and entity
 * descriptions showed raw JSON. They are flattened to text now, with the
 * provenance tag the body opened with moved to the front.
 *
 *   npm run build && node --test dist/agents/semantic-analysis-agent.observations.test.js
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SemanticAnalysisAgent } from './semantic-analysis-agent.js';

const norm = (o: unknown) => SemanticAnalysisAgent.normalizeObservation(o);

describe('normalizeObservation', () => {
  it('keeps a string as it is', () => {
    assert.equal(norm('[LLM] plain'), '[LLM] plain');
  });

  it('flattens {title, body, details} and hoists the tag out of the body', () => {
    const out = norm({
      title: 'Intentional Close Tracking',
      body: '[LLM+CGR] The hook keeps `intentionalCloseRef`.',
      details: 'Close code 1000 is ambiguous.',
    });
    assert.equal(out, '[LLM+CGR] Intentional Close Tracking — The hook keeps `intentionalCloseRef`.\n\nClose code 1000 is ambiguous.');
    assert.ok(!out.includes('{"'));
  });

  it('works without a title, a tag or details', () => {
    assert.equal(norm({ body: 'Only a body.' }), 'Only a body.');
    assert.equal(norm({ title: 'T', details: 'D' }), 'T\n\nD');
  });

  it('still takes the first plausible text field of other objects', () => {
    assert.equal(norm({ observation: 'from observation' }), 'from observation');
  });

  it('the tagger leaves a flattened, tagged observation alone', () => {
    const [out] = SemanticAnalysisAgent.autoTagObservations([{ title: 'T', body: '[LLM+CGR] B in Foo.ts' }], true);
    assert.equal(out, '[LLM+CGR] T — B in Foo.ts');
  });

  it('the tagger tags a flattened observation that had no tag', () => {
    const [out] = SemanticAnalysisAgent.autoTagObservations([{ title: 'T', body: 'B' }], false);
    assert.equal(out, '[LLM] T — B');
  });
});
