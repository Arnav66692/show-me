import { chromium } from '/Users/arnavsingh/.claude/skills/gstack/node_modules/playwright/index.mjs';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildHash } from './lib.mjs';

const EXT = resolve('dist/extension-test');
const CHROME = process.env.CHROME ?? '/Users/arnavsingh/Desktop/Business/AI-ML-Business-Research/work/browser-runtime/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const { cases } = JSON.parse(readFileSync('e2e/cases.json', 'utf8'));
const only = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
const GAP_MS = Number(process.env.GAP_MS ?? 9000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync('e2e/broad', { recursive: true });

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'showme-')), {
  executablePath: CHROME,
  headless: false,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--headless=new', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  viewport: { width: 1400, height: 900 },
});

let [sw] = ctx.serviceWorkers();
sw ??= await ctx.waitForEvent('serviceworker', { timeout: 15000 });
const extId = new URL(sw.url()).host;
const site = await ctx.newPage();
await site.goto('https://example.com/?show-me-test-tab');
const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find((t) => t.url?.includes('show-me-test-tab'))?.id);
if (!tabId) throw new Error('could not find the test tab');
const panel = await ctx.newPage();
await panel.goto(`chrome-extension://${extId}/sidepanel.html?tab=${tabId}`);

const overlay = () =>
  site.evaluate(() => {
    const r = document.getElementById('show-me-overlay-host')?.shadowRoot;
    if (!r) return null;
    const spot = r.querySelector('.spot');
    let spotOn = null;
    if (spot?.classList.contains('on')) {
      const b = spot.getBoundingClientRect();
      const x = b.left + b.width / 2, y = b.top + b.height / 2;
      let hits = document.elementsFromPoint(x, y).filter((e) => e.id !== 'show-me-overlay-host');
      for (let d = 0; d < 6 && hits[0]?.shadowRoot; d++) hits = [...hits[0].shadowRoot.elementsFromPoint(x, y), ...hits];
      const sel = 'a,button,input,select,textarea,[role=button],[role=link],[role=tab],[role=menuitem],summary,label';
      const el = hits.map((h) => h.closest(sel)).find(Boolean) ?? hits[0];
      const label = el ? el.getAttribute('aria-label') || (el.textContent ?? '').trim() || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('value') || '' : '';
      spotOn = label.replace(/\s+/g, ' ').trim().slice(0, 60);
    }
    return { bubble: r.querySelector('.bubble')?.textContent ?? '', controls: r.querySelector('.controls')?.textContent ?? '', spotOn };
  });

async function runCase(c) {
  await site.goto(c.site, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => undefined);
  await sleep(3500);
  await panel.reload();
  await sleep(1200);
  const before = (await overlay())?.bubble ?? '';
  await panel.fill('#goal', c.say);
  await panel.click('#start');
  const t0 = Date.now();
  let o = null;
  let status = '';
  while (Date.now() - t0 < 35000) {
    await sleep(500);
    o = await overlay().catch(() => null);
    status = (await panel.textContent('#status')) ?? '';
    const busy = /Reading|Thinking|Looking|Listening/.test(status);
    if (o?.controls && o.bubble && o.bubble !== before && !busy) break;
    if (/went wrong|could not|busy|not set up/i.test(status) && !busy) break;
  }
  for (let last = '', i = 0; i < 12; i++) {
    await sleep(600);
    o = await overlay().catch(() => null);
    if (o?.bubble === last) break;
    last = o?.bubble ?? '';
  }
  const ms = Date.now() - t0;
  const want = new RegExp(c.expect, 'i');
  const answered = /answered/i.test(o?.controls ?? '') && (o?.bubble ?? '').length > 15;
  const pass = (c.expect.includes('answered') && answered) || want.test(o?.spotOn ?? '');
  const log = await panel.$$eval('#log li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()).slice(-1));
  return { pass, ms, spotOn: o?.spotOn ?? null, controls: o?.controls ?? null, bubble: (o?.bubble ?? '').slice(0, 140), status, log };
}

const results = [];
for (const [i, c] of cases.entries()) {
  if (only && !only.includes(i)) continue;
  let r = await runCase(c);
  if (!r.pass && /busy/i.test(`${r.status} ${r.log}`)) {
    await sleep(30000);
    r = await runCase(c);
  }
  await site.screenshot({ path: `e2e/broad/${String(i).padStart(2, '0')}.png` }).catch(() => undefined);
  results.push({ i, site: new URL(c.site).host, say: c.say, expect: c.expect, ...r });
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${String(i).padStart(2)} ${new URL(c.site).host.padEnd(22)} "${c.say}" -> ${JSON.stringify(r.spotOn)} | ${r.controls} | ${r.status} ${r.ms}ms`);
  await sleep(GAP_MS);
}
await ctx.close();

const passed = results.filter((r) => r.pass).length;
const out = { build: buildHash(), at: new Date().toISOString(), partial: !!only, passed, total: results.length, sites: new Set(results.map((r) => r.site)).size, results };
writeFileSync(only ? 'e2e/results-partial.json' : 'e2e/results.json', JSON.stringify(out, null, 1));
console.log(`${passed}/${results.length} passed on ${out.sites} sites`);
