import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canUse, choose, contrast, EMPTY_PREFS, intensityFor, newer, readPrefs, restore, universeById, UNIVERSES } from './universes.ts';

test('fifteen universes, each with its own look', () => {
  assert.equal(UNIVERSES.length, 15);
  for (const k of ['id', 'name', 'accent', 'bg'] as const) assert.equal(new Set(UNIVERSES.map((x) => x[k])).size, 15, k);
  assert.equal(new Set(UNIVERSES.map((x) => `${x.effects.join()}|${x.speed}|${x.stars}`)).size, 15, 'movement');
  assert.ok(UNIVERSES.every((x) => x.effects.length >= 2 && x.about.length > 20));
});

test('words stay readable in every universe', () => {
  for (const x of UNIVERSES) {
    for (const back of [x.bg, x.nav, x.surface, x.surface2]) {
      for (const [name, ink] of [['ink', '#F5F6F8'], ['muted', x.muted], ['faint', x.faint], ['bright', x.bright]]) assert.ok(contrast(ink, back) >= 4.5, `${x.id}: ${name} on ${back} is ${contrast(ink, back).toFixed(2)}`);
    }
    assert.ok(contrast(x.onAccent, x.accent) >= 4.5, `${x.id}: button text ${contrast(x.onAccent, x.accent).toFixed(2)}`);
  }
});

test('choices are kept per mode, can be taken back, and damaged values are ignored', () => {
  let p = choose(EMPTY_PREFS, ['user'], 'aurora', 1);
  p = choose(p, ['investor'], 'obsidian', 2);
  assert.deepEqual(p.byMode, { user: 'aurora', investor: 'obsidian' });
  assert.deepEqual(restore(p, 3).byMode, { user: 'aurora' });
  assert.deepEqual(choose(p, ['user', 'investor', 'founder'], null, 4).byMode, {});
  assert.deepEqual(readPrefs('{"byMode":{"user":"nope","founder":"quantum"},"level":"x","at":"y"}'), { at: 0, level: 'full', byMode: { founder: 'quantum' }, previous: null });
  assert.equal(readPrefs('{broken'), EMPTY_PREFS);
  assert.equal(newer(p, EMPTY_PREFS), p);
  assert.equal(newer(EMPTY_PREFS, p), p);
});

test('all are free today, and busy screens get a quieter sky', () => {
  assert.ok(UNIVERSES.every((x) => canUse(x, 'free')));
  assert.ok(!canUse({ ...universeById('pearl')!, tier: 'premium' }, 'free'));
  assert.ok(intensityFor('/intel') > intensityFor('/ws/bills'));
});
