import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { createMockServer, clearMockMatches, resetRequestCount, setFailureMode } from './mock-server.js';
import type { AppConfig } from '../src/types/index.js';

let mockServer: FastifyInstance;
let mockServerUrl: string;

/**
 * Starts the mock sports API server and returns the URL.
 */
export async function startMockServer(): Promise<string> {
  mockServer = await createMockServer();
  const address = await mockServer.listen({ port: 0, host: '127.0.0.1' });
  mockServerUrl = address;
  return address;
}

/**
 * Stops the mock sports API server.
 */
export async function stopMockServer(): Promise<void> {
  if (mockServer) {
    await mockServer.close();
  }
}

/**
 * Creates a test application instance configured to use the mock server.
 */
export async function createTestApp(): Promise<FastifyInstance> {
  const config: AppConfig = {
    port: 0,
    externalApiUrl: mockServerUrl,
    apiKey: 'test-api-key',
    pollingIntervalSeconds: 1,
  };

  const app = await buildApp(config);
  return app;
}

/**
 * Resets all test state between test runs.
 */
export function resetTestState(): void {
  clearMockMatches();
  resetRequestCount();
  setFailureMode('none');
}

/**
 * Helper to wait for a specified number of milliseconds.
 */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Helper to collect SSE events from a raw HTTP response.
 * Parses the text/event-stream format into structured events.
 */
export function parseSSEEvents(data: string): Array<{ event: string; data: string }> {
  const events: Array<{ event: string; data: string }> = [];
  const blocks = data.split('\n\n').filter((block) => block.trim().length > 0);

  for (const block of blocks) {
    const lines = block.split('\n');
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
      events.push({ event: eventType, data: eventData });
    }
  }

  return events;
}
