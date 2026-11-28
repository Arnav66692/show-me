import { build } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';

const debugToken = process.env.APPCHECK_DEBUG_TOKEN ?? '';
const webToken = process.env.WEB_APPCHECK_DEBUG === '1' ? debugToken : '';
const common = { bundle: true, minify: true, format: 'iife', target: 'chrome139', define: { __APPCHECK_DEBUG_TOKEN__: JSON.stringify(debugToken), __SILENT__: 'false' }, logLevel: 'info' };
const webDefine = { __APPCHECK_DEBUG_TOKEN__: JSON.stringify(webToken), __SILENT__: 'false' };

async function extension(outdir, silent) {
  mkdirSync(outdir, { recursive: true });
  await build({ ...common, define: { ...common.define, __SILENT__: String(silent) }, entryPoints: { sidepanel: 'src/extension/sidepanel.ts', content: 'src/extension/content.ts', background: 'src/extension/background.ts', mic: 'src/extension/mic.ts' }, outdir });
  for (const f of ['manifest.json', 'sidepanel.html', 'panel.css', 'mic.html']) cpSync(`src/extension/${f}`, `${outdir}/${f}`);
  cpSync('src/extension/icons', `${outdir}/icons`, { recursive: true });
}
await extension('dist/extension', false);
await extension('dist/extension-test', true);

mkdir('dist/site');
await build({ ...common, define: webDefine, format: 'esm', entryPoints: { app: 'web/app.ts', pilot: 'web/pilot.ts', family: 'web/family.ts', 'relay-check': 'web/relay-check.ts', 'answer-check': 'web/answer-check.ts' }, outdir: 'dist/site' });
for (const f of ['index.html', 'site.css', 'widget.css', 'pilot.html', 'family.html', 'family.css', 'relay-check.html', 'answer-check.html']) cpSync(`web/${f}`, `dist/site/${f}`);

function mkdir(p) { mkdirSync(p, { recursive: true }); }

const FONT_DIR = 'node_modules/@fontsource/atkinson-hyperlegible-next/files';
for (const out of ['dist/extension/fonts', 'dist/extension-test/fonts', 'dist/site/fonts']) {
  mkdir(out);
  for (const w of ['400', '700']) cpSync(`${FONT_DIR}/atkinson-hyperlegible-next-latin-${w}-normal.woff2`, `${out}/hyperlegible-${w}.woff2`);
}
