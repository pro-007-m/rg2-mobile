import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { CHECHNEV_LETTERS, DEFAULT_MNEMONICS, getMnemonic, validateOverride } from '../data/blind/words.mjs';

test('all ordered pairs have an immutable and stable exact-prefix mnemonic', async () => {
  const { azbuka } = JSON.parse(await readFile(new URL('../data/trainer-data.json', import.meta.url), 'utf8'));
  const actualLetters = new Set(Object.values(azbuka.mainEdge).map(index => azbuka.alphabets.maxim[index]));
  assert.deepEqual(new Set(CHECHNEV_LETTERS), actualLetters);
  assert.equal(Object.keys(DEFAULT_MNEMONICS).length, 24 * 24);
  assert.ok(Object.isFrozen(DEFAULT_MNEMONICS));
  assert.ok(Object.values(DEFAULT_MNEMONICS).filter(entry => !entry.coined).length > 250);
  for (const first of CHECHNEV_LETTERS) {
    for (const second of CHECHNEV_LETTERS) {
      const pair = first + second;
      const entry = getMnemonic(pair);
      assert.equal(entry.pair, pair);
      assert.equal(entry.word.slice(0, 2).toUpperCase(), pair);
      assert.equal(validateOverride(pair, entry.word).valid, true);
      assert.ok(Object.isFrozen(entry));
      assert.equal(getMnemonic(pair.toLowerCase()), entry);
      if (entry.coined) assert.ok(entry.hint && entry.word.length <= 6);
    }
  }
});

test('accepted examples and hard prefixes keep the approved images', () => {
  assert.equal(getMnemonic('КР').word, 'крапива');
  assert.equal(getMnemonic('ЖЁ').word, 'жёлудь');
  assert.equal(getMnemonic('ЖЖ').word, 'жжётся');
  assert.deepEqual(getMnemonic('ЖЯ'), { pair: 'ЖЯ', word: 'Жяпа', hint: 'жаба с якорем', coined: true });
  assert.notEqual(getMnemonic('КР').word, getMnemonic('РК').word);
  assert.equal(getMnemonic('ЭК').word, 'экран');
  assert.equal(getMnemonic('Э'), null);
});

test('overrides accept one word with exact initial letters including Ё', () => {
  assert.deepEqual(validateOverride(' жё ', ' Же\u0308лтый '), {
    valid: true, word: 'Жёлтый', error: '',
  });
  assert.equal(validateOverride('ЖЁ', 'желтый').valid, false);
  assert.equal(validateOverride('ЖЕ', 'жёлтый').valid, false);
  assert.equal(validateOverride('КР', 'Кр асный').valid, false);
  assert.equal(validateOverride('КР', 'Крasный').valid, false);
  assert.equal(getMnemonic('ЖЁ', { ЖЁ: 'жёлтый' }).word, 'жёлтый');
  assert.equal(getMnemonic('КР', new Map([['КР', 'крекер']])).word, 'крекер');
  assert.equal(getMnemonic('КР', Object.create({ КР: 'крекер' })).word, 'крапива');
});

test('invalid overrides fall back to the default and reserve the parity token', () => {
  assert.equal(validateOverride('ЭК', ' ЭКВАТОР ').valid, false);
  assert.equal(getMnemonic('ЭК', { ЭК: 'экватор' }).word, 'экран');
  assert.equal(getMnemonic('ЖЁ', { ЖЁ: 'железо' }).word, 'жёлудь');
  assert.equal(getMnemonic('xy'), null);
  assert.equal(getMnemonic('ЩА'), null);
});
