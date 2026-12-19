// Pre-builds public/AquaMind-VSCode-Project.zip so static hosts (Cloudflare Pages) can serve it.
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { VSCODE_BUNDLE_EXTRAS } from '../src/data/vscodeBundleExtras.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const FILES = ['.env.example', '.gitignore', 'index.html', 'metadata.json', 'package.json', 'server.ts', 'tsconfig.json', 'vite.config.ts'];
const DIRS = ['src', 'server', 'functions', 'scripts'];
const prefix = 'aquamind';
const zip = new JSZip();

function walk(rel: string) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const child = path.posix.join(rel, e.name);
    if (e.isDirectory()) walk(child);
    else if (e.isFile()) zip.file(`${prefix}/${child}`, fs.readFileSync(path.join(ROOT, child)));
  }
}

for (const f of FILES) {
  const abs = path.join(ROOT, f);
  if (fs.existsSync(abs)) zip.file(`${prefix}/${f}`, fs.readFileSync(abs));
}
DIRS.forEach(walk);
for (const x of VSCODE_BUNDLE_EXTRAS) zip.file(`${prefix}/${x.path}`, x.content);

const out = path.join(ROOT, 'public', 'AquaMind-VSCode-Project.zip');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log('Wrote', out);
