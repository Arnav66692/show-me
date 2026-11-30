import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const [bundle, outFile] = process.argv.slice(2);
const SKIP = new Set([1, 4, 7, 11, 23, 28]);
const { cases } = JSON.parse(readFileSync('e2e/cases.json', 'utf8'));
const code = readFileSync(bundle, 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--headless=new', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const out = [];
for (const [i, c] of cases.entries()) {
  if (SKIP.has(i)) continue;
  await page.goto(c.site, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => undefined);
  await page.waitForTimeout(3500);
  const snap = await page.evaluate(([src, goal]) => { (0, eval)(src); return window.__snap(goal); }, [code, c.say]).catch((e) => ({ error: String(e).slice(0, 120) }));
  out.push({ case: i, site: c.site, say: c.say, expect: c.expect, ...snap });
  console.log(i, c.site, snap.error ?? `${snap.elements.length} elements`);
}
writeFileSync(outFile, JSON.stringify(out));
await browser.close();
