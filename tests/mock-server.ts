import fastify, { FastifyInstance } from 'fastify';
import type { ExternalMatchResponse } from '../src/types/index.js';

/**
 * Match state store for the mock server.
 * Tests can mutate this to simulate API state changes.
 */
const matchStore: Map<string, ExternalMatchResponse> = new Map();

/**
 * Configurable behavior for the mock server.
 */
let failureMode: 'none' | 'server-error' | 'timeout' = 'none';
let requestCount = 0;

/**
 * Creates a mock sports API server for integration testing.
 * Simulates the external API that the SportsApiClient connects to.
 */
export async function createMockServer(): Promise<FastifyInstance> {
  const server = fastify({ logger: false });

  server.get<{ Params: { matchId: string } }>(
    '/matches/:matchId',
    async (request, reply) => {
      requestCount++;

      if (failureMode === 'server-error') {
        return reply.status(500).send({ error: 'Internal Server Error' });
      }

      if (failureMode === 'timeout') {
        await new Promise((resolve) => setTimeout(resolve, 15000));
        return reply.status(504).send({ error: 'Gateway Timeout' });
      }

      const { matchId } = request.params;
      const match = matchStore.get(matchId);

      if (!match) {
        return reply.status(404).send({ error: 'Match not found' });
      }

      return reply.status(200).send(match);
    }
  );

  return server;
}

/**
 * Sets match data in the mock store.
 */
export function setMockMatch(matchId: string, data: ExternalMatchResponse): void {
  matchStore.set(matchId, data);
}

/**
 * Updates match data in the mock store (partial update).
 */
export function updateMockMatch(matchId: string, updates: Partial<ExternalMatchResponse>): void {
  const existing = matchStore.get(matchId);
  if (existing) {
    matchStore.set(matchId, { ...existing, ...updates });
  }
}

/**
 * Removes match data from the mock store.
 */
export function removeMockMatch(matchId: string): void {
  matchStore.delete(matchId);
}

/**
 * Clears all mock match data.
 */
export function clearMockMatches(): void {
  matchStore.clear();
}

/**
 * Sets the failure mode for the mock server.
 */
export function setFailureMode(mode: 'none' | 'server-error' | 'timeout'): void {
  failureMode = mode;
}

/**
 * Gets the total number of requests received by the mock server.
 */
export function getRequestCount(): number {
  return requestCount;
}

/**
 * Resets the request counter.
 */
export function resetRequestCount(): void {
  requestCount = 0;
}
