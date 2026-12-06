/**
 * How an LLM-returned observation becomes the string the graph stores.
 *
 * The prompt asks for "multi-paragraph observations"; a model often answers
 * each one as an object rather than a string, in many shapes — every shape
 * below was found stored as JSON text in the coding knowledge graph. Those
 * objects used to fall through to JSON.stringify, so insight documents and
 * entity descriptions showed raw JSON. They are flattened to text now, with
 * the provenance tag in front.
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
    assert.equal(norm({ title: 'T', details: 'D' }), 'T — D');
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

  it('takes the tag from prefix over the one in the text', () => {
    assert.equal(norm({ prefix: '[SESSION]', body: 'From the work record.' }), '[SESSION] From the work record.');
    assert.equal(norm({ prefix: '[LLM+CGR]', title: 'T', details: 'D' }), '[LLM+CGR] T — D');
  });

  it('flattens the other heading and paragraph keys', () => {
    assert.equal(norm({ heading: '[LLM] H', body: 'B' }), '[LLM] H — B');
    assert.equal(norm({ key: 'K', paragraphs: ['[LLM+CGR] P1', 'P2'] }), '[LLM+CGR] K — P1\n\nP2');
    assert.equal(norm({ category: 'C', detail: '[LLM] D' }), '[LLM] C — D');
    assert.equal(norm({ statement: '[LLM+CGR] S', details: 'D' }), '[LLM+CGR] S — D');
    assert.equal(norm({ prefix: '[SESSION]', body: 'B', reasoning: 'R' }), '[SESSION] B\n\nR');
    assert.equal(norm({ id: 'x1', title: 'T', body: 'B', grounding: 'G' }), 'T — B\n\nG');
  });

  it('flattens a string that holds a tagged observation object', () => {
    assert.equal(norm('[LLM+CGR] {"heading":"[LLM] H","body":"B"}'), '[LLM] H — B');
    assert.equal(norm('[LLM+CGR] {"category":"C","details":"D"}'), '[LLM+CGR] C — D');
  });

  it('leaves objects that are not observations as JSON', () => {
    assert.equal(norm('[LLM] {"reasoningEffort":"high"}'), '[LLM] {"reasoningEffort":"high"}');
    assert.equal(norm({ severity: 'high', type: 'x' }), '{"severity":"high","type":"x"}');
    assert.equal(norm({ title: 'only a heading' }), '{"title":"only a heading"}');
  });
});
