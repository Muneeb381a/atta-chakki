import { Router } from 'express';
import { z } from 'zod';
import * as reports from '../services/reports';

export const reportsRouter = Router();

const date = z.iso.date();
const weight = z.string().regex(/^\d{1,8}(\.\d{1,3})?$/, 'Enter a weight with at most 3 decimals');

reportsRouter.get('/reports/daily', async (req, res) => {
  res.json(await reports.dayReport(z.object({ date: date.optional() }).parse(req.query).date));
});
reportsRouter.post('/days/:date/close', async (req, res) => {
  res.status(201).json(await reports.closeDay(date.parse(req.params.date)));
});
reportsRouter.get('/reports/wheat-balances', async (_req, res) => {
  res.json(await reports.wheatBalances());
});
reportsRouter.get('/reports/wastage', async (req, res) => {
  const query = z.object({ from: date.optional(), to: date.optional() }).parse(req.query);
  res.json(await reports.wastageReport(query.from, query.to));
});
reportsRouter.get('/reports/stock-check', async (_req, res) => {
  res.json(await reports.stockChecks());
});
reportsRouter.post('/reports/stock-check', async (req, res) => {
  const input = z.strictObject({ countedKg: weight, note: z.string().trim().max(300).optional() }).parse(req.body);
  res.status(201).json(await reports.recordStockCheck(input.countedKg, input.note));
});
reportsRouter.get('/audit', async (req, res) => {
  const query = z
    .object({ table: z.string().max(40).optional(), before: z.coerce.number().int().positive().optional() })
    .parse(req.query);
  res.json(await reports.auditTrail(query.table, query.before));
});
