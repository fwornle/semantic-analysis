# Configuration Reference

All runtime behavior of the MCP Semantic Analysis Server is controlled through externalized YAML configuration files in the `config/` directory. This eliminates hardcoded constants and makes tuning possible without code changes.

## Directory Structure

```
config/
  agent-tuning.yaml       # Per-agent batch sizes, timeouts, tuning params
  agents.yaml             # Agent definitions (names, icons, grid positions)
  model-tiers.yaml        # LLM model tier mappings (premium/standard/economy)
  transcript-formats.json # Transcript extraction format definitions
  workflows/
    wave-analysis.yaml    # The analysis workflow (batch = wave analysis)
```

## agent-tuning.yaml

Default batch sizes, timeouts, and tuning parameters for individual agents.

```yaml
code_graph:
  memgraph_check_timeout_ms: 5000   # Memgraph connectivity check timeout
  uv_process_timeout_ms: 300000     # UV process timeout for large codebases

documentation_linker:
  reference_batch_size: 10          # Batch size for resolving unresolved references

deduplication:
  batch_size: 100                   # Similarity detection batch size
```

**Adding new agent parameters:** Add a new top-level key matching the agent's step name, then add parameters underneath. Agents read them through `loadAgentTuningConfig()`.

## workflows/wave-analysis.yaml

The one analysis workflow. `WaveController` runs its waves in sequence, up to `max_agents_per_wave` agents in parallel inside a wave, and persists after each wave. The component tree it starts from is `component-manifest.yaml`.

## agents.yaml

Defines agent metadata for the dashboard workflow graph visualization (names, icons, grid positions).

## model-tiers.yaml

Maps tier names (`premium`, `standard`, `economy`) to specific LLM models and providers. Steps reference tiers rather than specific models, allowing model upgrades without workflow changes.

## Adding New Configuration

1. **New agent parameter**: Add to `agent-tuning.yaml` under the agent's key, read it with `loadAgentTuningConfig()`
2. **New component**: Add to `component-manifest.yaml`
