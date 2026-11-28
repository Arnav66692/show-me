import { chromium } from '/Users/arnavsingh/.claude/skills/gstack/node_modules/playwright/index.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const EXT = resolve('dist/extension-test');
const CHROME = process.env.CHROME ?? "/Users/arnavsingh/Desktop/Business/AI-ML-Business-Research/work/browser-runtime/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const SITE = process.env.SITE ?? 'https://www.dmv.ca.gov/portal/';
const MIC = resolve(process.env.MIC ?? 'e2e/fake-mic-question.wav');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'showme-')), {
  executablePath: CHROME,
  headless: false,
  args: [
    `--disable-extensions-except=${EXT}`,
    `--load-extension=${EXT}`,
    '--headless=new',
    '--mute-audio',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${MIC}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
  viewport: { width: 1400, height: 900 },
});

const results = [];
const log = (name, ok, detail) => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(detail)}`);
};

try {
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(sw.url()).host;

  const site = await ctx.newPage();
  await site.goto(SITE, { waitUntil: 'domcontentloaded' });
  await sleep(3000);
  const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(u))?.id, new URL(SITE).origin);

  const panel = await ctx.newPage();
  panel.on('console', (m) => console.log(`[panel ${m.type()}]`, m.text().slice(0, 200)));
  await panel.goto(`chrome-extension://${extId}/sidepanel.html?tab=${tabId}`);
  await sleep(1500);

  const overlay = () =>
    site.evaluate(() => {
      const r = document.getElementById('show-me-overlay-host')?.shadowRoot;
      if (!r) return null;
      const spot = r.querySelector('.spot');
      let spotOn = null;
      if (spot?.classList.contains('on')) {
        const b = spot.getBoundingClientRect();
        const el = document.elementsFromPoint(b.left + b.width / 2, b.top + b.height / 2).find((e) => e.id !== 'show-me-overlay-host' && (e.textContent ?? '').trim().length < 80);
        spotOn = (el?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      }
      return { bubble: r.querySelector('.bubble')?.textContent ?? '', controls: r.querySelector('.controls')?.textContent ?? '', spotOn };
    });

  async function ask(text, waitMs = 25000) {
    const before = (await overlay())?.bubble ?? '';
    await panel.fill('#goal', text);
    await panel.click('#start');
    const t0 = Date.now();
    let o = null;
    while (Date.now() - t0 < waitMs) {
      await sleep(500);
      o = await overlay();
      if (o?.controls && o.bubble && o.bubble !== before && !/Reading|Thinking|Looking/.test(await panel.textContent('#status'))) break;
    }
    await sleep(1500);
    return { o: await overlay(), status: await panel.textContent('#status'), log: (await panel.$$eval('#log li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()))).slice(-2), ms: Date.now() - t0 };
  }

  const shot = (n) => site.screenshot({ path: `e2e/out-${n}.png` });
  const q1 = await ask('wat is a payment');
  await shot('1-typo-question');
  log('question with a typo points at Make a Payment', /make a payment/i.test(q1.o?.spotOn ?? ''), q1);

  const q2 = await ask('what is a payment?');
  await shot('2-question');
  log('question points at Make a Payment', /make a payment/i.test(q2.o?.spotOn ?? ''), q2);

  const n1 = await ask('vehicle registration');
  await shot('0-bare-name');
  log('bare name points at the Vehicle Registration menu', /^vehicle registration/i.test(n1.o?.spotOn ?? ''), n1);

  const t1 = await ask('renew my car registration');
  await shot('3-task');
  const stepLabel = /'([^']+)'|"([^"]+)"/.exec(t1.log.at(-1) ?? '');
  log('task points where its caption says', !!t1.o?.spotOn && (!stepLabel || t1.o.spotOn.toLowerCase().includes((stepLabel[1] ?? stepLabel[2]).toLowerCase().slice(0, 8))), t1);

  await panel.fill('#goal', '');
  const box = await panel.$('#talk');
  const bb = await box.boundingBox();
  await panel.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  const statuses = [];
  const watch = setInterval(async () => { try { const t = await panel.textContent('#status'); if (statuses.at(-1) !== t) statuses.push(t); } catch {} }, 250);
  await panel.mouse.down();
  await sleep(3500);
  await panel.mouse.up();
  await sleep(12000);
  clearInterval(watch);
  console.log('statuses during talk:', JSON.stringify(statuses));
  await shot('4-voice');
  const heard = await panel.inputValue('#goal');
  log('hold to talk hears the fake mic', /payment/i.test(heard), { heard, status: await panel.textContent('#status'), o: await overlay() });
} catch (e) {
  log('harness', false, String(e));
} finally {
  await ctx.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}
