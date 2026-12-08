/**
 * Tests for article routes.
 * Both Sheets service and Level 1 client are mocked.
 */

import Fastify from 'fastify';
import { articleRoutes } from '../src/routes/articles';
import * as sheets from '../src/services/sheets';
import * as level1 from '../src/services/level1';

jest.mock('../src/services/sheets');
jest.mock('../src/services/level1');
jest.mock('../src/auth/mock', () => ({
  requireAuth: jest.fn(),
  requireRole: jest.fn(),
}));

const mockArticleRow = {
  _row: '2',
  article_id: 'art-001',
  doc_id: 'docid1',
  doc_url: 'https://docs.google.com/document/d/docid1',
  title: 'Intro',
  category_id: 'cat-001',
  order_index: '0',
  status: 'ACTIVE',
};

const mockLevel1Response = {
  title: 'Intro',
  metadata: { docId: 'docid1', docUrl: mockArticleRow.doc_url, title: 'Intro', createdDate: '', lastModifiedDate: '' },
  content: { body: { content: [] } },
};

describe('GET /api/articles/:id', () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    app = Fastify();
    await app.register(articleRoutes);
    (sheets.getArticleRow as jest.Mock).mockResolvedValue(mockArticleRow);
    (sheets.syncArticleTitle as jest.Mock).mockResolvedValue(undefined);
    (sheets.markArticleError as jest.Mock).mockResolvedValue(undefined);
    (level1.extractDocument as jest.Mock).mockResolvedValue(mockLevel1Response);
  });

  afterEach(() => app.close());

  it('returns article content from Level 1', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/articles/art-001' });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(true);
    expect(body.data.article.article_id).toBe('art-001');
    expect(body.data.content).toBeDefined();
  });

  it('marks article ERROR and returns 502 when Level 1 fails', async () => {
    (level1.extractDocument as jest.Mock).mockRejectedValue(new Error('Level 1 down'));
    const res = await app.inject({ method: 'GET', url: '/api/articles/art-001' });
    expect(res.statusCode).toBe(502);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(false);
    expect(sheets.markArticleError).toHaveBeenCalledWith('art-001');
  });

  it('syncs updated title from Level 1 back to Sheets', async () => {
    (level1.extractDocument as jest.Mock).mockResolvedValue({ ...mockLevel1Response, title: 'Updated Title' });
    await app.inject({ method: 'GET', url: '/api/articles/art-001' });
    expect(sheets.syncArticleTitle).toHaveBeenCalledWith('art-001', 'Updated Title');
  });
});

describe('POST /api/articles', () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    app = Fastify();
    await app.register(articleRoutes);
    (level1.extractDocument as jest.Mock).mockResolvedValue(mockLevel1Response);
    (level1.extractDocIdFromUrl as jest.Mock).mockReturnValue('docid1');
    (sheets.registerArticle as jest.Mock).mockResolvedValue({ ...mockArticleRow, order_index: 0 });
  });

  afterEach(() => app.close());

  it('registers a new article and returns 201', async () => {
    const res = await app.inject({
      method:  'POST',
      url:     '/api/articles',
      payload: { doc_url: mockArticleRow.doc_url, category_id: 'cat-001' },
    });
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(true);
  });

  it('returns 400 for missing doc_url', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/articles', payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 for invalid Google Doc URL', async () => {
    (level1.extractDocIdFromUrl as jest.Mock).mockReturnValue(null);
    const res = await app.inject({
      method:  'POST',
      url:     '/api/articles',
      payload: { doc_url: 'https://example.com/not-a-doc' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('DELETE /api/articles/:id', () => {
  let app: ReturnType<typeof Fastify>;

  beforeEach(async () => {
    app = Fastify();
    await app.register(articleRoutes);
    (sheets.deleteArticle as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => app.close());

  it('deletes article and returns success', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/articles/art-001' });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(true);
    expect(body.data.deleted).toBe('art-001');
  });
});
