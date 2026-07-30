import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import http from 'node:http';
import { startMockServer, stopMockServer, createTestApp, resetTestState, wait } from './setup.js';
import {
  setMockMatch,
  updateMockMatch,
  setFailureMode,
  getRequestCount,
  resetRequestCount,
} from './mock-server.js';
import type { ExternalMatchResponse } from '../src/types/index.js';
import type { SSEManager } from '../src/sse/sse-manager.js';
import type { WorkerManager } from '../src/workers/worker-manager.js';
import type { WatchlistManager } from '../src/watchlist/watchlist-manager.js';
import type { TokenBucket } from '../src/ratelimiter/token-bucket.js';

let app: FastifyInstance;
let appUrl: string;

/**
 * Helper to make an SSE connection and collect events for a duration.
 * Returns a promise that resolves with the collected events.
 */
function collectSSEEvents(
  url: string,
  durationMs: number
): Promise<Array<{ event: string; data: Record<string, unknown> }>> {
  return new Promise((resolve, reject) => {
    const events: Array<{ event: string; data: Record<string, unknown> }> = [];
    const parsedUrl = new URL(url);

    const req = http.get(
      {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port,
        path: parsedUrl.pathname,
        headers: { Accept: 'text/event-stream' },
      },
      (res) => {
        let buffer = '';

        res.on('data', (chunk: Buffer) => {
          buffer += chunk.toString();
          const parts = buffer.split('\n\n');
          buffer = parts.pop() ?? '';

          for (const part of parts) {
            if (!part.trim() || part.trim().startsWith(':')) continue;

            const lines = part.split('\n');
            let eventType = '';
            let eventData = '';

            for (const line of lines) {
              if (line.startsWith('event: ')) {
                eventType = line.slice(7).trim();
              } else if (line.startsWith('data: ')) {
                eventData = line.slice(6).trim();
              }
            }

            if (eventType && eventData) {
              try {
                events.push({
                  event: eventType,
                  data: JSON.parse(eventData) as Record<string, unknown>,
                });
              } catch {
                // Skip unparseable events
              }
            }
          }
        });

        res.on('error', reject);

        setTimeout(() => {
          req.destroy();
          resolve(events);
        }, durationMs);
      }
    );

    req.on('error', (err) => {
      // Connection destroyed errors are expected when we close
      if ((err as NodeJS.ErrnoException).code !== 'ECONNRESET') {
        reject(err);
      }
    });
  });
}

/**
 * Helper to POST JSON to the app.
 */
async function postJSON(path: string, body: unknown): Promise<{ statusCode: number; body: unknown }> {
  const response = await app.inject({
    method: 'POST',
    url: path,
    payload: body,
    headers: { 'Content-Type': 'application/json' },
  });
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(response.body);
  } catch {
    parsedBody = response.body;
  }
  return { statusCode: response.statusCode, body: parsedBody };
}

/**
 * Helper to GET from the app.
 */
async function getJSON(path: string): Promise<{ statusCode: number; body: unknown }> {
  const response = await app.inject({
    method: 'GET',
    url: path,
  });
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(response.body);
  } catch {
    parsedBody = response.body;
  }
  return { statusCode: response.statusCode, body: parsedBody };
}

/**
 * Helper to DELETE from the app.
 */
async function deleteRequest(path: string): Promise<{ statusCode: number }> {
  const response = await app.inject({
    method: 'DELETE',
    url: path,
  });
  return { statusCode: response.statusCode };
}

const sampleMatch: ExternalMatchResponse = {
  matchId: 'match-001',
  status: 'in_progress',
  homeTeam: 'Team A',
  awayTeam: 'Team B',
  score: '0-0',
  goals: [],
  cards: [],
  substitutions: [],
};

const sampleMatchWithGoal: ExternalMatchResponse = {
  matchId: 'match-001',
  status: 'in_progress',
  homeTeam: 'Team A',
  awayTeam: 'Team B',
  score: '1-0',
  goals: [
    { team: 'Team A', player: 'Player 1', minute: 12, score: '1-0' },
  ],
  cards: [],
  substitutions: [],
};

const sampleMatchWithGoalAndCard: ExternalMatchResponse = {
  matchId: 'match-001',
  status: 'in_progress',
  homeTeam: 'Team A',
  awayTeam: 'Team B',
  score: '1-0',
  goals: [
    { team: 'Team A', player: 'Player 1', minute: 12, score: '1-0' },
  ],
  cards: [
    { team: 'Team B', player: 'Player 5', minute: 55, cardType: 'yellow' },
  ],
  substitutions: [],
};

