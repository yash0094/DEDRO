import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fileName, filterNotes, folderNames, kindLabel, noteText, TEMPLATES } from './notes.ts';

const n = (o: object) => ({ title: 'Orbit thesis', body: 'Strong margins', kind: 'thesis', folder: 'Mobility', symbol: 'ORBT', ...o });
describe('notes', () => {
  const list = [n({}), n({ title: 'Weekly journal', body: 'Sold nothing', kind: 'journal', folder: '', symbol: null }), n({ title: 'Atlas report', kind: 'report', folder: 'Energy', symbol: 'ATLS', body: 'Battery costs fall' })];
  it('filters by kind', () => assert.equal(filterNotes(list, { kind: 'journal', folder: '', text: '' }).length, 1));
  it('filters by folder', () => assert.deepEqual(filterNotes(list, { kind: 'all', folder: 'Energy', text: '' }).map((x) => x.title), ['Atlas report']));
  it('searches title, body and symbol without caring about case', () => {
    assert.equal(filterNotes(list, { kind: 'all', folder: '', text: 'BATTERY' }).length, 1);
    assert.equal(filterNotes(list, { kind: 'all', folder: '', text: 'orbt' }).length, 1);
    assert.equal(filterNotes(list, { kind: 'all', folder: '', text: 'journal' }).length, 1);
  });
  it('no filter returns everything', () => assert.equal(filterNotes(list, { kind: 'all', folder: '', text: '  ' }).length, 3));
  it('lists folders once, sorted, without blanks', () => assert.deepEqual(folderNames(list), ['Energy', 'Mobility']));
  it('every kind has a template, and a plain note starts empty', () => { assert.equal(TEMPLATES.note, ''); for (const k of ['thesis', 'report', 'journal'] as const) assert.ok(TEMPLATES[k].length > 20); });
  it('labels kinds', () => { assert.equal(kindLabel('thesis'), 'Thesis'); assert.equal(kindLabel('zzz'), 'Note'); });
  it('turns a note into text', () => assert.match(noteText(n({})), /^Orbit thesis\nThesis · Mobility · ORBT\n\nStrong margins$/));
  it('makes a safe file name', () => {
    assert.equal(fileName('Q3: "Orbit" / notes?'), 'Q3 Orbit  notes.txt');
    assert.equal(fileName('///'), 'note.txt');
    assert.ok(!fileName('../../etc/passwd').includes('/'));
  });
});
