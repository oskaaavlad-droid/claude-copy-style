# Copy a video's style — Arena AI Agent Mode edition

This is the original `claude-copy-style` skill, adapted to run **inside Arena AI Agent Mode**: no desktop, no Claude Code
on your computer, no installs you have to do by hand. Everything the project needs is prepared in the sandbox by one
command, and the whole flow — study a video frame by frame, write a Style Card, build and render an original MP4 — works
**offline** after that.

```
bash arena/bootstrap.sh          # once per sandbox: prepares everything, then checks it
```

What setup leaves behind: `arena/.vendor/bin/{ffmpeg,ffprobe,chromium,chrome-headless-shell,yt-dlp}`, the Chromium
libraries, `arena/.vendor/py` (a Python venv with PyAV and yt-dlp), `arena/.vendor/env.json` (tool paths),
`arena/vendor/fonts` (17 families) and `arena/vendor/gsap`. `ffmpeg` and `yt-dlp` are also linked into `/usr/local/bin`,
so plain commands work in the shell; every arena script uses `.vendor/bin` regardless.

If you are an agent: read `arena/skills/copy-video-style/SKILL.md` (the prompt-shaped skill) and `arena/AGENT.md` (the
playbook with exact commands, outputs and failure modes). If you are a person: this file.

---

## What it does

1. **Studies a reference video frame by frame.** Contact sheets (one still every 1 s, then 12 per second through the
   moments that matter), full-size frames, scene-change detection, palette extraction, a layout map, and HyperFrames'
   own `measure` tools for change events, holds, brightness, contrast and saturation.
2. **Writes a Style Card** in two halves that always agree:
   - `style-card.md` — one page in plain words;
   - `style/style-card.json` — machine-readable: hex palette, font family + weight + tracking, entrance/exit kinds with
     seconds and GSAP eases, transition kind and duration, camera moves, cuts per minute, average shot, graphic duration,
     margins and main type size as shares of the frame, up to three signature moves.
   A validator checks the card against the schema *and* against the measurements (`cs-card.mjs validate`).
3. **Builds an original example** as a HyperFrames composition (`example/index.html`) in that style: new words, new
   graphics, up to 20 seconds.
4. **Renders it to MP4 offline** (`renders/example.mp4`, H.264, the reference's frame rate and shape).
5. **Checks the copy** (`cs-compare.mjs`): both videos measured the same way — pace, palette overlap, luma, contrast,
   saturation, warmth — with ✅/⚠️/❌ per pair.

## What works, and what the sandbox cannot do

I checked the environment before building this (that is why several things below differ from the original kit):

| Capability | Status | Detail |
|---|---|---|
| Node.js 22 | ✅ | already in Arena |
| npm install | ✅ | registry.npmjs.org reachable |
| PyPI installs | ✅ | pypi.org + files.pythonhosted.org reachable |
| GitHub | ✅ | `github.com`, `codeload.github.com`, `api.github.com` |
| YouTube / TikTok / Instagram from the sandbox | ❌ | TLS reset: **yt-dlp cannot download them here** |
| YouTube pages for the agent (`fetch_page`) | ✅ | title, creator, chapters, transcript, thumbnail |
| Media CDNs (jsdelivr, i.ytimg, Google storage) | ❌ | so GSAP and fonts are **vendored locally** |
| Playwright / Puppeteer browser download | ❌ | so Chromium comes from npm (`@sparticuz/chromium` 121) with its own NSS/NSPR libs |
| `apt` | ❌ | so FFmpeg is the static build inside the PyPI wheel `imageio-ffmpeg` (9.0.2, full filters) |
| Headless Chromium | ✅ | `.vendor/bin/chrome-headless-shell`, software GPU |
| HyperFrames render | ✅ | 8 s vertical 1080×1920 in ~20 s, ~2.5 s per frame |
| The copy is measured | ✅ | tutorial: pace 13.3 vs 15 changes/min, palette 2 shared, luma 69.3 vs 74.2, warmth 45.8 vs 51.1 — all ✅ |

**Consequence for links:** a YouTube link is studied from its page text (title, transcript, chapters) **and** the video
file, which has to be in the repository. The sandbox cannot download it. Put the clip in `arena/reference-videos/`
(or commit it from your computer) and the frame-by-frame study runs on it. On your own computer, the original kit's
`setup.md` still covers yt-dlp downloads.

## Quick start (what "done" looks like)

```bash
cd arena
node bin/cs.mjs check                 # all ✅ (yt-dlp shows ⚠️: installed, but Arena's network blocks its sites)
node bin/cs.mjs tutorial              # or: build the whole worked run in ~12 s (add --render for the MP4)

# a project from the fixture that ships with this edition
node bin/cs.mjs init projects/my-style --shape vertical
cd projects/my-style
node cs.mjs reference ../../tests/fixtures/reference-sample.mp4 --note "fixture: vertical money explainer"
node cs.mjs cuts                      # 2 changes, 13.3 a minute
node cs.mjs sheet --fps 2             # measured/sheets/*.jpg  → open them, describe every tile
node cs.mjs colors                    # palette with shares
node cs.mjs colors-grid --at 1 --grid 6x8
node cs.mjs inspect                   # HyperFrames measure: events, holds, look
node cs.mjs frames --at 1,3,5.2,7.6   # full-size stills
#   … fill style-card.md + style/style-card.json from those numbers, then:
node ../../bin/cs-card.mjs validate .
node ../../bin/cs-card.mjs preview .  # → style/style-card.html
node cs.mjs example --seconds 8       # example/index.html
#   … rewrite it in the style (local fonts, local GSAP, the measured timings), then:
node cs.mjs snap                     # look at renders/snaps/contact-sheet.jpg
node cs.mjs render                   # renders/example.mp4
node ../../bin/cs-compare.mjs        # ✅/⚠️/❌ per pair: pace, palette, look
```

`arena/projects/tutorial-money-explainer/` is exactly this run, committed, with its card, study and stills. Look there
first if you want to see the output shape before doing your own.

## Layout

```
arena/
├── bootstrap.sh                  one command: prepare + check
├── package.json                  pinned dependencies (HyperFrames 0.9.40, Chromium, 17 @fontsource families, …)
├── bin/
│   ├── cs.mjs                    the tool: check, init, video, reference, cuts, sheet, frames, colors,
│   │                             colors-grid, audio, example, snap, render, inspect
│   ├── cs-card.mjs               validate / preview / fonts-css / families  (the Style Card)
│   ├── cs-compare.mjs            measure example vs reference: pace, palette, look
│   └── check.sh                  a person-friendly wrapper for `cs.mjs check`
├── scripts/
│   ├── setup.mjs                 installs + extracts + writes .vendor/env.json + runs doctor
│   ├── setup-fonts.mjs           vendors 17 families from @fontsource into vendor/fonts
│   ├── venv.sh                   the Python side in one venv (.vendor/py): PyAV, yt-dlp, imageio-ffmpeg
│   ├── lib.mjs                   shared helpers (tool paths, spawn env, probe, fonts)
│   └── smoke-test.sh             the end-to-end test (rebuilds the tutorial, checks every artefact)
├── templates/
│   ├── template.html             the example starter: local GSAP + local fonts + style primitives
│   ├── style-card.md             the one-page card
│   └── style-card.schema.json    the machine-readable card's schema
├── skills/copy-video-style/SKILL.md   the agent skill (description front-matter included)
├── AGENT.md                      the agent playbook (commands, outputs, failure table)
├── vendor/
│   ├── fonts/                    17 families, 70 woff2 files, OFL licences (committed)
│   └── gsap/gsap.min.js          GSAP 3.15.0, local copy (committed)
├── reference-videos/             put reference files here (committed only if you want to)
├── tests/fixtures/               reference-sample.mp4: 9 s vertical, 4 segments, real cuts (built by FFmpeg)
└── projects/                     one folder per style; sources committed, videos/renders ignored
```

Generated, not committed: `arena/node_modules/`, `arena/.vendor/` (binaries, venv, env.json), `ref/study.mp4`,
`reference/source.*`, `renders/*.mp4`, `renders/snaps/`.

## Requirements the edition meets (your list)

1. **Original studied, nothing broken** — the original `README.md`, `CLAUDE.md`, `LICENSE`, `setup.md`, `SKILL.md`,
   `kit/style.mjs`, `kit/template.html` and `style-card.md` are untouched. The Arena edition sits beside them in `arena/`
   and reuses the original's CLI design (`check`, `init`, `reference`, `cuts`, `sheet`, `frames`, `colors`, `example`,
   `snap`, `render`) with additions where Arena needs them.
