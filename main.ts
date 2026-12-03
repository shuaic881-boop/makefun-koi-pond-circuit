// Koi Pond Circuit entry point (Node 22, standard library only).
// The game itself is plain static files under game/ (game/index.html plus
// its modules, no library, no network request) and screenshots/ holds 3 or 4
// real renders of it. This program hands the entry in: it copies game/ and
// screenshots/ beside this file into the output directory and writes
// output/dossier.json, the summary the judge reads, using the vendored
// make.fun library. When a cap refuses the entry, it prints every problem
// it can find (instead of only the first one the library stops at) and
// exits non-zero, so a local run shows the whole list before submitting.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(rootDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) {
  cpSync(join(rootDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(describeProblems(outputDir, caps, error));
  process.exitCode = 1;
}

// ---- what is wrong with this entry, in plain lines ----

/** One directory's entries (files and folders), or an empty list when it cannot be read. */
function listEntries(dir: string) {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

/**
 * Every problem this entry has under `caps`, one line each: a cap broken
 * (with the path over it and what was measured) or another rule a file
 * breaks. It walks game/ the way buildDossier does and reads only the
 * first 8 bytes of each screenshot, so it stays cheap.
 */
function describeProblems(dir: string, caps: DossierCaps, cause: Error): string {
  const problems: string[] = [];
  const pretty = (value: number): string => value.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let gameIsDir = false;
  try {
    gameIsDir = lstatSync(gameDir).isDirectory();
  } catch {
    gameIsDir = false;
  }
  if (!gameIsDir) {
    problems.push('dossier: game/ is missing or not a directory (it holds the static game files, its index.html at its root)');
  } else {
    const files: { rel: string; bytes: number }[] = [];
    let entries = 0;
    const todo: string[] = [''];
    while (todo.length > 0) {
      const rel = todo.pop()!;
      for (const entry of listEntries(rel === '' ? gameDir : join(gameDir, rel))) {
        const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(relPath) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          problems.push(`dossier cap: game/${relPath} is a path of ${pretty(Buffer.byteLength(relPath))} bytes (max ${pretty(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
        }
        entries += 1;
        const full = join(gameDir, relPath);
        const stat = lstatSync(full);
        if (stat.isDirectory()) todo.push(relPath);
        else if (stat.isFile()) files.push({ rel: relPath, bytes: stat.size });
        else problems.push(`dossier: game/${relPath} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
    if (entries > caps.game_max_files) {
      problems.push(`dossier cap: game/ has ${pretty(entries)} files and directories (max ${pretty(caps.game_max_files)})`);
    }
    const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
    if (totalBytes > caps.game_max_bytes) {
      const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((file) => `game/${file.rel} (${pretty(file.bytes)} bytes)`);
      problems.push(`dossier cap: game/'s files come to ${pretty(totalBytes)} bytes (max ${pretty(caps.game_max_bytes)}); the largest: ${biggest.join(', ')}`);
    }
    const index = files.find((file) => file.rel === 'index.html');
    if (index === undefined) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${pretty(index.bytes)} bytes (max ${pretty(INDEX_HTML_MAX_BYTES)})`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shotsIsDir = false;
  try {
    shotsIsDir = lstatSync(shotsDir).isDirectory();
  } catch {
    shotsIsDir = false;
  }
  if (!shotsIsDir) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = listEntries(shotsDir)
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${pretty(shots.length)} files (max ${pretty(maxShots)}): ${shots.join(', ')}`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const size = lstatSync(path).size;
      if (size > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${pretty(size)} bytes (max ${pretty(maxShotBytes)})`);
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }

  if (problems.length === 0) return `main.ts: no dossier.json written: ${cause.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${cause.message})`,
  ].join('\n');
}
