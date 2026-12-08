import { FastifyInstance } from 'fastify';
import { requireRole } from '../auth/mock.js';
import { createCategory, renameCategory, deleteCategory } from '../services/sheets.js';

export async function categoryRoutes(app: FastifyInstance): Promise<void> {

  // POST /api/categories — create a new category
  app.post<{ Body: { name: string; parent_id?: string } }>(
    '/api/categories',
    async (request, reply) => {
      requireRole(['author', 'admin'], request, reply);
      if (reply.sent) return;
      const { name, parent_id = 'NULL' } = request.body;
      try {
        const cat = await createCategory(name, parent_id);
        reply.code(201).send({ success: true, data: cat });
      } catch (err) {
        reply.code(500).send({ success: false, error: (err as Error).message });
      }
    },
  );

  // PATCH /api/categories/:id — rename a category
  app.patch<{ Params: { id: string }; Body: { name: string } }>(
    '/api/categories/:id',
    async (request, reply) => {
      requireRole(['author', 'admin'], request, reply);
      if (reply.sent) return;
      try {
        await renameCategory(request.params.id, request.body.name);
        reply.send({ success: true, data: { category_id: request.params.id, name: request.body.name } });
      } catch (err) {
        reply.code(500).send({ success: false, error: (err as Error).message });
      }
    },
  );

  // DELETE /api/categories/:id — delete category (articles → UNASSIGNED, children → root)
  app.delete<{ Params: { id: string } }>('/api/categories/:id', async (request, reply) => {
    requireRole(['author', 'admin'], request, reply);
    if (reply.sent) return;
    try {
      await deleteCategory(request.params.id);
      reply.send({ success: true, data: { deleted: request.params.id } });
    } catch (err) {
      reply.code(500).send({ success: false, error: (err as Error).message });
    }
  });
}
