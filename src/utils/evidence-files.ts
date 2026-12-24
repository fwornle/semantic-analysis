/**
 * Which source files are evidence for an entity, best first — and which part of
 * a long file to show.
 *
 * Entity names are PascalCase (`GitHistoryAgent`) while files are kebab-case
 * (`git-history-agent.ts`), so names are compared with separators and case
 * removed. Order matters as much as membership: the wave agents read only the
 * first handful of files, so an unranked list hides the right one behind files
 * that merely share a common word with the parent component's keywords.
 */

export interface EvidenceQuery {
  /** Entity name, PascalCase. */
  name: string;
  /** Keywords of the component the entity belongs to; weak signal. */
  keywords?: string[];
  /** Files the code graph says define a symbol with exactly this name. */
  definingFiles?: string[];
}

const DEFAULT_LIMIT = 50;

const squash = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** `GitHistoryAgent`, `git-history-agent` → [git, history, agent]. */
export function nameTokens(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1);
}

function baseNameOf(file: string): string {
  const base = file.split('/').pop() ?? file;
  return base.replace(/\.(test|spec|d)(?=\.)/i, '').replace(/\.[^.]+$/, '');
}

const isTestFile = (file: string): boolean =>
  /(^|\/)(tests?|__tests__|test-results)\//.test(file) || /\.(test|spec)\.[^.]+$/.test(file);

/** `files` that say something about the entity, strongest evidence first. */
export function rankEvidenceFiles(files: string[], query: EvidenceQuery, limit = DEFAULT_LIMIT): string[] {
  const target = squash(query.name);
  if (!target) return [];
  const wanted = [...new Set(nameTokens(query.name))];
  const keywords = [...new Set((query.keywords ?? []).flatMap(nameTokens))].filter((k) => !wanted.includes(k));
  const defining = new Set(query.definingFiles ?? []);
  const wantsTests = /tests?$|suites?$|harness$/i.test(query.name);

  const tokensOf = new Map(files.map((f) => [f, new Set(nameTokens(f))]));
  // A word most paths contain ("agent", "src") says little; weigh by rarity.
  const seenIn = new Map<string, number>();
  for (const tokens of tokensOf.values()) for (const t of tokens) seenIn.set(t, (seenIn.get(t) ?? 0) + 1);
  const weight = (t: string): number => Math.log(1 + files.length / (seenIn.get(t) ?? files.length));
  const totalWanted = wanted.reduce((sum, t) => sum + weight(t), 0) || 1;

  const scored: Array<{ file: string; score: number }> = [];
  for (const file of files) {
    const base = squash(baseNameOf(file));
    const tokens = tokensOf.get(file) ?? new Set<string>();
    const baseTokens = new Set(nameTokens(baseNameOf(file)));

    let score = 0;
    if (defining.has(file)) score += 100;
    if (base === target) score += 90;
    else if (base.includes(target)) score += 60;
    else if (base.length >= 6 && target.includes(base)) score += 45;
    else if (squash(file).includes(target)) score += 35;
    score += (30 * wanted.filter((t) => baseTokens.has(t)).reduce((s, t) => s + weight(t), 0)) / totalWanted;
    score += (10 * wanted.filter((t) => tokens.has(t)).reduce((s, t) => s + weight(t), 0)) / totalWanted;
    score += Math.min(8, keywords.filter((k) => tokens.has(k)).reduce((s, k) => s + weight(k), 0));

    if (score <= 0) continue;
    if (isTestFile(file) !== wantsTests) score *= wantsTests ? 0.8 : 0.5;
    scored.push({ file, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.file.localeCompare(b.file))
    .slice(0, limit)
    .map((s) => s.file);
}

/**
 * The files to analyse one entity from: its own best matches, then the files its
 * parent was read from, which is where a proposed entity was seen.
 */
export function withParentFiles(own: string[], parentFiles: string[], ownFirst = 3): string[] {
  return [...new Set([...own.slice(0, ownFirst), ...parentFiles, ...own.slice(ownFirst)])];
}

/**
 * At most `maxLines` lines of `content`: the top of the file, or, when `name`
 * first appears further down, the file's head plus the part around that place.
 */
export function excerptFor(content: string, name: string, maxLines: number): string {
  const lines = content.split('\n');
  if (lines.length <= maxLines) return content;
  const target = squash(name);
  const hit = target ? lines.findIndex((l) => squash(l).includes(target)) : -1;
  if (hit < maxLines) return `${lines.slice(0, maxLines).join('\n')}\n// ... truncated ...`;

  const head = Math.floor(maxLines / 5);
  const body = maxLines - head;
  const from = Math.max(head, Math.min(hit - Math.floor(body / 4), lines.length - body));
  const to = from + body;
  return [
    ...lines.slice(0, head),
    `// ... lines ${head + 1}-${from} omitted ...`,
    ...lines.slice(from, to),
    ...(to < lines.length ? ['// ... truncated ...'] : []),
  ].join('\n');
}

/**
 * True when nothing shows the entity exists: the analysis found no trace of it
 * in the files it was given, and the code graph has no symbol of that name.
 */
export function isUnproven(evidenceGap: boolean, name: string, graphSymbols: string[]): boolean {
  if (!evidenceGap) return false;
  const target = squash(name);
  return !graphSymbols.some((s) => squash(s) === target);
}
