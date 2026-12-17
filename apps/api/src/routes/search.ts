import { Router } from 'express';
import { z } from 'zod';
import { search } from '../services/search';

export const searchRouter = Router();

searchRouter.get('/', async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(1).max(100) }).parse(req.query);
  res.json(await search(q));
});
