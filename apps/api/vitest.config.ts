import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Tests always use their own database, never the shop's data.
const url = new URL(process.env.DATABASE_URL ?? 'postgres://chakki:chakki@localhost:5447/chakki');
url.pathname = '/chakki_test';
process.env.TEST_DATABASE_URL = url.href;

export default defineConfig({
  test: {
    env: { DATABASE_URL: url.href },
    globalSetup: './test/global-setup.ts',
    fileParallelism: false,
  },
});
