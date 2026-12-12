# tests/fixtures/reference-sample.mp4

A 9-second, 1080×1920, 30 fps reference built with FFmpeg for the smoke test and the tutorial. It contains no
third-party content: four cards drawn from FFmpeg filters and the vendored fonts.

| Segment | Time | What it is | What it exercises |
|---|---|---|---|
| 1 | 0.0–2.4 s | dark warm canvas `#2E2320`, headline "WHY 90pct FAIL" + a yellow kicker that appears 0.4 s in | type, an element appearing inside a shot |
| 2 | 2.4–4.6 s | full yellow card `#F2D13C`, a 440 px number "720" + caption | a hard cut that flips the whole palette, a number card |
| 3 | 4.6–7.0 s | dark card `#141414`, a rounded panel with three rows | a panel, a list, a third distinct background |
| 4 | 7.0–9.0 s | back to the warm canvas, one word at 200 px, a slow 10 % zoom | a punch-in instead of a cut |

Rebuild it (the exact recipe; run from `arena/`):

```bash
FF=.vendor/bin/ffmpeg
export FONTCONFIG_FILE="$PWD/.vendor/fontconfig.xml"
T=$(mktemp -d); cd "$T"
$FF -v error -y -f lavfi -i "color=c=#2E2320:s=1080x1920:d=2.4" -vf "drawtext=font='Inter':text='WHY 90pct':fontsize=140:fontcolor=#F4F4F2:x=(w-text_w)/2:y=720,drawtext=font='Inter':text='FAIL':fontsize=140:fontcolor=#F2D13C:x=(w-text_w)/2:y=900,drawtext=font='Inter':text='MONEY MOVES':fontsize=42:fontcolor=#F2D13C:x=(w-text_w)/2:y=1140:enable='gte(t,0.4)'" -r 30 -c:v libx264 -crf 16 -pix_fmt yuv420p s1.mp4
$FF -v error -y -f lavfi -i "color=c=#F2D13C:s=1080x1920:d=2.2" -vf "drawtext=font='Inter':text='720':fontsize=440:fontcolor=#141414:x=(w-text_w)/2:y=700,drawtext=font='Inter':text='STILLS TO READ':fontsize=44:fontcolor=#141414:x=(w-text_w)/2:y=1230" -r 30 -c:v libx264 -crf 16 -pix_fmt yuv420p s2.mp4
$FF -v error -y -f lavfi -i "color=c=#141414:s=1080x1920:d=2.4" -vf "drawbox=x=90:y=640:w=900:h=270:color=#1E1E1E:t=fill,drawtext=font='Inter':text='PASTE A VIDEO':fontsize=56:fontcolor=#F4F4F2:x=140:y=690,drawtext=font='Inter':text='READ THE STYLE':fontsize=56:fontcolor=#F4F4F2:x=140:y=790,drawtext=font='Inter':text='MAKE IT NEW':fontsize=56:fontcolor=#F4F4F2:x=140:y=890" -r 30 -c:v libx264 -crf 16 -pix_fmt yuv420p s3.mp4
$FF -v error -y -f lavfi -i "color=c=#2E2320:s=1080x1920:d=2" -vf "drawtext=font='League Gothic':text='THE STYLE':fontsize=200:fontcolor=#F4F4F2:x=(w-text_w)/2:y=840,zoompan=z='min(zoom+0.0025,1.10)':d=2:s=1080x1920:fps=30" -t 2 -r 30 -c:v libx264 -crf 16 -pix_fmt yuv420p s4.mp4
printf "file 's1.mp4'\nfile 's2.mp4'\nfile 's3.mp4'\nfile 's4.mp4'\n" > list.txt
$FF -v error -y -f concat -safe 0 -i list.txt -c copy "$OLDPWD/tests/fixtures/reference-sample.mp4"
```

Notes: `%` must be escaped as `%%` or avoided (drawtext expansion); `zoompan` with `s=` sets its own output size and
ignores an earlier scale, so it is applied to a same-size source with `-t`.
