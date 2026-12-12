import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type express from 'express';
import { getDb, queryOne } from './db.ts';
import { verifySupabaseJwt } from './supabase.ts';
import type { Merchant, User } from './types.ts';

declare module 'express-serve-static-core' {
  interface Request {
    authUser?: User;
    authToken?: string;
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  return derived.length === keyBuf.length && timingSafeEqual(derived, keyBuf);
}

export function createSession(userId: number): string {
  const db = getDb();
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 86400_000);
  db.prepare('INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    expires.toISOString(),
    now.toISOString()
  );
  return token;
}

export function deleteSession(token: string): void {
  const db = getDb();
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getSessionUser(token: string): User | undefined {
  if (!token) return undefined;
  const session = queryOne<{ token: string; user_id: number; expires_at: string }>(
    'SELECT * FROM sessions WHERE token = ?',
    token
  );
  if (!session) return undefined;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    deleteSession(token);
    return undefined;
  }
  return queryOne<User>('SELECT * FROM users WHERE id = ?', session.user_id);
}

export function extractBearerToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice('Bearer '.length).trim();
  }
  return null;
}

export async function attachAuthUser(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (token) {
    let user = getSessionUser(token);
    if (!user && token.split('.').length === 3) {
      const sbUser = await verifySupabaseJwt(token);
      if (sbUser?.email) {
        user = queryOne<User>('SELECT * FROM users WHERE email = ?', sbUser.email);
      }
    }
    if (user) {
      req.authUser = user;
      req.authToken = token;
    }
  }
  next();
}

export function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

export function requireSuperAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'super_admin') {
    res.status(403).json({ error: 'Founder Super-Admin access required.' });
    return;
  }
  next();
}

export function resolveMerchantId(req: express.Request): number {
  if (req.authUser?.merchant_id) {
    return req.authUser.merchant_id;
  }
  return 1;
}

export function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
    merchant_id: user.merchant_id,
    created_at: user.created_at,
  };
}

export function getMerchantById(id: number): Merchant | undefined {
  return queryOne<Merchant>('SELECT * FROM merchants WHERE id = ?', id);
}
