import { CircuitBreakerState } from '../types/index.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('CircuitBreaker');

export class CircuitBreaker {
  private state: CircuitBreakerState;
  private failureCount: number;
  private lastFailureTime: number;

  constructor(
    private matchId: string,
    private failureThreshold: number = 3,
    private resetTimeoutMs: number = 60000
  ) {
    this.state = CircuitBreakerState.CLOSED;
    this.failureCount = 0;
    this.lastFailureTime = 0;
  }

  public getState(): CircuitBreakerState {
    return this.state;
  }

  public canRequest(): boolean {
    if (this.state === CircuitBreakerState.CLOSED) {
      return true;
    }

    if (this.state === CircuitBreakerState.OPEN) {
      const now = Date.now();
      if (now - this.lastFailureTime >= this.resetTimeoutMs) {
        this.state = CircuitBreakerState.HALF_OPEN;
        logger.info(`Circuit breaker for ${this.matchId} transition to HALF_OPEN`);
        return true;
      }
      return false;
    }

    // HALF_OPEN
    return true;
  }

  public recordSuccess(): void {
    if (this.state !== CircuitBreakerState.CLOSED) {
      logger.info(`Circuit breaker for ${this.matchId} reset to CLOSED`);
    }
    this.reset();
  }

  public recordFailure(): void {
    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.state = CircuitBreakerState.OPEN;
      this.lastFailureTime = Date.now();
      logger.warn(`Circuit breaker for ${this.matchId} transition to OPEN (failed during HALF_OPEN)`);
    } else if (this.state === CircuitBreakerState.CLOSED) {
      this.failureCount += 1;
      if (this.failureCount >= this.failureThreshold) {
        this.state = CircuitBreakerState.OPEN;
        this.lastFailureTime = Date.now();
        logger.warn(`Circuit breaker for ${this.matchId} transition to OPEN (failure threshold reached)`);
      }
    }
  }

  public reset(): void {
    this.state = CircuitBreakerState.CLOSED;
    this.failureCount = 0;
  }
}
