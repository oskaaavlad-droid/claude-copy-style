# AGENT.md — the Arena playbook for Claude (copy-video-style)

This is the working manual for an agent in Arena AI Agent Mode. It repeats SKILL.md's flow with the exact commands, the
expected output of each, and what to do when a number looks wrong. Read SKILL.md first for the tone and the beginner
rules; come here for the mechanics.

Everything runs from `arena/`. A project lives in `arena/projects/<style-name>/`. Inside a project, `node cs.mjs <cmd>`
is the edition's tool (the project's `cs.mjs` is a launcher, not a copy: it always runs the current `arena/bin/cs.mjs`).

---

## 0. Session start: prove the sandbox (30 s, once)

```bash
cd arena
node bin/cs.mjs check          # every line ✅ except yt-dlp (⚠️ by design)
```

If `.vendor/` or `node_modules/` are missing (a fresh sandbox), run `npm run setup`. It is idempotent. What it prepares:

| Tool | Where | How it gets there | Why not the obvious way |
|---|---|---|---|
| Node 22 | system | already in Arena | — |
| HyperFrames 0.9.40 | `node_modules/hyperframes` | `npm install --ignore-scripts` | pinned; never upgrade |
| Chromium 121 | `.vendor/bin/chromium` | `@sparticuz/chromium` brotli bundle | no apt, no Google storage, no Playwright CDN |
| NSS/NSPR libs | `.vendor/chromium-libs/` | the same package's `al2023.tar.br`, extracted **flat** | Debian sandbox lacks them; Chrome needs them |
| Chrome launcher | `.vendor/bin/chrome-headless-shell` | a 10-line `sh` wrapper | answers `--version` (the headless shell hangs on it) and sets `LD_LIBRARY_PATH` |
| FFmpeg 9.0.2 | `.vendor/bin/ffmpeg` | static build from the PyPI wheel `imageio-ffmpeg` | full build: drawtext, xfade, tile, scdet, zoompan |
| FFprobe | `.vendor/bin/ffprobe` | `@ffprobe-installer` | fine for HyperFrames; the edition probes with PyAV |
| PyAV | `.vendor/py` (venv) | `scripts/venv.sh` | exact probing (rotation, real frame rate) in 5 ms |
| yt-dlp | `.vendor/bin/yt-dlp` → venv | `scripts/venv.sh` | installed; **Arena's network blocks YouTube** (see §1) |
| GSAP 3.15.0 | `vendor/gsap/gsap.min.js` | copied from HyperFrames' own vendored copy | cdn.jsdelivr.net is blocked; the template must load it locally |
| 17 font families | `vendor/fonts/` (shared) → copied into `example/assets/fonts/` | `scripts/setup-fonts.mjs` from @fontsource | no Google Fonts; all SIL OFL; HyperFrames rejects `../` asset paths, so each project carries the files it uses |
| fontconfig | `.vendor/fontconfig.xml` | setup | lets FFmpeg `drawtext` use the same fonts |
| env.json | `.vendor/env.json` | setup | one source of truth for binary paths; every command reads it |
| shell links | `/usr/local/bin/{ffmpeg,yt-dlp}` | setup (symlinks) | plain commands work in the shell too; never overwrites a real binary |

The key env vars the edition sets for every child process (`scripts/lib.mjs → childEnv`):
`HYPERFRAMES_BROWSER_PATH`, `HYPERFRAMES_FFMPEG_PATH`, `LD_LIBRARY_PATH` (chromium libs), `FONTCONFIG_FILE`,
`HYPERFRAMES_NO_TELEMETRY=1`, `HYPERFRAMES_SKIP_SKILLS=1`.

## 1. Reference: what Arena's network allows

| Host | Reachable from the sandbox | Reachable for me (agent) |
|---|---|---|
| registry.npmjs.org, pypi.org, files.pythonhosted.org | ✅ | ✅ |
| github.com, codeload.github.com, api.github.com | ✅ (release assets redirect off-host: ❌) | ✅ |
| youtube.com, youtu.be, instagram, tiktok, vimeo | ❌ (TLS reset) | ✅ **fetch_page** (title, description, chapters, transcript) |
| cdn.jsdelivr.net, i.ytimg.com, fonts.googleapis.com, storage.googleapis.com | ❌ | — |

