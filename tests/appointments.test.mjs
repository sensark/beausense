import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=source.indexOf('function appointmentDurationMinutes(');
const end=source.indexOf('function openAppointmentForm(',start);
assert.ok(start>=0&&end>start);
const context=vm.createContext({});
vm.runInContext(source.slice(start,end),context);

test('appointment conflicts detect overlaps, exclude edits and inactive bookings',()=>{
  const appointments=[
    {id:'1',staff:'A',date:'2026-11-28',time:'10:00',duration:'60 min',status:'Booked'},
    {id:'2',staff:'A',date:'2026-11-28',time:'11:00',duration:'1 hour',status:'Cancelled'},
    {id:'3',staff:'B',date:'2026-11-28',time:'10:30',duration:'30 min',status:'Booked'}
  ];
  const data={staff:'A',date:'2026-11-28',time:'10:30',duration:'30 min'};
  assert.equal(context.appointmentConflicts(data,appointments).conflicts.length,1);
  assert.equal(context.appointmentConflicts(data,appointments,'1').conflicts.length,0);
  assert.equal(context.appointmentConflicts({...data,time:'11:00'},appointments).conflicts.length,0);
  assert.ok(context.appointmentConflicts({...data,duration:'unknown'},appointments).error);
  assert.equal(context.appointmentConflicts(data,[{...appointments[0],duration:'unknown'}]).unknown.length,1);
});

test('billing resolves a stale appointment reference to its latest saved services',()=>{
  const stale={id:'APT-1',services:['Haircut'],service:'Haircut'};
  const updated={id:'APT-1',services:['Hair Spa'],service:'Hair Spa'};
  assert.equal(context.resolveLatestAppointment(stale,[updated]),updated);
  assert.equal(context.resolveLatestAppointment(stale,[]),stale);
  assert.equal(context.resolveLatestAppointment(null,[updated]),null);
});
