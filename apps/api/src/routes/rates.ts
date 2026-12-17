import { D } from '@chakki/calc';
import { Router } from 'express';
import { z } from 'zod';
import { rateKind } from '../db/schema';
import { HttpError } from '../http';
import { shopToday } from '../services/dates';
import * as service from '../services/rates';

export const ratesRouter = Router();

// Rates arrive as strings so no money value passes through a JS float.
const money = z.string().regex(/^\d{1,6}(\.\d{1,2})?$/, 'Enter a rate with at most 2 decimals');
const positiveMoney = money.refine((v) => /[1-9]/.test(v) && new D(v).gt(0), 'Must be more than zero');

const body = z.strictObject({
  effectiveFrom: z.iso.date().optional(),
  rates: z
    .strictObject({
      wheat: positiveMoney,
      atta: positiveMoney,
      safai_fee: money,
      pisai_saaf: money,
      pisai_ghair_saaf: money,
    })
    .partial()
    .refine((v) => Object.keys(v).length > 0, 'Enter at least one rate'),
});

async function current() {
  const date = shopToday();
  const values = await service.ratesOn(date);
  return { date, rates: values, missing: rateKind.enumValues.filter((k) => values[k] === undefined) };
}

ratesRouter.get('/current', async (_req, res) => {
  res.json(await current());
});

ratesRouter.get('/history', async (_req, res) => {
  res.json(await service.rateHistory());
});

ratesRouter.post('/', async (req, res) => {
  const input = body.parse(req.body);
  const today = shopToday();
  const effectiveFrom = input.effectiveFrom ?? today;
  if (effectiveFrom < today) throw new HttpError(400, 'PAST_DATE', 'Rates cannot be set for a past date');
  await service.setRates(input.rates, effectiveFrom);
  res.status(201).json(await current());
});
