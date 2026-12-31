/**
 * The one place a GraphKMStore is opened outside sse-server.ts.
 *
 * WHY THIS EXISTS. Four call sites each constructed their own store. One
 * (`wave-controller.ts`) was right; three addressed
 * `.data/knowledge-graph-migrated/`, a directory that exists nowhere — so the
 * entity WRITER (`create_ukb_entity_with_insight`) wrote where nothing reads and
 * `refresh_entity` read what nothing wrote. Phase 42.2 Plan 05 collapsed that
 * directory into the canonical one and reverted wave-controller's path; the other
 * three were never updated.
 *
 * Repointing them is not enough on its own, for two reasons.
 *
 * 1. WRITERS ARE SINGLE-OWNER. `sse-server.ts` imports `handleToolCall` from
 *    `tools.js`, so those handlers run INSIDE the process that already holds the
 *    store open. A second `new GraphKMStore` on the same Dolt database means a
 *    second in-memory graph over it, writing behind the first one's cache. On
 *    the host, obs-api (port 12436) is the knowledge graph's single writer for
 *    the life of that process.
 *
 * 2. `close()` IS NOT A NO-OP. It flushes pending writes, commits them and
 *    closes the store's connection pool. `handleCreateUkbEntity` has
 *    `finally { await adapter.close() }`. Hand it a BORROWED store and every
 *    call would close sse-server's pool out from under it — while review reads
 *    the call as harmless.
 *
 * So ownership is explicit here, and `release()` is the only sanctioned route to
 * `adapter.close()`. `tests/scope/phantom-store.test.mjs` enforces that.
 */

import path from 'node:path';
import { createKmCoreAdapter, type KmCoreAdapter } from './km-core-adapter.js';
import { dataPaths, localKbLayout, repositoryRoot } from '../data-paths.js';

/**
 * Returns the host's open store, or null while it is still hydrating.
 *
 * A FUNCTION rather than a store reference, matching the idiom already used by
 * `scripts/observations-api-server.mjs` (`kmStoreGetter: () => ...`): sse-server
 * constructs its store at module top level but opens it later, so a reference
 * registered at construction time would hand out a half-open store.
 */
type KmStoreProvider = () => object | null;

let provider: KmStoreProvider | null = null;

export function setKmStoreProvider(fn: KmStoreProvider): void {
  provider = fn;
}

/** Test seam, and the way an entry point opts out. */
export function clearKmStoreProvider(): void {
  provider = null;
}

export function hasKmStoreProvider(): boolean {
  return provider !== null;
}

/** Thrown when the host owns the store but has not finished opening it. */
export class KmStoreNotReadyError extends Error {
  constructor() {
    super(
      'the knowledge graph is still being opened by this process — retry in a ' +
        'moment. (Not falling back to a private store: that would be a second ' +
        'writer with its own cached graph on the same database.)',
    );
    this.name = 'KmStoreNotReadyError';
  }
}

export interface AcquiredStore {
  store: object;
  adapter: KmCoreAdapter;
  /** False when the store was borrowed from the host and must not be closed. */
  owned: boolean;
  /** The ONLY sanctioned path to adapter.close(). A no-op when borrowed. */
  release(): Promise<void>;
}

export interface AcquireOptions {
  repositoryPath?: string;
  /** The tenant to tag writes with. Resolve it with requireTenant(). */
  team: string;
  /** A caller-owned open store, e.g. WaveControllerConfig.kmStore. */
  injected?: object;
}

/**
 * Get a store and an adapter, borrowing the host's when there is one.
 *
 * Three outcomes, which a nullable store reference could not express:
 *
 *   no provider registered       stdio-MCP (server.ts / index.ts), or a detached
 *                                child — open a private store
 *   provider returns a store     in sse-server, open — borrow it, never close it
 *   provider returns null        in sse-server, still hydrating — THROW
 *
 * That third row is the point. Falling back to opening a private store there is
 * exactly the double-open this module exists to prevent.
 */
export async function acquireKmStore(opts: AcquireOptions): Promise<AcquiredStore> {
  // An explicit injection wins over the module singleton: obs-api injects
  // through WaveControllerConfig.kmStore in a DIFFERENT process from the one
  // where this singleton lives, and both routes have to keep working.
  if (opts.injected) {
    return borrow(opts.injected, opts.team);
  }
  if (provider) {
    const hosted = provider();
    if (!hosted) throw new KmStoreNotReadyError();
    return borrow(hosted, opts.team);
  }

  const root = repositoryRoot(opts.repositoryPath);
  const DATA = await dataPaths(root);
  DATA.ensureDataHome();
  const dolt = DATA.doltConnection('knowledge');
  const where = `${dolt.host}:${dolt.port}/${dolt.database}`;

  const km = await import('@fwornle/km-core');
  const layout = (await localKbLayout(root)) as import('@fwornle/km-core').GraphKMStoreOptions['layout'];
  const store = new km.GraphKMStore({
    dolt,
    exportDir: DATA.graphExportsDir(),
    layout,
    // The curated dir obs-api opens, so a standalone run and an in-process run
    // see the SAME 61 classes. `config/ontologies` carries the host upper
    // WITHOUT the LearningArtifact axis, and one database read through two
    // vocabularies is decided by how the process happened to be launched.
    ontologyDir: path.join(root, 'config', 'ontologies', 'obs-api'),
    // No `domains`. It is a TOPIC slot, not a tenant slot — see
    // sse-server.ts, which documents the measurement. A tenant name here
    // matches nothing and makes the export filename scope-dependent.
    debounceMs: 5000,
  });

  try {
    await store.open();
  } catch (e) {
    // Name the real cause. The generic "Database failed to open" is what made
    // the equivalent wave-analysis bug take three months to find.
    // The connection's password never goes into the message.
    let msg = e instanceof Error ? e.message : String(e);
    msg = msg.replace(/(mysql:\/\/[^:/@\s]*:)[^@\s]*@/g, '$1***@');
    if (dolt.password) msg = msg.split(dolt.password).join('***');
    throw new Error(
      `cannot open the knowledge graph at ${where}: ${msg}\n` +
        'The knowledge graph is the `knowledge` database of the dolt sql-server ' +
        'that supervisord runs in the coding-services container (program `dolt`). ' +
        'Check that it is RUNNING:\n' +
        '  docker exec coding-services supervisorctl status backend-services:dolt',
    );
  }

  const adapter = createKmCoreAdapter({ store, team: opts.team });
  let released = false;
  return {
    store,
    adapter,
    owned: true,
    release: async () => {
      if (released) return;
      released = true;
      await adapter.close();
    },
  };
}

function borrow(store: object, team: string): AcquiredStore {
  return {
    store,
    adapter: createKmCoreAdapter({ store: store as never, team }),
    owned: false,
    // Deliberately empty. The host opened it and keeps using it after we
    // finish; closing it would persist the whole graph and drop its handle.
    release: async () => {},
  };
}
