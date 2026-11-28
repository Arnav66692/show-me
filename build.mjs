import { build } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';

const debugToken = process.env.APPCHECK_DEBUG_TOKEN ?? '';
const common = { bundle: true, format: 'iife', target: 'chrome139', define: { __APPCHECK_DEBUG_TOKEN__: JSON.stringify(debugToken) }, logLevel: 'info' };

mkdirSync('dist/extension', { recursive: true });
await build({ ...common, entryPoints: { sidepanel: 'src/extension/sidepanel.ts', content: 'src/extension/content.ts', background: 'src/extension/background.ts' }, outdir: 'dist/extension' });
for (const f of ['manifest.json', 'sidepanel.html', 'panel.css']) cpSync(`src/extension/${f}`, `dist/extension/${f}`);

mkdir('dist/web');
await build({ ...common, format: 'esm', splitting: true, entryPoints: { app: 'web/app.ts', pilot: 'web/pilot.ts', family: 'web/family.ts', 'relay-check': 'web/relay-check.ts' }, outdir: 'dist/web' });
for (const f of ['index.html', 'site.css', 'widget.css', 'pilot.html', 'family.html', 'family.css', 'relay-check.html']) cpSync(`web/${f}`, `dist/web/${f}`);

function mkdir(p) { mkdirSync(p, { recursive: true }); }

const FONT_DIR = 'node_modules/@fontsource/atkinson-hyperlegible-next/files';
for (const out of ['dist/extension/fonts', 'dist/web/fonts']) {
  mkdir(out);
  for (const w of ['400', '700']) cpSync(`${FONT_DIR}/atkinson-hyperlegible-next-latin-${w}-normal.woff2`, `${out}/hyperlegible-${w}.woff2`);
}
