import cookieParser from 'cookie-parser';
import { sql } from 'drizzle-orm';
import express from 'express';
import { db } from './db';
import { errorHandler } from './http';
import { authRouter } from './routes/auth';
import { customersRouter } from './routes/customers';
import { entriesRouter } from './routes/entries';
import { ratesRouter } from './routes/rates';
import { reportsRouter } from './routes/reports';
import { searchRouter } from './routes/search';
import { systemRouter } from './routes/system';
import { requireUnlocked } from './services/auth';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/health', async (_req, res) => {
  try {
    await db.execute(sql`select 1`);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(503).json({ ok: false });
  }
});

app.use('/auth', authRouter);
app.use('/customers', requireUnlocked, customersRouter);
app.use('/rates', requireUnlocked, ratesRouter);
app.use('/search', requireUnlocked, searchRouter);
app.use(['/deposits', '/issues', '/withdrawals', '/pisai', '/dashboard', '/entry-log'], requireUnlocked);
app.use(entriesRouter);
app.use(['/cash', '/settings', '/receipts', '/system', '/backup'], requireUnlocked);
app.use(systemRouter);
app.use(['/reports', '/days', '/audit'], requireUnlocked);
app.use(reportsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'No such address' });
});
app.use(errorHandler);
