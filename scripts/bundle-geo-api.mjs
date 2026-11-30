/**
 * Bundle slim GEO Fastify entry for Vercel (CJS, single file).
 * Run: node scripts/bundle-geo-api.mjs
 */
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = path.join(root, 'api', 'geo-entry.ts');
const outfile = path.join(root, 'api', 'index.js');

await esbuild.build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: false,
  logLevel: 'info',
  nodePaths: [
    path.join(root, 'node_modules'),
    path.join(root, 'apps', 'server', 'node_modules'),
    path.join(root, 'packages', 'auth', 'node_modules'),
    path.join(root, 'packages', 'shared', 'node_modules'),
  ],
  // Keep native/optional deps external if needed; most should bundle.
  external: ['@vercel/node'],
  // Resolve TS path-style .js imports to .ts sources
  plugins: [
    {
      name: 'resolve-js-to-ts',
      setup(build) {
        build.onResolve({ filter: /.*/ }, async (args) => {
          if (!args.path.endsWith('.js')) return null;
          if (!args.path.startsWith('.') && !args.path.startsWith('/')) return null;
          const candidate = path.resolve(args.resolveDir, args.path.replace(/\.js$/, '.ts'));
          try {
            const fs = await import('node:fs');
            if (fs.existsSync(candidate)) {
              return { path: candidate };
            }
          } catch {
            /* ignore */
          }
          return null;
        });
      },
    },
  ],
});

console.log(`✓ Bundled GEO API → ${path.relative(root, outfile)}`);
