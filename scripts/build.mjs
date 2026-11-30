// Builds the browser bundle and the server bundle with esbuild.
//
//   node scripts/build.mjs           one-off production build
//   node scripts/build.mjs --watch   rebuild on change (used by `npm run dev`)
//
// Output:
//   build/public/   static assets served to the browser (index.html, main.js, sqlite3.wasm)
//   build/server/   bundled Node.js server (index.js)
//
// CSS is built separately by the Tailwind CLI (see package.json scripts).

import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';

const require = createRequire(import.meta.url);
const watch = process.argv.includes('--watch');
const isProd = !watch;

const PUBLIC_DIR = 'build/public';
const SERVER_DIR = 'build/server';

/** Copies static files the bundle needs at runtime into build/public. */
async function copyStatic() {
  await mkdir(PUBLIC_DIR, { recursive: true });
  await copyFile('src/client/index.html', `${PUBLIC_DIR}/index.html`);
  // sqlite-wasm loads its .wasm binary relative to the bundle at runtime.
  await copyFile(require.resolve('@sqlite.org/sqlite-wasm/sqlite3.wasm'), `${PUBLIC_DIR}/sqlite3.wasm`);
}

/** Re-copies static files after every (re)build so watch mode picks up index.html edits. */
const copyStaticPlugin = {
  name: 'copy-static',
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length === 0) await copyStatic();
    });
  },
};

/** @type {esbuild.BuildOptions} */
const clientOptions = {
  entryPoints: ['src/client/main.tsx'],
  outfile: `${PUBLIC_DIR}/main.js`,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  sourcemap: true,
  minify: isProd,
  define: { 'process.env.NODE_ENV': JSON.stringify(isProd ? 'production' : 'development') },
  logLevel: 'info',
  plugins: [copyStaticPlugin],
};

/** @type {esbuild.BuildOptions} */
const serverOptions = {
  entryPoints: ['src/server/index.ts'],
  outfile: `${SERVER_DIR}/index.js`,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  sourcemap: true,
  // Keep node_modules as runtime imports rather than inlining them into the bundle.
  packages: 'external',
  logLevel: 'info',
};

if (watch) {
  const contexts = await Promise.all([esbuild.context(clientOptions), esbuild.context(serverOptions)]);
  await Promise.all(contexts.map((ctx) => ctx.watch()));
} else {
  await Promise.all([esbuild.build(clientOptions), esbuild.build(serverOptions)]);
}
