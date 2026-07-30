import { createLogger } from '../utils/logger.js';

const logger = createLogger('TokenBucket');

export class TokenBucket {
  private tokens: number;
  private lastRefillTime: number;

  constructor(private maxTokens: number = 10, private refillRatePerMinute: number = 10) {
    this.tokens = this.maxTokens;
    this.lastRefillTime = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsedTimeInMinutes = (now - this.lastRefillTime) / 60000;
    const tokensToAdd = elapsedTimeInMinutes * this.refillRatePerMinute;

    if (tokensToAdd > 0) {
      this.tokens = Math.min(this.maxTokens, this.tokens + tokensToAdd);
      this.lastRefillTime = now;
    }
  }

  public async acquire(): Promise<void> {
    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return Promise.resolve();
    }

    const tokensNeeded = 1 - this.tokens;
    const timeToWaitMs = (tokensNeeded / this.refillRatePerMinute) * 60000;

    logger.debug(`Bucket empty, waiting for ${timeToWaitMs} ms`);

    await new Promise(resolve => setTimeout(resolve, timeToWaitMs));
    return this.acquire();
  }

  public getAvailableTokens(): number {
    this.refill();
    return Math.floor(this.tokens);
  }

  public reset(): void {
    this.tokens = this.maxTokens;
    this.lastRefillTime = Date.now();
    logger.info('Token bucket reset');
  }
}
