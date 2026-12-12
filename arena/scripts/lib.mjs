// lib.mjs — shared helpers for the Arena edition of copy-video-style.
// Everything the CLI needs to find a tool, spawn it with the right environment, and print in plain words.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ARENA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VENDOR = path.join(ARENA, '.vendor');
export const BIN = path.join(VENDOR, 'bin');
export const ENV_FILE = path.join(VENDOR, 'env.json');
export const FONTS_DIR = path.join(ARENA, 'vendor', 'fonts');
export const GSAP_FILE = path.join(ARENA, 'vendor', 'gsap', 'gsap.min.js');
export const PROJECTS = path.join(ARENA, 'projects');
export const HF_ENTRY = path.join(ARENA, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');

export const WIN = process.platform === 'win32';
export const IS_ARENA = Boolean(process.env.ARENA_SANDBOX || process.env.E2B_SANDBOX || fs.existsSync('/home/user'));

export const c = {
  b: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
};

export const die = (msg) => { console.error(`\n✋ ${msg}\n`); process.exit(1); };
export const ok = (msg) => console.log(`✅ ${msg}`);
export const warn = (msg) => console.log(`⚠️  ${msg}`);
export const info = (msg) => console.log(`   ${msg}`);

export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    encoding: 'utf8',
    maxBuffer: 1 << 30,
    timeout: opts.timeout || 0,
    cwd: opts.cwd,
    input: opts.input,
    env: { ...process.env, ...(opts.env || {}) },
    stdio: opts.inherit ? 'inherit' : 'pipe',
    shell: false,
  });
  if (r.error) return { code: 127, out: '', err: String(r.error.message) };
  return { code: r.status ?? 1, out: r.stdout || '', err: r.stderr || '' };
}

export function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) o[k] = true;
      else { o[k] = v; i++; }
    } else o._.push(a);
  }
  return o;
}

// "75", "75.5", "1:15", "0:01:15" -> seconds
export function secs(v, what) {
  if (v === undefined || v === true) return undefined;
  const parts = String(v).split(':').map(Number);
  if (parts.some((p) => !Number.isFinite(p) || p < 0)) die(`${what} should be seconds (12.5) or minutes:seconds (1:05), not "${v}".`);
  return parts.reduce((t, p) => t * 60 + p, 0);
}
export const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

export function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
}
export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

// ---------- tools prepared once per machine (see scripts/setup.mjs)
export function loadEnv() {
  return readJson(ENV_FILE, null);
}
export function toolsReady(env = loadEnv()) {
  if (!env) return false;
  return ['ffmpeg', 'ffprobe', 'chromium'].every((k) => env[k] && fs.existsSync(env[k]));
}
export function requireTools() {
  const env = loadEnv();
  if (!toolsReady(env)) die('The video tools are not prepared yet. Run once:  npm run setup   (about a minute), then try again.');
  return env;
}
export function toolPaths(env) {
  return { env, ffmpeg: env.ffmpeg, ffprobe: env.ffprobe, chromium: env.chromium, browser: env.browser || env.chromium };
}
// the environment every HyperFrames / ffmpeg / Chrome child gets: local binaries first, no internet assumed
export function childEnv(env) {
  const e = { ...process.env };
  const parts = [BIN];
  if (env && env.ffmpegDir) parts.push(env.ffmpegDir);
  e.PATH = [...parts, e.PATH || ''].filter(Boolean).join(path.delimiter);
  if (env) {
    if (env.ldLibraryPath) e.LD_LIBRARY_PATH = [env.ldLibraryPath, e.LD_LIBRARY_PATH].filter(Boolean).join(':');
    e.HYPERFRAMES_BROWSER_PATH = env.browser || env.chromium;
    e.HYPERFRAMES_FFMPEG_PATH = env.ffmpeg;
    if (env.ffprobeDir) e.HYPERFRAMES_FFPROBE_PATH = env.ffprobe;
    if (env.fontconfig) e.FONTCONFIG_FILE = env.fontconfig;
  }
  e.HYPERFRAMES_NO_TELEMETRY = '1';
  e.HYPERFRAMES_SKIP_SKILLS = '1';
  e.PUPPETEER_SKIP_DOWNLOAD = '1';
  e.npm_config_offline = 'true';
  return e;
}
export function hf(args, env, opts = {}) {
  const e = childEnv(env);
  if (opts.inherit) return run(process.execPath, [HF_ENTRY, ...args], { env: e, inherit: true, cwd: opts.cwd });
  return run(process.execPath, [HF_ENTRY, ...args], { env: e, cwd: opts.cwd, timeout: opts.timeout });
}
export function ff(env, args, opts = {}) {
  return run(env.ffmpeg, args, { env: childEnv(env), ...opts });
}

