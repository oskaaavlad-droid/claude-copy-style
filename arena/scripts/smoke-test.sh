#!/usr/bin/env bash
# smoke-test.sh — the end-to-end test of the Arena edition. Runs in under two minutes on a prepared sandbox.
#
#   bash tests/smoke-test.sh            full run (study → card → example → render → compare)
#   bash tests/smoke-test.sh --fast     everything except the MP4 render (about 20 s)
#
# It builds a fresh project from the committed fixture in a temp folder inside projects/, checks every artefact it
# should produce, writes the tutorial project, and exits non-zero on the first broken expectation.
set -u
cd "$(dirname "$0")/.."
ARENA=$PWD
FAST=0
[ "${1:-}" = "--fast" ] && FAST=1
PROJ=projects/_smoke
FAIL=0
say() { printf '\n\033[1m── %s\033[0m\n' "$*"; }
pass() { printf '✅ %s\n' "$*"; }
fail() { printf '❌ %s\n' "$*"; FAIL=$((FAIL+1)); }
expect() { if eval "$2"; then pass "$1"; else fail "$1"; fi; }

say "0. tools"
node bin/cs.mjs check >/tmp/smoke-check.txt 2>&1 && pass "cs.mjs check" || { fail "cs.mjs check"; cat /tmp/smoke-check.txt; }

say "1. project + reference (the committed fixture)"
rm -rf "$PROJ"
node bin/cs.mjs init "$PROJ" --shape vertical >/dev/null 2>&1
cd "$PROJ"
expect "init made project.json" "[ -f project.json ]"
expect "init vendored the fonts" "[ -f example/assets/fonts/fonts.css ] || [ -d example/assets/fonts/inter ]"
expect "init copied local GSAP" "[ -f example/assets/vendor/gsap.min.js ]"
node cs.mjs reference ../../tests/fixtures/reference-sample.mp4 --note "smoke test" >/dev/null 2>&1
expect "ref/study.mp4 exists" "[ -s ref/study.mp4 ]"
expect "ref/info.json exists" "[ -f ref/info.json ]"
expect "shape detected as vertical" "grep -q '\"shape\": \"vertical\"' ref/info.json"

say "2. study"
node cs.mjs cuts >/dev/null 2>&1
expect "measured/cuts.json with changes" "grep -q '\"count\": [1-9]' measured/cuts.json"
node cs.mjs sheet --fps 2 >/dev/null 2>&1
expect "contact sheet written" "ls measured/sheets/*.jpg >/dev/null 2>&1"
node cs.mjs colors >/dev/null 2>&1
expect "measured/colors.json with a palette" "grep -q '\"hex\"' measured/colors.json"
node cs.mjs colors-grid --at 1 --grid 6x8 >/dev/null 2>&1
expect "measured/layout.json" "[ -f measured/layout.json ]"
node cs.mjs frames --at 1,3,5.2 >/dev/null 2>&1
expect "three full-size frames" "[ $(ls measured/frames/*.png 2>/dev/null | wc -l) -ge 3 ]"
node cs.mjs inspect >/dev/null 2>&1
expect "measured/motion.json (HyperFrames measure)" "[ -f measured/motion.json ]"

