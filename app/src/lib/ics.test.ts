import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ics } from './ics.ts';
test('ics has one event with escaped text', () => {
  const out = ics([{ id: 'e1', title: 'Pitch, night; demo', starts_at: '2027-01-07T13:00:00Z', venue: 'Koramangala' }]);
  assert.match(out, /BEGIN:VEVENT[\s\S]*SUMMARY:Pitch\\, night\\; demo/);
  assert.match(out, /DTSTART:20270107T130000Z/);
  assert.equal(out.split('BEGIN:VEVENT').length, 2);
});
