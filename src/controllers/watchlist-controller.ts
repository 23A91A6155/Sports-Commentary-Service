import type { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { WatchlistManager } from '../watchlist/watchlist-manager.js';

const watchMatchesSchema = z.object({
  matchIds: z.array(z.string().min(1)).min(1),
});

/**
 * Controller handling requests to manage the sports match watchlist.
 */
export class WatchlistController {
  private readonly watchlistManager: WatchlistManager;

  /**
   * Creates an instance of WatchlistController.
   *
   * @param watchlistManager - The manager responsible for the watchlist state
   */
  constructor(watchlistManager: WatchlistManager) {
    this.watchlistManager = watchlistManager;
  }

  /**
   * Adds matches to the watchlist.
   *
   * @param request - The incoming Fastify request containing match IDs
   * @param reply - The outgoing Fastify reply
   * @returns A promise that resolves when the matches are added
   */
  async addMatches(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const result = watchMatchesSchema.safeParse(request.body);
    if (!result.success) {
      await reply.status(400).send({ error: 'Invalid body', details: result.error.errors });
      return;
    }

    this.watchlistManager.addMatches(result.data.matchIds);
    await reply.status(202).send();
  }

  /**
   * Retrieves the current list of watched matches.
   *
   * @param _request - The incoming Fastify request
   * @param reply - The outgoing Fastify reply
   * @returns A promise that resolves when the response is sent
   */
  async getMatches(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.status(200).send({ watching: this.watchlistManager.getMatches() });
  }

  /**
   * Removes all matches from the watchlist.
   *
   * @param _request - The incoming Fastify request
   * @param reply - The outgoing Fastify reply
   * @returns A promise that resolves when the watchlist is cleared
   */
  async removeAllMatches(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    this.watchlistManager.removeAllMatches();
    await reply.status(204).send();
  }
}
