/**
 * Legacy consumer helpers — Phase 42.2 Plan 04.
 *
 * Free functions that port the non-graph methods previously hung off
 * `PersistenceAgent` and `GraphDatabaseAdapter`. These methods touch
 * the filesystem (insight markdown / PUML / PNG files) but do not require km-core graph access
 * beyond the read primitives already exposed on `KmCoreAdapter`.
 *
 * The trio of legacy modules (persistence-agent.ts,
 * graph-database-adapter.ts, GraphDatabaseService.js) was retired in
 * this plan. tools.ts / content-validation-agent.ts
 * now call these helpers + the km-core adapter directly.
 *
 * Logging: process.stderr.write only (CLAUDE.md no-console-log).
 */

import * as fs from 'fs';
import * as path from 'path';
import type { KmCoreAdapter } from './km-core-adapter.js';

// ---------------------------------------------------------------------------
// cleanupEntityFiles
// ---------------------------------------------------------------------------

/**
 * Port of `PersistenceAgent.cleanupEntityFiles(...)`.
 *
 * Filesystem-only — removes entity-named insight markdown, PUML, and PNG
 * files. When `cleanOrphans` is true, queries the adapter for all entities
 * and removes any file whose name doesn't match a live entity (skipping
 * underscore-prefixed style files + README).
 */
export async function cleanupEntityFiles(
  adapter: KmCoreAdapter,
  insightsDir: string,
  params: { entityName?: string; team: string; cleanOrphans?: boolean },
): Promise<{
  deletedFiles: string[];
  errors: string[];
}> {
  const result = { deletedFiles: [] as string[], errors: [] as string[] };
  const pumlDir = path.join(insightsDir, 'puml');
  const imagesDir = path.join(insightsDir, 'images');

  const toKebabCase = (s: string): string =>
    s
      .replace(/([a-z])([A-Z])/g, '$1-$2')
      .replace(/[\s_]+/g, '-')
      .toLowerCase();

  try {
    if (params.entityName) {
      const kebabName = toKebabCase(params.entityName);
      const filesToCheck: string[] = [
        path.join(insightsDir, `${params.entityName}.md`),
      ];

      if (fs.existsSync(pumlDir)) {
        const pumlFiles = fs
          .readdirSync(pumlDir)
          .filter((f) => f.startsWith(`${kebabName}-`))
          .map((f) => path.join(pumlDir, f));
        filesToCheck.push(...pumlFiles);
      }
      if (fs.existsSync(imagesDir)) {
        const pngFiles = fs
          .readdirSync(imagesDir)
          .filter((f) => f.startsWith(`${kebabName}-`))
          .map((f) => path.join(imagesDir, f));
        filesToCheck.push(...pngFiles);
      }

      for (const file of filesToCheck) {
        if (fs.existsSync(file)) {
          fs.unlinkSync(file);
          result.deletedFiles.push(file);
        }
      }
    }

    if (params.cleanOrphans) {
      const allEntities = await adapter.queryEntities();
      const entityNames = new Set(allEntities.map((e) => e.name));
      const entityKebabNames = new Set(allEntities.map((e) => toKebabCase(e.name)));

      // Insight markdown files
      if (fs.existsSync(insightsDir)) {
        const insightFiles = fs
          .readdirSync(insightsDir)
          .filter((f) => f.endsWith('.md'));
        for (const file of insightFiles) {
          const entityName = file.replace('.md', '');
          if (
            !entityNames.has(entityName) &&
            entityName !== 'README' &&
            !file.startsWith('_')
          ) {
            const filePath = path.join(insightsDir, file);
            fs.unlinkSync(filePath);
            result.deletedFiles.push(filePath);
          }
        }
      }

      // PUML orphans (progressive prefix match)
      if (fs.existsSync(pumlDir)) {
        const pumlFiles = fs
          .readdirSync(pumlDir)
          .filter((f) => f.endsWith('.puml'));
        for (const file of pumlFiles) {
          if (file.startsWith('_')) continue;
          const parts = file.replace('.puml', '').split('-');
          let matched = false;
          for (let i = parts.length - 1; i > 0; i--) {
            const prefix = parts.slice(0, i).join('-');
            if (entityKebabNames.has(prefix)) {
              matched = true;
              break;
            }
          }
          if (!matched) {
            const filePath = path.join(pumlDir, file);
            fs.unlinkSync(filePath);
            result.deletedFiles.push(filePath);
          }
        }
      }
    }
  } catch (err) {
    result.errors.push(err instanceof Error ? err.message : String(err));
  }

  return result;
}
