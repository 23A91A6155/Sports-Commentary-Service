import type { FastifyRequest, FastifyReply } from 'fastify';

/**
 * Controller handling health check endpoints.
 */
export class HealthController {
  /**
   * Responds with a 200 OK status to indicate the service is healthy.
   *
   * @param _request - The incoming Fastify request
   * @param reply - The outgoing Fastify reply
   * @returns A promise that resolves when the response is sent
   */
  async getHealth(_request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await reply.status(200).send({ status: 'ok' });
  }
}
