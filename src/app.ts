import fastify, { type FastifyInstance } from 'fastify';
import { SportsApiClient } from './clients/sports-api-client.js';
import { StateManager } from './state/state-manager.js';
import { SSEManager } from './sse/sse-manager.js';
import { TokenBucket } from './ratelimiter/token-bucket.js';
import { WorkerManager } from './workers/worker-manager.js';
import { WatchlistManager } from './watchlist/watchlist-manager.js';
import { EventsController } from './controllers/events-controller.js';
import { WatchlistController } from './controllers/watchlist-controller.js';
import { healthRoutes } from './routes/health.js';
import { eventsRoutes } from './routes/events.js';
import { watchlistRoutes } from './routes/watchlist.js';
import type { AppConfig } from './types/index.js';
import { createLogger } from './utils/logger.js';

const log = createLogger('app');

/**
 * Builds the Fastify application with all configured routes and dependencies.
 *
 * @param config - The application configuration
 * @returns A promise that resolves to the configured Fastify instance
 */
export async function buildApp(config: AppConfig): Promise<FastifyInstance> {
  const app = fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
    },
  });

  const apiClient = new SportsApiClient(config.externalApiUrl, config.apiKey);
  const stateManager = new StateManager();
  const sseManager = new SSEManager();
  const rateLimiter = new TokenBucket(10, 10);
  
  const workerManager = new WorkerManager({
    apiClient,
    stateManager,
    sseManager,
    rateLimiter,
    pollingIntervalSeconds: config.pollingIntervalSeconds,
  });
  
  const watchlistManager = new WatchlistManager(workerManager);

  const eventsController = new EventsController(sseManager);
  const watchlistController = new WatchlistController(watchlistManager);

  app.register(healthRoutes);
  app.register(eventsRoutes, { controller: eventsController });
  app.register(watchlistRoutes, { controller: watchlistController });

  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    reply.status(500).send({ error: 'Internal Server Error' });
  });

  app.addHook('onClose', async () => {
    workerManager.stopAllWorkers();
    sseManager.shutdown();
  });

  app.decorate('sseManager', sseManager);
  app.decorate('workerManager', workerManager);
  app.decorate('watchlistManager', watchlistManager);
  app.decorate('rateLimiter', rateLimiter);
  app.decorate('stateManager', stateManager);

  return app;
}
