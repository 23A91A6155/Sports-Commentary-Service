import { loadConfig } from './config/index.js';
import { buildApp } from './app.js';
import { createLogger } from './utils/logger.js';

const log = createLogger('server');

/**
 * Main entry point for the Sports Commentary Service.
 * Bootstraps the application and starts the server.
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const app = await buildApp(config);

  const shutdown = async (signal: string): Promise<void> => {
    log.info({ signal }, 'Received shutdown signal');
    await app.close();
    log.info('Server shut down gracefully');
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  try {
    await app.listen({ port: config.port, host: '0.0.0.0' });
    log.info({ port: config.port }, 'Sports Commentary Service started');
  } catch (err) {
    log.error({ err }, 'Failed to start server');
    process.exit(1);
  }
}

main();
