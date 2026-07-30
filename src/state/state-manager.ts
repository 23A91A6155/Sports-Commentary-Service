import { MatchState } from '../types/index.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('StateManager');

export class StateManager {
  private state: Map<string, MatchState>;

  constructor() {
    this.state = new Map();
  }

  public getState(matchId: string): MatchState | undefined {
    return this.state.get(matchId);
  }

  public setState(matchId: string, matchState: MatchState): void {
    this.state.set(matchId, matchState);
    logger.debug(`State updated for match ${matchId}`);
  }

  public removeState(matchId: string): void {
    if (this.state.delete(matchId)) {
      logger.info(`State removed for match ${matchId}`);
    }
  }

  public clear(): void {
    this.state.clear();
    logger.info('All states cleared');
  }

  public has(matchId: string): boolean {
    return this.state.has(matchId);
  }
}
