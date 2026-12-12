#!/usr/bin/env node
// setup-fonts.mjs — vendor the 17 font families the examples can use, as woff2, into arena/vendor/fonts.
// Fonts come from @fontsource npm packages (SIL Open Font License), so they work with no internet at render time.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ARENA, FONTS_DIR, c, ok, info, warn, writeJson } from './lib.mjs';

const require = createRequire(path.join(ARENA, 'package.json'));
// family name -> [fontsource package, [weights], role]
const FAMILIES = {
  'Inter': ['inter', [400, 500, 700, 800, 900], 'sans'],
  'Montserrat': ['montserrat', [400, 600, 700, 800, 900], 'sans'],
  'Outfit': ['outfit', [400, 600, 700, 800, 900], 'sans'],
  'Nunito': ['nunito', [400, 600, 700, 800, 900], 'sans'],
  'Oswald': ['oswald', [400, 500, 600, 700], 'condensed'],
  'League Gothic': ['league-gothic', [400], 'condensed'],
  'Archivo Black': ['archivo-black', [400], 'display'],
  'Space Mono': ['space-mono', [400, 700], 'mono'],
  'IBM Plex Mono': ['ibm-plex-mono', [400, 500, 600, 700], 'mono'],
  'JetBrains Mono': ['jetbrains-mono', [400, 500, 600, 700, 800], 'mono'],
  'EB Garamond': ['eb-garamond', [400, 500, 600, 700, 800], 'serif'],
  'Playfair Display': ['playfair-display', [400, 500, 600, 700, 800, 900], 'serif'],
  'Source Code Pro': ['source-code-pro', [400, 500, 600, 700], 'mono'],
  'Roboto': ['roboto', [400, 500, 700, 900], 'sans'],
  'Open Sans': ['open-sans', [400, 500, 600, 700, 800], 'sans'],
  'Lato': ['lato', [400, 700, 900], 'sans'],
  'Poppins': ['poppins', [400, 500, 600, 700, 800, 900], 'sans'],
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const manifest = { note: 'Vendored from @fontsource (SIL OFL). These families work by name in every example and in FFmpeg drawtext. Latin, Latin-Ext and Cyrillic subsets are included (examples can be in Russian).', families: [] };
fs.mkdirSync(FONTS_DIR, { recursive: true });
let copied = 0, missing = [];

for (const [family, [pkg, weights, role]] of Object.entries(FAMILIES)) {
  let filesDir;
  try { filesDir = path.join(path.dirname(require.resolve(`@fontsource/${pkg}/package.json`)), 'files'); }
  catch { missing.push(`@fontsource/${pkg}`); continue; }
  if (!fs.existsSync(filesDir)) { missing.push(`@fontsource/${pkg} (files/ missing)`); continue; }
  const s = slug(family);
  const outDir = path.join(FONTS_DIR, s);
  fs.mkdirSync(outDir, { recursive: true });
  const entry = { family, slug: s, package: `@fontsource/${pkg}`, role, files: [], subsets: [] };
  // latin first, then latin-ext and cyrillic when the family ships them: rendering Russian text needs them
  for (const subset of ['latin', 'latin-ext', 'cyrillic']) {
    for (const w of weights) {
      const name = `${pkg}-${subset}-${w}-normal.woff2`;
      const src = path.join(filesDir, name);
      if (!fs.existsSync(src)) continue;
      fs.copyFileSync(src, path.join(outDir, name));
      entry.files.push({ weight: w, style: 'normal', subset, file: path.join(outDir, name) });
      if (!entry.subsets.includes(subset)) entry.subsets.push(subset);
      copied++;
    }
  }
  // keep the licence beside the fonts
  for (const lic of ['LICENSE', 'LICENSE.txt']) {
    const f = path.join(path.dirname(filesDir), lic);
    if (fs.existsSync(f)) fs.copyFileSync(f, path.join(outDir, 'OFL.txt'));
  }
  if (entry.files.length) manifest.families.push(entry);
}
writeJson(path.join(FONTS_DIR, 'manifest.json'), manifest);
console.log(c.b('\nFonts vendored'));
for (const f of manifest.families) info(`${f.family.padEnd(18)} ${String(f.files.length).padStart(2)} files · ${f.role}`);
if (missing.length) warn(`not installed: ${missing.join(', ')} (run npm install in arena/)`);
ok(`${copied} font files in arena/vendor/fonts`);
