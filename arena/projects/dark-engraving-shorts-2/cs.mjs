#!/usr/bin/env node
// Launcher written by cs.mjs init: runs the Arena edition's tool. The project is the working folder.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
process.chdir(path.dirname(new URL(import.meta.url).pathname));
const r = spawnSync(process.execPath, ["/home/user/claude-copy-style/arena/bin/cs.mjs", ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
