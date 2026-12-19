import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inrShort } from './format.ts';

test('inrShort uses Indian units', () => {
  assert.equal(inrShort(950), '₹950');
  assert.equal(inrShort(12400), '₹12.4k');
  assert.equal(inrShort(843000), '₹8.43 L');
  assert.equal(inrShort(12000000), '₹1.20 Cr');
  assert.equal(inrShort(-250000), '−₹2.50 L');
});
