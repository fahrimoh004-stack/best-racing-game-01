// Cinder Coast Circuit — the hand-in program (Node 22, standard library
// only). It copies this directory's game/ and screenshots/ to /output and
// writes /output/dossier.json with the vendored make.fun library, exactly as
// the bounty asks. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The run is deterministic: the same repository always writes the same
// bytes. It never removes /output itself — only the entries it owns inside
// it, chmod-ing them first if they arrive read-only (the grader mounts
// /output read-only between runs).

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Clear only what this program owns inside out: game/, screenshots/ and
// dossier.json. Anything else in out is left alone, and out itself is never
// removed.
mkdirSync(out, { recursive: true });
for (const owned of ['game', 'screenshots', 'dossier.json']) {
  const target = join(out, owned);
  if (!existsSync(target)) continue;
  const st = lstatSync(target);
  if (!st.isDirectory() && (st.mode & 0o200) === 0) chmodSync(target, 0o600);
  rmSync(target, { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in
// all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(listRefusals(out, caps, err.message).join('\n'));
  process.exitCode = 1;
}

// Every refusal buildDossier would make of `dir` under `caps`, one line
// each, where buildDossier itself stops at the first: a cap with the path
// over it and what was measured, or another rule a file breaks. It reads
// only directory listings and each screenshot's first 8 bytes.
function listRefusals(dir: string, caps: DossierCaps, firstError: string): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  const isDir = (p: string): boolean => {
    try {
      return lstatSync(p).isDirectory();
    } catch {
      return false;
    }
  };
  const list = (p: string, shown: string) => {
    try {
      return readdirSync(p, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  if (!isDir(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    let entries = 0;
    let bytes = 0;
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of list(rel === '' ? gameDir : join(gameDir, rel), `game/${rel}`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
          found.push(`dossier cap: game/${path} is a path of ${n(Buffer.byteLength(path))} bytes (max ${n(caps.game_path_max_bytes ?? 1000)})`);
        }
        entries++;
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) bytes += st.size;
        else found.push(`dossier: game/${path} is a symbolic link or special file`);
      }
    }
    if (entries > (caps.game_max_files ?? 993)) {
      found.push(`dossier cap: game/ has ${n(entries)} files and directories (max ${n(caps.game_max_files ?? 993)})`);
    }
    if (bytes > (caps.game_max_bytes ?? 50331648)) {
      found.push(`dossier cap: game/ is ${n(bytes)} bytes (max ${n(caps.game_max_bytes ?? 50331648)})`);
    }
    const index = join(gameDir, 'index.html');
    if (!existsSync(index) || !lstatSync(index).isFile()) {
      found.push('dossier: game/index.html is missing or not a regular file');
    }
  }

  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = list(shotsDir, 'screenshots/').filter((e) => !e.name.startsWith('.'));
    if (shots.length < 1 || shots.length > (caps.screenshots?.max ?? 4)) {
      found.push(`dossier cap: screenshots/ holds ${n(shots.length)} images (max ${n(caps.screenshots?.max ?? 4)})`);
    }
    for (const s of shots) {
      const p = join(shotsDir, s.name);
      const st = lstatSync(p);
      if (!st.isFile()) {
        found.push(`dossier: screenshots/${s.name} is not a regular file`);
      } else if (st.size > (caps.screenshots?.max_bytes ?? 262144)) {
        found.push(`dossier cap: screenshots/${s.name} is ${n(st.size)} bytes (max ${n(caps.screenshots?.max_bytes ?? 262144)})`);
      }
    }
  }
  if (found.length === 0) found.push(`dossier: ${firstError}`);
  return found;
}
