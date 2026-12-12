#!/usr/bin/env node
// cs.mjs — the copy-video-style tool for Arena AI Agent Mode.
//
// It does what the original kit's style.mjs does (bring a reference in, cut it to study,
// contact sheets, stills, colours, the example, stills of the example, the render),
// with what Arena actually offers: offline binaries, a serverless Chromium, vendored
// fonts and GSAP, and links read through fetch_page when yt-dlp is blocked.
//
//   node bin/cs.mjs check [--fix]
//   node bin/cs.mjs doctor
//   node bin/cs.mjs init <folder> [--shape landscape|vertical|square]
//   node bin/cs.mjs video <link> [--out file.mp4] [--seconds 60]      (outside a project)
//   node bin/cs.mjs reference <file|link> [--from 0:10] [--seconds 60] [--note "..."]
//   node bin/cs.mjs cuts [--threshold 0.3]
//   node bin/cs.mjs sheet [--from 3] [--to 5] [--fps 12]
//   node bin/cs.mjs frames --at 3.2,7.5
//   node bin/cs.mjs colors [--from 0] [--to 60]
//   node bin/cs.mjs colors-grid [--at 3.2] [--grid 8x6]
//   node bin/cs.mjs audio
//   node bin/cs.mjs example [--seconds 15] [--shape auto|landscape|vertical|square] [--fresh]
//   node bin/cs.mjs snap [--at 0.5,2,6]
//   node bin/cs.mjs render [--more "why"] [--quality high]
//   node bin/cs.mjs inspect [--from X --to Y]      (HyperFrames measure: eases, ink, look, events)
//
// Times are seconds (12.5) or minutes:seconds (1:05). Every number printed is seconds
// into the studied stretch; when the stretch starts later in the video, says so.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// This file works in two places: arena/bin/cs.mjs (the edition) and <project>/cs.mjs (a copy inside a project).
// The edition is found from here, so a project keeps working however deep it sits.
const ARENA = (() => {
  let d = path.dirname(new URL(import.meta.url).pathname);
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(d, 'scripts', 'lib.mjs')) && fs.existsSync(path.join(d, 'templates', 'template.html'))) return d;
    d = path.dirname(d);
  }
  return null;
})();
const lib = await import((ARENA ? path.join(ARENA, 'scripts', 'lib.mjs') : '../scripts/lib.mjs'));
const {
  c, die, ok, warn, info, run, parseArgs, secs, clock,
  writeJson, readJson, requireTools, hf, ff, inProject, projectInfo, probe, shapeOf, migrate,
  pickRate, fontManifest, childEnv, BIN, VENDOR,
} = lib;
const FONTS_DIR = path.join(ARENA, 'vendor', 'fonts');
const GSAP_FILE = path.join(ARENA, 'vendor', 'gsap', 'gsap.min.js');

const MAX_STUDY = 60;      // the free edition studies up to a minute at a time
const MAX_EXAMPLE = 20;    // and makes examples of up to 20 seconds
const MAX_RENDERS = 3;
const SIZES = { landscape: [1920, 1080], vertical: [1080, 1920], square: [1080, 1080] };
const BLOCKED = /^(www\.)?(youtube\.com|youtu\.be|m\.youtube\.com|music\.youtube\.com|instagram\.com|www\.instagram\.com|tiktok\.com|www\.tiktok\.com|vimeo\.com)$/i;

const offsetNote = (inf) => (inf.from > 0
  ? `   (Times are inside the studied stretch, which starts at ${clock(inf.from)} of the video: add ${clock(inf.from)} for the video's own clock.)`
  : '');

