import { Router } from 'express';
import { z } from 'zod';
import { idParam } from '../http';
import { cashRegister } from '../services/cash';
import type { EntryTable } from '../services/entry-common';
import { runBackup, systemStatus } from '../services/maintenance';
import { receiptText, renderReceipt } from '../services/receipts';
import { getSettings, settingsSchema, updateSettings } from '../services/settings';

export const systemRouter = Router();

systemRouter.get('/cash/today', async (req, res) => {
  const { date } = z.object({ date: z.iso.date().optional() }).parse(req.query);
  res.json(await cashRegister(date));
});

systemRouter.get('/settings', async (_req, res) => {
  res.json(await getSettings());
});
systemRouter.put('/settings', async (req, res) => {
  res.json(await updateSettings(settingsSchema.partial().parse(req.body)));
});

const receiptTypes = { deposits: 'deposits', issues: 'issues', withdrawals: 'withdrawals', pisai: 'pisai_jobs' } as const;
systemRouter.get('/receipts/:type/:id', async (req, res) => {
  const type = z.enum(['deposits', 'issues', 'withdrawals', 'pisai']).parse(req.params.type);
  const table: EntryTable = receiptTypes[type];
  res.type('html').send(await renderReceipt(table, idParam.parse(req.params.id)));
});

systemRouter.get('/receipts/:type/:id/text', async (req, res) => {
  const type = z.enum(['deposits', 'issues', 'withdrawals', 'pisai']).parse(req.params.type);
  res.json(await receiptText(receiptTypes[type], idParam.parse(req.params.id)));
});

systemRouter.get('/system/status', async (_req, res) => {
  res.json(await systemStatus());
});
systemRouter.post('/backup/run', async (_req, res) => {
  res.json({ file: await runBackup() });
});
