import esbuild from 'esbuild';
import process from 'node:process';
import { builtinModules } from 'node:module';

const prod = process.argv[2] === 'production';

const banner = `/*
 * Obsidian VaultBridge AI v1.0.0
 * Bundled CommonJS release artifact for Obsidian Desktop (Electron).
 * Source: https://github.com/Shah-Limon/obsidian-vaultbridge-ai
 */`;

const nodeExternals = [
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
];

const context = await esbuild.context({
  banner: { js: banner },
  entryPoints: ['src/main.ts'],
  bundle: true,
  external: [
    'obsidian',
    'electron',
    '@codemirror/autocomplete',
    '@codemirror/collab',
    '@codemirror/commands',
    '@codemirror/language',
    '@codemirror/lint',
    '@codemirror/search',
    '@codemirror/state',
    '@codemirror/view',
    '@lezer/common',
    '@lezer/highlight',
    '@lezer/lr',
    ...nodeExternals,
  ],
  format: 'cjs',
  platform: 'node',
  target: 'es2022',
  logLevel: 'info',
  sourcemap: prod ? false : 'inline',
  treeShaking: true,
  minify: false,
  outfile: 'main.js',
});

if (prod) {
  await context.rebuild();
  await context.dispose();
} else {
  await context.watch();
}