// ---------- project helpers
export function inProject() {
  if (!fs.existsSync('style.mjs') && !fs.existsSync('project.json')) {
    die('Run this inside a style project. Make one with:  node bin/cs.mjs init arena/projects/<style-name>');
  }
}
// The studied reference and the study output live in `ref/` and `measured/`, not `reference/` and `study/`:
// the repository's top-level .gitignore ignores any folder called study/ or reference/ (the original kit's rule),
// and a style project's sources must be committable. `migrate()` renames projects made before this.
export function migrate() {
  const moves = [['reference', 'ref'], ['study', 'measured']];
  for (const [from, to] of moves) {
    if (fs.existsSync(from) && !fs.existsSync(to)) fs.renameSync(from, to);
    else if (fs.existsSync(from) && fs.existsSync(to)) {
      for (const f of fs.readdirSync(from)) {
        const target = path.join(to, f);
        if (!fs.existsSync(target)) fs.renameSync(path.join(from, f), target);
      }
      fs.rmSync(from, { recursive: true, force: true });
    }
  }
}
export function projectInfo() {
  inProject();
  migrate();
  const info = readJson('ref/info.json', null);
  if (!info) die('No reference yet. Bring one in first:  node bin/cs.mjs reference <file|link>');
  return info;
}
export const shapeOf = (w, h) => (Math.abs(w - h) / Math.max(w, h) < 0.08 ? 'square' : w > h ? 'landscape' : 'vertical');
export function probe(env, file) {
  // 1. PyAV: reads the same FFmpeg libraries as the tools, in 5 ms, with rotation
  const py = `import av,json,sys
try:
  c=av.open(sys.argv[1]); v=c.streams.video[0]; cc=v.codec_context
  rot=0
  for s in c.streams:
    pass
  try:
    for sd in v.side_data.get('DISPLAYMATRIX', []): rot=sd.rotation
  except Exception: pass
  if not rot:
    try:
      m=v.metadata.get('rotate')
      if m: rot=int(m)
    except Exception: pass
  print(json.dumps({"ok":True,"width":cc.width,"height":cc.height,"fps":float(v.average_rate) if v.average_rate else 0,"duration":float(c.duration/1000000) if c.duration else 0,"rotation":rot}))
except Exception as e:
  print(json.dumps({"ok":False,"error":str(e)}))`;
  // prefer the edition's venv (its PyAV is pinned), fall back to any python that has av
  const venvPy = [path.join(VENDOR, 'py', 'bin', 'python3'), path.join(VENDOR, 'py', 'bin', 'python')].find((p) => fs.existsSync(p));
  const r = run(venvPy || 'python3', ['-c', py, file], { timeout: 30000 });
  let j = null;
  try { j = JSON.parse(r.out.trim().split('\n').pop()); } catch { j = null; }
  if (j && j.ok && j.width) {
    const swap = Math.abs(j.rotation) % 180 === 90;
    return { w: swap ? j.height : j.width, h: swap ? j.width : j.height, fps: j.fps || 30, duration: j.duration };
  }
  // 2. FFmpeg's own stderr header (every build prints it) — no JSON needed
  const t = run(env.ffmpeg, ['-hide_banner', '-i', file]);
  const head = t.err + t.out;
  const dur = (head.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/) || []);
  const vs = (head.match(/Stream #\d+:\d+.*?: Video: (.+)/) || [])[1] || '';
  const wh = vs.match(/(\d{2,5})x(\d{2,5})/);
  const fps = (vs.match(/([\d.]+) fps/) || [])[1];
  const rot = +(head.match(/rotate\s*:\s*(-?\d+)/) || head.match(/rotation of ([-\d.]+) degrees/) || [])[1] || 0;
  if (!wh) die(`This file has no video stream that FFmpeg can read: ${file}`);
  const swap = Math.abs(rot) % 180 === 90;
  const w = +wh[1], h = +wh[2];
  return {
    w: swap ? h : w, h: swap ? w : h,
    fps: +(fps || 30),
    duration: dur.length ? (+dur[1] * 3600 + +dur[2] * 60 + +dur[3]) : 0,
  };
}

// a rate HyperFrames and every player accept; halves very high rates so renders stay quick
export function pickRate(fps) {
  const R = [['24000/1001', 23.976], ['24', 24], ['25', 25], ['30000/1001', 29.97], ['30', 30], ['50', 50], ['60000/1001', 59.94], ['60', 60]];
  const f = fps > 31 ? fps / 2 : fps;
  let best = R[0];
  for (const r of R) if (Math.abs(r[1] - f) < Math.abs(best[1] - f)) best = r;
  return best;
}

// ---------- fonts: the families the example can use by name, straight from the repo's vendored files
export function fontManifest() {
  return readJson(path.join(FONTS_DIR, 'manifest.json'), { families: [] });
}
export function fontCss() {
  const man = fontManifest();
  const lines = ['/* Generated from arena/vendor/fonts — every family below works offline in HyperFrames. */'];
  for (const f of man.families || []) {
    for (const w of f.files) {
      lines.push(`@font-face { font-family: '${f.family}'; font-style: ${w.style || 'normal'}; font-weight: ${w.weight}; src: url('fonts/${f.slug}/${path.basename(w.file)}') format('woff2'); font-display: block; }`);
    }
  }
  return lines.join('\n') + '\n';
}

// ---------- fonts for a project
// HyperFrames resolves every url() relative to the stylesheet and refuses paths that climb above the project
// root, so the woff2 files are copied into example/assets/fonts/<slug>/ and the CSS points beside itself.
export const FONT_RANGE = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
};
export function writeFontCss(projectDir, manifest, stamp, opts = {}) {
  const only = opts.families ? new Set(opts.families) : null;
  const dest = path.join(projectDir, 'example', 'assets', 'fonts');
  fs.mkdirSync(dest, { recursive: true });
  const lines = [`/* Generated by ${stamp} — the woff2 files sit beside this stylesheet (SIL OFL, licences in arena/vendor/fonts). No network at render time. Latin + Cyrillic. */`];
  let copied = 0;
  for (const f of manifest.families) {
    if (only && !only.has(f.family)) continue;
    fs.mkdirSync(path.join(dest, f.slug), { recursive: true });
    for (const w of f.files) {
      const src = path.join(FONTS_DIR, f.slug, path.basename(w.file));
      if (!fs.existsSync(src)) continue;
      fs.copyFileSync(src, path.join(dest, f.slug, path.basename(w.file)));
      copied++;
      const range = w.subset && FONT_RANGE[w.subset] ? ` unicode-range: ${FONT_RANGE[w.subset]};` : '';
      lines.push(`@font-face { font-family: '${f.family}'; font-style: ${w.style || 'normal'}; font-weight: ${w.weight}; src: url('${f.slug}/${path.basename(w.file)}') format('woff2'); font-display: block;${range} }`);
    }
    const lic = path.join(FONTS_DIR, f.slug, 'OFL.txt');
    if (fs.existsSync(lic)) fs.copyFileSync(lic, path.join(dest, f.slug, 'OFL.txt'));
  }
  fs.writeFileSync(path.join(dest, 'fonts.css'), lines.join('\n') + '\n');
  return { css: path.join(dest, 'fonts.css'), copied };
}
