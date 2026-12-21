import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAll } from '../tools/validate-content.mjs';

test('all content files match the contract', () => {
  assert.deepEqual(validateAll(), []);
});
