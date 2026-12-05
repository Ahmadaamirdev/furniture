import { build } from 'esbuild';
import path from 'node:path';

const apiDir = path.resolve(import.meta.dirname, '..');

await build({
  entryPoints: [path.join(apiDir, 'src/server.ts')],
  outfile: path.join(apiDir, 'dist/server.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: true,
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  plugins: [
    {
      name: 'externalize-third-party',
      setup(buildPlugin) {
        buildPlugin.onResolve({ filter: /^[^./]/ }, (args) => {
          if (
            args.kind === 'entry-point' ||
            path.isAbsolute(args.path) ||
            args.path.startsWith('@furniture/') ||
            args.path.startsWith('node:')
          ) {
            return undefined;
          }
          return { path: args.path, external: true };
        });
      },
    },
  ],
});
