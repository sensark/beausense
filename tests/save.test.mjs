import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('employee record keys do not collide on blank or shared email addresses',()=>{
  const source=readFileSync(new URL('../server.mjs',import.meta.url),'utf8');
  const start=source.indexOf('function branchRecordId(');
  const end=source.indexOf('async function lockStudio(',start);
  assert.ok(start>=0&&end>start);
  const context=vm.createContext({});
  vm.runInContext(source.slice(start,end),context);
  assert.equal(context.branchRecordId('staff',{name:'Nisha',email:''},0),'Nisha');
  assert.equal(context.branchRecordId('staff',{name:'Sana',email:''},1),'Sana');
  assert.equal(context.branchRecordId('staff',{id:'EMP-1',name:'Nisha',email:'shared@example.test'},0),'EMP-1');
  assert.equal(context.branchRecordId('staff',{id:'EMP-2',name:'Sana',email:'shared@example.test'},1),'EMP-2');
});

test('confirmed save reports failure and a subsequent retry succeeds', async()=>{
  const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  const start=source.indexOf('function persist(message)');
  const end=source.indexOf('function toast(',start);
  assert.ok(start>=0&&end>start);
  const messages=[];
  let attempts=0;
  const context=vm.createContext({
    state:{activity:[],bills:[{id:'B1'}],settings:{}},
    lastPersistedState:null,
    localDemoMode:false,
    saveQueue:Promise.resolve(),
    activeBranchId:'main',
    activeUser:{email:'owner'},
    activePage:'billing',
    structuredClone,
    dateISO:()=> '2026-11-28',
    toast:(message)=>messages.push(message),
    console:{error:()=>{}},
    fetch:async()=> {
      attempts++;
      return attempts===1?{ok:false,json:async()=>({error:'Unavailable'})}:{ok:true,json:async()=>({})};
    }
  });
  vm.runInContext(source.slice(start,end),context);
  assert.equal(await context.persistConfirmed('Saved'),false);
  assert.ok(messages.some((message)=>message.includes('Save failed')));
  assert.equal(await context.persistConfirmed('Saved'),true);
  assert.equal(attempts,2);
  assert.equal(messages.at(-1),'Saved');
});