// ---------- check: is this sandbox ready?
function check(o) {
  const rows = []; let ok_ = true;
  const add = (good, what, detail, fix) => { rows.push([good, what, detail, fix]); if (good === false) ok_ = false; };
  const nv = process.versions.node.split('.').map(Number);
  add(nv[0] >= 22, 'Node.js', 'v' + process.versions.node, 'Arena ships Node 22+. If this is a normal computer: nodejs.org (LTS).');
  add(fs.existsSync(path.join(ARENA, 'node_modules', 'hyperframes')), 'HyperFrames', fs.existsSync(path.join(ARENA, 'node_modules', 'hyperframes')) ? '0.9.40 (offline, pinned)' : 'not installed', 'Run:  npm run setup');
  const env = readJson(`${VENDOR}/env.json`, null);
  const has = (p) => p && fs.existsSync(p);
  add(has(env && env.ffmpeg), 'FFmpeg', has(env && env.ffmpeg) ? env.ffmpeg.replace(ARENA + '/', '') : 'not prepared', 'Run:  npm run setup');
  add(has(env && env.ffprobe), 'FFprobe', has(env && env.ffprobe) ? env.ffprobe.replace(ARENA + '/', '') : 'not prepared', 'Run:  npm run setup');
  add(has(env && env.chromium), 'Render browser', has(env && env.chromium) ? 'Chromium 121 (cached, no download)' : 'not prepared', 'Run:  npm run setup');
  const yt = env && env.ytdlp && fs.existsSync(env.ytdlp) ? run(env.ytdlp, ['--version']) : { code: 1, out: '' };
  add(yt.code === 0 ? 'warn' : 'warn', 'yt-dlp (link downloads)', yt.code === 0 ? `${yt.out.trim()} · blocked by Arena's network (see below)` : 'not installed',
    'Not needed: read links with fetch_page +  node bin/cs.mjs video <link>  (see SKILL.md).');
  const fonts = fontManifest().families.length;
  add(fonts >= 10, 'Fonts', `${fonts} families, ${(fontManifest().families || []).reduce((n, f) => n + f.files.length, 0)} files (offline)`, 'Run:  node scripts/setup-fonts.mjs');
  add(fs.existsSync(GSAP_FILE), 'GSAP', fs.existsSync(GSAP_FILE) ? '3.15.0 local (no CDN needed)' : 'missing', 'Run:  node scripts/setup-fonts.mjs after npm install, or re-run setup.');
  if (env && env.fontconfig) {
    // prove it the way the tools use it: draw a character with FFmpeg and its vendored fontconfig
    const probe = path.join(VENDOR, 'probe.png');
    const r = run(env.ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=32x32:d=1', '-vf', "drawtext=font='Inter':text='A':fontsize=20:fontcolor=white", '-frames:v', '1', probe], { env: childEnv(env) });
    try { fs.rmSync(probe, { force: true }); } catch { /* ignore */ }
    add(!r.code, 'FFmpeg fonts (drawtext + vendored fonts)', r.code ? 'drawtext could not load a font' : 'Inter draws', 'Run:  npm run setup  (writes .vendor/fontconfig.xml)');
  }
  // the CDN build of GSAP is blocked here: every project must carry the local copy
  const tmpl = fs.readFileSync(path.join(ARENA, 'templates', 'template.html'), 'utf8');
  add(tmpl.includes('assets/vendor/gsap.min.js') && !/src="https?:/.test(tmpl), 'Example template', /src="https?:/.test(tmpl) ? 'loads a script from the internet (the render will fail)' : 'offline (local GSAP + local fonts)', 'Fix templates/template.html: scripts must be local.');
  const venvScript = path.join(ARENA, 'scripts', 'venv.sh');
  add(fs.existsSync(venvScript), 'Python venv (keeps /usr local untouched)', fs.existsSync(venvScript) ? 'scripts/venv.sh' : 'missing', 'Restore scripts/venv.sh from the repo.');
  const free = (() => { try { const s = fs.statfsSync(ARENA); return s.bavail * s.bsize / 1e9; } catch { return null; } })();
  if (free !== null) rows.push([free > 3 ? true : 'warn', 'Free disk space', free.toFixed(0) + ' GB', 'Free up a few GB: videos and renders need room.']);
  console.log('');
  for (const [g, what, detail, fix] of rows) {
    console.log(`${g === true ? '✅' : g === 'warn' ? '⚠️ ' : '❌'} ${what}: ${detail}`);
    if (g !== true && fix) console.log('   → ' + fix);
  }
  console.log(c.b('\nNetwork (as Arena provides it):'));
  info('allowed: registry.npmjs.org · pypi.org · files.pythonhosted.org · github.com · codeload.github.com · api.github.com');
  info('blocked in the sandbox: youtube.com, youtu.be, instagram, tiktok, media CDNs (jsdelivr, i.ytimg, Google storage)');
  info('allowed for me (the agent): fetch_page can open YouTube and read title, transcript and chapters');
  console.log(ok_ ? c.green('\nAll set. You can copy a style in this sandbox.') : c.red('\nNot ready yet: fix the ❌ lines above, then run this check again.'));
  process.exit(ok_ ? 0 : 1);
}

// ---------- tutorial: the worked example, built from the fixture in one command (about 50 s with the render)
function tutorial(o) {
  const env = requireTools();
  const dir = path.join(ARENA, 'projects', 'demo-tutorial');
  if (fs.existsSync(dir) && !o.fresh) die(`${dir} is already there: pass --fresh to rebuild it, or read it as it is.`);
  fs.rmSync(dir, { recursive: true, force: true });
  const steps = [
    ['init', ['init', dir, '--shape', 'vertical']],
  ];
  const runIn = (args) => {
    const r = run(process.execPath, [path.join(ARENA, 'bin', 'cs.mjs'), ...args], { cwd: fs.existsSync(dir) ? dir : ARENA, env: childEnv(env) });
    if (r.code) die(`step failed: cs.mjs ${args[0]}\n${(r.err || r.out).slice(-1200)}`);
    return r;
  };
  console.log('1/7  a new project');
  runIn(steps[0][1]);
  console.log('2/7  the reference (tests/fixtures/reference-sample.mp4)');
  runIn(['reference', path.join(ARENA, 'tests', 'fixtures', 'reference-sample.mp4'), '--note', 'tutorial fixture']);
  console.log('3/7  study: cuts, sheets, colours, layout, frames, measure');
  for (const a of [['cuts'], ['sheet', '--fps', '2'], ['colors'], ['colors-grid', '--at', '1', '--grid', '6x8'], ['frames', '--at', '1,3,5.2,7.6'], ['inspect']]) runIn(a);
  console.log('4/7  the style card, from the measurements');
  buildCard(dir);
  const v = run(process.execPath, [path.join(ARENA, 'bin', 'cs-card.mjs'), 'validate', dir], { cwd: dir });
  if (v.code) warn('the card needs attention:\n' + (v.out || '').slice(-800)); else console.log((v.out || '').trim().split('\n').slice(-2).join('\n'));
  console.log('5/7  the example (short: the tutorial shipped with the edition has the rewritten one)');
  runIn(['example', '--seconds', '8']);
  console.log('6/7  stills of the example');
  const s = run(process.execPath, [path.join(ARENA, 'bin', 'cs.mjs'), 'snap', '--at', '0.6,2.6,5.2'], { cwd: dir, env: childEnv(env) });
  if (s.code) warn('the snapshot failed (the render still works): ' + (s.err || s.out).slice(-400));
  if (o.render) {
    console.log('7/7  the render');
    runIn(['render']);
  } else {
    console.log('7/7  render skipped (pass --render to include it)');
  }
  ok(`done: ${dir}`);
  info('open: measured/sheets/*.jpg, style/style-card.html, renders/snaps/contact-sheet.jpg');
  info('the committed, hand-written version of this run is projects/tutorial-money-explainer/');
}

function buildCard(dir) {
  const rd = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const cuts = rd('measured/cuts.json'), colors = rd('measured/colors.json'), motion = rd('measured/motion.json');
  const layout = rd('measured/layout.json'), info = rd('ref/info.json');
  const H = (h) => h.toUpperCase();
  const pick = (want) => {
    const all = [...(colors.main || []), ...(colors.accents || [])].map((c) => H(c.hex));
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    return all.find((h) => Math.max(...rgb(h).map((v, i) => Math.abs(v - rgb(want)[i]))) <= 14) || all[0];
  };
  const card = {
    schema: 'style-card/1.0', name: path.basename(dir), status: 'verified',
    reference: { source: info.source, link: null, title: 'tutorial fixture', creator: 'arena edition', studied: `0:00-0:0${Math.round(info.seconds)}`, shape: info.shape, fps: info.fps, totalDuration: info.total },
    palette: { background: pick('#2E2320'), type: pick('#F4F4F2'), accent: pick('#F2D13C'), card: pick('#1E1E1E'), measured: (colors.main || []).map((c) => ({ hex: H(c.hex), share: c.share, role: 'background' })) },
    typography: { display: { family: 'Inter', weight: 900, tracking: -0.03, uppercase: true }, body: { family: 'Inter', weight: 700, tracking: 0.26, uppercase: true }, notes: 'one grotesque, two weights — a close match' },
    motion: { entrance: { kind: 'slide-up', seconds: 0.35, ease: 'power3.out', distance: 90 }, exit: { kind: 'slide-up', seconds: 0.22, ease: 'power2.in', distance: 60 }, transition: { kind: 'cut', seconds: 0 }, camera: { kind: 'punch-in', scale: 1.12, seconds: 1.3 }, measured: { counts: motion.counts, holds: motion.holds, look: motion.look } },
    rhythm: { cutsPerMinute: cuts.per_minute, averageShot: cuts.average_shot, longestHold: cuts.longest, graphicDuration: 2.2, busy: 'one thing at a time' },
    layout: { mainTypeSize: 0.081, margins: 0.089, anchor: 'centred', person: 'none', cells: layout.cells },
    signatureMoves: ['colour flip onto a full accent card', 'a giant number with a tracked-out caption', 'a closing punch-in instead of a cut'],
    never: ['no lower thirds', 'one accent colour at a time', 'no slow crossfades'],
    leftOut: ['the reference footage', 'the exact original font', 'sound'],
  };
  writeJson(path.join(dir, 'style', 'style-card.json'), card);
}

// ---------- doctor: what HyperFrames itself says
function doctor() {
  const env = requireTools();
  const r = hf(['doctor'], env, { timeout: 180000 });
  console.log((r.out || '') + (r.err || ''));
  process.exit(r.code);
}

// ---------- init
function init(o) {
  const dir = o._[1] ? path.resolve(o._[1]) : die('Say where: node bin/cs.mjs init arena/projects/<style-name>');
  if (fs.existsSync(path.join(dir, 'project.json'))) die(`${dir} is already a style project.`);
  const shape = o.shape || 'landscape';
  if (!SIZES[shape]) die('--shape is one of: landscape, vertical, square');
  const name = path.basename(path.resolve(dir));
  for (const d of ['ref', 'measured/sheets', 'measured/frames', 'example/assets/fonts', 'example/assets/vendor', 'renders', 'style', 'research']) {
    fs.mkdirSync(path.join(dir, d), { recursive: true });
  }
  // a launcher, not a copy: `node cs.mjs ...` in the project always runs the current edition
  fs.writeFileSync(path.join(dir, 'cs.mjs'), `#!/usr/bin/env node
// Launcher written by cs.mjs init: runs the Arena edition's tool. The project is the working folder.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
process.chdir(path.dirname(new URL(import.meta.url).pathname));
const r = spawnSync(process.execPath, [${JSON.stringify(path.join(ARENA, 'bin', 'cs.mjs'))}, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
`);
  fs.copyFileSync(path.join(ARENA, 'templates', 'template.html'), path.join(dir, 'template.html'));
  // the local GSAP copy travels WITH the HTML (a relative script src cannot point into the edition safely);
  // fonts stay in arena/vendor/fonts (one copy, 1.6 MB) and fonts.css links to them relative to the project
  fs.copyFileSync(GSAP_FILE, path.join(dir, 'example/assets/vendor/gsap.min.js'));
  fs.writeFileSync(path.join(dir, 'example/assets/fonts/fonts.css'), fontCssFor(dir));
  // a starter style card and its machine-readable twin
  const card = fs.readFileSync(path.join(ARENA, 'templates', 'style-card.md'), 'utf8');
  fs.writeFileSync(path.join(dir, 'style-card.md'), card);
  writeJson(path.join(dir, 'style/style-card.json'), {
    schema: 'style-card/1.0', name, status: 'template',
    note: 'Fill every value from measurements: measured/cuts.json, measured/colors.json, measured/motion.json, measured/layout.json. Then render and compare. See arena/AGENT.md.',
  });
  writeJson(path.join(dir, 'project.json'), {
    name, createdAt: new Date().toISOString(), shape, studied: null, renders: 0,
    edition: 'arena', engine: 'hyperframes@0.9.40',
  });
  ok(`New style project: ${path.resolve(dir)}`);
  info('Next:  cd ' + dir);
  info('       node cs.mjs reference <file|link>   (or paste a link from fetch_page with --note)');
}

// ---------- video: bring a reference into arena/reference-videos from a link or GitHub, outside any project
function video(o) {
  const src = o._[1] || die('Which video? node bin/cs.mjs video <link|file> [--out arena/reference-videos/name.mp4]');
  const env = requireTools();
  const dir = path.join(ARENA, 'reference-videos');
  fs.mkdirSync(dir, { recursive: true });
  const base = o.out ? path.resolve(o.out) : path.join(dir, (path.basename(new URL(src, 'http://x').pathname) || 'reference').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'reference');
  if (!/^https?:/i.test(src)) {
    if (!fs.existsSync(src)) die(`Can't find ${src}`);
    ok(`Local file, ready to study: ${path.resolve(src)}`);
    info(`Use it inside a project:  node cs.mjs reference ${path.resolve(src)}`);
    return;
  }
  const host = new URL(src).hostname.replace(/^www\./, '');
  if (BLOCKED.test(host)) {
    console.log(c.b('\nThis link is on a blocked host inside Arena: ') + host + '\n');
    info('The sandbox can only reach npm, PyPI and GitHub. YouTube, TikTok and Instagram are not reachable from here,');
    info('so yt-dlp cannot download it, and no other tool here can either.');
    info('');
    info('What I (the agent) can do instead:');
    info('  1. fetch_page <link>   → title, description, chapters, transcript, thumbnail (all I need to plan the study)');
    info('  2. the video file itself: save it to the repo on your computer and commit it under arena/reference-videos/,');
    info('     or open this repository in Claude Code on your computer and run the original kit there (setup.md covers it).');
    info('  3. a GitHub-hosted clip works here: node bin/cs.mjs video https://github.com/<owner>/<repo>/raw/<branch>/<clip>.mp4');
    console.log('');
    process.exit(3);
  }
  if (/^(github\.com|codeload\.github\.com)$/i.test(host)) {
    // GitHub is allowed; raw files redirect to objects.githubusercontent.com, which is not — try, then explain
    info('Fetching from GitHub…');
  }
  console.log('Downloading...');
  const r = run(env.ytdlp || 'yt-dlp', ['--no-playlist', '-f', 'bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b', '--merge-output-format', 'mp4', '-o', base.replace(/\.mp4$/, '.%(ext)s'), src], { inherit: true });
  if (r.code || !fs.existsSync(base)) {
    warn('The download failed.');
    info('If the host is not GitHub or npm/PyPI, Arena\'s network blocked it.');
    info('Save the clip to the repo under arena/reference-videos/ (on your computer) and say "use it".');
    process.exit(1);
  }
  ok(`${base} (${(fs.statSync(base).size / 1e6).toFixed(1)} MB)`);
  info(`Study it:  node bin/cs.mjs init arena/projects/<name>  then  node cs.mjs reference ${base}`);
}

// ---------- reference
function reference(o) {
  inProject();
  const env = requireTools();
  const src = o._[1] || die('Which video? node cs.mjs reference <file|link> [--from 0:10]');
  let file = src;
  if (/^https?:\/\//i.test(src)) {
    const host = new URL(src).hostname.replace(/^www\./, '');
    if (BLOCKED.test(host)) {
      die(`Arena's sandbox cannot reach ${host} (see: node cs.mjs check). Read the page with fetch_page, then either\n`
        + '  · commit the clip into arena/reference-videos/ and pass that file, or\n'
        + '  · use a GitHub-hosted clip: node cs.mjs reference https://github.com/<owner>/<repo>/raw/<branch>/<clip>.mp4');
    }
    if (!env.ytdlp || run(env.ytdlp, ['--version']).code !== 0) die('Downloading needs yt-dlp: npm run setup. Or save the file into the repo and pass it.');
    migrate();
    for (const f of fs.readdirSync('ref')) if (f.startsWith('source.')) fs.rmSync(path.join('ref', f));
    console.log('Downloading the reference...');
    run(env.ytdlp, ['--no-playlist', '-f', 'bv*[height<=1080]+ba/b[height<=1080]/bv*+ba/b', '--merge-output-format', 'mp4', '-o', 'ref/source.%(ext)s', src], { inherit: true });
    const got = fs.readdirSync('ref').find((f) => f.startsWith('source.') && !/\.(part|ytdl)$/.test(f));
    if (!got) die('The download failed. Commit the clip into arena/reference-videos/ and pass that file instead.');
    file = path.join('ref', got);
  } else if (!fs.existsSync(src)) die(`Can't find ${src}`);
  const p = probe(env, file);
  const from = secs(o.from, '--from') ?? 0;
  const want = secs(o.seconds, '--seconds') ?? MAX_STUDY;
  if (want > MAX_STUDY) die(`The free edition studies up to ${MAX_STUDY} seconds of a video at a time. Pick the best minute with --from.`);
  if (from >= p.duration) die(`The video is only ${p.duration.toFixed(1)} s long, so --from ${from} is past its end.`);
  const seconds = Math.min(want, p.duration - from);
  const long = Math.max(p.w, p.h), k = long > 1280 ? 1280 / long : 1;
  const W = Math.round(p.w * k / 2) * 2, H = Math.round(p.h * k / 2) * 2;
  console.log(`Cutting ${clock(from)} to ${clock(from + seconds)} of ${path.basename(file)} to study...`);
  const r = ff(env, ['-v', 'error', '-y', '-ss', String(from), '-i', file, '-t', String(seconds), '-vf',
    `scale=${W}:${H}:flags=lanczos,setsar=1,format=yuv420p`, ...(p.fps > 61 ? ['-r', '60'] : []), '-an', '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-movflags', '+faststart', 'ref/study.mp4']);
  if (r.code) die('ffmpeg failed:\n' + r.err.slice(-800));
  const rel = path.relative(process.cwd(), path.resolve(file));
  const inf = {
    source: rel.startsWith('..') || path.isAbsolute(rel) ? path.resolve(file) : rel,
    link: /^https?:/i.test(src) ? src : null,
    note: typeof o.note === 'string' ? o.note : null,   // what fetch_page said about it: title, creator, chapters
    from, seconds: +seconds.toFixed(3), width: p.w, height: p.h, fps: +p.fps.toFixed(3),
    shape: shapeOf(p.w, p.h), total: +p.duration.toFixed(1),
  };
  writeJson('ref/info.json', inf);
  const proj = readJson('project.json', {}); proj.studied = { from, seconds: inf.seconds, total: inf.total }; writeJson('project.json', proj);
  ok(`ref/study.mp4: ${seconds.toFixed(1)} s, ${p.w}x${p.h} (${inf.shape}), ${inf.fps} fps. The whole video is ${clock(p.duration)}.`);
  info('Next: node cs.mjs cuts, then node cs.mjs sheet');
}

// ---------- cuts
function cuts(o) {
  const env = requireTools();
  const inf = projectInfo();
  const th = +(o.threshold || 0.3);
  const r = ff(env, ['-hide_banner', '-i', 'ref/study.mp4', '-vf', `select='gt(scene,${th})',showinfo`, '-an', '-f', 'null', '-']);
  if (r.code) die('ffmpeg failed:\n' + r.err.slice(-800));
  const t = [...r.err.matchAll(/pts_time:([\d.]+)/g)].map((m) => +(+m[1]).toFixed(2));
  const edges = [0, ...t, inf.seconds], shots = edges.slice(1).map((e, i) => +(e - edges[i]).toFixed(2));
  const avg = inf.seconds / shots.length;
  const J = {
    note: 'times are seconds into ref/study.mp4; a "change" is a hard cut, a flash, or a graphic popping on full screen',
    threshold: th, changes: t, count: t.length, per_minute: +(t.length / inf.seconds * 60).toFixed(1),
    average_shot: +avg.toFixed(2), shortest: Math.min(...shots), longest: Math.max(...shots), shots,
  };
  writeJson('measured/cuts.json', J);
  ok(`measured/cuts.json: ${t.length} big changes in ${inf.seconds.toFixed(0)} s (${J.per_minute} a minute), a shot every ${avg.toFixed(1)} s on average, ${J.shortest} s shortest, ${J.longest} s longest.`);
  if (t.length) info('At: ' + t.map(clock).join('  '));
  if (inf.from > 0) console.log(offsetNote(inf));
  info('Soft changes (a graphic sliding in over the same shot) may not count here: HyperFrames measure events catches those.');
}

// ---------- sheet
function sheet(o) {
  const env = requireTools();
  const inf = projectInfo();
  const from = secs(o.from, '--from') ?? 0;
  const to = Math.min(secs(o.to, '--to') ?? inf.seconds, inf.seconds);
  if (!(to > from)) die(`--from ${from} --to ${to} is empty: the studied stretch runs 0 to ${inf.seconds.toFixed(1)} s.`);
  const fps = +(o.fps || (to - from > 20 ? 1 : to - from > 6 ? 2 : 6));
  if (!(fps > 0 && fps <= 30)) die('--fps is how many stills a second, from 0.2 to 30.');
  const [tw, th, cols, rows] = inf.shape === 'vertical' ? [216, 384, 8, 4] : inf.shape === 'square' ? [288, 288, 6, 5] : [384, 216, 6, 5];
  const n = Math.max(1, Math.floor((to - from) * fps + 1e-6)), per = cols * rows, pages = Math.ceil(n / per);
  const label = `${from.toFixed(1)}-${to.toFixed(1)}s@${fps}fps`;
  fs.mkdirSync('measured/sheets', { recursive: true });
  for (const f of fs.readdirSync('measured/sheets')) if (f.startsWith(label + '-')) fs.rmSync(path.join('measured/sheets', f));
  const r = ff(env, ['-v', 'error', '-y', '-ss', String(from), '-i', 'ref/study.mp4', '-t', String(to - from), '-vf',
    `fps=${fps}:start_time=0,scale=${tw}:${th}:force_original_aspect_ratio=decrease,pad=${tw}:${th}:(ow-iw)/2:(oh-ih)/2:color=black,tile=${cols}x${rows}:padding=6:margin=6:color=white`,
    '-frames:v', String(pages), '-q:v', '3', `measured/sheets/${label}-%02d.jpg`]);
  if (r.code) die('ffmpeg failed:\n' + r.err.slice(-800));
  const made = fs.readdirSync('measured/sheets').filter((f) => f.startsWith(label + '-') && f.endsWith('.jpg')).sort();
  const index = made.map((f, p) => ({ sheet: `measured/sheets/${f}`, tiles: Array.from({ length: Math.min(per, n - p * per) }, (_, i) => +(from + (p * per + i) / fps).toFixed(3)) }));
  writeJson(`measured/sheets/${label}.json`, { note: 'each tile\'s time in seconds, left to right, top to bottom', cols, rows, pages: index });
  ok(`${made.length} sheet${made.length > 1 ? 's' : ''}, ${cols} across, read left to right, top to bottom, one still every ${(1 / fps).toFixed(2).replace(/\.?0+$/, '')} s:`);
  for (const pg of index) info(`${pg.sheet}   ${clock(pg.tiles[0])} to ${clock(pg.tiles[pg.tiles.length - 1])}`);
  if (inf.from > 0) console.log(offsetNote(inf));
  info('Open each sheet and describe every tile in plain words before writing the style card.');
}

// ---------- frames
function frames(o) {
  const env = requireTools();
  const inf = projectInfo();
  const at = String(o.at || die('Which moments? node cs.mjs frames --at 3.2,7.5')).split(',').map((v) => secs(v.trim(), '--at'));
  const long = Math.max(inf.width, inf.height), k = long > 1920 ? 1920 / long : 1;
  const W = Math.round(inf.width * k / 2) * 2, H = Math.round(inf.height * k / 2) * 2;
  fs.mkdirSync('measured/frames', { recursive: true });
  for (const t of at) {
    if (t > inf.seconds) { warn(`${t} s is past the studied stretch (0 to ${inf.seconds} s), skipped`); continue; }
    const out = `measured/frames/at-${t.toFixed(2)}s.png`;
    const r = fs.existsSync(inf.source)
      ? ff(env, ['-v', 'error', '-y', '-ss', String(inf.from + t), '-i', inf.source, '-frames:v', '1', '-vf', `scale=${W}:${H}:flags=lanczos`, out])
      : ff(env, ['-v', 'error', '-y', '-ss', String(t), '-i', 'ref/study.mp4', '-frames:v', '1', out]);
    console.log(r.code ? `⚠️  could not grab ${t} s` : `✅ ${out}`);
  }
}

// ---------- colors
function colors(o) {
  const env = requireTools();
  const inf = projectInfo();
  const from = secs(o.from, '--from') ?? 0;
  const to = Math.min(secs(o.to, '--to') ?? inf.seconds, inf.seconds);
  const w = inf.shape === 'vertical' ? 162 : 288, h = inf.shape === 'vertical' ? 288 : inf.shape === 'square' ? 288 : 162; // high enough that type and small accents are sampled, not averaged away
  // flags=neighbor keeps the real colours: smooth scaling averages small type into the background
  const px = rawPixels(env, ['-ss', String(from), '-i', 'ref/study.mp4', '-t', String(to - from), '-vf', `fps=2,scale=${w}:${h}:flags=neighbor`]);
  if (!px.length) die('ffmpeg returned no pixels.');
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
  const hex = (cc) => '#' + cc.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const sat = (cc) => { const mx = Math.max(...cc), mn = Math.min(...cc); return { s: mx ? (mx - mn) / mx : 0, v: mx / 255 }; };
  merged.sort((a, b) => b.n - a.n);
  const main = merged.filter((m) => m.n / total >= 0.01).slice(0, 8);
  const accents = merged.filter((m) => !main.includes(m) && m.n / total >= 0.002 && sat(m.c).s > 0.45 && sat(m.c).v > 0.35).slice(0, 4);
  const row = (m) => ({ hex: hex(m.c), share: +(m.n / total * 100).toFixed(1), saturated: sat(m.c).s > 0.45 && sat(m.c).v > 0.35 });
  const J = { note: 'share = % of all pixels sampled; footage colours (skin, a room) count too, so read them against the sheets', from, to, main: main.map(row), accents: accents.map(row) };
  writeJson('measured/colors.json', J);
  ok('measured/colors.json');
  for (const cc of J.main) info(`${cc.hex}  ${String(cc.share).padStart(5)} %${cc.saturated ? '  (bold colour)' : ''}`);
  if (J.accents.length) info('Small but bold (often the accent): ' + J.accents.map((cc) => `${cc.hex} ${cc.share} %`).join(', '));
}

// raw RGB frames out of ffmpeg (no text decoding: a video is bytes, not UTF-8)
function rawPixels(env, args) {
  const r = spawnSync(env.ffmpeg, ['-v', 'error', ...args, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 29 });
  return (r.stdout && r.stdout.length) ? r.stdout : Buffer.alloc(0);
}

// ---------- colors-grid: the layout map (where each colour sits)
function colorsGrid(o) {
  const env = requireTools();
  const inf = projectInfo();
  const at = secs(o.at, '--at') ?? Math.min(inf.seconds / 2, 3);
  const [cols, rows] = String(o.grid || '8x6').split('x').map(Number);
  if (!(cols > 0 && rows > 0)) die('--grid looks like 8x6: columns x rows.');
  const px = rawPixels(env, ['-ss', String(at), '-i', 'ref/study.mp4', '-frames:v', '1', '-vf', `scale=${cols}:${rows}`]);
  if (!px.length) die('ffmpeg could not read that moment.');
  const hex = (i) => '#' + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  const grid = [];
  for (let y = 0; y < rows; y++) {
    const line = [];
    for (let x = 0; x < cols; x++) line.push(hex((y * cols + x) * 3));
    grid.push(line);
  }
  writeJson('measured/layout.json', { at, gridSize: [cols, rows], note: 'mean colour of each cell at this moment: where the background, type and accent sit', cells: grid });
  ok(`measured/layout.json (${cols}x${rows} grid at ${at} s, row 0 is the top)`);
  for (const line of grid) info(line.map((ch) => ' ' + ch).join(''));
  info('Read it as a map: which hex rules the top (type?), the middle (the graphic?) and the edges (background?).');
}

// ---------- audio: the sound in the stretch (on-screen pace is visual; this tells you the beat)
function audio(o) {
  const env = requireTools();
  const inf = projectInfo();
  const r = ff(env, ['-v', 'error', '-i', 'ref/study.mp4', '-af', 'volumedetect', '-f', 'null', '-']);
  const mean = (r.err.match(/mean_volume: ([\d.-]+) dB/) || [])[1];
  const max = (r.err.match(/max_volume: ([\d.-]+) dB/) || [])[1];
  const has = mean !== undefined && +mean > -91;
  const J = { has_audio: has, mean_db: mean ? +mean : null, max_db: max ? +max : null, note: has ? 'the stretch has sound: count the beats with your ears or HyperFrames measure beats on the full source' : 'the studied stretch has no sound (the studied file is video-only by design)' };
  writeJson('measured/audio.json', J);
  ok(`measured/audio.json: ${has ? `sound, mean ${mean} dB, peak ${max} dB` : 'no sound in the studied stretch'}`);
}

// ---------- example
function example(o) {
  const env = requireTools();
  inProject();
  const inf = readJson('ref/info.json', null);
  if (fs.existsSync('example/index.html') && !o.fresh) die('example/index.html is already there: edit it. (--fresh starts it over and throws the old one away.)');
  const shape = o.shape && o.shape !== 'auto' ? o.shape : inf ? inf.shape : 'landscape';
  const [W, H] = SIZES[shape] || die('--shape is one of: auto, landscape, vertical, square');
  const dur = secs(o.seconds, '--seconds') ?? 15;
  if (dur > MAX_EXAMPLE) die(`The free edition makes examples of up to ${MAX_EXAMPLE} seconds.`);
  if (dur < 4) die('Give the example at least 4 seconds.');
  const [rate, fps] = pickRate(inf ? inf.fps : 30);
  const b = (s, e) => [(s * dur).toFixed(2), ((e - s) * dur).toFixed(2)];
  const [b1, b2, b3] = [b(0.04, 0.32), b(0.36, 0.64), b(0.68, 1)];
  let html = fs.readFileSync('template.html', 'utf8');
  for (const [k, val] of Object.entries({
    W, H, FPS: String(+fps.toFixed(3)), RATE: rate, DURATION: dur.toFixed(3), SHAPE: shape,
    B1S: b1[0], B1D: b1[1], B2S: b2[0], B2D: b2[1], B3S: b3[0], B3D: b3[1],
  })) html = html.replaceAll(`{{${k}}}`, String(val));
  fs.mkdirSync('example/assets/fonts', { recursive: true });
  fs.mkdirSync('example/assets/vendor', { recursive: true });
  if (!fs.existsSync('example/assets/vendor/gsap.min.js')) fs.copyFileSync(GSAP_FILE, 'example/assets/vendor/gsap.min.js');
  fs.writeFileSync('example/assets/fonts/fonts.css', fontCssFor(process.cwd()));
  fs.writeFileSync('example/index.html', html);
  ok(`example/index.html: ${W}x${H} (${shape}), ${dur} s at ${fps.toFixed(3).replace(/\.?0+$/, '')} fps. It starts as a working sample: rewrite it in the style.`);
  info('Fonts are local: assets/fonts/fonts.css points at arena/vendor/fonts. GSAP is local: assets/vendor/gsap.min.js.');
}

// fonts.css for a project: the families are in arena/vendor/fonts, linked relatively, so one copy serves every project
function fontCssFor(projectDir) {
  const man = fontManifest();
  const base = path.relative(path.join(projectDir, 'example', 'assets', 'fonts'), FONTS_DIR).split(path.sep).join('/');
  const lines = ['/* Generated by cs.mjs — families live in arena/vendor/fonts (one copy for every project). */'];
  for (const f of man.families) for (const w of f.files) {
    lines.push(`@font-face { font-family: '${f.family}'; font-style: ${w.style || 'normal'}; font-weight: ${w.weight}; src: url('${base}/${f.slug}/${path.basename(w.file)}') format('woff2'); font-display: block; }`);
  }
  return lines.join('\n') + '\n';
}

// ---------- the example's length and rate, read back from its root
function root() {
  if (!fs.existsSync('example/index.html')) die('No example yet: node cs.mjs example');
  const html = fs.readFileSync('example/index.html', 'utf8');
  const tag = html.match(/<[^>]*data-composition-id="[^"]*"[^>]*>/);
  if (!tag) die('example/index.html lost its root (the element with data-composition-id).');
  const dur = +(tag[0].match(/data-duration="([\d.]+)"/) || [])[1];
  const rate = (tag[0].match(/data-rate="([^"]+)"/) || [])[1] || '30';
  if (!(dur > 0)) die('The root of example/index.html needs data-duration in seconds.');
  if (dur > MAX_EXAMPLE + 0.01) die(`The example is ${dur} s long. The free edition makes examples of up to ${MAX_EXAMPLE} seconds.`);
  return { dur, rate };
}

// ---------- snap
function snap(o) {
  const env = requireTools();
  inProject();
  if (!fs.existsSync('example/index.html')) die('No example yet: node cs.mjs example');
  const { dur } = root();
  const lint = hf(['lint', 'example'], env, { timeout: 180000 });
  if (lint.code) console.log('⚠️  HyperFrames lint found problems, fix these first:\n' + ((lint.out || '') + (lint.err || '')).trim().slice(-2500) + '\n');
  const at = o.at ? String(o.at) : Array.from({ length: 8 }, (_, i) => (0.25 + i * (dur - 0.5) / 7).toFixed(2)).join(',');
  const out = path.resolve('renders', 'snaps');
  fs.rmSync(out, { recursive: true, force: true });
  console.log(`Taking stills of the example at ${at} s...`);
  const r = hf(['snapshot', 'example', '--output', out, '--at', at, ...(o.at ? ['--no-end'] : [])], env, { timeout: 600000 });
  if (r.code || !fs.existsSync(path.join(out, 'contact-sheet.jpg'))) die('The snapshot failed:\n' + ((r.err || '') + (r.out || '')).slice(-1500));
  ok('Stills in renders/snaps/ (contact-sheet.jpg shows them all). Look at them before rendering.');
}

// ---------- render
function render(o) {
  const env = requireTools();
  inProject();
  const { rate } = root();
  const proj = readJson('project.json', { renders: 0 });
  const countFile = 'renders/.count';
  const n = +(fs.existsSync(countFile) ? fs.readFileSync(countFile, 'utf8') : (proj.renders || 0));
  if (n >= MAX_RENDERS && !o.more) die(`That would be render ${n + 1}. Three is the budget: the first shows what is wrong, the second fixes it, the third is the one. Fix it from the stills (node cs.mjs snap), or say why with --more "why".`);
  let out = 'renders/example.mp4';
  for (let i = 2; fs.existsSync(out); i++) out = `renders/example-${i}.mp4`;
  console.log(`Rendering the example (render ${n + 1}; about a minute or two)...`);
  const r = hf(['render', 'example', '--fps', rate, '--quality', o.quality || 'high', '--output', path.resolve(out)], env, { timeout: 1800000 });
  if (r.code || !fs.existsSync(out)) die('The render failed. Run  node bin/cs.mjs check  if this is the first render in this sandbox.\n' + ((r.err || '') + (r.out || '')).slice(-1500));
  fs.writeFileSync(countFile, String(n + 1));
  proj.renders = n + 1; writeJson('project.json', proj);
  ok(path.resolve(out));
}

// ---------- inspect: HyperFrames measure, the numbers the style card quotes
function inspect(o) {
  const env = requireTools();
  const inf = projectInfo();
  const from = String(secs(o.from, '--from') ?? 0);
  const to = String(secs(o.to, '--to') ?? inf.seconds);
  const target = fs.existsSync('ref/study.mp4') ? 'ref/study.mp4' : die('No ref/study.mp4');
  const calls = [
    ['events', ['measure', 'events', target, '--start', from, '--end', to]],
    ['look', ['measure', 'look', target, '--start', from, '--end', to]],
    ['events-map', ['measure', 'events', '--map', target, '--start', from, '--end', to]],
  ];
  const results = {};
  for (const [name, args] of calls) {
    const r = hf(args, env, { timeout: 600000 });
    try { results[name] = JSON.parse(r.out.slice(r.out.indexOf('{'))); }
    catch { results[name] = { ok: false, error: ((r.err || '') + (r.out || '')).slice(-500) }; }
  }
  writeJson('measured/motion.json', {
    note: 'HyperFrames measure: when things change on screen and what the look is. Times are seconds into ref/study.mp4.',
    from: +from, to: +to,
    events: (results.events && results.events.events) || [],
    counts: (results.events && results.events.counts) || {},
    holds: (results.events && results.events.holds) || {},
    look: Object.fromEntries(Object.entries(results.look || {}).filter(([k]) => ['luma', 'contrast', 'saturation', 'bw_share', 'warmth'].includes(k))),
    strips: [(results.events && results.events.strip), (results['events-map'] && results['events-map'].strip)].filter(Boolean),
  });
  ok('measured/motion.json');
  const m = readJson('measured/motion.json', {});
  info(`events: ${JSON.stringify(m.counts)} · holds: ${JSON.stringify(m.holds)}`);
  info(`look: ${JSON.stringify(m.look)}`);
  info('Next: node cs.mjs inspect --from <a> --to <b> around one entrance, then look at measured/frames/ + the strips.');
}

// ---------- main
const o = parseArgs(process.argv.slice(2));
const cmd = o._[0];
const CMDS = { check, doctor, tutorial, init, video, reference, cuts, sheet, frames, colors, 'colors-grid': colorsGrid, audio, example, snap, render, inspect };
const FLAGS = {
  check: ['fix'], doctor: [], tutorial: ['fresh', 'render'], init: ['shape'], video: ['out', 'seconds'], reference: ['from', 'seconds', 'note'],
  cuts: ['threshold'], sheet: ['from', 'to', 'fps'], frames: ['at'], colors: ['from', 'to'], 'colors-grid': ['at', 'grid'],
  audio: [], example: ['seconds', 'shape', 'fresh'], snap: ['at'], render: ['more', 'quality'], inspect: ['from', 'to'],
};
if (!CMDS[cmd]) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 27).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(cmd ? 1 : 0);
}
for (const k of Object.keys(o)) if (k !== '_' && !FLAGS[cmd].includes(k)) {
  die(`--${k} is not an option of "${cmd}". ${FLAGS[cmd].length ? 'It takes: ' + FLAGS[cmd].map((f) => '--' + f).join(', ') : 'It takes no options'}.`);
}
// the tool always works in the project folder it was called from (the launcher sets it),
// or in the edition's own project when it sits inside one
const HERE = path.dirname(new URL(import.meta.url).pathname);
if (!['init', 'check', 'doctor', 'video', 'tutorial'].includes(cmd) && fs.existsSync(path.join(HERE, 'template.html'))) process.chdir(HERE);
CMDS[cmd](o);
