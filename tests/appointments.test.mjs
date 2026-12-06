import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=source.indexOf('function appointmentDurationMinutes(');
const end=source.indexOf('function openAppointmentForm(',start);
const dateStart=source.indexOf('function appointmentDateKey(');
const dateEnd=source.indexOf('function nextAnnualDate(',dateStart);
assert.ok(start>=0&&end>start);
assert.ok(dateStart>=0&&dateEnd>dateStart);
const context=vm.createContext({});
vm.runInContext(`${source.slice(start,end)}\n${source.slice(dateStart,dateEnd)}`,context);

test('upcoming appointments normalize dates and exclude past or inactive visits',()=>{
  assert.equal(context.appointmentDateKey('2026-12-4'),'2026-12-04');
  assert.equal(context.appointmentDateKey('2026-12-04T00:00:00.000Z'),'2026-12-04');
  assert.equal(context.isUpcomingAppointment({date:'2026-12-4',status:'Booked'},'2026-12-06'),false);
  assert.equal(context.isUpcomingAppointment({date:'2026-12-7',status:'Booked'},'2026-12-06'),true);
  assert.equal(context.isUpcomingAppointment({date:'2026-12-07',status:'Completed'},'2026-12-06'),false);
});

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
