/**
 * Tests for the Level 1 client service.
 * HTTP calls are mocked via jest — no real network requests.
 */

import { extractDocument, extractDocIdFromUrl } from '../src/services/level1';

// Mock undici fetch
jest.mock('undici', () => ({
  fetch: jest.fn(),
}));

import { fetch } from 'undici';
const mockFetch = fetch as jest.Mock;

const VALID_RESPONSE = {
  title: 'Test Document',
  metadata: {
    docId: 'abc123',
    docUrl: 'https://docs.google.com/document/d/abc123',
    title: 'Test Document',
    createdDate: '2024-01-01T00:00:00.000Z',
    lastModifiedDate: '2024-06-01T00:00:00.000Z',
  },
  content: { body: { content: [] } },
};

describe('extractDocument', () => {
  beforeEach(() => {
    process.env.LEVEL1_API_URL = 'http://localhost:4000';
  });

  afterEach(() => jest.clearAllMocks());

  it('returns normalized Level 1 response on success', async () => {
    mockFetch.mockResolvedValue({
      ok:   true,
      json: async () => VALID_RESPONSE,
    });
    const result = await extractDocument('https://docs.google.com/document/d/abc123');
    expect(result.title).toBe('Test Document');
    expect(result.metadata.docId).toBe('abc123');
    expect(result.content).toBeDefined();
  });

  it('throws when Level 1 returns non-200', async () => {
    mockFetch.mockResolvedValue({
      ok:     false,
      status: 503,
      json:   async () => ({ error: 'Service unavailable' }),
    });
    await expect(extractDocument('https://docs.google.com/document/d/abc123'))
      .rejects.toThrow('Service unavailable');
  });

  it('throws when response is missing required fields', async () => {
    mockFetch.mockResolvedValue({
      ok:   true,
      json: async () => ({ title: 'Only title, no metadata or content' }),
    });
    await expect(extractDocument('https://docs.google.com/document/d/abc123'))
      .rejects.toThrow('missing required fields');
  });

  it('throws when LEVEL1_API_URL is not set', async () => {
    delete process.env.LEVEL1_API_URL;
    await expect(extractDocument('https://docs.google.com/document/d/abc123'))
      .rejects.toThrow('LEVEL1_API_URL is not configured');
  });
});

describe('extractDocIdFromUrl', () => {
  it('extracts doc ID from a standard Google Docs URL', () => {
    expect(extractDocIdFromUrl('https://docs.google.com/document/d/abc123/edit'))
      .toBe('abc123');
  });

  it('returns null for non-Google-Docs URLs', () => {
    expect(extractDocIdFromUrl('https://example.com/page')).toBeNull();
  });
});
