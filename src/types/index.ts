import type { FastifyReply } from 'fastify';

/** Raw goal data from match state */
export interface Goal {
  team: string;
  player: string;
  minute: number;
  score: string;
}

/** Raw card data from match state */
export interface Card {
  team: string;
  player: string;
  minute: number;
  cardType: 'yellow' | 'red';
}

/** Raw substitution data from match state */
export interface Substitution {
  team: string;
  playerIn: string;
  playerOut: string;
  minute: number;
}

/** Complete match state from external API */
export interface MatchState {
  matchId: string;
  status: string;
  homeTeam: string;
  awayTeam: string;
  score: string;
  goals: Goal[];
  cards: Card[];
  substitutions: Substitution[];
}

/** SSE event for a goal */
export interface GoalEvent {
  type: 'goal';
  matchId: string;
  team: string;
  player: string;
  minute: number;
  score: string;
}

/** SSE event for a card */
export interface CardEvent {
  type: 'card';
  matchId: string;
  team: string;
  player: string;
  minute: number;
  cardType: 'yellow' | 'red';
}

/** SSE event for a substitution */
export interface SubstitutionEvent {
  type: 'substitution';
  matchId: string;
  team: string;
  playerIn: string;
  playerOut: string;
  minute: number;
}

/** Union of all match event types */
export type MatchEvent = GoalEvent | CardEvent | SubstitutionEvent;

/** Circuit breaker states */
export enum CircuitBreakerState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

/** Connected SSE client */
export interface SSEClient {
  id: string;
  reply: FastifyReply;
}

/** Application configuration */
export interface AppConfig {
  port: number;
  externalApiUrl: string;
  apiKey: string;
  pollingIntervalSeconds: number;
}

/** Watchlist request body */
export interface WatchMatchesBody {
  matchIds: string[];
}

/** External API response for a single match */
export interface ExternalMatchResponse {
  matchId: string;
  status: string;
  homeTeam: string;
  awayTeam: string;
  score: string;
  goals: Goal[];
  cards: Card[];
  substitutions: Substitution[];
}
