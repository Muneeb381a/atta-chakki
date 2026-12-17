import { CalcError } from '@chakki/calc';
import type { ErrorRequestHandler } from 'express';
import { z } from 'zod';

export const SHOP_ID = 1;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const idParam = z.coerce.number().int().positive().max(2147483647);

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: 'INVALID_INPUT', message: 'Check the entered values', details: z.flattenError(err) });
  } else if (err instanceof CalcError) {
    const status = err.code === 'INSUFFICIENT_WALLET' ? 409 : 400;
    const message = status === 409 ? 'Not enough wheat in the wallet' : `Check ${err.field}`;
    res.status(status).json({ error: err.code, message, details: { field: err.field } });
  } else if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.code, message: err.message, details: err.details });
  } else if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'INVALID_JSON', message: 'Request body is not valid JSON' });
  } else {
    console.error(err);
    res.status(500).json({ error: 'SERVER_ERROR', message: 'Something went wrong' });
  }
};
