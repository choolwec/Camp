import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// One file in the list that the site does not serve stops the service worker installing, so nothing works offline.
test('every precached file is one the Pages workflow publishes', () => {
  const root = new URL('..', import.meta.url).pathname;
  const published = readFileSync(join(root, '.github/workflows/pages.yml'), 'utf8').match(/cp -r (.+) _site\//)[1].split(/\s+/);
  const copy = mkdtempSync(join(tmpdir(), 'precache-'));
  try {
    cpSync(root, copy, { recursive: true, filter: (p) => !/\/(\.git|node_modules)(\/|$)/.test(p) });
    execFileSync('node', [join(copy, 'tools/build-precache.mjs')]);
    const { files } = JSON.parse(readFileSync(join(copy, 'precache.json'), 'utf8'));
    const missing = files.slice(1).filter((f) => !published.includes(f.slice(2).split('/')[0]));
    assert.deepEqual(missing, []);
  } finally { rmSync(copy, { recursive: true, force: true }); }
});
