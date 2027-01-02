import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as bank from '../lib/content-bank.js';

const PIDGIN = /\b(dey|wey|abeg|wetin|wahala|sabi|gree|una|abi|no be|e go|like say|well-well|small-small|no vex|gist)\b/i;

test('public content bank is English only', () => {
  for (const [name, lines] of Object.entries(bank)) {
    for (const line of lines) {
      const text = typeof line === 'string' ? line : line.q;
      assert.doesNotMatch(text, PIDGIN, `${name}: ${text}`);
    }
  }
});

test('toast and riddle output strings are English only', () => {
  for (const file of ['lib/toast.js', 'commands/fun.js', 'commands/extra-fun.js', 'lib/v4daily.js']) {
    const src = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    // Classifier/detection regexes may keep Pidgin input phrases; check quoted output lines only.
    for (const line of src.split('\n')) {
      if (line.trim().startsWith('//') || /classify|agreeNo|\/\\b\(|test\(t\)/.test(line)) continue;
      assert.doesNotMatch(line, PIDGIN, `${file}: ${line.trim()}`);
    }
  }
});
