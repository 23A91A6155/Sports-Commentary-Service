import type { FastifyInstance } from 'fastify';
import type { EventsController } from '../controllers/events-controller.js';

/**
 * Registers event streaming routes.
 *
 * @param fastify - The Fastify instance
 * @param opts - Options containing the events controller
 * @returns A promise that resolves when routes are registered
 */
export async function eventsRoutes(
  fastify: FastifyInstance,
  opts: { controller: EventsController }
): Promise<void> {
  fastify.get('/events', opts.controller.streamEvents.bind(opts.controller));
}
