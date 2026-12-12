# Copy any video's editing style with Claude

You commented STYLE. This is the skill.

Paste in any video whose editing you love (a YouTube, Instagram or TikTok link, or a video file). Claude studies it frame by frame like an editor would, writes down exactly what makes the style, then makes you a brand new example video in that style to prove it got it.

No editing skills needed. No code. Claude does the work and explains anything you need to do in plain words.

## What you get

- **A style card.** One page that names the style: the colours (as exact hex codes), the fonts, how things move on and off screen, how fast it cuts, where everything sits, and the editor's signature moves.
- **An example video.** Up to 20 seconds, brand new words and graphics, made in that style. Not a copy of their video: your topic, their look.

## What you need

- **Claude Code.** That's Claude working right on your computer: the Code tab in the Claude desktop app, or `claude` in a terminal. It comes with a paid Claude plan.
- **A Mac or a Windows PC** (Linux works too).
- **A video whose style you want.** A link or a file.

That's it. Your computer also needs a couple of free video tools (Node.js and ffmpeg, plus yt-dlp if you want to paste links). If they're missing, Claude spots it and walks you through installing them, about 5 minutes, once.

## Get started

Open Claude Code and paste this:

```
Install the copy style skill from https://github.com/jasonc00person/claude-copy-style for me, then check my computer is ready.
```

Claude downloads it, checks your computer, and tells you if anything needs installing. When it says you're all set, give it a video:

```
Copy this style: https://www.youtube.com/watch?v=...
```

Or drag a video file into the chat and say "copy this style". Claude asks what the example should be about (or picks something for your niche), then gets to work. Give it 15 to 30 minutes.

## How it works

1. **Brings the video in.** Downloads it (or reads your file) and takes up to one minute of it to study, the first minute unless you name a part.
2. **Reads it frame by frame.** Claude can't watch video, so it reads it as sheets of stills: every second first, then 12 stills a second through each moment that matters, so it can count exactly how fast things move. It measures the cuts and pulls the real colours.
3. **Writes the style card.** The look, the motion, the rhythm, the layout and up to three signature moves, with real numbers.
4. **Builds the example from scratch** with [HyperFrames](https://github.com/heygen-com/hyperframes), a free open-source tool that turns web pages into video. It checks stills of its own work against the original before it renders, then renders the MP4.

Nothing gets uploaded anywhere. The example never uses the original's footage, words, logos or people: it copies the style, not the content.

Want a tweak? Just say it: "make the text bigger", "use my brand colours", "faster". Claude changes it and renders again.

## What this free version doesn't do

This is a small slice of the full system, on purpose. It copies a style and proves it with one example. It doesn't:

- edit your own videos or put the style on your footage
- save the style as a preset that edits every video you make
- study a whole video (one minute at a time here)
- cut, caption, add sound effects or music, or work inside Premiere, Final Cut, DaVinci Resolve or CapCut

**Want the whole thing?** The full Claude video editor system takes your raw footage all the way to an exported video: the rough cut, captions, graphics in any style you copy, sound effects, music, right inside your editing app. The full copy-style skill in it studies every edit of a video, saves the style as a preset, and uses it on every video you make. It's inside my community, AI Leverage Lab:

**[skool.com/leveragelab](https://www.skool.com/leveragelab/about)**

## Other ways to install

- **Already cloned this folder?** Open Claude Code inside it and the skill is ready. Paste a video.
- **By hand:** copy the folder `.claude/skills/copy-video-style` into `~/.claude/skills/` (on Windows: `C:\Users\<you>\.claude\skills\`). It's then there in every Claude Code session.

## If something goes wrong

Tell Claude what happened. It knows how to fix the usual stuff (a missing tool, a blocked download, a failed render). If a link won't download (Instagram and TikTok sometimes block it), save the video to your computer and drag the file in instead. The full check it runs is `node style.mjs check`.

## Using it in Arena AI Agent Mode (this sandbox)

An adapted edition lives in **`arena/`** and runs here with no desktop and no installs of your own. It prepares Node,
FFmpeg, Chromium, yt-dlp, GSAP and 17 font families inside the sandbox, studies a reference frame by frame, writes a
Style Card (fonts, colours, animation, transitions, editing speed, layout) and renders an original MP4 with HyperFrames —
all offline after setup.

```bash
bash arena/bootstrap.sh            # once per sandbox: prepare + check
```

Read `arena/README.md` for the human guide, `arena/AGENT.md` for the agent playbook, and
`arena/skills/copy-video-style/SKILL.md` for the skill itself. One limit is worth knowing before you start: Arena's
sandbox cannot reach YouTube, TikTok or Instagram, so a link is read with `fetch_page` (title, chapters, transcript) and
the video file itself has to be in the repository (`arena/reference-videos/`). The worked example in
`arena/projects/tutorial-money-explainer/` shows the whole flow, including the measured proof that the copy matches.

The original skill below is unchanged and is still the right thing on your own computer.

## For Claude: installing this skill

1. Download this repo: `git clone --depth 1 https://github.com/jasonc00person/claude-copy-style ~/claude-copy-style` (no git? download `https://github.com/jasonc00person/claude-copy-style/archive/refs/heads/main.zip` and unzip it there).
2. Copy `.claude/skills/copy-video-style` from it to the user's personal skills folder, `~/.claude/skills/copy-video-style`, so it works in every project. Ask first.
3. Read `~/.claude/skills/copy-video-style/SKILL.md` and do its Step 1 (the setup check) right away, in this session.
4. To update later: pull (or download) again and copy the folder over the old one.

## Credits

Made by [Jason Cooperson](https://www.youtube.com/@jasoncooperson). Rendering by [HyperFrames](https://github.com/heygen-com/hyperframes) (Apache 2.0). Downloads by [yt-dlp](https://github.com/yt-dlp/yt-dlp). The code here is MIT licensed. Not affiliated with Anthropic. Copy styles, not content: use what you make on your own videos.
