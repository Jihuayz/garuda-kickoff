// main.ts — bangun dossier make.fun dari game/ + screenshots/.
// Node 22, stdlib saja. Jalankan: MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function startsWith(bytes: Buffer, magic: number[]): boolean {
  return bytes.length >= magic.length && magic.every((b, i) => bytes[i] === b);
}

// Periksa sendiri isi direktori output terhadap caps gate, supaya bila
// buildDossier menolak, laporan penolakannya menyebut alasan yang jelas.
export function dossierRefusals(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    problems.push('game/: no such directory');
    return problems;
  }
  let entries = 0;
  let totalBytes = 0;
  const walk = (rel: string) => {
    let names: string[];
    try {
      names = readdirSync(rel === '' ? gameDir : join(gameDir, rel));
    } catch (err) {
      problems.push(`game/${rel}: cannot be read (${(err as Error).message})`);
      return;
    }
    for (const name of names) {
      const path = rel === '' ? name : `${rel}/${name}`;
      entries++;
      if (entries > 993) problems.push('game/: holds more than 993 files and directories (game_max_files)');
      if (Buffer.byteLength(path, 'utf8') > GAME_PATH_MAX_BYTES) {
        problems.push(`game/${path}: path over ${GAME_PATH_MAX_BYTES} bytes (game_path_max_bytes)`);
      }
      const full = join(gameDir, path);
      let st;
      try {
        st = lstatSync(full);
      } catch {
        problems.push(`game/${path}: cannot be read`);
        continue;
      }
      if (!st.isFile() && !st.isDirectory()) {
        problems.push(`game/${path}: a symbolic link or special file`);
        continue;
      }
      if (st.isDirectory()) {
        walk(path);
      } else {
        totalBytes += st.size;
        if (totalBytes > 50331648) problems.push('game/: files over 50331648 bytes (game_max_bytes)');
      }
    }
  };
  walk('');

  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    problems.push('game/index.html: no such file');
  } else if (statSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html: over ${INDEX_HTML_MAX_BYTES} bytes`);
  }

  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/: no such directory');
  } else {
    const images = readdirSync(shotsDir).filter((n) => !n.startsWith('.'));
    if (images.length === 0) problems.push('screenshots/: holds no image');
    if (images.length > 4) problems.push(`screenshots/: holds ${images.length} images, over the 4 allowed`);
    for (const name of images) {
      const full = join(shotsDir, name);
      if (!statSync(full).isFile()) {
        problems.push(`screenshots/${name}: not a file`);
        continue;
      }
      if (!IMAGE_NAME.test(name)) problems.push(`screenshots/${name}: invalid image name`);
      const bytes = readFileSync(full);
      if (bytes.length > 262144) problems.push(`screenshots/${name}: ${bytes.length} bytes, over 262144`);
      const isPng = startsWith(bytes, PNG_MAGIC);
      const isJpeg = startsWith(bytes, JPEG_MAGIC);
      if (!isPng && !isJpeg) problems.push(`screenshots/${name}: neither PNG nor JPEG`);
    }
  }
  void DOSSIER_MAX_BYTES;
  void DOSSIER_MAX_IMAGES;
  return problems;
}

export function refusalReport(refusals: string[]): string {
  if (refusals.length === 0) return 'dossier: no refusals';
  return ['dossier refused:', ...refusals.map((r) => `  - ${r}`)].join('\n');
}

function main(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  const shots = join(here, 'screenshots');
  if (existsSync(shots)) cpSync(shots, join(out, 'screenshots'), { recursive: true });

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(out, caps);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(refusalReport(dossierRefusals(out)));
      console.error(`dossier error: ${err.message}`);
    } else {
      console.error(`dossier error: ${(err as Error).message}`);
    }
    process.exitCode = 1;
    return;
  }
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier written: ${join(out, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
