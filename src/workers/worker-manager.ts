import { PollingWorker } from './polling-worker.js';
import type { SportsApiClient } from '../clients/sports-api-client.js';
import type { StateManager } from '../state/state-manager.js';
import type { SSEManager } from '../sse/sse-manager.js';
import type { TokenBucket } from '../ratelimiter/token-bucket.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('worker-manager');

interface WorkerManagerDeps {
  apiClient: SportsApiClient;
  stateManager: StateManager;
  sseManager: SSEManager;
  rateLimiter: TokenBucket;
  pollingIntervalSeconds: number;
}

/**
 * Manages the lifecycle of polling workers.
 */
export class WorkerManager {
  private readonly workers: Map<string, PollingWorker> = new Map();
  private readonly deps: WorkerManagerDeps;

  /**
   * Creates a new WorkerManager.
   *
   * @param deps - Shared dependencies for all polling workers
   */
  constructor(deps: WorkerManagerDeps) {
    this.deps = deps;
  }

  /**
   * Starts a new worker for the given match if one does not already exist.
   *
   * @param matchId - The ID of the match to monitor
   */
  startWorker(matchId: string): void {
    if (this.workers.has(matchId)) {
      log.info({ matchId }, 'Worker already running for match');
      return;
    }

    const worker = new PollingWorker(matchId, this.deps);
    this.workers.set(matchId, worker);
    
    worker.start().catch((err) => {
      log.error({ matchId, err }, 'Failed to start worker');
    });
    
    log.info({ matchId }, 'Started worker for match');
  }

  /**
   * Stops the worker for the given match.
   *
   * @param matchId - The ID of the match
   */
  stopWorker(matchId: string): void {
    const worker = this.workers.get(matchId);
    if (worker) {
      worker.stop();
      this.workers.delete(matchId);
      this.deps.stateManager.removeState(matchId);
      log.info({ matchId }, 'Stopped worker for match');
    }
  }

  /**
   * Stops all active workers.
   */
  stopAllWorkers(): void {
    for (const [matchId, worker] of this.workers.entries()) {
      worker.stop();
      this.deps.stateManager.removeState(matchId);
    }
    this.workers.clear();
    log.info('Stopped all workers');
  }

  /**
   * Gets the number of currently active workers.
   *
   * @returns The active worker count
   */
  getActiveWorkerCount(): number {
    return this.workers.size;
  }

  /**
   * Checks if a worker is running for the given match.
   *
   * @param matchId - The ID of the match
   * @returns True if running, false otherwise
   */
  hasWorker(matchId: string): boolean {
    return this.workers.has(matchId);
  }
}
