import axios, { AxiosInstance, AxiosError } from 'axios';
import { MatchState, ExternalMatchResponse } from '../types/index.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('SportsApiClient');

export class SportsApiClient {
  private axiosInstance: AxiosInstance;

  constructor(baseUrl: string, apiKey: string) {
    this.axiosInstance = axios.create({
      baseURL: baseUrl,
      timeout: 10000,
      headers: {
        'X-API-Key': apiKey,
        'Accept': 'application/json'
      }
    });
  }

  public async fetchMatch(matchId: string): Promise<MatchState> {
    const maxRetries = 3;
    const baseDelay = 1000;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        logger.debug(`Fetching match ${matchId}, attempt ${attempt + 1}`);
        const response = await this.axiosInstance.get<ExternalMatchResponse>(`/matches/${matchId}`);
        const data = response.data;

        return {
          matchId: data.matchId,
          status: data.status,
          homeTeam: data.homeTeam,
          awayTeam: data.awayTeam,
          score: data.score,
          goals: data.goals || [],
          cards: data.cards || [],
          substitutions: data.substitutions || []
        };
      } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
          if (error.response && error.response.status >= 400 && error.response.status < 500) {
            logger.error(`Client error fetching match ${matchId}: ${error.response.status}`);
            throw error; // No retry for 4xx
          }
          
          if (this.isRetryableError(error)) {
            if (attempt === maxRetries) {
              logger.error(`Max retries reached for fetching match ${matchId}`);
              throw error;
            }
            
            const delay = baseDelay * Math.pow(2, attempt);
            logger.warn({ matchId, error: (error as Error).message, attempt: attempt + 1 }, 'Retryable error fetching match, retrying');
            await new Promise(resolve => setTimeout(resolve, delay));
            continue;
          }
        }
        
        throw error;
      }
    }
    
    throw new Error('Unreachable code in fetchMatch');
  }

  private isRetryableError(error: AxiosError): boolean {
    if (!error.response) {
      // Network error or timeout
      return true;
    }
    // 5xx errors
    return error.response.status >= 500 && error.response.status < 600;
  }
}
