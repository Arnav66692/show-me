import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const { cases } = JSON.parse(readFileSync('e2e/cases.json', 'utf8'));
const words = new Set();
for (const c of cases) {
  const host = new URL(c.site).hostname.replace(/^www\./, '').split('.')[0];
  if (host.length > 3) words.add(host);
}
['dmv', 'fafsa', 'medicare', 'wikipedia', 'craigslist', 'amtrak'].forEach((w) => words.add(w));
const hits = [];
function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|js)$/.test(f)) {
      const text = readFileSync(p, 'utf8').toLowerCase();
      for (const w of words) if (new RegExp(`\\b${w}\\b`).test(text)) hits.push(`${p}: ${w}`);
    }
  }
}
walk(process.argv[2] ?? 'src');
if (hits.length) {
  console.log(`site words found:\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`NO SITE HACKS (checked ${words.size} site words)`);
