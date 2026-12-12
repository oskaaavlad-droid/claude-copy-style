#!/usr/bin/env node
// cs-compare.mjs — the proof step: measure the example and the reference the same way, side by side.
//
//   node bin/cs-compare.mjs [render.mp4]     (inside a project; default renders/example.mp4)
//
// Writes measured/compare.json and prints pairs a person can read:
//   pace      cuts a minute, average shot            (ffmpeg scene detection, both files)
//   palette   the main colours and how much they overlap (ffmpeg pixels, both files)
//   look      luma, contrast, saturation, warmth     (HyperFrames measure look, both files)
//   motion    change events and stillness            (HyperFrames measure events, both files)
// Every number is labelled as matching, close or off, so the agent can say what to fix.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { c, die, ok, warn, info, parseArgs, readJson, writeJson, requireTools, hf, ff, inProject, projectInfo, childEnv } from '../scripts/lib.mjs';

const o = parseArgs(process.argv.slice(2));
inProject();
const env = requireTools();
const inf = projectInfo();
const render = path.resolve(o._[1] || 'renders/example.mp4');
if (!fs.existsSync(render)) die(`No render yet at ${render}: node cs.mjs render`);
const ref = 'ref/study.mp4';
if (!fs.existsSync(ref)) die('No ref/study.mp4: bring the reference in first (node cs.mjs reference)');

// ---------- pace: scene changes in a file
// A reference that is a sliced minute usually opens mid-shot, so the first "change" is the cut into it: compare the
// two halves instead, and if the second half has far more changes, drop one. (The comparison stays honest either way:
// the example is measured the same way with no such adjustment.)
function pace(file, seconds) {
  const r = ff(env, ['-hide_banner', '-i', file, '-vf', "select='gt(scene,0.3)',showinfo", '-an', '-f', 'null', '-']);
  const t = [...r.err.matchAll(/pts_time:([\d.]+)/g)].map((m) => +(+m[1]).toFixed(2));
  const half = seconds / 2;
  const h1 = t.filter((x) => x < half), h2 = t.filter((x) => x >= half);
  let adj = 0;
  if (t.length > 2 && h2.length > h1.length * 2) adj = 1;
  return { changes: t.length, adjusted_changes: Math.max(0, t.length - adj), per_minute: +((t.length - adj) / seconds * 60).toFixed(1), at: t, note: adj ? 'the first half has far fewer changes: the studied file likely opens mid-shot, so one change is not counted' : undefined };
}

// ---------- palette: the same sampling as cs.mjs colors (nearest-neighbour, 288 wide)
function palette(file, seconds, shape) {
  const w = shape === 'vertical' ? 162 : 288, h = shape === 'vertical' ? 288 : 162;
  const r = spawnSync(env.ffmpeg, ['-v', 'error', '-i', file, '-t', String(seconds), '-vf', `fps=2,scale=${w}:${h}:flags=neighbor`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 29 });
  const px = r.stdout || Buffer.alloc(0);
  if (!px.length) return [];
  const total = px.length / 3, bins = new Map();
  for (let i = 0; i < px.length; i += 3) {
    const key = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | (px[i + 2] >> 4);
    const b = bins.get(key) || [0, 0, 0, 0]; b[0]++; b[1] += px[i]; b[2] += px[i + 1]; b[3] += px[i + 2]; bins.set(key, b);
  }
  const list = [...bins.values()].map((b) => ({ n: b[0], c: [b[1] / b[0], b[2] / b[0], b[3] / b[0]] })).sort((a, b) => b.n - a.n);
  const merged = [];
  for (const e of list) {
    const m = merged.find((x) => Math.hypot(x.c[0] - e.c[0], x.c[1] - e.c[1], x.c[2] - e.c[2]) < 38);
    if (m) { const n = m.n + e.n; m.c = m.c.map((v, j) => (v * m.n + e.c[j] * e.n) / n); m.n = n; } else merged.push({ ...e });
  }
  merged.sort((a, b) => b.n - a.n);
  const hex = (cc) => '#' + cc.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  return merged.filter((m) => m.n / total >= 0.02).slice(0, 8).map((m) => ({ hex: hex(m.c), share: +(m.n / total * 100).toFixed(1), rgb: m.c }));
}