So the flow for a **link** is: `fetch_page <link>` → save title/creator/chapters/transcript → ask for the file in
`arena/reference-videos/` → study it. For a **file**, just point `cs.mjs reference` at it. A GitHub-hosted clip is the one
kind of link the sandbox can fetch itself (`node bin/cs.mjs video https://github.com/.../raw/...mp4`).

## 2. Study: the commands, and what they give you

```bash
node bin/cs.mjs init arena/projects/<name> --shape vertical   # default shape only; the reference overrides it
cd arena/projects/<name>
node cs.mjs reference <file> [--from 0:10] [--seconds 60] [--note "title · creator · chapters"]
```

`reference` cuts the studied stretch to `ref/study.mp4` (≤1280 px long side, ≤60 s, no audio) and writes
`ref/info.json` (source, from, seconds, width/height, fps with rotation corrected, shape, total).

| Command | Output | What you read from it |
|---|---|---|
| `node cs.mjs cuts` | `measured/cuts.json` | big changes, per minute, average/shortest/longest shot |
| `node cs.mjs sheet [--from --to --fps]` | `measured/sheets/<span>.jpg` + `.json` tile times | what happens when: the frame-by-frame read |
| `node cs.mjs frames --at 1,2.5` | `measured/frames/at-*.png` | full-size stills: type, margins, radius, shadow |
| `node cs.mjs colors` | `measured/colors.json` | palette hex + share, accents (nearest-neighbour sampling keeps small type) |
| `node cs.mjs colors-grid --at 3 --grid 8x6` | `measured/layout.json` | where each colour sits: the layout map |
| `node cs.mjs inspect` | `measured/motion.json` | HyperFrames measure: change events, holds, look (luma/contrast/saturation/bw/warmth) |
| `node cs.mjs audio` | `measured/audio.json` | whether the stretch has sound |

Reading rule: sheets are left→right, top→bottom, and each tile's time is in the `.json` next to it. At 2 fps one tile is
0.5 s; at 12 fps it is 1/12 s ≈ 83 ms. The `--from` offset is *inside* the studied stretch; add `info.from` for the
video's own clock before telling the person a time.

## 3. Style card: both halves, and the check that keeps you honest

`style-card.md` (human) + `style/style-card.json` (machine). Schema: `arena/templates/style-card.schema.json`.
Sections, and where each number comes from:

| Card field | Source | Example |
|---|---|---|
| `palette.*` | `measured/colors.json` (±14/255 is accepted) | `"accent": "#F2D13C"` |
| `typography.*` | your judgement from `frames` + the 17 families | `{"family":"Inter","weight":900,"tracking":-0.02}` |
| `motion.entrance/exit` | burst sheets at 12 fps; count tiles | `{"kind":"slide-up","seconds":0.35,"ease":"power3.out","distance":80}` |
| `motion.transition` | between-shot sheets + `cuts` | `{"kind":"cut","seconds":0}` |
| `motion.camera` | frames at the start/end of a shot | `{"kind":"punch-in","scale":1.1,"seconds":2}` |
| `rhythm.*` | `cuts.json` + `motion.json` holds | `{"cutsPerMinute":13.3,"averageShot":3,"graphicDuration":2.2}` |
| `layout.*` | `layout.json` + `ink` on frames | `{"mainTypeSize":0.075,"margins":0.06,"anchor":"centred"}` |
| `signatureMoves` | your three picks | `["colour flip on the number …", …]` |

```bash
node ../../bin/cs-card.mjs validate .      # ❌ = wrong type/hex/family or a number that contradicts the measurements
node ../../bin/cs-card.mjs preview .       # renders style/style-card.html → present_file it
node ../../bin/cs-card.mjs families        # the 17 families with weights
node ../../bin/cs-card.mjs fonts-css .     # copies woff2 + fonts.css beside the stylesheet (all 17 families)
node ../../bin/cs-card.mjs fonts-css . --families "Inter"   # only what the example uses: 360 KB instead of 3.5 MB
```

## 4. Example: build, look, render

```bash
node cs.mjs example --seconds 15       # example/index.html from template.html ({{W}}, {{H}}, beats … filled)
```

