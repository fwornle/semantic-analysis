/**
 * Loads config/agent-tuning.yaml.
 *
 * The other YAML files next to it have their own readers: the dashboard server
 * reads agents.yaml and workflows/*.yaml, the waves read component-manifest.yaml.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { parse } from 'yaml';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Agent tuning configuration from agent-tuning.yaml */
export interface AgentTuningConfig {
  code_graph: {
    memgraph_check_timeout_ms: number;
    uv_process_timeout_ms: number;
  };
  documentation_linker: {
    reference_batch_size: number;
  };
  deduplication: {
    batch_size: number;
  };
}

let cached: AgentTuningConfig | null = null;

export function loadAgentTuningConfig(configDir?: string): AgentTuningConfig {
  if (cached) return cached;
  const configPath = path.join(configDir || path.join(__dirname, '../../config'), 'agent-tuning.yaml');
  if (!fs.existsSync(configPath)) {
    throw new Error(`Agent tuning configuration not found: ${configPath}`);
  }
  cached = parse(fs.readFileSync(configPath, 'utf-8')) as AgentTuningConfig;
  return cached;
}
