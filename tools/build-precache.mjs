// Writes precache.json: every file the app needs offline, plus a version hash that changes when any file changes.
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const SKIP = /^(\.git|node_modules|tests|tools|supabase|SPEC\.md|README\.md|DEPLOY\.md|package\.json|sw\.js|register|precache\.json|vercel\.json)/;
const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f), rel = relative(root, p);
    if (SKIP.test(rel) || /^\./.test(f)) continue;
    statSync(p).isDirectory() ? walk(p) : files.push('./' + rel);
  }
})(root);
files.sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(root, f)));
const version = hash.digest('hex').slice(0, 10);
const sw = join(root, 'sw.js');
writeFileSync(sw, readFileSync(sw, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`));
writeFileSync(join(root, 'precache.json'), JSON.stringify({ version, files: ['./', ...files] }, null, 2));
console.log(`precache: ${files.length} files, version ${version}`);
