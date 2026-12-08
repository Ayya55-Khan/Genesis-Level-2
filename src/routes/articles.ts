import { FastifyInstance } from 'fastify';
import { requireAuth, requireRole } from '../auth/mock.js';
import {
  getArticleRow, registerArticle, deleteArticle,
  moveArticle, syncArticleTitle, markArticleError,
} from '../services/sheets.js';
import { extractDocument, extractDocIdFromUrl } from '../services/level1.js';
import { Article } from '../types.js';

export async function articleRoutes(app: FastifyInstance): Promise<void> {

  // GET /api/articles/:id — fetch live article content via Level 1
  // Requires authenticated access (any role)
  app.get<{ Params: { id: string } }>('/api/articles/:id', async (request, reply) => {
    requireAuth(request, reply);
    if (reply.sent) return;
    try {
      const row     = await getArticleRow(request.params.id);
      const article = rowToArticle(row);
      const live    = await extractDocument(article.doc_url);

      // Sync title back to Sheets if it changed
      if (live.title && live.title !== article.title) {
        await syncArticleTitle(article.article_id, live.title);
        article.title  = live.title;
        article.status = 'ACTIVE';
      }

      reply.send({
        success: true,
        data: { article, metadata: live.metadata, content: live.content },
      });
    } catch (err) {
      await markArticleError(request.params.id).catch(() => {});
      reply.code(502).send({ success: false, error: (err as Error).message });
    }
  });

  // POST /api/articles — register a new Google Doc
  // Requires Author or Admin role
  app.post<{ Body: { doc_url: string; category_id: string } }>(
    '/api/articles',
    async (request, reply) => {
      requireRole(['author', 'admin'], request, reply);
      if (reply.sent) return;
      const { doc_url, category_id } = request.body;
      if (!doc_url) return reply.code(400).send({ success: false, error: 'doc_url is required.' });

      const docId = extractDocIdFromUrl(doc_url);
      if (!docId) return reply.code(400).send({ success: false, error: 'Invalid Google Doc URL.' });

      try {
        const live    = await extractDocument(doc_url);
        const article = await registerArticle(doc_url, docId, live.title, category_id || 'UNASSIGNED');
        reply.code(201).send({ success: true, data: article });
      } catch (err) {
        reply.code(500).send({ success: false, error: (err as Error).message });
      }
    },
  );

  // DELETE /api/articles/:id — remove CMS reference (source Doc untouched)
  // Requires Author or Admin role
  app.delete<{ Params: { id: string } }>('/api/articles/:id', async (request, reply) => {
    requireRole(['author', 'admin'], request, reply);
    if (reply.sent) return;
    try {
      await deleteArticle(request.params.id);
      reply.send({ success: true, data: { deleted: request.params.id } });
    } catch (err) {
      reply.code(500).send({ success: false, error: (err as Error).message });
    }
  });

  // POST /api/articles/:id/move — change category and/or order
  // Requires Author or Admin role
  app.post<{
    Params: { id: string };
    Body: { category_id: string; order_index?: number };
  }>('/api/articles/:id/move', async (request, reply) => {
    requireRole(['author', 'admin'], request, reply);
    if (reply.sent) return;
    const { category_id, order_index } = request.body;
    try {
      await moveArticle(request.params.id, category_id, order_index);
      reply.send({ success: true, data: { article_id: request.params.id, category_id, order_index } });
    } catch (err) {
      reply.code(500).send({ success: false, error: (err as Error).message });
    }
  });
}

function rowToArticle(row: Record<string, string>): Article {
  return {
    article_id:  row.article_id,
    doc_id:      row.doc_id,
    doc_url:     row.doc_url,
    title:       row.title,
    category_id: row.category_id || 'UNASSIGNED',
    order_index: Number(row.order_index),
    status:      row.status as 'ACTIVE' | 'ERROR',
  };
}
