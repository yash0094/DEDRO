import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archiveDate } from './archive.ts';
test('a date is never shown more exactly than it is known', () => { assert.equal(archiveDate('2023-05-10', 'day'), '10 May 2023'); assert.equal(archiveDate('2023-05-01', 'month'), 'May 2023'); assert.equal(archiveDate('2023-01-01', 'year'), '2023'); });
