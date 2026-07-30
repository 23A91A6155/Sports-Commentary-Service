import { FastifyReply } from 'fastify';
import { SSEClient, MatchEvent } from '../types/index.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('SSEManager');

export class SSEManager {
  private clients: Map<string, SSEClient>;
  private keepaliveInterval: ReturnType<typeof setInterval> | null;

  constructor() {
    this.clients = new Map();
    this.keepaliveInterval = setInterval(() => {
      this.sendKeepalive();
    }, 20000);
  }

  private sendKeepalive(): void {
    const payload = ': keepalive\n\n';
    for (const [id, client] of this.clients.entries()) {
      try {
        client.reply.raw.write(payload);
      } catch (error) {
        logger.error({ err: error, clientId: id }, 'Failed to send keepalive to client');
        this.removeClient(id);
      }
    }
  }

  public addClient(id: string, reply: FastifyReply): void {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Connection': 'keep-alive',
      'Cache-Control': 'no-cache',
      'X-Accel-Buffering': 'no',
    });

    reply.raw.write(': connected\n\n');

    this.clients.set(id, { id, reply });
    logger.info(`Client added: ${id}. Total clients: ${this.clients.size}`);
  }

  public removeClient(id: string): void {
    const client = this.clients.get(id);
    if (client) {
      try {
        client.reply.raw.end();
      } catch (e) {
        logger.warn({ err: e, clientId: id }, 'Error ending client connection');
      }
      this.clients.delete(id);
      logger.info(`Client removed: ${id}. Total clients: ${this.clients.size}`);
    }
  }

  public broadcast(event: MatchEvent): void {
    let payload = '';

    if (event.type === 'goal') {
      const { matchId, team, player, minute, score } = event;
      payload = `event: goal\ndata: ${JSON.stringify({ matchId, team, player, minute, score })}\n\n`;
    } else if (event.type === 'card') {
      const { matchId, team, player, minute, cardType } = event;
      payload = `event: card\ndata: ${JSON.stringify({ matchId, team, player, minute, cardType })}\n\n`;
    } else if (event.type === 'substitution') {
      const { matchId, team, playerIn, playerOut, minute } = event;
      payload = `event: substitution\ndata: ${JSON.stringify({ matchId, team, playerIn, playerOut, minute })}\n\n`;
    }

    if (!payload) return;

    for (const [id, client] of this.clients.entries()) {
      try {
        client.reply.raw.write(payload);
      } catch (error) {
        logger.error({ err: error, clientId: id }, 'Failed to write to client');
        this.removeClient(id);
      }
    }
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public shutdown(): void {
    if (this.keepaliveInterval) {
      clearInterval(this.keepaliveInterval);
      this.keepaliveInterval = null;
    }
    
    for (const [id] of this.clients.entries()) {
      this.removeClient(id);
    }
    logger.info('SSEManager shut down');
  }
}
