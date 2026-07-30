import type { WorkerManager } from '../workers/worker-manager.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('watchlist-manager');

/**
 * Manages the set of matches currently being watched.
 */
export class WatchlistManager {
  private readonly matchIds: Set<string> = new Set();
  private readonly workerManager: WorkerManager;

  /**
   * Creates an instance of WatchlistManager.
   *
   * @param workerManager - The manager responsible for starting and stopping polling workers
   */
  constructor(workerManager: WorkerManager) {
    this.workerManager = workerManager;
  }

  /**
   * Adds new matches to the watchlist and starts their respective workers.
   *
   * @param matchIds - An array of match IDs to add
   */
  addMatches(matchIds: string[]): void {
    for (const matchId of matchIds) {
      if (this.matchIds.has(matchId)) {
        log.info({ matchId }, 'Match is already being watched, skipping');
        continue;
      }
      this.matchIds.add(matchId);
      this.workerManager.startWorker(matchId);
      log.info({ matchId }, 'Added match to watchlist');
    }
  }

  /**
   * Retrieves the list of all matches currently being watched.
   *
   * @returns An array of watched match IDs
   */
  getMatches(): string[] {
    return Array.from(this.matchIds);
  }

  /**
   * Removes all matches from the watchlist and stops their workers.
   */
  removeAllMatches(): void {
    for (const matchId of this.matchIds) {
      this.workerManager.stopWorker(matchId);
    }
    this.matchIds.clear();
    log.info('Removed all matches from watchlist');
  }

  /**
   * Removes a single match from the watchlist and stops its worker.
   *
   * @param matchId - The ID of the match to remove
   */
  removeMatch(matchId: string): void {
    if (this.matchIds.has(matchId)) {
      this.workerManager.stopWorker(matchId);
      this.matchIds.delete(matchId);
      log.info({ matchId }, 'Removed match from watchlist');
    }
  }

  /**
   * Checks if a match is currently being watched.
   *
   * @param matchId - The ID of the match
   * @returns True if the match is in the watchlist, false otherwise
   */
  has(matchId: string): boolean {
    return this.matchIds.has(matchId);
  }
}
