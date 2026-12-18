import { Router } from 'express';
import { z } from 'zod';
import { idParam } from '../http';
import type { EntryTable } from '../services/entry-common';
import * as service from '../services/entries';
import { entryLog } from '../services/entry-log';
import { dashboard, getEntry, todaysPisai } from '../services/reads';
import { voidEntry } from '../services/void';

export const entriesRouter = Router();

// Weights arrive as strings so nothing passes through a JS float. Up to 999,999.999 kg.
const weight = z.string().regex(/^\d{1,6}(\.\d{1,3})?$/, 'Enter a weight with at most 3 decimals');
const positiveWeight = weight.refine((v) => /[1-9]/.test(v), 'Must be more than zero');
const customerId = z.number().int().positive().max(2147483647);
const note = z.string().trim().max(500).optional();
const grade = z.enum(['saaf', 'ghair_saaf']);
const issueBody = z.strictObject({ customerId, attaKg: positiveWeight, note });

const depositBody = z.strictObject({
      customerId, grade, note,
      grossKg: positiveWeight,
      kachraKg: weight.default('0'),
      safaiFeeMode: z.enum(['cash', 'wallet']).optional(),
});
const withdrawalBody = z.strictObject({ customerId, kg: positiveWeight, note });
const pisaiBody = z.strictObject({
  customerId: customerId.optional(),
  customerLabel: z.string().trim().max(100).optional(),
  grade,
  grossKg: positiveWeight,
  kachraKg: weight.default('0'),
  attaOutKg: positiveWeight.optional(),
  fromWallet: z.boolean().optional(),
});

entriesRouter.post('/deposits', async (req, res) => {
  res.status(201).json(await service.createDeposit(depositBody.parse(req.body)));
});

entriesRouter.post('/issues/preview', async (req, res) => {
  const input = issueBody.extend({ replaces: z.number().int().positive().optional() }).parse(req.body);
  res.json(await service.previewIssue(input));
});

entriesRouter.post('/issues', async (req, res) => {
  res.status(201).json(await service.createIssue(issueBody.parse(req.body)));
});

entriesRouter.post('/withdrawals', async (req, res) => {
  res.status(201).json(await service.createWithdrawal(withdrawalBody.parse(req.body)));
});

entriesRouter.post('/pisai', async (req, res) => {
  res.status(201).json(await service.createPisai(pisaiBody.parse(req.body)));
});

const voidRoutes: [string, EntryTable][] = [
  ['deposits', 'deposits'], ['issues', 'issues'], ['withdrawals', 'withdrawals'], ['pisai', 'pisai_jobs'],
];
const reasonText = z.string().trim().min(1).max(300);

function correctRoute<T>(path: string, schema: z.ZodType<T>, run: (id: number, input: T, reason: string) => Promise<unknown>) {
  entriesRouter.post(`/${path}/:id/correct`, async (req, res) => {
    const { reason, ...rest } = req.body ?? {};
    res.status(201).json(await run(idParam.parse(req.params.id), schema.parse(rest), reasonText.parse(reason)));
  });
}
correctRoute('deposits', depositBody, service.correctDeposit);
correctRoute('issues', issueBody, service.correctIssue);
correctRoute('withdrawals', withdrawalBody, service.correctWithdrawal);
correctRoute('pisai', pisaiBody, service.correctPisai);

entriesRouter.get('/entry-log', async (req, res) => {
  const query = z
    .object({
      from: z.iso.date().optional(),
      to: z.iso.date().optional(),
      kind: z.enum(['deposits', 'issues', 'withdrawals', 'pisai']).optional(),
      q: z.string().trim().max(100).optional(),
    })
    .parse(req.query);
  res.json(await entryLog(query));
});
entriesRouter.get('/dashboard', async (_req, res) => {
  res.json(await dashboard());
});
entriesRouter.get('/pisai', async (_req, res) => {
  res.json(await todaysPisai());
});

for (const [path, table] of voidRoutes) {
  entriesRouter.get(`/${path}/:id`, async (req, res) => {
    res.json(await getEntry(table, idParam.parse(req.params.id)));
  });
  entriesRouter.post(`/${path}/:id/void`, async (req, res) => {
    const { reason } = z.strictObject({ reason: reasonText.optional() }).parse(req.body ?? {});
    res.json(await voidEntry(table, idParam.parse(req.params.id), reason));
  });
}
