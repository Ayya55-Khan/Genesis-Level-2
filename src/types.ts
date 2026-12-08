// ── Domain types ─────────────────────────────────────────────

export interface Category {
  category_id: string;
  name: string;
  parent_id: string;   // 'NULL' for root
  order_index: number;
}

export interface Article {
  article_id: string;
  doc_id: string;
  doc_url: string;
  title: string;
  category_id: string; // 'UNASSIGNED' when uncategorised
  order_index: number;
  status: 'ACTIVE' | 'ERROR';
}

export interface TreeData {
  categories: Category[];
  articles: Article[];
}

export interface ArticleMetadata {
  docId: string;
  docUrl: string;
  title: string;
  createdDate: string;
  lastModifiedDate: string;
  [key: string]: unknown;
}

export interface LiveArticleResponse {
  article: Article;
  metadata: ArticleMetadata;
  content: GoogleDocJson;
}

// Minimal typing for the Google Docs REST API document shape.
// The renderer consumes this directly — keep it loose.
export type GoogleDocJson = Record<string, unknown>;

// ── Level 1 contract ─────────────────────────────────────────

export interface Level1Request {
  url: string;
}

export interface Level1Response {
  title: string;
  metadata: ArticleMetadata;
  content: GoogleDocJson;
}

// ── Auth ─────────────────────────────────────────────────────

export type UserRole = 'admin' | 'author' | 'reader';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
}

// Augment Fastify request with authenticated user
declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}
