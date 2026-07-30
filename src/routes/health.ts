import type { FastifyInstance } from 'fastify';
import { HealthController } from '../controllers/health-controller.js';

/**
 * Registers health-related routes.
 *
 * @param fastify - The Fastify instance
 * @returns A promise that resolves when routes are registered
 */
export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  const controller = new HealthController();

  fastify.get('/health', controller.getHealth.bind(controller));
}
