import { FastifyInstance } from 'fastify';
import { requireRole } from '../auth/mock.js';
import { extractDocument } from '../services/level1.js';

export async function extractionRoutes(app: FastifyInstance): Promise<void> {
  // GET /dev/extraction?url=<google-doc-url>
  // Dev-only route for testing Level 1 integration directly.
  // Requires Admin role.
  app.get<{ Querystring: { url?: string } }>('/dev/extraction', async (request, reply) => {
    requireRole(['admin'], request, reply);
    if (reply.sent) return;

    const { url } = request.query;
    if (!url) {
      return reply.code(400).send({ success: false, error: 'url query parameter is required.' });
    }

    try {
      const result = await extractDocument(url);
      reply.send({ success: true, data: result });
    } catch (err) {
      reply.code(502).send({ success: false, error: (err as Error).message });
    }
  });
}
