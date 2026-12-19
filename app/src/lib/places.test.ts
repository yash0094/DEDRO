import assert from 'node:assert/strict';
import { test } from 'node:test';
import { km, kmToCity } from './places.ts';

test('km between Bengaluru and Mysuru is about 125', () => { const d = km([12.9716, 77.5946], [12.2958, 76.6394]); assert.ok(d > 120 && d < 135, String(d)); });
test('kmToCity is case-insensitive and null for unknown towns', () => {
  assert.equal(kmToCity([12.9716, 77.5946], 'bengaluru'), 0);
  assert.equal(kmToCity([12.9716, 77.5946], 'Nowhere'), null);
});
