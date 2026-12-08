import { FastifyInstance } from 'fastify';
import { requireAuth } from '../auth/mock.js';
import { getTreeData } from '../services/sheets.js';

export async function treeRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/tree — requires authenticated access (any role)
  app.get('/api/tree', async (request, reply) => {
    requireAuth(request, reply);
    if (reply.sent) return;
    try {
      const data = await getTreeData();
      reply.send({ success: true, data });
    } catch (err) {
      reply.code(500).send({ success: false, error: (err as Error).message });
    }
  });
}
