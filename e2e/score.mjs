import { readFileSync } from 'node:fs';
import { buildHash } from './lib.mjs';

const r = JSON.parse(readFileSync('e2e/results.json', 'utf8'));
const { cases } = JSON.parse(readFileSync('e2e/cases.json', 'utf8'));
const rate = r.passed / r.total;
const problems = [];
if (r.build !== buildHash()) problems.push(`results are from build ${r.build}, current build is ${buildHash()}`);
if (r.partial || r.total !== cases.length) problems.push(`run covered ${r.total} of ${cases.length} cases`);
if (r.sites < 15) problems.push(`only ${r.sites} sites`);
if (rate < 0.85) problems.push(`pass rate ${(rate * 100).toFixed(1)}% is under 85%`);
console.log(`${r.passed}/${r.total} passed (${(rate * 100).toFixed(1)}%) on ${r.sites} sites, build ${r.build}`);
if (problems.length) {
  console.log(`BAR NOT MET: ${problems.join('; ')}`);
  process.exit(1);
}
console.log('BROAD BAR MET');
