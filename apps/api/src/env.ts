import { z } from 'zod';

export const env = z
  .object({
    DATABASE_URL: z.url(),
    PORT: z.coerce.number().int().default(4000),
    BACKUP_DIR: z.string().default('../../backups'),
  })
  .parse(process.env);
