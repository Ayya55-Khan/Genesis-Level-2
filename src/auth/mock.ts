/**
 * Mock authentication middleware — LOCAL DEVELOPMENT ONLY.
 *
 * Simulates the session-cookie-based auth that the Core Platform will provide.
 * Controlled entirely by environment variables:
 *   DEV_MOCK_AUTH=true   → enables this middleware
 *   DEV_MOCK_ROLE=admin  → role assigned to every request (admin | author | reader)
 *
 * In production the Core Platform replaces this with real Google OAuth 2.0 /
 * OpenID Connect session validation. This file must NOT be used in production.
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { UserRole, AuthUser } from '../types.js';

const MOCK_USER: AuthUser = {
  id:    'dev-user-001',
  email: 'dev@example.com',
  role:  (process.env.DEV_MOCK_ROLE as UserRole) || 'admin',
};

export function registerMockAuth(app: FastifyInstance): void {
  app.addHook('preHandler', async (request: FastifyRequest) => {
    request.user = MOCK_USER;
  });
}

// ── Authorization helpers (used by route handlers) ───────────

export function requireAuth(request: FastifyRequest, reply: FastifyReply): void {
  if (!request.user) {
    reply.code(401).send({ success: false, error: 'Unauthenticated.' });
  }
}

export function requireRole(
  roles: UserRole[],
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (!request.user) {
    reply.code(401).send({ success: false, error: 'Unauthenticated.' });
    return;
  }
  if (!roles.includes(request.user.role)) {
    reply.code(403).send({ success: false, error: 'Insufficient permissions.' });
  }
}