Then rewrite the HTML in the style. The contract that keeps HyperFrames happy:

- root: `data-composition-id`, `data-width/height/fps/rate/duration/shape`; duration ≤ 20 s;
- each timed element: `class="clip" data-start data-duration` (+ `data-track-index`); animate a **child** (`.in`);
- one paused GSAP timeline registered in `window.__timelines['example']`;
- no network requests anywhere (fonts and GSAP are local); no `Math.random`, `Date.now`, timers.

```bash
node cs.mjs snap [--at 1,2.4]          # stills + renders/snaps/contact-sheet.jpg  → LOOK at it
node cs.mjs render                     # renders/example.mp4 (3-render budget)
node ../../bin/cs-compare.mjs [render] # measured/compare.json: pace, palette, look vs the reference
```

`compare` is the feedback loop this edition adds: it measures both videos the same way and marks each pair
✅ matches / ⚠️ close / ❌ off. ❌ means fix the example (usually: the beat structure is too slow — add cuts or
transitions so the pace per minute comes close; saturation/warmth off — recheck the palette's shares).

## 5. Saving work — what is in Git and what is not

Committed: `arena/bin/`, `arena/scripts/`, `arena/lib/`, `arena/templates/`, `arena/skills/`, `arena/vendor/` (fonts +
GSAP), `arena/docs/`, `arena/tests/fixtures/`, and every project's **sources**: `ref/info.json`, `reference/*.md`
notes, `measured/*.json`, `measured/sheets/`, `measured/frames/`, `style-card.md`, `style/style-card.json`,
`style/style-card.html`, `example/index.html`, `example/assets/` (fonts + gsap), `project.json`, `cs.mjs`, `template.html`.

Not committed (see `.gitignore`): `ref/study.mp4` and `reference/source.*` (video of other people), every
`renders/*.mp4` (and `renders/snaps/`), `arena/node_modules/`, `arena/.vendor/` (binaries, venv, env.json — generated by
`npm run setup`). A person who wants a render in Git can move it to `arena/showcase/`.

## 6. The tutorial: one real, verified run

`arena/projects/tutorial-money-explainer/` is the worked example committed with this edition: an FFmpeg-built reference
(`arena/tests/fixtures/reference-sample.mp4`), the full study, a verified style card, a rewritten example that matches
the reference's pace, and its rendered stills. Open it when you want to see what "done" looks like, or re-run it:

```bash
cd arena
node bin/cs.mjs tutorial                    # builds the same run in a temp project (~12 s; --render adds the MP4)
bash tests/smoke-test.sh                    # the full test: every command, every artefact, the tutorial (§6)
bash tests/smoke-test.sh --fast             # the same without the render (~20 s)
```

## 7. Failure table

| Symptom | Cause | Fix |
|---|---|---|
| `GET https://cdn.jsdelivr.net/... net::ERR_CONNECTION_CLOSED` in a render | the HTML loads a script/font from the internet | point it at `assets/vendor/gsap.min.js` / `assets/fonts/fonts.css` |
| `Chrome exited with code 127 … libnss3.so` | libs not found (old extraction put them in `chromium-libs/lib/`) | `npm run setup` (re-extracts flat); launcher sets `LD_LIBRARY_PATH` itself |
| `Failed to run … --version (SIGTERM, ETIMEDOUT)` | Chrome given unfiltered args | use `.vendor/bin/chrome-headless-shell`, never `chromium` directly |
| render slow (~2 s per frame) | software GPU, screenshot capture | normal in the sandbox; keep examples ≤ 12 s while iterating |
| `ffprobe … Unrecognized option 'print_format'` | the bundled ffprobe is old | the edition probes with PyAV; only HyperFrames uses ffprobe |
| `The download failed` on a link | Arena blocks the host | `fetch_page` + a file in `arena/reference-videos/` |
| `ERR_MODULE_NOT_FOUND` for `scripts/lib.mjs` | a stale copied `cs.mjs` in a project | `node bin/cs.mjs init` writes a launcher now; delete the old copy |
| validate: `is not within 14/255 of anything measured` | a colour that isn't in the video (invented, or averaged away) | sample again with `colors`; use a measured hex or explain it in `leftOut` |
