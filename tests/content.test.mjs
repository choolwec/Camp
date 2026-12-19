import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAll } from '../tools/validate-content.mjs';
import { generateCodes } from '../src/lib/teamcode.js';
import { readFileSync } from 'node:fs';

test('all content files match the contract', () => {
  assert.deepEqual(validateAll(), []);
});

test('team codes can be generated for the real teams', () => {
  const camp = JSON.parse(readFileSync(new URL('../src/content/camp.json', import.meta.url)));
  const codes = generateCodes(camp.teamCodeSeed, camp.teams.map((t) => t.id), camp.codesPerTeam);
  assert.equal(codes.length, camp.teams.length * camp.codesPerTeam);
  assert.ok(camp.teams.length * camp.codesPerTeam >= 35, 'at least 35 cards for 35 campers');
});
