import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('../../apps/mobile/fastlane/metadata/en-US/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dir), 'utf8').trim();
const words = (text) => text.toLowerCase().match(/[a-z]+/g) ?? [];

test('App Store fields fit their limits', () => {
  for (const [file, limit] of [['name.txt', 30], ['subtitle.txt', 30], ['keywords.txt', 100], ['promotional_text.txt', 170], ['description.txt', 4000], ['release_notes.txt', 4000]]) {
    const length = [...read(file)].length;
    assert.ok(length > 0 && length <= limit, `${file} is ${length} characters (limit ${limit})`);
  }
});

test('keywords add only new words', () => {
  const keywords = read('keywords.txt');
  assert.doesNotMatch(keywords, /\s/, 'no spaces in the keyword field');
  const list = keywords.split(',');
  assert.equal(new Set(list).size, list.length, 'no duplicate keywords');
  const indexed = new Set([...words(read('name.txt')), ...words(read('subtitle.txt'))]);
  for (const keyword of list) assert.ok(!indexed.has(keyword), `"${keyword}" is already in the name or subtitle`);
  for (const waste of ['app', 'free', 'health', 'fitness', 'tallsoon']) assert.ok(!list.includes(waste), `"${waste}" wastes keyword space`);
});

test('listing never promises a free trial', () => {
  for (const file of ['description.txt', 'promotional_text.txt', 'release_notes.txt', 'subtitle.txt']) {
    assert.doesNotMatch(read(file), /\btrial\b/i, `${file} mentions a trial`);
  }
});

test('screenshots are 6.9-inch iPhone PNGs, 3 to 10 of them', async () => {
  const { readdirSync } = await import('node:fs');
  const shots = new URL('../../apps/mobile/fastlane/screenshots/en-US/', import.meta.url);
  const files = readdirSync(shots).filter((name) => name.endsWith('.png')).sort();
  assert.ok(files.length >= 3 && files.length <= 10, `${files.length} screenshots`);
  for (const name of files) {
    const header = readFileSync(new URL(name, shots));
    assert.equal(header.toString('ascii', 12, 16), 'IHDR', `${name} is not a PNG`);
    assert.deepEqual([header.readUInt32BE(16), header.readUInt32BE(20)], [1320, 2868], `${name} must be 1320 x 2868`);
  }
});

test('the listing lane hands deliver absolute paths', () => {
  // Fastfile code runs in fastlane/ but actions run from its parent, so a relative
  // __dir__ path makes deliver find no text or screenshots and still report success.
  const fastfile = readFileSync(new URL('../../apps/mobile/fastlane/Fastfile', import.meta.url), 'utf8');
  const lane = fastfile.slice(fastfile.indexOf('lane :metadata'));
  assert.match(lane, /File\.expand_path\(__dir__\)/);
  assert.doesNotMatch(lane, /(metadata|screenshots)_path: File\.join\(__dir__/);
});
