import type { FastifyRequest, FastifyReply } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { SSEManager } from '../sse/sse-manager.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('events-controller');

/**
 * Controller handling Server-Sent Events (SSE) streaming connections.
 */
export class EventsController {
  private readonly sseManager: SSEManager;

  /**
   * Creates an instance of EventsController.
   *
   * @param sseManager - The manager responsible for handling SSE clients
   */
  constructor(sseManager: SSEManager) {
    this.sseManager = sseManager;
  }

  /**
   * Upgrades the incoming request to an SSE connection and manages the client.
   *
   * @param request - The incoming Fastify request
   * @param reply - The outgoing Fastify reply
   * @returns A promise that resolves when the connection setup is complete
   */
  async streamEvents(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const clientId = randomUUID();
    log.info({ clientId }, 'New SSE client connecting');

    this.sseManager.addClient(clientId, reply);

    request.raw.on('close', () => {
      log.info({ clientId }, 'SSE client disconnected');
      this.sseManager.removeClient(clientId);
    });
  }
}
