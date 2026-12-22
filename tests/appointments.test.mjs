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

test('appointment diary exposes calendar views without the old list view',()=>{
  const renderStart=source.indexOf('function renderAppointments()');
  const renderEnd=source.indexOf('function renderReminders()',renderStart);
  assert.ok(renderStart>=0&&renderEnd>renderStart);
  const appointments=[
    {id:'APT-1',date:'2026-11-28',time:'10:00',duration:'60 min',customer:'Asha',customerId:'C1',services:['Haircut'],service:'Haircut',staff:'Nisha',status:'Booked',amount:499},
    {id:'APT-2',date:'2026-11-28',time:'10:30',duration:'30 min',customer:'Mina',customerId:'C2',services:['Facial'],service:'Facial',staff:'Riya',status:'Confirmed',amount:899}
  ];
  const viewContext=vm.createContext({
    activeDate:'2026-11-28',
    appointmentView:'day',
    appointmentFilters:{staff:'',service:'',status:''},
    state:{appointments,staff:[{name:'Nisha'}],services:[{name:'Haircut'}]},
    appointmentDateKey:context.appointmentDateKey,
    appointmentDurationMinutes:context.appointmentDurationMinutes,
    dateISO:(value=new Date())=>`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`,
    fmtDate:(value,options={})=>new Intl.DateTimeFormat('en-GB',options).format(new Date(`${String(value).slice(0,10)}T12:00:00`)),
    esc:(value)=>String(value??'').replace(/[&<>"']/g,(character)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character])),
    pageHeader:()=>'<header></header>',
    dateEntryMarkup:()=>'<input>',
    currency:(value)=>`₹${value}`,
    avatar:()=>'<i></i>',
    actionIcon:()=>'<i></i>',
    statusClass:(value)=>String(value||'').toLowerCase().replace(/\s+/g,'-')
  });
  vm.runInContext(source.slice(renderStart,renderEnd),viewContext);

  const day=viewContext.renderAppointments();
  assert.match(day,/calendar-single-grid/);
  assert.match(day,/data-calendar-slot="2026-11-28\|10:00"/);
  assert.match(day,/data-edit-appointment="APT-1"/);
  assert.match(day,/draggable="true"/);
  assert.match(day,/data-drop-date="2026-11-28"/);
  assert.match(day,/width:calc\(50% - 4px\)/);

  viewContext.appointmentView='week';
  const week=viewContext.renderAppointments();
  assert.match(week,/calendar-week-grid/);
  assert.match(week,/Mon/);
  assert.match(week,/Sun/);

  viewContext.appointmentView='month';
  const month=viewContext.renderAppointments();
  assert.match(month,/calendar-month-grid/);
  assert.match(month,/data-calendar-date="2026-11-28"/);
  assert.match(month,/data-drop-date="2026-11-28"/);

  assert.doesNotMatch(week,/data-calendar-view="list"/);
  viewContext.appointmentView='list';
  const fallback=viewContext.renderAppointments();
  assert.match(fallback,/calendar-single-grid/);
  assert.doesNotMatch(fallback,/data-status-id="APT-1"/);
});

test('drag rescheduling updates appointment and its reminder and persists the move',async()=>{
  const start=source.indexOf('async function rescheduleCalendarAppointment(');
  const end=source.indexOf('function openAppointmentForm(',start);
  assert.ok(start>=0&&end>start);
  const appointment={id:'APT-1',date:'2026-11-28',time:'10:00',duration:'60 min',customer:'Asha',service:'Haircut',staff:'Nisha',status:'Booked'};
  const state={
    appointments:[appointment],
    reminders:[{id:'RM-APT-1',appointmentId:'APT-1',type:'Appointment',customer:'Asha',detail:'Haircut · 10:00 · Nisha',date:'2026-11-28',status:'Upcoming'}],
    activity:[]
  };
  const saves=[],toasts=[];
  let renders=0;
  const moveContext=vm.createContext({
    state,
    appointmentDateKey:context.appointmentDateKey,
    appointmentConflicts:context.appointmentConflicts,
    confirm:()=>true,
    toast:(message)=>toasts.push(message),
    logActivity:(label)=>state.activity.unshift({id:'ACT-1',label}),
    persistConfirmed:async(message)=>{saves.push(message);toasts.push(message);return true;},
    render:()=>renders++
  });
  vm.runInContext(source.slice(start,end),moveContext);

  assert.equal(await moveContext.rescheduleCalendarAppointment('APT-1','2026-11-29','11:30'),true);
  assert.equal(state.appointments[0].date,'2026-11-29');
  assert.equal(state.appointments[0].time,'11:30');
  assert.equal(state.reminders.length,1);
  assert.equal(state.reminders[0].date,'2026-11-29');
  assert.match(state.reminders[0].detail,/11:30/);
  assert.deepEqual(saves,['Appointment rescheduled']);
  assert.deepEqual(toasts,['Appointment rescheduled']);
  assert.equal(renders,1);
});

test('drag rescheduling confirms beautician conflicts and restores state when saving fails',async()=>{
  const start=source.indexOf('async function rescheduleCalendarAppointment(');
  const end=source.indexOf('function openAppointmentForm(',start);
  const first={id:'APT-1',date:'2026-11-28',time:'10:00',duration:'60 min',customer:'Asha',service:'Haircut',staff:'Nisha',status:'Booked'};
  const conflicting={id:'APT-2',date:'2026-11-29',time:'11:00',duration:'60 min',customer:'Mina',service:'Facial',staff:'Nisha',status:'Booked'};
  const state={appointments:[first,conflicting],reminders:[],activity:[]};
  let confirms=0,saves=0;
  const moveContext=vm.createContext({
    state,
    appointmentDateKey:context.appointmentDateKey,
    appointmentConflicts:context.appointmentConflicts,
    confirm:()=>{confirms++;return false;},
    toast:()=>{},
    logActivity:()=>{},
    persistConfirmed:async()=>{saves++;return false;},
    render:()=>{}
  });
  vm.runInContext(source.slice(start,end),moveContext);

  assert.equal(await moveContext.rescheduleCalendarAppointment('APT-1','2026-11-29','10:30'),false);
  assert.equal(confirms,1);
  assert.equal(saves,0);
  assert.equal(state.appointments[0].date,'2026-11-28');

  moveContext.confirm=()=>true;
  assert.equal(await moveContext.rescheduleCalendarAppointment('APT-1','2026-11-30','12:00'),false);
  assert.equal(saves,1);
  assert.equal(state.appointments[0].date,'2026-11-28');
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

test('editing an appointment preserves an assigned employee missing from the team list', async()=>{
  const forms=[];
  const state={
    customers:[{id:'C1',name:'Asha',phone:'123'}],
    staff:[{name:'Another employee'}],
    services:[{name:'Haircut',priceType:'Fixed',fixedPrice:100,medium:100}],
    appointments:[{id:'A1',customer:'Asha',staff:'Former employee',service:'Haircut',services:['Haircut'],date:'2026-11-28',time:'10:00',duration:'60 min'}],
    reminders:[]
  };
  const ctx=vm.createContext({
    state, dateISO:()=> '2026-11-28', esc:String,
    field:(label,name,type,options,value)=>name==='staff'?JSON.stringify({options,value}):'',
    serviceChoices:()=>'',hairLengthField:()=>'',selectedServices:()=>['Haircut'],servicesNeedHairLength:()=>false,
    currentCustomer:(name)=>state.customers.find((customer)=>customer.name===name),
    modalForm:(...args)=>forms.push(args),
    document:{querySelector:()=>({addEventListener:()=>{}}),querySelectorAll:()=>[]},
    persistConfirmed:async()=>true,logActivity:()=>{},closeModal:()=>{},render:()=>{},showFormError:()=>{}
  });
  vm.runInContext(source.slice(start,source.indexOf('function roundCurrencyAmount(',start)),ctx);
  ctx.openAppointmentForm({id:'A1',staff:'Stale employee'});
  const staffField=JSON.parse(forms[0][2].replace('<div class="form-grid">','').match(/\{"options".*?\}/)[0]);
  assert.deepEqual(staffField.options,['','Another employee','Former employee']);
  assert.equal(staffField.value,'Former employee');
  const button={};
  await forms[0][4]({
    customer:'Asha',staff:'Former employee',date:'2026-11-28',time:'10:00',duration:'60 min',hair:'',notes:''
  },{querySelectorAll:()=>[],querySelector:()=>button});
  assert.equal(state.appointments[0].staff,'Former employee');
  assert.match(state.reminders[0].detail,/Former employee/);
});

test('new appointments require an explicit employee and retry failed saves without duplicates',async()=>{
  const forms=[],errors=[];
  let attempts=0,closed=0;
  const state={customers:[{id:'C1',name:'Asha',phone:'123'}],staff:[{name:'Nisha'}],services:[{name:'Haircut',priceType:'Fixed',medium:100}],appointments:[],reminders:[]};
  const ctx=vm.createContext({
    state,dateISO:()=> '2026-11-28',esc:String,
    field:(label,name,type,options,value)=>name==='staff'?JSON.stringify({options,value}):['date','time'].includes(name)?`${name}=${value}`:'',
    serviceChoices:()=>'',hairLengthField:()=>'',selectedServices:()=>['Haircut'],servicesNeedHairLength:()=>false,
    currentCustomer:(name)=>state.customers.find((customer)=>customer.name===name),
    modalForm:(...args)=>forms.push(args),
    document:{querySelector:()=>({addEventListener:()=>{}}),querySelectorAll:()=>[]},
    persistConfirmed:async()=>++attempts>1,logActivity:()=>{},closeModal:()=>{closed++;},render:()=>{},showFormError:(message)=>errors.push(message)
  });
  vm.runInContext(source.slice(start,source.indexOf('function roundCurrencyAmount(',start)),ctx);
  ctx.openAppointmentForm();
  const staffField=JSON.parse(forms[0][2].replace('<div class="form-grid">','').match(/\{"options".*?\}/)[0]);
  assert.equal(staffField.value,'');
  const button={};
  const form={querySelectorAll:()=>[],querySelector:()=>button};
  const data={customer:'Asha',staff:'',date:'2026-11-28',time:'10:00',duration:'60 min',hair:'',notes:''};
  await forms[0][4](data,form);
  assert.equal(state.appointments.length,0);
  assert.match(errors.at(-1),/Choose a beautician/);
  data.staff='Nisha';
  await forms[0][4](data,form);
  assert.equal(state.appointments.length,1);
  assert.equal(button.textContent,'Retry save');
  forms[0][6]();
  assert.equal(closed,0);
  await forms[0][4]({},form);
  assert.equal(state.appointments.length,1);
  assert.equal(state.appointments[0].staff,'Nisha');
  assert.equal(closed,1);
  ctx.openAppointmentForm(null,{date:'2026-12-24',time:'13:15'});
  assert.match(forms[1][2],/date=2026-12-24/);
  assert.match(forms[1][2],/time=13:15/);
});
