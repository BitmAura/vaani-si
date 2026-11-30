/**
 * Minimal in-memory fixed-window rate limiter (no extra dependency).
 * Per client IP + route group. Best-effort on serverless (per instance);
 * use @fastify/rate-limit with Redis if you need cross-instance limits.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';

interface Rule {
  name: string;
  match: (url: string, method: string) => boolean;
  max: number;
  windowMs: number;
}

const RULES: Rule[] = [
  { name: 'auth', match: (u, m) => m === 'POST' && /^\/api\/auth\/(login|signup|supabase|switch-org)/.test(u), max: 10, windowMs: 60_000 },
  { name: 'contact', match: (u, m) => m === 'POST' && u.startsWith('/api/contact'), max: 5, windowMs: 60_000 },
  { name: 'dial', match: (u, m) => m === 'POST' && /^\/api\/(telephony\/outbound|calls\/outbound-inception)/.test(u), max: 5, windowMs: 60_000 },
  { name: 'voice', match: (u) => /^\/api\/(voice|stt|tts|rag|conversations)\//.test(u), max: 60, windowMs: 60_000 },
  { name: 'geo-write', match: (u, m) => m !== 'GET' && u.startsWith('/api/geo/'), max: 20, windowMs: 60_000 },
  { name: 'geo-read', match: (u, m) => m === 'GET' && u.startsWith('/api/geo/'), max: 120, windowMs: 60_000 },
];

const buckets = new Map<string, { count: number; resetAt: number }>();

function clientIp(request: FastifyRequest): string {
  const fwd = request.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd || '').split(',')[0].trim();
  return first || request.ip || 'unknown';
}

export function registerRateLimit(app: FastifyInstance): void {
  if (process.env.NODE_ENV === 'test' || process.env.DISABLE_RATE_LIMIT === 'true') return;

  app.addHook('onRequest', async (request, reply) => {
    const url = (request.url || '').split('?')[0];
    const rule = RULES.find((r) => r.match(url, request.method));
    if (!rule) return;

    const now = Date.now();
    const key = `${rule.name}:${clientIp(request)}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + rule.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    if (buckets.size > 50_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }

    if (bucket.count > rule.max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      reply.header('Retry-After', String(retryAfter));
      return reply.status(429).send({ error: 'RATE_LIMITED', message: `Too many requests. Try again in ${retryAfter}s.` });
    }
  });
}
