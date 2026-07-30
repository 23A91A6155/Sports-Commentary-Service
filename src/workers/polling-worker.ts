import type { SportsApiClient } from '../clients/sports-api-client.js';
import type { StateManager } from '../state/state-manager.js';
import type { SSEManager } from '../sse/sse-manager.js';
import type { TokenBucket } from '../ratelimiter/token-bucket.js';
import { CircuitBreaker } from '../circuitbreaker/circuit-breaker.js';
import { ChangeDetector } from '../events/change-detector.js';
import { createLogger } from '../utils/logger.js';
import type { CircuitBreakerState } from '../types/index.js';

const log = createLogger('polling-worker');

interface PollingWorkerDeps {
  apiClient: SportsApiClient;
  stateManager: StateManager;
  sseManager: SSEManager;
  rateLimiter: TokenBucket;
  pollingIntervalSeconds: number;
}

/**
 * Worker responsible for polling a specific match's state at a regular interval.
 */
export class PollingWorker {
  private readonly abortController: AbortController = new AbortController();
  private running: boolean = false;
  private readonly circuitBreaker: CircuitBreaker;
  private timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private readonly matchId: string;
  private readonly deps: PollingWorkerDeps;

  /**
   * Creates a new PollingWorker.
   *
   * @param matchId - The ID of the match to poll
   * @param deps - Dependencies required for polling
   */
  constructor(matchId: string, deps: PollingWorkerDeps) {
    this.matchId = matchId;
    this.deps = deps;
    this.circuitBreaker = new CircuitBreaker(matchId);
  }

  /**
   * Starts the polling loop.
   *
   * @returns A promise that resolves when the worker has started
   */
  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    log.info({ matchId: this.matchId }, 'Starting polling worker');
    this.scheduleNextPoll(0);
  }

  /**
   * Stops the polling loop and cancels any pending requests or timeouts.
   */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.abortController.abort();
    if (this.timeoutHandle !== null) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
    log.info({ matchId: this.matchId }, 'Stopped polling worker');
  }

  /**
   * Executes a single polling iteration.
   */
  private async poll(): Promise<void> {
    if (!this.running || this.abortController.signal.aborted) {
      return;
    }

    if (!this.circuitBreaker.canRequest()) {
      log.warn({ matchId: this.matchId }, 'Circuit breaker open, skipping poll');
      return;
    }

    await this.deps.rateLimiter.acquire();
    
    if (this.abortController.signal.aborted) {
      return;
    }

    try {
      const currentState = await this.deps.apiClient.fetchMatch(this.matchId);
      const previousState = this.deps.stateManager.getState(this.matchId) || undefined;
      
      const events = ChangeDetector.detectChanges(this.matchId, previousState, currentState);
      this.deps.stateManager.setState(this.matchId, currentState);

      for (const event of events) {
        this.deps.sseManager.broadcast(event);
      }

      this.circuitBreaker.recordSuccess();
    } catch (error) {
      log.error({ matchId: this.matchId, error }, 'Failed to fetch match state');
      this.circuitBreaker.recordFailure();
    }
  }

  /**
   * Schedules the next polling iteration.
   *
   * @param delayMs - The delay in milliseconds before the next poll (defaults to interval)
   */
  private scheduleNextPoll(delayMs?: number): void {
    if (!this.running || this.abortController.signal.aborted) {
      return;
    }
    
    const delay = delayMs !== undefined ? delayMs : this.deps.pollingIntervalSeconds * 1000;

    this.timeoutHandle = setTimeout(() => {
      this.poll().then(() => {
        this.scheduleNextPoll();
      }).catch(err => {
        log.error({ matchId: this.matchId, err }, 'Unhandled error in poll loop');
        this.scheduleNextPoll();
      });
    }, delay);
  }

  /**
   * Returns whether the worker is currently running.
   *
   * @returns True if running, false otherwise
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Returns the current state of the circuit breaker for this worker.
   *
   * @returns The circuit breaker state
   */
  getCircuitBreakerState(): CircuitBreakerState {
    return this.circuitBreaker.getState();
  }
}
