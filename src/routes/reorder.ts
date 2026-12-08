import { FastifyInstance } from 'fastify';
import { requireRole } from '../auth/mock.js';
import { reorderTree } from '../services/sheets.js';

interface ReorderBody {
  categories?: { category_id: string; parent_id: string; order_index: number }[];
  articles?:   { article_id: string; category_id: string; order_index: number }[];
}

export async function reorderRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: ReorderBody }>('/api/reorder', async (request, reply) => {
    requireRole(['author', 'admin'], request, reply);
    if (reply.sent) return;
    try {
      await reorderTree(request.body.categories || [], request.body.articles || []);
      reply.send({ success: true, data: { updated: true } });
    } catch (err) {
      reply.code(500).send({ success: false, error: (err as Error).message });
    }
  });
}
