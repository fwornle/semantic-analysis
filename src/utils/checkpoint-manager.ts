/**
 * Checkpoint Manager
 *
 * Manages workflow checkpoints in a separate file that's NOT git-tracked.
 * This prevents meaningless timestamp-only updates to the main knowledge export JSON.
 *
 * Checkpoints stored: workflow-checkpoints.json (workflowDir())
 * - lastVibeAnalysis: When vibe/LSL analysis was last run
 * - lastGitAnalysis: When git commit analysis was last run
 * - lastSuccessfulWorkflowCompletion: When a full workflow completed successfully
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { log } from '../logging.js';
import { workflowDir } from '../data-paths.js';

// Derive the coding repo root from this file's location
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// This file is at: integrations/semantic-analysis/src/utils/checkpoint-manager.ts
// Coding root is 5 levels up
const CODING_ROOT = process.env.CODING_TOOLS_PATH || process.env.CODING_REPO || path.resolve(__dirname, '../../../../..');

export interface WorkflowCheckpoints {
  lastVibeAnalysis?: string;
  lastGitAnalysis?: string;
  lastSuccessfulWorkflowCompletion?: string;
  lastUpdated?: string;
}

export class CheckpointManager {
  private checkpointPath: string;

  /**
   * @param repositoryPath - Path to the repository root
   */
  constructor(repositoryPath: string) {
    this.checkpointPath = path.join(workflowDir(repositoryPath), 'workflow-checkpoints.json');
  }

  /**
   * Load all checkpoints from file
   */
  loadCheckpoints(): WorkflowCheckpoints {
    try {
      if (fs.existsSync(this.checkpointPath)) {
        const content = fs.readFileSync(this.checkpointPath, 'utf8');
        return JSON.parse(content);
      }
    } catch (error) {
      log('Could not load checkpoints', 'warning', { error, path: this.checkpointPath });
    }
    return {};
  }

  /**
   * Save all checkpoints to file
   */
  private saveCheckpoints(checkpoints: WorkflowCheckpoints): void {
    try {
      // Ensure .data directory exists
      const dataDir = path.dirname(this.checkpointPath);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }

      checkpoints.lastUpdated = new Date().toISOString();
      fs.writeFileSync(this.checkpointPath, JSON.stringify(checkpoints, null, 2));
      log('Checkpoints saved', 'debug', { path: this.checkpointPath });
    } catch (error) {
      log('Could not save checkpoints', 'warning', { error, path: this.checkpointPath });
    }
  }

  /**
   * Get the last vibe analysis timestamp
   */
  getLastVibeAnalysis(): Date | null {
    const checkpoints = this.loadCheckpoints();
    if (checkpoints.lastVibeAnalysis) {
      return new Date(checkpoints.lastVibeAnalysis);
    }
    return null;
  }

  /**
   * Set the last vibe analysis timestamp
   */
  setLastVibeAnalysis(timestamp: Date): void {
    const checkpoints = this.loadCheckpoints();
    checkpoints.lastVibeAnalysis = timestamp.toISOString();
    this.saveCheckpoints(checkpoints);
    log('Vibe analysis checkpoint updated', 'info', { timestamp: timestamp.toISOString() });
  }

  /**
   * Get the last git analysis timestamp
   */
  getLastGitAnalysis(): Date | null {
    const checkpoints = this.loadCheckpoints();
    // Check for successful workflow completion first (more reliable), then git analysis
    if (checkpoints.lastSuccessfulWorkflowCompletion) {
      return new Date(checkpoints.lastSuccessfulWorkflowCompletion);
    }
    if (checkpoints.lastGitAnalysis) {
      return new Date(checkpoints.lastGitAnalysis);
    }
    return null;
  }

  /**
   * Set the last git analysis timestamp
   */
  setLastGitAnalysis(timestamp: Date): void {
    const checkpoints = this.loadCheckpoints();
    checkpoints.lastGitAnalysis = timestamp.toISOString();
    this.saveCheckpoints(checkpoints);
    log('Git analysis checkpoint updated', 'info', { timestamp: timestamp.toISOString() });
  }

  /**
   * Get the last successful workflow completion timestamp
   */
  getLastSuccessfulWorkflowCompletion(): Date | null {
    const checkpoints = this.loadCheckpoints();
    if (checkpoints.lastSuccessfulWorkflowCompletion) {
      return new Date(checkpoints.lastSuccessfulWorkflowCompletion);
    }
    return null;
  }

  /**
   * Set the last successful workflow completion timestamp
   */
  setLastSuccessfulWorkflowCompletion(timestamp: Date): void {
    const checkpoints = this.loadCheckpoints();
    checkpoints.lastSuccessfulWorkflowCompletion = timestamp.toISOString();
    this.saveCheckpoints(checkpoints);
    log('Workflow completion checkpoint updated', 'info', { timestamp: timestamp.toISOString() });
  }
}
