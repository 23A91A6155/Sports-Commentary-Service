import type { FastifyInstance } from 'fastify';
import type { WatchlistController } from '../controllers/watchlist-controller.js';

/**
 * Registers watchlist management routes.
 *
 * @param fastify - The Fastify instance
 * @param opts - Options containing the watchlist controller
 * @returns A promise that resolves when routes are registered
 */
export async function watchlistRoutes(
  fastify: FastifyInstance,
  opts: { controller: WatchlistController }
): Promise<void> {
  fastify.post('/watch/matches', opts.controller.addMatches.bind(opts.controller));
  fastify.get('/watch/matches', opts.controller.getMatches.bind(opts.controller));
  fastify.delete('/watch/matches', opts.controller.removeAllMatches.bind(opts.controller));
}
