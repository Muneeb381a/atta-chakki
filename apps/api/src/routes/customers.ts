import { Router } from 'express';
import { z } from 'zod';
import { idParam } from '../http';
import * as service from '../services/customers';
import { statement } from '../services/statement';

export const customersRouter = Router();

const optionalText = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => (v === '' ? null : v));

// strictObject: wallet_kg and other server-owned fields are rejected, not silently dropped.
const body = z.strictObject({
  name: z.string().trim().min(1).max(100),
  phone: optionalText(30),
  address: optionalText(200),
  notes: optionalText(500),
});

customersRouter.get('/', async (req, res) => {
  const query = z
    .object({ q: z.string().trim().max(100).default(''), archived: z.enum(['0', '1']).default('0') })
    .parse(req.query);
  res.json(await service.listCustomers(query.q, query.archived === '1'));
});

customersRouter.get('/:id/statement', async (req, res) => {
  const query = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() }).parse(req.query);
  res.json(await statement(idParam.parse(req.params.id), query.from, query.to));
});

customersRouter.get('/:id', async (req, res) => {
  res.json(await service.getCustomer(idParam.parse(req.params.id)));
});

customersRouter.post('/', async (req, res) => {
  res.status(201).json(await service.createCustomer(body.parse(req.body)));
});

customersRouter.patch('/:id', async (req, res) => {
  const input = body
    .partial()
    .refine((v) => Object.values(v).some((x) => x !== undefined), 'Nothing to change')
    .parse(req.body);
  res.json(await service.updateCustomer(idParam.parse(req.params.id), input));
});

customersRouter.post('/:id/archive', async (req, res) => {
  res.json(await service.setArchived(idParam.parse(req.params.id), true));
});

customersRouter.post('/:id/unarchive', async (req, res) => {
  res.json(await service.setArchived(idParam.parse(req.params.id), false));
});

customersRouter.delete('/:id', async (req, res) => {
  await service.deleteCustomer(idParam.parse(req.params.id));
  res.status(204).end();
});