// ---------- look + motion: HyperFrames measure
function measure(sub, file, seconds) {
  const args = ['measure', sub, file, '--start', '0', '--end', String(seconds)];
  const r = hf(args, env, { timeout: 600000 });
  try { return JSON.parse(r.out.slice(r.out.indexOf('{'))); }
  catch { return { ok: false, error: ((r.err || '') + (r.out || '')).slice(-300) }; }
}

const rPace = pace(ref, inf.seconds);
const ePace = pace(render, 0); // replaced below: the render's own length
const rLooks = measure('look', ref, inf.seconds);
const rEvents = measure('events', ref, inf.seconds);
// the render's length from its own probe
const { probe } = await import('../scripts/lib.mjs');
const rp = probe(env, render);
const ePace2 = pace(render, rp.duration);
const eLooks = measure('look', render, rp.duration);
const eEvents = measure('events', render, rp.duration);

const rPal = palette(ref, inf.seconds, inf.shape);
const ePal = palette(render, rp.duration, inf.shape);
// palette overlap: each of the example's main colours against the reference's, in RGB distance
const near = (a, b) => Math.hypot(...a.rgb.map((v, i) => v - b.rgb[i])) < 30;
const matched = ePal.filter((e) => rPal.some((r) => near(e, r)));

const band = (a, b, tol) => (a === undefined || b === undefined ? 'unknown' : Math.abs(a - b) <= tol ? 'matches' : Math.abs(a - b) <= tol * 2.5 ? 'close' : 'off');

const out = {
  checkedAt: new Date().toISOString(),
  reference: { file: ref, seconds: inf.seconds, pace: rPace, look: pick(rLooks), events: pickEvents(rEvents), palette: rPal.map(({ hex, share }) => ({ hex, share })) },
  example: { file: path.relative('.', render), seconds: +rp.duration.toFixed(2), shape: inf.shape, pace: ePace2, look: pick(eLooks), events: pickEvents(eEvents), palette: ePal.map(({ hex, share }) => ({ hex, share })) },
  verdict: {
    pace: { ref: rPace.per_minute, example: ePace2.per_minute, verdict: band(rPace.per_minute, ePace2.per_minute, Math.max(3, rPace.per_minute * 0.35)) },
    luma: { ref: rLooks.luma, example: eLooks.luma, verdict: band(rLooks.luma, eLooks.luma, 18) },
    contrast: { ref: rLooks.contrast, example: eLooks.contrast, verdict: band(rLooks.contrast, eLooks.contrast, 12) },
    saturation: { ref: rLooks.saturation, example: eLooks.saturation, verdict: band(rLooks.saturation, eLooks.saturation, 0.12) },
    warmth: { ref: rLooks.warmth, example: eLooks.warmth, verdict: band(rLooks.warmth, eLooks.warmth, 22) },
    palette: { refColors: rPal.length, exampleColors: ePal.length, matched: matched.length, verdict: matched.length >= Math.min(2, rPal.length) ? 'matches' : ePal.length ? 'off' : 'unknown' },
  },
};
function pick(j) { return Object.fromEntries(Object.entries(j || {}).filter(([k]) => ['luma', 'contrast', 'saturation', 'bw_share', 'warmth'].includes(k))); }
function pickEvents(j) { return { counts: (j && j.counts) || {}, holds: (j && j.holds) || {} }; }

writeJson('measured/compare.json', out);
ok('measured/compare.json');
const V = out.verdict;
const line = (k, label, extra = '') => {
  const v = V[k];
  const mark = v.verdict === 'matches' ? '✅' : v.verdict === 'close' ? '⚠️ ' : v.verdict === 'off' ? '❌' : '·';
  info(`${mark} ${label.padEnd(12)} reference ${String(v.ref ?? v.refColors).padStart(7)}  example ${String(v.example ?? v.exampleColors).padStart(7)}  ${v.verdict}${extra}`);
};
console.log('');
line('pace', 'pace/min');
line('luma', 'luma');
line('contrast', 'contrast');
line('saturation', 'saturation');
line('warmth', 'warmth');
{
  const v = V.palette;
  const mark = v.verdict === 'matches' ? '✅' : v.verdict === 'off' ? '❌' : '·';
  info(`${mark} ${'palette'.padEnd(12)} reference ${String(v.refColors).padStart(7)}  example ${String(v.exampleColors).padStart(7)}  ${matched.length} colour${matched.length === 1 ? '' : 's'} shared → ${v.verdict}`);
}
info('');
info('❌ means "fix this in the example", not "the reference is wrong". Re-check after each render.');
