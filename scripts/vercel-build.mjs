// Builds the Vercel Build Output API folder: static web app + one Node function for the API.
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const api = path.join(root, 'apps/api');
const output = path.join(root, '.vercel/output');
const func = path.join(output, 'functions/api.func');
const run = (command) => execSync(command, { cwd: root, stdio: 'inherit' });

// Only deployments that are connected to a database migrate it (production).
if (process.env.DATABASE_URL_UNPOOLED) {
  execSync('node_modules/.bin/tsx src/db/migrate.ts', {
    cwd: api, stdio: 'inherit', env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_UNPOOLED },
  });
}

run('pnpm --filter @chakki/web build');
rmSync(output, { recursive: true, force: true });
cpSync(path.join(root, 'apps/web/dist'), path.join(output, 'static'), { recursive: true });

await build({
  entryPoints: [path.join(api, 'src/vercel.ts')],
  outfile: path.join(func, 'index.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: ['@node-rs/argon2', 'pg-native'],
  banner: { js: "import { createRequire as bundleRequire } from 'node:module'; const require = bundleRequire(import.meta.url);" },
});

// What cannot be bundled: the native password hasher and the receipt font.
const require = createRequire(path.join(api, 'package.json'));
const modules = path.join(func, 'node_modules');
const argon = realpathSync(path.join(api, 'node_modules/@node-rs/argon2'));
const scope = path.dirname(argon);
for (const name of readdirSync(scope).filter((n) => n.startsWith('argon2'))) {
  cpSync(path.join(scope, name), path.join(modules, '@node-rs', name), { recursive: true, dereference: true });
}
const font = 'files/noto-nastaliq-urdu-arabic-400-normal.woff2';
const fontRoot = path.dirname(path.dirname(require.resolve(`@fontsource/noto-nastaliq-urdu/${font}`)));
const fontTarget = path.join(modules, '@fontsource/noto-nastaliq-urdu');
mkdirSync(path.join(fontTarget, 'files'), { recursive: true });
for (const file of ['package.json', font]) cpSync(path.join(fontRoot, file), path.join(fontTarget, file));

const json = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2));
json(path.join(func, '.vc-config.json'), {
  runtime: 'nodejs24.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false,
  regions: ['sin1'], // next to the database
});
json(path.join(output, 'config.json'), {
  version: 3,
  routes: [
    { src: '^/api(/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    { src: '/(.*)', dest: '/index.html' },
  ],
});
console.log('Vercel output ready');
