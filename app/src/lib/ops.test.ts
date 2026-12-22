import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { AI_DRAFT, cleanDraft, draftPrompt, GROUPS, MODULES, moduleByKey, toRow, toText, words } from './ops.ts';

const sql = String(readFileSync('../supabase/schema.sql', 'utf8'));   // tests run from app/
const columns = (table: string) => {
  const body = sql.match(new RegExp(`create table public\\.${table} \\(([\\s\\S]*?)\\n\\);`))?.[1];
  assert.ok(body, `no table ${table}`);
  return body!.split('\n').map((l) => l.trim().split(/\s+/)[0]);
};

test('every tool names a real table, real columns and one of the groups', () => {
  assert.equal(new Set(MODULES.map((m) => m.key)).size, MODULES.length);
  for (const m of MODULES) {
    const cols = columns(m.table);
    assert.ok((GROUPS as readonly string[]).includes(m.group), m.key);
    for (const k of [...m.fields.map((f) => f.k), m.heading, ...(m.lines ?? []), m.order[0], ...(m.money ? [m.money] : []), ...(m.status ? [m.status] : [])]) assert.ok(cols.includes(k), `${m.key}: column ${k} is not in ${m.table}`);
  }
});

test('every choice offered is one the database accepts', () => {
  for (const m of MODULES) {
    const body = sql.match(new RegExp(`create table public\\.${m.table} \\(([\\s\\S]*?)\\n\\);`))![1];
    for (const f of m.fields.filter((x) => x.t === 'choice')) {
      const list = body.match(new RegExp(`\\n\\s*${f.k}\\s[^\\n]*check \\(${f.k} in \\(([^)]*)\\)`))?.[1];
      if (list) for (const o of f.o!) assert.ok(list.includes(`'${o}'`), `${m.key}.${f.k}: ${o}`);
    }
  }
});

test('typed boxes become a row, and mistakes are named', () => {
  const moves = moduleByKey('stock-moves')!;
  assert.deepEqual(toRow(moves, { item_id: 'x', kind: 'out', change: '5' }, false).row, { item_id: 'x', kind: 'out', change: -5 });
  assert.match(toRow(moves, { kind: 'in', change: '5' }, false).error!, /Item/);
  assert.match(toRow(moduleByKey('leave')!, { kind: 'sick', starts_on: '2026-13-01', ends_on: '2026-01-02', days: '1' }, false).error!, /From/);
  assert.equal(toRow(moduleByKey('departments')!, { name: 'Ops' }, true).row!.note, '');
  assert.equal(words('full_time'), 'Full time');
  assert.equal(toText({ k: 'done', l: 'Done', t: 'bool' }, true), 'yes');
});

test('dates that the database would refuse are explained first', () => {
  assert.match(toRow(moduleByKey('bills')!, { description: 'x', amount_rupees: '1', due_on: '2020-01-01' }, false).error!, /bill date/);
  assert.match(toRow(moduleByKey('leave')!, { kind: 'sick', starts_on: '2026-01-05', ends_on: '2026-01-04', days: '1' }, false).error!, /before/);
  assert.match(toRow(moduleByKey('leave')!, { kind: 'sick', starts_on: '2026-01-05', ends_on: '2026-01-05', days: '3' }, false).error!, /more days/);
});

test('AI drafts: real text boxes only, nothing about people or pay, and the chat ending is removed', () => {
  for (const [k, field] of Object.entries(AI_DRAFT)) assert.equal(moduleByKey(k)!.fields.find((f) => f.k === field)?.t, field === 'note' || field === 'body' || field === 'agenda' || field === 'mitigation' || field === 'description' ? 'multi' : '', k);
  for (const k of ['employees', 'hr-notes', 'reviews', 'salaries', 'support']) assert.equal(AI_DRAFT[k], undefined);
  assert.match(draftPrompt(moduleByKey('meetings')!, 'Agenda', 'Weekly review'), /Weekly review/);
  assert.equal(cleanDraft('**Plan**\n- one\n\nNext you could ask: more?'), 'Plan\n- one');
});
