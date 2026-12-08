import path from 'path';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCookie from '@fastify/cookie';
import fastifyCsrf from '@fastify/csrf-protection';

import { registerMockAuth } from './auth/mock.js';
import { treeRoutes }       from './routes/tree.js';
import { articleRoutes }    from './routes/articles.js';
import { categoryRoutes }   from './routes/categories.js';
import { reorderRoutes }    from './routes/reorder.js';
import { extractionRoutes } from './routes/extraction.js';

const app = Fastify({ logger: true });

// ── Plugins ───────────────────────────────────────────────────
await app.register(fastifyCookie, {
  secret: process.env.COOKIE_SECRET || 'dev-cookie-secret-replace-in-production',
});

// CSRF protection for all state-mutating routes.
// Core Platform will configure this properly in production.
await app.register(fastifyCsrf);

// ── Auth ──────────────────────────────────────────────────────
// In production, the Core Platform replaces registerMockAuth with
// real Google OAuth 2.0 / OpenID Connect session middleware.
if (process.env.DEV_MOCK_AUTH === 'true') {
  registerMockAuth(app);
} else {
  app.log.warn('DEV_MOCK_AUTH is not enabled. Ensure Core Platform auth middleware is registered.');
}

// ── Static files ──────────────────────────────────────────────
// Serves app.html, renderer.js from frontend/public/
await app.register(fastifyStatic, {
  root:   path.join(process.cwd(), 'frontend', 'public'),
  prefix: '/',
});

// ── Application routes ────────────────────────────────────────
// /            → Genesis homepage (served as index.html from frontend/public)
// /workspace   → Author Workspace  (served as app.html)
// /knowledge   → Knowledge Portal  (served as app.html)
app.get('/workspace', (_req, reply) => reply.sendFile('app.html'));
app.get('/knowledge', (_req, reply) => reply.sendFile('app.html'));
app.get('/knowledge/*', (_req, reply) => reply.sendFile('app.html'));

// ── API routes ────────────────────────────────────────────────
await app.register(treeRoutes);
await app.register(articleRoutes);
await app.register(categoryRoutes);
await app.register(reorderRoutes);
await app.register(extractionRoutes);

// ── Start ─────────────────────────────────────────────────────
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';

try {
  await app.listen({ port, host });
  console.log(`\nGenesis CMS running at http://localhost:${port}`);
  console.log(`  Author Workspace  → http://localhost:${port}/workspace`);
  console.log(`  Knowledge Portal  → http://localhost:${port}/knowledge`);
  console.log(`  Dev Extraction    → http://localhost:${port}/dev/extraction\n`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
