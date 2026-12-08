/**
 * Tests for GET /api/tree
 * Sheets service is mocked — no real Google API calls.
 */

import Fastify from 'fastify';
import { treeRoutes } from '../src/routes/tree';
import * as sheets from '../src/services/sheets';

jest.mock('../src/services/sheets');
jest.mock('../src/auth/mock', () => ({
  requireAuth: jest.fn(),
  requireRole: jest.fn(),
}));

const mockTree = {
  categories: [
    { category_id: 'cat-001', name: 'Getting Started', parent_id: 'NULL', order_index: 0 },
  ],
  articles: [
    { article_id: 'art-001', doc_id: 'docid1', doc_url: 'https://docs.google.com/document/d/docid1', title: 'Intro', category_id: 'cat-001', order_index: 0, status: 'ACTIVE' },
  ],
};

describe('GET /api/tree', () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    app = Fastify();
    await app.register(treeRoutes);
    (sheets.getTreeData as jest.Mock).mockResolvedValue(mockTree);
  });

  afterEach(() => app.close());

  it('returns tree data with success envelope', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/tree' });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(true);
    expect(body.data.categories).toHaveLength(1);
    expect(body.data.articles).toHaveLength(1);
  });

  it('returns 500 when sheets service throws', async () => {
    (sheets.getTreeData as jest.Mock).mockRejectedValue(new Error('Sheets unavailable'));
    const res = await app.inject({ method: 'GET', url: '/api/tree' });
    expect(res.statusCode).toBe(500);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(false);
    expect(body.error).toBe('Sheets unavailable');
  });
});
