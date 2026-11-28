import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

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