2. **Instructions adapted to Arena** — `skills/copy-video-style/SKILL.md` + `AGENT.md` + this file.
3. **YouTube study, frame by frame** — `fetch_page` for the page, then `reference` + `sheet`/`frames`/`cuts`/`colors`/
   `colors-grid`/`inspect` on the file. The sandbox-side download limit is stated everywhere it matters.
4. **Style Card with fonts, colours, animations, transitions, editing speed, element placement** — both halves, schema,
   validator, HTML preview.
5. **MP4 via HyperFrames** — `render`, offline, with a local GSAP and local fonts.
6. **Node.js, FFmpeg, yt-dlp prepared** — by `scripts/setup.mjs` (+ `venv.sh`), verified by `cs.mjs check` / `doctor`.
7. **Results, sources, settings, Style Cards in the repository** — see the committed/ignored lists above.
8. **Clear run instructions** — this file, `bootstrap.sh`, `AGENT.md`.
9. **Dependency check and test build** — `cs.mjs check`, `hf doctor`, and `bash tests/smoke-test.sh`.

## Troubleshooting

- **A fresh sandbox is empty again** (`node_modules`, `.vendor` gone): `bash arena/bootstrap.sh`. About a minute.
- **A render fails with `ERR_CONNECTION_CLOSED`**: the HTML loads something from the internet. Scripts and fonts must be
  local: `assets/vendor/gsap.min.js`, `assets/fonts/fonts.css`.
- **Chrome complains about `libnss3.so`**: re-run `npm run setup` (it re-extracts the libraries flat) — the launcher sets
  `LD_LIBRARY_PATH` itself.
- **`ffprobe` errors on `-print_format`**: the bundled ffprobe is old on purpose; the edition probes with PyAV.
- **A link won't download**: expected in Arena. `fetch_page` the page, put the file in `arena/reference-videos/`.
- Everything else: `arena/AGENT.md` §7 is a symptom → cause → fix table.

## Credits and licence

Original project: [jasonc00person/claude-copy-style](https://github.com/jasonc00person/claude-copy-style), MIT (see
`../LICENSE`). Rendering: [HyperFrames](https://github.com/heygen-com/hyperframes) (Apache 2.0). Downloads:
[yt-dlp](https://github.com/yt-dlp/yt-dlp). Fonts: the families from Google Fonts via
[@fontsource](https://fontsource.org) (SIL OFL, licences in `vendor/fonts/*/OFL.txt`). Chromium: the
[@sparticuz/chromium](https://github.com/Sparticuz/chromium) build. The Arena edition's code: same MIT licence.
Copy styles, not content — use what you make on your own videos.
