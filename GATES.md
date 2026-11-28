# Gates: Show Me works on any site, measured

OWNS: src/**, web/**, tests/**, e2e/**, build.mjs

Scope: the real extension guides, points and answers correctly across a broad preregistered set of sites, with general fixes only.

- [ ] G1: The real extension passes at least 85% of the 30 preregistered cases on at least 15 sites, measured on the current build
  CHECK: node e2e/score.mjs
  EXPECT: BROAD BAR MET
  EVIDENCE: pending

- [ ] G2: All unit tests pass
  CHECK: npx vitest run
  EXPECT: Tests\s+\d+ passed \(\d+\)
  EVIDENCE: pending

- [ ] G3: No site names or site-specific words in product code
  CHECK: node e2e/no-site-hacks.mjs src
  EXPECT: NO SITE HACKS
  EVIDENCE: pending

- [ ] G4: The site-hack checker catches a planted site word (positive control)
  CHECK: node -e "require('fs').mkdirSync('/tmp/shc',{recursive:true});require('fs').writeFileSync('/tmp/shc/x.ts','if (host === \"dmv\") {}')" && node e2e/no-site-hacks.mjs /tmp/shc || echo CONTROL CAUGHT PLANTED WORD
  EXPECT: CONTROL CAUGHT PLANTED WORD
  EVIDENCE: pending