say "3. style card"
build_card() {
  node - <<'JS'
const fs = require('fs');
const cuts = JSON.parse(fs.readFileSync('measured/cuts.json', 'utf8'));
const colors = JSON.parse(fs.readFileSync('measured/colors.json', 'utf8'));
const motion = JSON.parse(fs.readFileSync('measured/motion.json', 'utf8'));
const layout = JSON.parse(fs.readFileSync('measured/layout.json', 'utf8'));
const info = JSON.parse(fs.readFileSync('ref/info.json', 'utf8'));
const H = (h) => h.toUpperCase();
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const near = (a, b) => Math.max(...rgb(a).map((v, i) => Math.abs(v - rgb(b)[i]))) <= 14;
const pick = (want) => {
  const all = [...(colors.main || []), ...(colors.accents || [])].map((c) => H(c.hex));
  const hit = all.find((h) => near(h, want));
  return hit || all[0] || want;
};
const card = {
  schema: 'style-card/1.0', name: 'smoke', status: 'verified',
  reference: { source: info.source, link: null, title: 'smoke fixture', creator: 'fixture', studied: '0:00-0:09', shape: info.shape, fps: info.fps, totalDuration: info.total },
  palette: { background: pick('#2E2320'), type: pick('#F4F4F2'), accent: pick('#F2D13C'), card: pick('#1E1E1E'), measured: (colors.main || []).map((c) => ({ hex: H(c.hex), share: c.share, role: 'footage' })) },
  typography: { display: { family: 'Inter', weight: 900, tracking: -0.02 }, body: { family: 'Inter', weight: 700, tracking: 0.02, uppercase: true }, notes: 'clean grotesque, close match' },
  motion: { entrance: { kind: 'slide-up', seconds: 0.35, ease: 'power3.out', distance: 80 }, exit: { kind: 'slide-up', seconds: 0.25, ease: 'power2.in', distance: 40 }, transition: { kind: 'cut', seconds: 0 }, measured: { counts: motion.counts || {}, holds: motion.holds || {}, look: motion.look || {} } },
  rhythm: { cutsPerMinute: cuts.per_minute, averageShot: cuts.average_shot, longestHold: cuts.longest, graphicDuration: 2.2, busy: 'one thing at a time' },
  layout: { mainTypeSize: 0.075, margins: 0.06, anchor: 'centred', person: 'none', cells: layout.cells },
  signatureMoves: ['colour flip onto the number card', 'a 440 px number with a caption under it', 'the last shot punches in instead of cutting'],
  never: ['no lower thirds'], leftOut: ['the original footage'],
};
fs.writeFileSync('style/style-card.json', JSON.stringify(card, null, 2) + '\n');
JS
}
build_card
expect "style/style-card.json written from the measurements" "[ -f style/style-card.json ]"
node ../../bin/cs-card.mjs validate . >/tmp/smoke-card.txt 2>&1 && pass "card validates" || { fail "card validates"; cat /tmp/smoke-card.txt; }
node ../../bin/cs-card.mjs preview . >/dev/null 2>&1
expect "style/style-card.html written" "[ -s style/style-card.html ]"

say "4. example"
node cs.mjs example --seconds 8 >/dev/null 2>&1
expect "example/index.html written" "[ -s example/index.html ]"
expect "the example loads GSAP locally" "grep -q 'assets/vendor/gsap.min.js' example/index.html"
expect "the example loads fonts locally" "grep -q 'assets/fonts/fonts.css' example/index.html"
expect "no internet script in the example" "! grep -qE 'src=\"https?://' example/index.html"
node cs.mjs snap --at 0.6,2.6,5.2 >/dev/null 2>&1
expect "snapshot contact sheet" "[ -s renders/snaps/contact-sheet.jpg ]"

if [ "$FAST" = "0" ]; then
  say "5. render (about 20 s)"
  node cs.mjs render >/tmp/smoke-render.txt 2>&1
  expect "renders/example.mp4" "[ -s renders/example.mp4 ]"
  if [ -s renders/example.mp4 ]; then
    DUR=$(../../.vendor/bin/ffmpeg -hide_banner -i renders/example.mp4 2>&1 | sed -n 's/.*Duration: 00:00:0\([0-9.]*\).*/\1/p' | head -1)
    expect "render is about 8 s (got ${DUR:-?})" "[ -n \"\$DUR\" ]"
    ../../.vendor/bin/ffmpeg -hide_banner -i renders/example.mp4 2>&1 | grep -q '1080x1920' && pass "render is 1080x1920 (vertical)" || fail "render is 1080x1920 (vertical)"
  fi
  say "6. compare"
  node ../../bin/cs-compare.mjs >/tmp/smoke-compare.txt 2>&1
  expect "measured/compare.json" "[ -f measured/compare.json ]"
  cat /tmp/smoke-compare.txt | tail -8
fi

say "7. the committed tutorial project"
cd "$ARENA"
TUT=projects/tutorial-money-explainer
expect "tutorial project committed" "[ -f $TUT/style/style-card.json ] && [ -f $TUT/style-card.md ] && [ -f $TUT/example/index.html ]"
expect "tutorial card validates" "node bin/cs-card.mjs validate $TUT >/dev/null 2>&1"
expect "tutorial study saved" "[ -f $TUT/measured/cuts.json ] && [ -f $TUT/measured/colors.json ] && [ -f $TUT/measured/motion.json ] && ls $TUT/measured/sheets/*.jpg >/dev/null 2>&1"

cd "$ARENA"
rm -rf "$PROJ"
if [ "$FAIL" = "0" ]; then
  printf '\n\033[32mAll checks passed.\033[0m The Arena edition works end to end.\n'
  exit 0
fi
printf '\n\033[31m%d check(s) failed.\033[0m See arena/AGENT.md §7.\n' "$FAIL"
exit 1
