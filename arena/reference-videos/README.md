# reference-videos/

Put the videos whose style you want to copy here (or anywhere in the repository — a path is enough).

This folder is the one place in the repo that is *meant* to hold someone else's video file, and it is **not** committed by
default (see `../.gitignore`). Commit a clip only if you have the right to.

- A file here, from a computer: drag it into the workspace, or commit it from your own machine.
- A YouTube/TikTok/Instagram link: the Arena sandbox cannot download those. Use `fetch_page` to read the page (title,
  creator, chapters, transcript), then bring the file here and run:
  `cd arena && node bin/cs.mjs init projects/<name> && cd projects/<name> && node cs.mjs reference ../../reference-videos/<file>`
- A clip hosted on GitHub works directly: `node bin/cs.mjs video https://github.com/<owner>/<repo>/raw/<branch>/<clip>.mp4`

The fixture used by the tests and the tutorial lives in `../tests/fixtures/reference-sample.mp4` and *is* committed: it
was generated with FFmpeg by `arena/tests/fixtures/README.md`'s recipe, so it carries no third-party content.
