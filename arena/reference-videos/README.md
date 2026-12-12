# reference-videos/ — сюда кладите видеофайлы монтажа, стиль которого нужно скопировать

**Загрузить прямо в GitHub (эта ветка):**
https://github.com/oskaaavlad-droid/claude-copy-style/upload/arena/a5eed7db-claude-copy-style/arena/reference-videos

**Посмотреть папку в GitHub:**
https://github.com/oskaaavlad-droid/claude-copy-style/tree/arena/a5eed7db-claude-copy-style/arena/reference-videos

**В этом рабочем пространстве (Arena):** `arena/reference-videos/` — просто перетащите файл в чат или в проводник,
либо положите его командой. Путь от корня репозитория: `arena/reference-videos/<имя>.mp4`.

## Важно: репозиторий публичный

`oskaaavlad-droid/claude-copy-style` — **public**. Всё, что вы загрузите в папку, сможет скачать любой.
Поэтому в настройках загрузки GitHub выберите одну из веток ниже — папка в Git исключена из коммита
(правило `reference-videos/*` в `arena/.gitignore`), но файл всё равно останется в истории ветки.

| Вариант | Что сделать | Кто увидит файл |
|---|---|---|
| **A. Приватно (рекомендую)** | GitHub → **Settings → General → Danger zone → Change repository visibility → Private** | никто, кроме вас и Arena (через ваш GitHub-доступ) |
| **B. Публично, но законно** | загрузить, только если это ваш ролик или у вас есть право на него | любой посетитель GitHub |
| **C. Не в Git вообще** | сохранить видео на свой компьютер и открыть этот репозиторий в Claude Code — там работает оригинальный `setup.md` с yt-dlp/файлами | только вы |
| **D. Ссылка (без скачивания)** | YouTube/TikTok/Instagram ссылка: я читаю текст страницы (`fetch_page`), песочница скачать не может | — |

## Как это работает дальше

1. Файл лежит в `arena/reference-videos/` в ветке `arena/a5eed7db-claude-copy-style`.
2. Я делаю `git pull` (или беру файл прямо из рабочего пространства), затем:
   ```bash
   cd arena
   node bin/cs.mjs init projects/<имя-стиля> --shape vertical
   cd projects/<имя-стиля>
   node cs.mjs reference ../../reference-videos/<файл>.mp4 --note "название · автор · главы"
   ```
3. Дальше — покадровый разбор: `cuts`, `sheet`, `frames`, `colors`, `colors-grid`, `inspect`, затем Style Card,
   пример и MP4.

Форматы: mp4, mov, webm, mkv (до 1080p хватает; больше — только дольше грузится). Длина: для анализа по умолчанию берётся
первая минута, `--from 2:10 --seconds 60` — любой другой кусок. Ограничение размера файла в GitHub — 100 МБ на файл;
для более длинных клипов дайте ссылку/кусок или используйте вариант C.

## После загрузки

Напишите в чат одно из:
- «файл загружен: `<имя>.mp4`, стиль называется `<имя-стиля>`» — и я начну разбор;
- или пришлите ссылку на YouTube/Instagram/TikTok плюс загруженный файл — текст страницы я прочту сам.

Механика и ограничения описаны в `arena/README.md` (раздел «What works, and what the sandbox cannot do») и
`arena/AGENT.md` (§1).
