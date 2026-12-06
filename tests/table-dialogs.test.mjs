import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=source.indexOf('function openTableRowDialog(');
const end=source.indexOf('function showNotificationDialog(',start);
assert.ok(start>=0&&end>start,'Expected table record dialog helper in app.js');

test('table record dialogs render long row actions as wrapping buttons',()=>{
  const headers=[{innerText:'Bill no.'},{innerText:'Status'},{innerText:''}];
  const button=(label,isPanelLink=false,inSearchableSelect=false)=>({
    className:isPanelLink?'panel-link':'icon-action',
    classList:{contains:(name)=>isPanelLink&&name==='panel-link'},
    textContent:'',
    title:label,
    getAttribute:(name)=>name==='aria-label'?label:null,
    closest:(selector)=>selector==='.searchable-select-wrapper'&&inSearchableSelect?{}:null,
    click:()=>{}
  });
  const cells=[
    {innerText:'MSB-1002',querySelectorAll:()=>[button('View bill',true)],querySelector:()=>null},
    {innerText:'Confirmed',querySelectorAll:()=>[
      button('Confirmed',false,true),
      button('Search',false,true),
      button('Booked',false,true),
      button('Arrived',false,true)
    ],querySelector:()=>({selectedOptions:[{textContent:'Confirmed'}]})},
    {innerText:'',querySelectorAll:()=>[button('Print bill'),button('Share with customer on WhatsApp'),button('Record payment'),button('Refund or cancel bill')],querySelector:()=>null}
  ];
  const table={querySelectorAll:()=>headers};
  const row={hasAttribute:()=>false,closest:()=>table,cells};
  const root={
    innerHTML:'',
    querySelector:()=>({addEventListener:()=>{}}),
    querySelectorAll:()=>[]
  };
  const context=vm.createContext({
    document:{querySelector:()=>root},
    closeModal:()=>{},
    esc:(value)=>String(value??'')
  });
  vm.runInContext(source.slice(start,end),context);

  context.openTableRowDialog(row);

  assert.match(root.innerHTML,/wide record-detail-modal/);
  assert.match(root.innerHTML,/record-detail-action-field/);
  assert.match(root.innerHTML,/record-detail-actions/);
  assert.match(root.innerHTML,/class="button small"/);
  assert.match(root.innerHTML,/Share with customer on WhatsApp/);
  assert.match(root.innerHTML,/<label>Status<\/label><span>Confirmed<\/span>/);
  assert.match(root.innerHTML,/<label>Actions<\/label>/);
  assert.doesNotMatch(root.innerHTML,/data-row-action="\d+">(?:Search|Booked|Arrived|Confirmed)</);
  assert.doesNotMatch(root.innerHTML,/class="icon-action"/);
  assert.match(root.innerHTML,/<span>MSB-1002<\/span>/);
});
