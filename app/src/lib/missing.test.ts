import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isMissing } from './missing.ts';

describe('isMissing', () => {
  it('knows the codes for a missing table or column', () => {
    for (const code of ['PGRST205', 'PGRST204', '42P01', '42703']) assert.equal(isMissing({ code, message: 'x' }), true);
  });
  it('knows the wording when there is no code', () => {
    assert.equal(isMissing({ message: "Could not find the table 'public.research_notes' in the schema cache" }), true);
    assert.equal(isMissing({ message: 'column deals.company_id does not exist' }), true);
    assert.equal(isMissing({ message: 'relation "public.portfolios" does not exist' }), true);
  });
  it('does not hide real errors', () => {
    assert.equal(isMissing({ code: '42501', message: 'permission denied for table deals' }), false);
    assert.equal(isMissing({ code: '23514', message: 'new row violates check constraint' }), false);
    assert.equal(isMissing({ message: 'Failed to fetch' }), false);
  });
  it('is safe with odd input', () => { assert.equal(isMissing(null), false); assert.equal(isMissing(undefined), false); assert.equal(isMissing('boom'), false); assert.equal(isMissing({}), false); });
});
