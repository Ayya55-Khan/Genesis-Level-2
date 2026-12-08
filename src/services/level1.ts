/**
 * Level 1 Content Extraction Engine client.
 * This is the exclusive source for document content and metadata.
 * There is no fallback — if Level 1 is unavailable, the request fails.
 */

import { fetch } from 'undici';
import { Level1Request, Level1Response } from '../types.js';

const LEVEL1_API_URL = process.env.LEVEL1_API_URL;

export async function extractDocument(docUrl: string): Promise<Level1Response> {
  if (!LEVEL1_API_URL) {
    throw new Error('LEVEL1_API_URL is not configured. Set it in your .env file.');
  }

  const payload: Level1Request = { url: docUrl };

  const res = await fetch(`${LEVEL1_API_URL}/extract`, {
    method:  'GET',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  });

  if (!res.ok) {
    let errMsg = `Level 1 responded with HTTP ${res.status}.`;
    try {
      const body = await res.json() as { error?: string };
      if (body.error) errMsg = body.error;
    } catch { /* ignore parse errors */ }
    throw new Error(errMsg);
  }

  const data = await res.json() as Level1Response;

  // Validate the contract shape
  if (!data.title || !data.metadata || !data.content) {
    throw new Error('Level 1 response is missing required fields (title, metadata, content).');
  }

  return {
    title:    data.title,
    metadata: data.metadata,
    content:  data.content,
  };
}

export function extractDocIdFromUrl(url: string): string | null {
  const match = String(url).match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : null;
}
