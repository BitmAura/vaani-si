/**
 * Slim Vercel serverless entry — GEO Search Assist only.
 * Avoids booting the full voice/telephony Fastify stack on Edge.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import Fastify from 'fastify';
import { registerGeoRoutes } from '../apps/server/src/routes/geo.js';
import { registerRateLimit } from '../apps/server/src/rate-limit.js';

let appPromise: Promise<ReturnType<typeof Fastify>> | null = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const app = Fastify({ logger: false });
      registerRateLimit(app);
      await registerGeoRoutes(app);
      await app.ready();
      return app;
    })();
  }
  return appPromise;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const app = await getApp();
  app.server.emit('request', req, res);
}
