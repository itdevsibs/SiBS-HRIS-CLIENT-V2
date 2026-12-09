import { readFileSync, statSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

export function verifyDist(directory = 'dist', releaseId = process.env.HRIS_BUILD_ID) {
  const root = resolve(directory);
  const manifest = JSON.parse(readFileSync(resolve(root, '.vite/manifest.json'), 'utf8'));
  const checked = new Set();
  function checkFile(file) {
    if (typeof file !== 'string' || !file) throw new Error('Invalid asset path in build');
    const path = resolve(root, file);
    const rel = relative(root, path);
    if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`Asset outside dist: ${file}`);
    if (!statSync(path).isFile()) throw new Error(`Not a build file: ${file}`);
    checked.add(file);
  }
  if (!Object.values(manifest).some(entry => entry.isEntry)) throw new Error('No Vite entry in manifest');
  for (const [key, entry] of Object.entries(manifest)) {
    checkFile(entry.file);
    if (releaseId && /\.(?:js|css)$/.test(entry.file) && !entry.file.startsWith(`assets/releases/${releaseId}/`)) {
      throw new Error(`Generated chunk outside release namespace: ${entry.file}`);
    }
    for (const file of [...(entry.css || []), ...(entry.assets || [])]) {
      checkFile(file);
      if (releaseId && /\.(?:js|css)$/.test(file) && !file.startsWith(`assets/releases/${releaseId}/`)) {
        throw new Error(`Generated chunk outside release namespace: ${file}`);
      }
    }
    for (const dependency of [...(entry.imports || []), ...(entry.dynamicImports || [])]) {
      if (!Object.hasOwn(manifest, dependency)) throw new Error(`Missing manifest dependency: ${key} -> ${dependency}`);
    }
  }
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const entryAssets = [...html.matchAll(/\b(?:src|href)=["']\/?(assets\/[^"'?#]+)["']/g)].map(match => match[1]);
  if (!entryAssets.some(file => file.endsWith('.js'))) throw new Error('No JavaScript entry in index.html');
  for (const file of entryAssets) checkFile(file);
  for (const entry of Object.values(manifest).filter(entry => entry.isEntry)) {
    if (!entryAssets.includes(entry.file)) throw new Error(`Entry not referenced in index.html: ${entry.file}`);
  }
  return checked.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(`[build] Verified ${verifyDist(process.argv[2])} production assets`);
}
