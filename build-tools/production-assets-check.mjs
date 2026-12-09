import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isChunkLoadError, requestChunkReload, loadRouteWithRecovery, installChunkRecovery } from '../src/lib/utils/routeChunkRecovery.js';
import { verifyDist } from './verify-dist.mjs';

const chunkError = new TypeError('Failed to fetch dynamically imported module: https://example.test/assets/ApplicantLeadsPage-old.js');
function browserFixture() {
  const values = new Map();
  const navigations = [];
  const handlers = new Map();
  return {
    location: { href: 'https://example.test/insights/timekeeping?view=hr-reports#section', replace: url => navigations.push(url) },
    navigator: { onLine: true },
    history: { state: { index: 1 }, replaceState: (_state, _title, url) => navigations.push(url) },
    sessionStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    addEventListener: (name, handler) => handlers.set(name, handler),
    navigations, handlers, reloads: () => navigations.length,
  };
}
test('recognizes browser chunk errors, not ordinary render errors', () => {
  assert.equal(isChunkLoadError(chunkError), true);
  assert.equal(isChunkLoadError(new Error('Unable to preload CSS')), true);
  assert.equal(isChunkLoadError(new TypeError('Cannot read properties of undefined')), false);
});
test('reload is bounded across all workspaces and preserves route parameters', () => {
  const browser = browserFixture();
  assert.equal(requestChunkReload(chunkError, browser, 100), true);
  const recovered = new URL(browser.navigations[0]);
  assert.equal(recovered.pathname, '/insights/timekeeping');
  assert.equal(recovered.searchParams.get('view'), 'hr-reports');
  assert.equal(recovered.searchParams.get('_sibs_reload'), '100');
  assert.equal(recovered.hash, '#section');
  assert.equal(requestChunkReload(chunkError, browser, 101), false);
  browser.location.href = 'https://example.test/recruitment/talent-pool';
  assert.equal(requestChunkReload(chunkError, browser, 102), false);
  assert.equal(requestChunkReload(chunkError, browser, 300101), true);
  assert.equal(browser.reloads(), 2);
});
test('startup removes only the recovery marker and handles nested Vite preload errors', () => {
  const browser = browserFixture();
  browser.location.href = 'https://example.test/insights/timekeeping?view=hr-reports&_sibs_reload=100#section';
  installChunkRecovery(browser);
  assert.equal(browser.navigations[0], 'https://example.test/insights/timekeeping?view=hr-reports#section');
  browser.handlers.get('vite:preloadError')({ payload: chunkError });
  assert.equal(browser.reloads(), 2);
  browser.handlers.get('vite:preloadError')({ payload: chunkError });
  assert.equal(browser.reloads(), 2);
});
test('does not reload for offline, application error, or blocked storage', () => {
  const browser = browserFixture();
  assert.equal(requestChunkReload(new Error('render error'), browser), false);
  browser.navigator.onLine = false;
  assert.equal(requestChunkReload(chunkError, browser), false);
  browser.navigator.onLine = true;
  browser.sessionStorage.setItem = () => { throw new Error('blocked'); };
  assert.equal(requestChunkReload(chunkError, browser), false);
  assert.equal(browser.reloads(), 0);
});
test('returns successful imports and preserves original errors', async () => {
  const module = { default: () => null };
  assert.equal(await loadRouteWithRecovery(async () => module), module);
  await assert.rejects(loadRouteWithRecovery(async () => { throw chunkError; }), error => error === chunkError);
});
function fixture(fn) {
  const root = mkdtempSync(join(tmpdir(), 'sibs-dist-'));
  try {
    mkdirSync(join(root, 'assets')); mkdirSync(join(root, '.vite'));
    const manifest = { 'index.html': { file: 'assets/main.js', isEntry: true, dynamicImports: ['route'] }, route: { file: 'assets/ApplicantLeadsPage.js', imports: ['shared'] }, shared: { file: 'assets/PaginationTable.js' } };
    for (const entry of Object.values(manifest)) writeFileSync(join(root, entry.file), '// fixture');
    writeFileSync(join(root, 'index.html'), '<script type="module" src="/assets/main.js"></script>');
    const save = () => writeFileSync(join(root, '.vite/manifest.json'), JSON.stringify(manifest));
    save(); fn(root, manifest, save);
  } finally { rmSync(root, { recursive: true, force: true }); }
}
test('validates entry, dynamic route and shared chunk', () => fixture(root => assert.equal(verifyDist(root, ''), 3)));
test('rejects missing shared chunk on disk', () => fixture(root => {
  unlinkSync(join(root, 'assets/PaginationTable.js'));
  assert.throws(() => verifyDist(root, ''), /PaginationTable/);
}));
test('rejects missing manifest dependency', () => fixture((root, manifest, save) => {
  delete manifest.shared; save(); assert.throws(() => verifyDist(root, ''), /Missing manifest dependency/);
}));
test('rejects stale entry document', () => fixture(root => {
  writeFileSync(join(root, 'index.html'), '<script type="module" src="/assets/old.js"></script>');
  assert.throws(() => verifyDist(root, ''), /old.js/);
}));

test('rejects legacy generated JS paths when a release namespace is required', () => fixture(root => {
  assert.throws(() => verifyDist(root, 'release-test'), /outside release namespace/);
}));
