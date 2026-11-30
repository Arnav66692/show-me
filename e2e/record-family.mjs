import { chromium } from 'playwright';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve(process.env.OUT ?? '../video/raw/family');
const SITE = process.env.SITE ?? 'http://localhost:5188/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: ['--mute-audio'] });
const laptopCtx = await browser.newContext({ viewport: { width: 1500, height: 900 }, recordVideo: { dir: OUT, size: { width: 1500, height: 900 } } });
const laptop = await laptopCtx.newPage();
const t0 = Date.now();
const marks = [];
const mark = (label) => marks.push({ label, at: (Date.now() - t0) / 1000 });

await laptop.goto(SITE, { waitUntil: 'networkidle' });
await sleep(1500);
await laptop.click('.sm-primary');
mark('show me');
for (let i = 0; i < 40 && !(await laptop.isVisible('.sm-family')); i++) await sleep(500);
await sleep(3000);
await laptop.click('.sm-family');
mark('ask family');
let link = null;
for (let i = 0; i < 30 && !link; i++) {
  await sleep(500);
  link = await laptop.$eval('.relay', (r) => r.dataset.link || null).catch(() => null);
}
await sleep(2500);

const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: OUT, size: { width: 390, height: 844 } } });
const phone = await phoneCtx.newPage();
const tPhone = Date.now();
await phone.goto(link, { waitUntil: 'domcontentloaded' });
mark('phone opened');
await sleep(4500);
const target = await phone.$$eval('#buttons button', (bs) => {
  const b = bs.find((x) => /vehicle registration/i.test(x.textContent));
  return b ? bs.indexOf(b) : 0;
});
const btn = (await phone.$$('#buttons button'))[target];
await btn.scrollIntoViewIfNeeded();
await sleep(1200);
await btn.tap();
mark('phone tapped');
await sleep(2500);
await sleep(5000);
mark('end');

const laptopPath = await laptop.video().path();
const phonePath = await phone.video().path();
await phoneCtx.close();
await laptopCtx.close();
await browser.close();
renameSync(laptopPath, join(OUT, 'laptop.webm'));
renameSync(phonePath, join(OUT, 'phone.webm'));
writeFileSync(join(OUT, 'marks.json'), JSON.stringify({ phoneStartsAfterLaptop: (tPhone - t0) / 1000, link: !!link, marks }, null, 1));
console.log('family', marks.map((m) => `${m.label}@${m.at.toFixed(1)}`).join(' '), 'phone offset', ((tPhone - t0) / 1000).toFixed(1));
