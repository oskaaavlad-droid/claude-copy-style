# Copy a video's style with Claude

This folder is a free skill that copies the editing style of one reference video into a one-page style card and one short
original example video. Everything is in `.claude/skills/copy-video-style/SKILL.md`: read it and follow it.

## Working in Arena AI Agent Mode (this repository's sandbox)

Arena has no Claude Code desktop, no apt, no internet except npm/PyPI/GitHub, and it blocks YouTube and media CDNs. An
adapted edition lives in `arena/` and is what you should use here:

- **Read `arena/skills/copy-video-style/SKILL.md`** (the skill) and **`arena/AGENT.md`** (the playbook: exact commands,
  outputs, failure table). `arena/README.md` is the human guide.
- **First command in a fresh sandbox:** `bash arena/bootstrap.sh` (about a minute; it is idempotent).
- **Then:** `cd arena && node bin/cs.mjs check` → make a project with `node bin/cs.mjs init arena/projects/<name>` →
  inside it `node cs.mjs reference …`, `cuts`, `sheet`, `colors`, `colors-grid`, `inspect`, `frames` → fill
  `style-card.md` + `style/style-card.json` (validate with `node bin/cs-card.mjs validate <project>`) →
  `node cs.mjs example` → edit `example/index.html` → `node cs.mjs snap` (look!) → `node cs.mjs render` →
  `node bin/cs-compare.mjs` (inside the project) for the ✅/⚠️/❌ proof.
- **Links:** the sandbox cannot download YouTube/TikTok/Instagram. Read the page with `fetch_page` (title, chapters,
  transcript), then study the video file once it is in `arena/reference-videos/`. Say this plainly to the user.
- **Never** point an example at a CDN: scripts and fonts must be local (`assets/vendor/gsap.min.js`,
  `assets/fonts/fonts.css`). A CDN `<script>` makes the render fail in Arena.
- The original kit in `.claude/skills/` is unchanged and still the right thing on a normal computer.

- On a new computer, always start with its Step 1, the setup check.
- The user is most likely a creator, not a coder: plain words, one step at a time, no jargon.
- Make the user's style projects in their own folder (default `~/copy-style/<name>`), never inside this repo, so updating
  the skill never touches their videos.
- This free version copies a style and makes one example. It never edits the user's own footage: SKILL.md says what to say
  when they ask for more.
- If they asked you to install it from a link, the steps are at the bottom of `README.md` ("For Claude: installing this skill").
