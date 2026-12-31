/**
 * New ontology classes are proposed, not written (KM roadmap P6).
 *
 * A suggested class becomes an `ontology` changeset on obs-api
 * (`POST /api/v1/changesets`); the coding curation policy holds every one
 * for review, and accepting it adds the class to the curated ontology and
 * reloads the registry. This replaces `config/ontologies/suggestions/
 * pending-classes.json`, which nothing ever read back.
 *
 * Suggestions that could not be applied are dropped here rather than queued
 * for a reviewer: a class that extends itself or a parent no ontology file
 * defines, or one that already exists.
 */

export interface OntologyClassSuggestion {
  suggestedClassName: string;
  extendsClass: string;
  matchingObservations: string[];
  confidence: number;
  description?: string;
}

export interface ProposalResult {
  submitted: string[];
  skipped: Array<{ className: string; reason: string }>;
  error?: string;
}

const OBS_API = () => process.env.OBS_API_URL || 'http://host.docker.internal:12436';
const LOWER_FILE = 'coding.lower.json';

async function json(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) throw new Error(`${init?.method ?? 'GET'} ${url} → HTTP ${res.status}: ${body?.error ?? 'error'}`);
  return body && 'data' in body ? body.data : body;
}

export async function proposeOntologyClasses(
  suggestions: OntologyClassSuggestion[],
  opts: { source?: 'wave-analysis' | 'agent'; runId?: string } = {},
): Promise<ProposalResult> {
  const out: ProposalResult = { submitted: [], skipped: [] };
  if (!suggestions.length) return out;
  let known: Set<string>;
  try {
    const names = await json(`${OBS_API()}/api/v1/ontology/classes`);
    known = new Set(Array.isArray(names) ? names.map(String) : []);
  } catch (err) {
    out.error = err instanceof Error ? err.message : String(err);
    return out;
  }
  const timestamp = new Date().toISOString();
  for (const s of suggestions) {
    const name = s.suggestedClassName;
    const reason = !/^[A-Z][A-Za-z0-9]*$/.test(name) ? 'not a class name'
      : name === s.extendsClass ? 'extends itself'
      : known.has(name) ? 'already a class'
      : !known.has(s.extendsClass) ? `parent ${s.extendsClass} is no class`
      : null;
    if (reason) { out.skipped.push({ className: name, reason }); continue; }
    try {
      await json(`${OBS_API()}/api/v1/changesets`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          source: opts.source ?? 'wave-analysis',
          kind: 'ontology',
          ops: [],
          ontologyOps: [{
            type: 'putClass',
            file: LOWER_FILE,
            className: name,
            classDef: {
              extends: s.extendsClass,
              description: s.description ?? `${name}: a kind of ${s.extendsClass} (suggested from ${s.matchingObservations.length} entities)`,
              relationships: {},
            },
          }],
          provenance: { provider: 'semantic-analysis', model: 'none', runId: opts.runId ?? `ontology-suggest-${process.pid}`, timestamp },
          rationale: `${s.matchingObservations.length} entities fit no existing class but share a ${s.extendsClass} theme (confidence ${s.confidence.toFixed(2)})`,
          evidence: s.matchingObservations.slice(0, 20).map((ref) => ({ kind: 'entity', ref })),
        }),
      });
      out.submitted.push(name);
      known.add(name);
    } catch (err) {
      out.skipped.push({ className: name, reason: err instanceof Error ? err.message : String(err) });
    }
  }
  return out;
}
