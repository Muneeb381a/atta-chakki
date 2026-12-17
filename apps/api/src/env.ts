import { z } from 'zod';

/** Running on Vercel (public internet) rather than on the shop PC. */
export const hosted = !!process.env.VERCEL;

export const env = z
  .object({
    DATABASE_URL: z.url(),
    PORT: z.coerce.number().int().default(4000),
    BACKUP_DIR: z.string().default('../../backups'),
    /** When set (required when hosted), creating the owner account needs this key. */
    SETUP_KEY: z.string().min(12).optional(),
  })
  .parse(process.env);