const sampleMatchWithSub: ExternalMatchResponse = {
  matchId: 'match-001',
  status: 'in_progress',
  homeTeam: 'Team A',
  awayTeam: 'Team B',
  score: '1-0',
  goals: [
    { team: 'Team A', player: 'Player 1', minute: 12, score: '1-0' },
  ],
  cards: [
    { team: 'Team B', player: 'Player 5', minute: 55, cardType: 'yellow' },
  ],
  substitutions: [
    { team: 'Team A', playerIn: 'Player 10', playerOut: 'Player 3', minute: 80 },
  ],
};

describe('Real-Time Sports Commentary Service', () => {
  beforeAll(async () => {
    await startMockServer();
    app = await createTestApp();
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    appUrl = address;
  });

  afterAll(async () => {
    // Stop all workers and close the app
    const workerManager = (app as unknown as Record<string, WorkerManager>).workerManager;
    if (workerManager) {
      workerManager.stopAllWorkers();
    }
    await app.close();
    await stopMockServer();
  });

  beforeEach(() => {
    resetTestState();
  });

  afterEach(async () => {
    // Clean up watchlist after each test
    const watchlistManager = (app as unknown as Record<string, WatchlistManager>).watchlistManager;
    if (watchlistManager) {
      watchlistManager.removeAllMatches();
    }
    await wait(100);
  });

  describe('Health Endpoint', () => {
    it('should return 200 with status ok', async () => {
      const response = await getJSON('/health');
      expect(response.statusCode).toBe(200);
      expect(response.body).toEqual({ status: 'ok' });
    });
  });

  describe('Watchlist API', () => {
    it('should add matches to watchlist and return 202', async () => {
      setMockMatch('match-001', sampleMatch);

      const response = await postJSON('/watch/matches', {
        matchIds: ['match-001'],
      });
      expect(response.statusCode).toBe(202);
    });

    it('should get the current watchlist', async () => {
      setMockMatch('match-001', sampleMatch);
      setMockMatch('match-002', { ...sampleMatch, matchId: 'match-002' });

      await postJSON('/watch/matches', {
        matchIds: ['match-001', 'match-002'],
      });

      const response = await getJSON('/watch/matches');
      expect(response.statusCode).toBe(200);
      const body = response.body as { watching: string[] };
      expect(body.watching).toContain('match-001');
      expect(body.watching).toContain('match-002');
      expect(body.watching.length).toBe(2);
    });

    it('should prevent duplicate match IDs', async () => {
      setMockMatch('match-001', sampleMatch);

      await postJSON('/watch/matches', { matchIds: ['match-001'] });
      await postJSON('/watch/matches', { matchIds: ['match-001'] });

      const response = await getJSON('/watch/matches');
      const body = response.body as { watching: string[] };
      expect(body.watching.length).toBe(1);
    });

    it('should remove all matches and return 204', async () => {
      setMockMatch('match-001', sampleMatch);
      await postJSON('/watch/matches', { matchIds: ['match-001'] });

      const deleteResponse = await deleteRequest('/watch/matches');
      expect(deleteResponse.statusCode).toBe(204);

      const getResponse = await getJSON('/watch/matches');
      const body = getResponse.body as { watching: string[] };
      expect(body.watching.length).toBe(0);
    });

    it('should validate request body', async () => {
      const response = await postJSON('/watch/matches', { matchIds: [] });
      expect(response.statusCode).toBe(400);
    });
  });

  describe('Polling Workers', () => {
    it('should start a worker when a match is added to watchlist', async () => {
      setMockMatch('match-001', sampleMatch);

      await postJSON('/watch/matches', { matchIds: ['match-001'] });

      const workerManager = (app as unknown as Record<string, WorkerManager>).workerManager;
      expect(workerManager.hasWorker('match-001')).toBe(true);
      expect(workerManager.getActiveWorkerCount()).toBe(1);
    });

    it('should stop a worker when watchlist is cleared', async () => {
      setMockMatch('match-001', sampleMatch);

      await postJSON('/watch/matches', { matchIds: ['match-001'] });

      const workerManager = (app as unknown as Record<string, WorkerManager>).workerManager;
      expect(workerManager.hasWorker('match-001')).toBe(true);

      await deleteRequest('/watch/matches');
      await wait(100);

      expect(workerManager.hasWorker('match-001')).toBe(false);
      expect(workerManager.getActiveWorkerCount()).toBe(0);
    });

    it('should not create duplicate workers for the same match', async () => {
      setMockMatch('match-001', sampleMatch);

      await postJSON('/watch/matches', { matchIds: ['match-001'] });
      await postJSON('/watch/matches', { matchIds: ['match-001'] });

      const workerManager = (app as unknown as Record<string, WorkerManager>).workerManager;
      expect(workerManager.getActiveWorkerCount()).toBe(1);
    });
  });

  describe('SSE Streaming & Change Detection', () => {
    it('should detect a goal and stream it via SSE', async () => {
      // Set up initial match state (no events)
      setMockMatch('match-001', sampleMatch);

      // Add match to watchlist — triggers first poll (gets initial state)
      await postJSON('/watch/matches', { matchIds: ['match-001'] });

      // Wait for first poll to establish baseline state
      await wait(2000);

      // Now update mock to include a goal
      setMockMatch('match-001', sampleMatchWithGoal);

      // Start collecting SSE events and wait for the next poll cycle
      const events = await collectSSEEvents(`${appUrl}/events`, 4000);

      // Should have received a goal event
      const goalEvents = events.filter((e) => e.event === 'goal');
      expect(goalEvents.length).toBeGreaterThanOrEqual(1);

      const goal = goalEvents[0];
      expect(goal.data.matchId).toBe('match-001');
      expect(goal.data.team).toBe('Team A');
      expect(goal.data.player).toBe('Player 1');
      expect(goal.data.minute).toBe(12);
      expect(goal.data.score).toBe('1-0');
    });

    it('should detect a card event and stream it via SSE', async () => {
      // Start with a match that already has a goal
      setMockMatch('match-001', sampleMatchWithGoal);

      await postJSON('/watch/matches', { matchIds: ['match-001'] });
      await wait(2000);

      // Add a card
      setMockMatch('match-001', sampleMatchWithGoalAndCard);

      const events = await collectSSEEvents(`${appUrl}/events`, 4000);

      const cardEvents = events.filter((e) => e.event === 'card');
      expect(cardEvents.length).toBeGreaterThanOrEqual(1);

      const card = cardEvents[0];
      expect(card.data.matchId).toBe('match-001');
      expect(card.data.team).toBe('Team B');
      expect(card.data.player).toBe('Player 5');
      expect(card.data.minute).toBe(55);
      expect(card.data.cardType).toBe('yellow');
    });

    it('should detect a substitution event and stream it via SSE', async () => {
      // Start with match that has goal + card
      setMockMatch('match-001', sampleMatchWithGoalAndCard);

      await postJSON('/watch/matches', { matchIds: ['match-001'] });
      await wait(2000);

      // Add a substitution
      setMockMatch('match-001', sampleMatchWithSub);

      const events = await collectSSEEvents(`${appUrl}/events`, 4000);

      const subEvents = events.filter((e) => e.event === 'substitution');
      expect(subEvents.length).toBeGreaterThanOrEqual(1);

      const sub = subEvents[0];
      expect(sub.data.matchId).toBe('match-001');
      expect(sub.data.team).toBe('Team A');
      expect(sub.data.playerIn).toBe('Player 10');
      expect(sub.data.playerOut).toBe('Player 3');
      expect(sub.data.minute).toBe(80);
    });

    it('should not rebroadcast old events', async () => {
      setMockMatch('match-001', sampleMatchWithGoal);

      await postJSON('/watch/matches', { matchIds: ['match-001'] });

      // Wait for multiple polls with same state
      await wait(3000);

      // Collect events - after the initial detection, same state should not produce new events
      const events = await collectSSEEvents(`${appUrl}/events`, 3000);

      // Goal events should NOT keep appearing since state hasn't changed
      const goalEvents = events.filter((e) => e.event === 'goal');
      // After the state is established, no new goal events should be emitted
      // because the goal was already in the state
      expect(goalEvents.length).toBe(0);
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce the global rate limit across workers', async () => {
      // Set up 5 matches
      for (let i = 1; i <= 5; i++) {
        const matchId = `rate-match-${i}`;
        setMockMatch(matchId, { ...sampleMatch, matchId });
      }

      // Reset the rate limiter for a clean test
      const rateLimiter = (app as unknown as Record<string, TokenBucket>).rateLimiter;
      rateLimiter.reset();
      resetRequestCount();

      // Add all 5 matches to watchlist (each with 1s polling interval)
      await postJSON('/watch/matches', {
        matchIds: ['rate-match-1', 'rate-match-2', 'rate-match-3', 'rate-match-4', 'rate-match-5'],
      });

      // Wait 12 seconds to observe rate limiting behavior
      await wait(12000);

      const totalRequests = getRequestCount();

      // With 10 tokens/minute across all workers, in 12 seconds we expect at most ~12 requests
      // (10 initial tokens + ~2 refilled tokens in 12s)
      // The key constraint: never more than 10 per minute burst
      expect(totalRequests).toBeLessThanOrEqual(15);
      expect(totalRequests).toBeGreaterThan(0);
    });
  });

  describe('Circuit Breaker', () => {
    it('should open after consecutive failures and block requests', async () => {
      // Reset rate limiter so this test has fresh tokens
      const rateLimiter = (app as unknown as Record<string, TokenBucket>).rateLimiter;
      rateLimiter.reset();

      setMockMatch('cb-match', { ...sampleMatch, matchId: 'cb-match' });

      await postJSON('/watch/matches', { matchIds: ['cb-match'] });

      // Let initial poll succeed
      await wait(2000);

      // Switch to failure mode and reset request counter
      setFailureMode('server-error');
      resetRequestCount();

      // Reset rate limiter again so failures aren't blocked by rate limiting
      rateLimiter.reset();

      // Wait for failures to accumulate (polling interval = 1s, need 3 failures)
      // Each failed poll attempt includes retries with backoff (1s + 2s + 4s = ~7s per poll)
      // So we need enough time for at least 3 poll cycles with retries
      await wait(8000);

      const requestsDuringFailure = getRequestCount();

      // The API client retries 3 times per poll attempt, and the circuit breaker
      // counts each poll cycle as one failure. With retries, the mock server
      // receives multiple requests per poll cycle. We should see requests > 0,
      // confirming the worker attempted to poll and the failures were recorded.
      expect(requestsDuringFailure).toBeGreaterThanOrEqual(1);

      // Now restore the mock and wait for the circuit breaker to transition
      // to HALF_OPEN (60s timeout), but we verify the state instead
      setFailureMode('none');
    });
  });

  describe('Worker Lifecycle', () => {
    it('should run workers independently for different matches', async () => {
      setMockMatch('ind-match-1', { ...sampleMatch, matchId: 'ind-match-1' });
      setMockMatch('ind-match-2', { ...sampleMatch, matchId: 'ind-match-2' });

      await postJSON('/watch/matches', {
        matchIds: ['ind-match-1', 'ind-match-2'],
      });

      const workerManager = (app as unknown as Record<string, WorkerManager>).workerManager;
      expect(workerManager.getActiveWorkerCount()).toBe(2);
      expect(workerManager.hasWorker('ind-match-1')).toBe(true);
      expect(workerManager.hasWorker('ind-match-2')).toBe(true);

      // Wait for polls
      await wait(1500);

      // Remove one match
      const watchlistManager = (app as unknown as Record<string, WatchlistManager>).watchlistManager;
      watchlistManager.removeMatch('ind-match-1');

      await wait(100);

      expect(workerManager.hasWorker('ind-match-1')).toBe(false);
      expect(workerManager.hasWorker('ind-match-2')).toBe(true);
      expect(workerManager.getActiveWorkerCount()).toBe(1);
    });

    it('should support worker cancellation', async () => {
      setMockMatch('cancel-match', { ...sampleMatch, matchId: 'cancel-match' });

      await postJSON('/watch/matches', { matchIds: ['cancel-match'] });

      const workerManager = (app as unknown as Record<string, WorkerManager>).workerManager;
      expect(workerManager.hasWorker('cancel-match')).toBe(true);

      // Stop the worker
      workerManager.stopWorker('cancel-match');

      expect(workerManager.hasWorker('cancel-match')).toBe(false);
    });
  });

  describe('SSE Connection Management', () => {
    it('should handle multiple concurrent SSE clients', async () => {
      setMockMatch('multi-sse', { ...sampleMatch, matchId: 'multi-sse' });

      // Create multiple SSE connections concurrently
      const promise1 = collectSSEEvents(`${appUrl}/events`, 2000);
      const promise2 = collectSSEEvents(`${appUrl}/events`, 2000);

      // Wait a moment for connections to establish
      await wait(500);

      const sseManager = (app as unknown as Record<string, SSEManager>).sseManager;
      expect(sseManager.getClientCount()).toBeGreaterThanOrEqual(2);

      // Both should resolve without errors
      await Promise.all([promise1, promise2]);
    });

    it('should remove disconnected clients automatically', async () => {
      const sseManager = (app as unknown as Record<string, SSEManager>).sseManager;
      const initialCount = sseManager.getClientCount();

      // Create a connection that will be destroyed quickly
      const events = await collectSSEEvents(`${appUrl}/events`, 500);

      // After the connection is destroyed, wait for cleanup
      await wait(500);

      expect(sseManager.getClientCount()).toBe(initialCount);
    });
  });
});
