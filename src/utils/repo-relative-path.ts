/**
 * Store file paths REPO-RELATIVE, never absolute.
 *
 * An absolute path such as `/Users/<account>/Agentic/coding/knowledge-management/
 * insights/Foo.md` names the account, and entity metadata travels: into the
 * live graph, the committed kb exports and the viewer. Until 2026-12-11 the
 * insight-document link (`metadata.validated_file_path`) was stored that way on
 * every wave-analysis entity. A repo-relative path is also what git reports, so
 * the staleness detector's file match can actually hit it.
 *
 * Readers resolve a relative value against the coding repo root (see
 * resolveRepoPath).
 */

import fs from 'node:fs';
import path from 'node:path';

/** The coding repo root as the environment names it, if it does. */
export function codingRepoRoot(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.CODING_REPO || env.CODING_TOOLS_PATH || env.CODING_ROOT || undefined;
}

function relIfInside(root: string, p: string): string | null {
  const rel = path.relative(root, p);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join('/');
}

/**
 * `p` relative to the coding repo root, or else to the nearest enclosing git
 * checkout. A path that is already relative is returned unchanged; one that
 * lies in no known repo is returned unchanged too (the store's redaction is
 * the backstop for those).
 */
export function toRepoRelative(p: string, root: string | undefined = codingRepoRoot()): string {
  if (typeof p !== 'string' || !p || !path.isAbsolute(p)) return p;
  if (root) {
    const rel = relIfInside(path.resolve(root), p);
    if (rel) return rel;
  }
  for (let dir = path.dirname(p); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) {
      const rel = relIfInside(dir, p);
      if (rel) return rel;
      break;
    }
  }
  return p;
}

/** Resolve a stored path (relative or legacy absolute) to an absolute one. */
export function resolveRepoPath(p: string, root: string | undefined = codingRepoRoot()): string {
  if (typeof p !== 'string' || !p || path.isAbsolute(p)) return p;
  return path.resolve(root || process.cwd(), p);
}
