import type { IncomingMessage, ServerResponse } from 'node:http';
import { app } from './app';

/** Vercel entry point. The web app calls /api/..., the Express routes have no prefix. */
export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = (req.url ?? '/').replace(/^\/api(?=\/|\?|$)/, '');
  req.url = url.startsWith('/') ? url : `/${url}`;
  return app(req as never, res as never);
}
