import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const EXT = resolve('dist/extension-test');
const CHROME = process.env.CHROME || undefined;
const OUT = resolve(process.env.OUT ?? '../video/raw');
const SEG = process.env.SEG;
const MIC = resolve(process.env.MIC ?? 'e2e/fake-mic-question.wav');
const SITE_W = 1500;
const PANEL_W = 420;
const H = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PRACTICE = 'https://show-me-hybrid.web.app/';

const segments = {
  hook: { site: 'https://www.dmv.ca.gov/portal/', steps: [{ voice: 4000 }, { wait: 9000 }] },
  question: { site: 'https://www.dmv.ca.gov/portal/', steps: [{ voice: 3500 }, { wait: 9000 }] },
  reject: { site: PRACTICE, steps: [{ type: 'renew my car registration' }, { wait: 8000 }, { reject: true }, { wait: 9000 }] },
  usps: { site: 'https://www.usps.com/', steps: [{ type: 'track my package' }, { wait: 9000 }] },
  wiki: { site: 'https://en.wikipedia.org/wiki/Main_Page', steps: [{ type: 'random article' }, { wait: 6000 }] },
  github: { site: 'https://github.com/', steps: [{ type: 'where do i log in' }, { wait: 8000 }] },
};

async function run(name, seg) {
  const dir = join(OUT, name);
  mkdirSync(dir, { recursive: true });
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'showme-rec-')), {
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
    ],
    viewport: { width: SITE_W, height: H },
    recordVideo: { dir, size: { width: SITE_W, height: H } },
  });
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const extId = new URL(sw.url()).host;
  const site = await ctx.newPage();
  const tSite = Date.now();
  await site.goto(seg.site, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => undefined);
  await sleep(3500);
  const tabId = await sw.evaluate(async (o) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(o))?.id, new URL(seg.site).origin);
  const panel = await ctx.newPage();
  const tPanel = Date.now();
  await panel.setViewportSize({ width: PANEL_W, height: H });
  await panel.goto(`chrome-extension://${extId}/sidepanel.html?tab=${tabId}`);
  await sleep(1500);
  const marks = [];
  const mark = (label) => marks.push({ label, at: (Date.now() - tPanel) / 1000 });
  mark('ready');
  for (const step of seg.steps) {
    if (step.type) {
      await panel.click('#goal');
      await panel.keyboard.type(step.type, { delay: 70 });
      mark(`typed ${step.type}`);
      await panel.click('#start');
    } else if (step.voice) {
      const box = await (await panel.$('#talk')).boundingBox();
      await panel.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      mark('talk down');
      await panel.mouse.down();
      await sleep(step.voice);
      await panel.mouse.up();
      mark('talk up');
    } else if (step.reject) {
      const clicked = await site.evaluate(() => {
        const b = [...(document.getElementById('show-me-overlay-host')?.shadowRoot?.querySelectorAll('.controls button') ?? [])].find((x) => /not this one/i.test(x.textContent));
        b?.click();
        return !!b;
      });
      mark(`reject ${clicked}`);
    } else if (step.wait) {
      await sleep(step.wait);
    }
  }
  mark('end');
  const sitePath = await site.video().path();
  const panelPath = await panel.video().path();
  await ctx.close();
  renameSync(sitePath, join(dir, 'site.webm'));
  renameSync(panelPath, join(dir, 'panel.webm'));
  writeFileSync(join(dir, 'marks.json'), JSON.stringify({ panelStartsAfterSite: (tPanel - tSite) / 1000, marks }, null, 1));
  console.log(name, 'panel offset', ((tPanel - tSite) / 1000).toFixed(2), 's', marks.map((m) => `${m.label}@${m.at.toFixed(1)}`).join(' '));
}

for (const [name, seg] of Object.entries(segments)) {
  if (SEG && !SEG.split(',').includes(name)) continue;
  await run(name, seg);
}
