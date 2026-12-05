import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=source.indexOf('function formatDateEntry(');
const end=source.indexOf('function hairLengthField(',start);
assert.ok(start>=0&&end>start,'Expected shared date input helpers in app.js');
const context=vm.createContext({esc:(value)=>String(value??'')});
vm.runInContext(source.slice(start,end),context);

test('date input displays and parses DD MM YYYY while preserving ISO values',()=>{
  assert.equal(context.formatDateEntry('2024-02-29'),'29 02 2024');
  assert.equal(context.parseDateEntry('29 02 2024'),'2024-02-29');
  assert.equal(context.parseDateEntry(''),'');
});

test('date input rejects malformed and impossible calendar dates',()=>{
  assert.equal(context.parseDateEntry('2024-02-29'),null);
  assert.equal(context.parseDateEntry('31 02 2024'),null);
  assert.equal(context.parseDateEntry('29 02 2023'),null);
});

test('date input renders a single manual field with a calendar trigger',()=>{
  const markup=context.dateEntryMarkup('form-date','date','2024-02-29');
  assert.match(markup,/type="text"[^>]+placeholder="DD MM YYYY"/);
  assert.match(markup,/class="date-entry-trigger" aria-label="Choose date from calendar"/);
  assert.match(markup,/class="date-entry-picker" type="date"[^>]+value="2024-02-29"/);
});
