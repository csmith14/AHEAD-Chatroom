// Builds the browser bundle (and, for production, the server bundle) with esbuild.
//
//   node scripts/build.mjs           production build of client and server
//   node scripts/build.mjs --watch   rebuild the client on change (used by `npm run dev`;
//                                    the server runs from source via tsx in dev)
//
// Output:
//   build/public/   static assets served to the browser (index.html, main.js)
//   build/server/   bundled Node.js server (index.js)
//
// CSS is built separately by the Tailwind CLI (see package.json scripts).

import { copyFile, mkdir } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const isProd = !watch;

/** Copies index.html into build/public after every successful (re)build. */
const copyHtmlPlugin = {
  name: 'copy-html',
  setup(build) {
    build.onEnd(async (result) => {
      if (result.errors.length > 0) return;
      await mkdir('build/public', { recursive: true });
      await copyFile('src/client/index.html', 'build/public/index.html');
    });
  },
};

/** @type {esbuild.BuildOptions} */
const clientOptions = {
  entryPoints: ['src/client/main.tsx'],
  outfile: 'build/public/main.js',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  sourcemap: true,
  minify: isProd,
  define: { 'process.env.NODE_ENV': JSON.stringify(isProd ? 'production' : 'development') },
  logLevel: 'info',
  plugins: [copyHtmlPlugin],
};

/** @type {esbuild.BuildOptions} */
const serverOptions = {
  entryPoints: ['src/server/index.ts'],
  outfile: 'build/server/index.js',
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
  const ctx = await esbuild.context(clientOptions);
  await ctx.watch();
} else {
  await Promise.all([esbuild.build(clientOptions), esbuild.build(serverOptions)]);
}
