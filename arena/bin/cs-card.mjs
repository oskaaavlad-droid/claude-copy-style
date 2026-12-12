#!/usr/bin/env node
// cs-card.mjs — check a Style Card against what was measured, and do the small jobs around it.
//
//   node bin/cs-card.mjs validate <project>          the JSON card against the schema + the project's measurements
//   node bin/cs-card.mjs fonts-css <project>         write example/assets/fonts/fonts.css from the vendored fonts
//   node bin/cs-card.mjs families                    the 17 font families and their files
//   node bin/cs-card.mjs preview <project> [--out]   render a one-page HTML style card (open it in the viewer)
import fs from 'node:fs';
import path from 'node:path';
import { ARENA, FONTS_DIR, c, die, ok, warn, info, parseArgs, readJson, writeJson, fontManifest } from '../scripts/lib.mjs';

const SCHEMA = readJson(path.join(ARENA, 'templates', 'style-card.schema.json'), {});

// a tiny validator for the schema above (no dependencies, and it names the field in plain words)
function validate(card, schema = SCHEMA, at = '') {
  const errs = [];
  const resolve = (s) => {
    if (s && s.$ref) {
      const p = s.$ref.replace(/^#\//, '').split('/');
      let node = SCHEMA;
      for (const k of p) node = node && node[k];
      return resolve(node);
    }
    return s;
  };
  const walk = (v, s, at) => {
    s = resolve(s) || {};
    if (!v && v !== 0 && v !== false) {
      if (s.required) return; // handled by the object branch
      return;
    }
    if (s.const !== undefined && v !== s.const) errs.push(`${at}: must be ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.includes(v)) errs.push(`${at}: ${JSON.stringify(v)} is not one of ${s.enum.join(', ')}`);
    if (s.pattern && typeof v === 'string' && !new RegExp(s.pattern).test(v)) errs.push(`${at}: ${JSON.stringify(v)} does not look like ${s.pattern} (hex codes look like #101114)`);
    if (s.type) {
      const types = [].concat(s.type);
      const t = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? 'number' : typeof v;
      if (!types.includes(t) && !(t === 'number' && types.includes('integer'))) errs.push(`${at}: should be ${types.join(' or ')}, is ${t}`);
    }
    if (s.type === 'array' && Array.isArray(v)) {
      if (s.maxItems && v.length > s.maxItems) errs.push(`${at}: at most ${s.maxItems}, not ${v.length}`);
      v.forEach((item, i) => walk(item, s.items, `${at}[${i}]`));
    }
    if ((s.type === 'object' || s.properties) && v && typeof v === 'object' && !Array.isArray(v)) {
      for (const r of s.required || []) if (v[r] === undefined) errs.push(`${at}.${r}: required`);
      for (const [k, sub] of Object.entries(s.properties || {})) if (v[k] !== undefined) walk(v[k], sub, `${at}.${k}`);
    }
    if (typeof v === 'number' && (s.minimum !== undefined && v < s.minimum)) errs.push(`${at}: ${v} is below ${s.minimum}`);
    if (typeof v === 'number' && (s.maximum !== undefined && v > s.maximum)) errs.push(`${at}: ${v} is above ${s.maximum}`);
  };
  walk(card, schema, at || 'card');
  return errs;
}

function projectCard(dir) {
  const cardFile = path.join(dir, 'style', 'style-card.json');
  if (!fs.existsSync(cardFile)) die(`No style card yet: ${cardFile}`);
  return { cardFile, card: readJson(cardFile, {}) };
}

function validateCmd(o) {
  const dir = path.resolve(o._[1] || '.');
  const { card } = projectCard(dir);
  const errs = validate(card);
  const warns = [];
  // the card must agree with the measurements it says it came from
  const cuts = readJson(path.join(dir, 'measured', 'cuts.json'), null);
  if (cuts && card.rhythm) {
    if (Math.abs((card.rhythm.cutsPerMinute ?? -1) - cuts.per_minute) > 0.6) warns.push(`rhythm.cutsPerMinute ${card.rhythm.cutsPerMinute} vs measured ${cuts.per_minute}`);
    if (Math.abs((card.rhythm.averageShot ?? -1) - cuts.average_shot) > 0.15) warns.push(`rhythm.averageShot ${card.rhythm.averageShot} vs measured ${cuts.average_shot}`);
  } else if (card.status !== 'template') warns.push('no measured/cuts.json: run  node cs.mjs cuts');
  const colors = readJson(path.join(dir, 'measured', 'colors.json'), null);
  if (colors && card.palette) {
    // a sampled colour is a mean of thousands of pixels: allow a small step (rounding, compression)
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const near = (a, b) => Math.max(...rgb(a).map((v, i) => Math.abs(v - rgb(b)[i]))) <= 14;
    const measured = [...(colors.main || []), ...(colors.accents || [])].map((x) => x.hex.toUpperCase());
    for (const k of ['background', 'type', 'accent', 'secondAccent', 'card']) {
      const hex = card.palette[k];
      if (hex && !measured.some((m) => near(m, hex.toUpperCase()))) {
        warns.push(`palette.${k} ${hex} is not within 14/255 of anything measured (measured: ${measured.slice(0, 6).join(', ')})`);
      }
    }
  } else if (card.status !== 'template') warns.push('no measured/colors.json: run  node cs.mjs colors');
  const fontFams = new Set(fontManifest().families.map((f) => f.family));
  for (const k of ['display', 'body', 'mono']) {
    const f = card.typography && card.typography[k];
    if (f && f.family && !fontFams.has(f.family)) errs.push(`typography.${k}.family: "${f.family}" is not vendored (choose one of the 17: node bin/cs-card.mjs families)`);
  }
  if (card.status === 'template') warn('status is "template": fill it before rendering.');
  console.log(`\n${c.b('Style card')}  ${path.join(dir, 'style/style-card.json')}\n`);
  for (const e of errs) console.log(`  ❌ ${e}`);
  for (const w of warns) console.log(`  ⚠️  ${w}`);
  if (!errs.length && !warns.length) ok('valid, and every number matches the measurements');
  else if (!errs.length) ok('valid (with notes above)');
  process.exit(errs.length ? 1 : 0);
}

function fontsCssCmd(o) {
  const dir = path.resolve(o._[1] || die('Which project? node bin/cs-card.mjs fonts-css <project>'));
  const man = fontManifest();
  const dest = path.join(dir, 'example', 'assets', 'fonts');
  fs.mkdirSync(dest, { recursive: true });
  // one copy of the fonts (arena/vendor/fonts), linked relatively: no per-project duplicates in Git
  const base = path.relative(dest, FONTS_DIR).split(path.sep).join('/');
  const out = ['/* Generated by cs-card.mjs — families live in arena/vendor/fonts. No network at render time. */'];
  for (const f of man.families) for (const w of f.files) {
    out.push(`@font-face { font-family: '${f.family}'; font-style: ${w.style || 'normal'}; font-weight: ${w.weight}; src: url('${base}/${f.slug}/${path.basename(w.file)}') format('woff2'); font-display: block; }`);
  }
  fs.writeFileSync(path.join(dest, 'fonts.css'), out.join('\n') + '\n');
  ok(`${path.join(dest, 'fonts.css')} (${man.families.length} families, linked from arena/vendor/fonts)`);
}

function familiesCmd() {
  const man = fontManifest();
  console.log(`\n${c.b('Font families in this edition (all local, all SIL OFL)')}\n`);
  for (const f of man.families) {
    console.log(`  ${f.family.padEnd(18)} ${String(f.files.map((x) => x.weight).join(' ')).padEnd(28)} ${f.role}`);
  }
  console.log('\nPick the closest to what the reference uses and say so in the card ("a close match, not the original").\n');
}

function previewCmd(o) {
  const dir = path.resolve(o._[1] || '.');
  const { card } = projectCard(dir);
  const p = card.palette || {}, ty = card.typography || {}, mo = card.motion || {};
  const swatches = [['background', p.background], ['type', p.type], ['accent', p.accent], ['second accent', p.secondAccent], ['card', p.card]]
    .filter(([, hex]) => hex).map(([role, hex]) => `<div class="sw"><div class="chip" style="background:${hex}"></div><b>${hex}</b><span>${role}</span></div>`).join('');
  const fams = fontManifest().families.map((f) => f.family);
  const fontLink = `<style>${fams.map((fam) => {
    const f = fontManifest().families.find((x) => x.family === fam);
    return f.files.filter((w) => [400, 700, 900].includes(w.weight)).map((w) => `@font-face{font-family:'${fam}';font-weight:${w.weight};src:url('${path.relative(dir, w.file).split(path.sep).join('/')}') format('woff2')}`).join('');
  }).join('')}</style>`;
  const moves = [mo.entrance, mo.exit].filter(Boolean).map((m) => `<li><b>${m.kind}</b> · ${m.seconds}s · <code>${m.ease}</code>${m.distance ? ` · ${m.distance}u` : ''}</li>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Style card — ${card.name}</title>${fontLink}
<style>
body{margin:0;background:${p.background || '#101114'};color:${p.type || '#F4F4F2'};font:16px/1.5 '${ty.body?.family || 'Inter'}',sans-serif;padding:48px}
h1{font:900 64px/1.05 '${ty.display?.family || 'Inter'}',sans-serif;margin:0 0 8px;letter-spacing:-.02em}
h2{font:800 15px/1 '${ty.body?.family || 'Inter'}',sans-serif;letter-spacing:.22em;text-transform:uppercase;color:${p.accent || p.type};margin:40px 0 12px}
.small{opacity:.65;max-width:70ch}ul{margin:0;padding-left:20px}li{margin:6px 0}
.sw{display:inline-block;width:150px;margin:0 14px 14px 0;font-size:13px}.chip{height:76px;border-radius:12px;margin-bottom:6px;border:1px solid rgba(255,255,255,.12)}
.sw b{display:block;font-family:'${ty.mono?.family || 'JetBrains Mono'}',monospace}.sw span{opacity:.6}
.grid{display:flex;gap:10px;margin-top:8px}.cell{width:22px;height:22px;border-radius:4px}
.pill{display:inline-block;padding:6px 14px;border-radius:999px;background:${p.accent || '#F2D13C'};color:${p.type || '#fff'};font-weight:700;font-size:13px}
</style></head><body>
<span class="pill">${card.status || 'draft'}</span>
<h1>${card.name || 'Style card'}</h1>
<p class="small">${card.reference?.title ? 'Copied from <b>' + card.reference.title + '</b>' : ''}${card.reference?.studied ? ' · studied ' + card.reference.studied : ''}</p>
<h2>Palette</h2>${swatches || '<p class="small">no colours yet</p>'}
<h2>Type</h2><p>Display <b style="font-family:'${ty.display?.family}'">${ty.display?.family || '—'}</b> ${ty.display?.weight || ''}${ty.display?.uppercase ? ' · all caps' : ''}<br>Body <b style="font-family:'${ty.body?.family}'">${ty.body?.family || '—'}</b>${ty.mono ? '<br>Mono ' + ty.mono.family : ''}</p>
${ty.notes ? `<p class="small">${ty.notes}</p>` : ''}
<h2>Motion</h2><ul>${moves || '<li>not measured yet</li>'}</ul>
${mo.transition ? `<p class="small">Between shots: ${mo.transition.kind}${mo.transition.seconds ? ' · ' + mo.transition.seconds + 's' : ''}</p>` : ''}
<h2>Rhythm</h2><p>${card.rhythm?.cutsPerMinute ?? '—'} changes a minute · a shot every ${card.rhythm?.averageShot ?? '—'} s · graphic stays ${card.rhythm?.graphicDuration ?? '—'} s</p>
<h2>Layout</h2><p>${card.layout?.anchor || '—'} · main type ${card.layout?.mainTypeSize ? Math.round(card.layout.mainTypeSize * 100) + '% of the frame height' : '—'} · margins ${card.layout?.margins ? Math.round(card.layout.margins * 100) + '%' : '—'} · person: ${card.layout?.person || '—'}</p>
${(card.layout?.cells || []).length ? '<div class="grid">' + [].concat(...card.layout.cells).map((h) => `<div class="cell" style="background:${h}"></div>`).join('') + '</div>' : ''}
<h2>Signature moves</h2><ul>${(card.signatureMoves || []).map((m) => `<li>${m}</li>`).join('') || '<li>not written yet</li>'}</ul>
${(card.never || []).length ? '<h2>Never</h2><ul>' + card.never.map((m) => `<li>${m}</li>`).join('') + '</ul>' : ''}
${(card.leftOut || []).length ? '<h2>Left out</h2><ul>' + card.leftOut.map((m) => `<li>${m}</li>`).join('') + '</ul>' : ''}
</body></html>`;
  const out = path.resolve(o.out || path.join(dir, 'style', 'style-card.html'));
  fs.writeFileSync(out, html);
  ok(out);
}

const o = parseArgs(process.argv.slice(2));
const cmd = o._[0];
const CMDS = { validate: validateCmd, 'fonts-css': fontsCssCmd, families: familiesCmd, preview: previewCmd };
if (!CMDS[cmd]) {
  console.log('cs-card.mjs — the style card\'s little helper\n\n  validate <project>        check style/style-card.json against the schema and the measurements\n  fonts-css <project>       write example/assets/fonts/fonts.css from the vendored fonts\n  families                  list the 17 font families\n  preview <project> [--out] write a one-page HTML style card\n');
  process.exit(cmd ? 1 : 0);
}
CMDS[cmd](o);
