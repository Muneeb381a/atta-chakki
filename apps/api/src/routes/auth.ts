import { Router } from 'express';
import { z } from 'zod';
import * as auth from '../services/auth';

export const authRouter = Router();

const username = z.string().trim().toLowerCase().min(3).max(40);
const pin = z.string().regex(/^\d{4,6}$/, 'PIN is 4 to 6 digits');

authRouter.get('/status', async (req, res) => {
  const found = await auth.findSession(req);
  res.json({
    needsSetup: !(await auth.ownerExists()),
    setupKeyRequired: auth.setupKeyRequired,
    user: found ? { username: found.username } : null,
    locked: found?.session.locked ?? false,
  });
});

authRouter.post('/setup', async (req, res) => {
  const input = z
    .strictObject({ username, password: z.string().min(8).max(200), pin, setupKey: z.string().max(200).optional() })
    .parse(req.body);
  await auth.setupOwner(res, input);
  res.status(201).json({ ok: true });
});

authRouter.post('/login', async (req, res) => {
  const input = z.strictObject({ username, password: z.string().min(1).max(200) }).parse(req.body);
  await auth.login(res, input.username, input.password);
  res.json({ ok: true });
});

authRouter.post('/change', async (req, res) => {
  const input = z
    .strictObject({
      currentPassword: z.string().min(1).max(200),
      newPassword: z.string().min(8).max(200).optional(),
      newPin: pin.optional(),
    })
    .refine((v) => v.newPassword || v.newPin, 'Enter a new password or PIN')
    .parse(req.body);
  await auth.changeCredentials(req, res, input);
  res.json({ ok: true });
});

authRouter.post('/logout', async (req, res) => {
  await auth.logout(req, res);
  res.json({ ok: true });
});

authRouter.post('/lock', async (req, res) => {
  await auth.lock(req);
  res.json({ ok: true });
});

authRouter.post('/unlock', async (req, res) => {
  const input = z.strictObject({ pin }).parse(req.body);
  await auth.unlock(req, res, input.pin);
  res.json({ ok: true });
});
