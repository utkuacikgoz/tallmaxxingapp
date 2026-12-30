import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('../../.github/workflows/', import.meta.url);
const workflows = readdirSync(dir).filter((name) => name.endsWith('.yml'));

test('every action is pinned to a full commit SHA', () => {
  // A tag such as @v4 can be moved to new code; the release workflows hold the signing secrets.
  for (const name of workflows) {
    for (const [, ref] of readFileSync(new URL(name, dir), 'utf8').matchAll(/uses:\s*(\S+)/g)) {
      if (ref.startsWith('./')) continue;
      assert.match(ref, /@[0-9a-f]{40}$/, `${name}: ${ref} must be pinned to a commit SHA`);
    }
  }
});

test('every workflow limits its token to reading the repository', () => {
  for (const name of workflows) {
    assert.match(readFileSync(new URL(name, dir), 'utf8'), /^permissions:\n  contents: read$/m, `${name} needs permissions: contents: read`);
  }
});
