import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('default date advances without reloading the application', () => {
  const source = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  let now = '2026-11-28T12:00:00';
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
  }
  const context = vm.createContext({ Date: Clock, String });
  vm.runInContext(source.slice(0, source.indexOf('const shiftDate')) + '\nthis.currentDate = dateISO;', context);
  assert.equal(context.currentDate(), '2026-11-28');
  now = '2026-11-29T12:00:00';
  assert.equal(context.currentDate(), '2026-11-29');
});

function loadCelebrationHelpers(todayStr = '2026-11-28') {
  const source = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const start = source.indexOf('function addDays(');
  const end = source.indexOf('function mountTableRowDialogTargets(');
  const segStart = source.indexOf('function matchesSegment(');
  const segEnd = source.indexOf('function filterServiceTable(');
  assert.ok(start !== -1 && end !== -1, 'Expected reminder/notification helpers in app.js');
  assert.ok(segStart !== -1 && segEnd !== -1, 'Expected matchesSegment in app.js');

  const elements = {
    '#notificationButton': { setAttribute: () => {} },
    '#notificationCount': { hidden: true, textContent: '' },
    '#notificationSummary': { textContent: '' },
    '#notificationList': { innerHTML: '' },
    '#modalRoot': {
      innerHTML: '',
      querySelector: () => ({ addEventListener: () => {} })
    }
  };

  const storage = new Map();
  const context = {
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    activeUser: { id: 1 },
    activeBranchId: 'main',
    JSON,
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    Date,
    dateISO: (date) => {
      if (!date) return todayStr;
      const d = new Date(date);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
    esc: (value) => String(value ?? ''),
    currency: (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`,
    fmtDate: (value) => String(value ?? ''),
    currentCustomer: (name) => context.state.customers.find((c) => c.name === name),
    whatsappTemplateDefinitions: [
      { key: 'birthday', template: 'Hello {customer}, wishing you a happy birthday from everyone at {studio}!' },
      { key: 'anniversary', template: 'Hello {customer}, wishing you a happy anniversary from everyone at {studio}!' }
    ],
    document: {
      querySelector: (selector) => elements[selector] || null
    },
    detail: (label, value) => `<div>${label}: ${value}</div>`,
    closeModal: () => {},
    navigate: () => {},
    render: () => {},
    persist: () => true,
    logActivity: () => {},
    state: {
      settings: { name: 'Beau-Sense Studio' },
      customers: [],
      bills: [],
      services: [],
      appointments: [],
      memberships: [],
      products: [],
      suppliers: [],
      offers: [],
      reminders: [],
      reminderHistory: []
    }
  };

  vm.createContext(context);
  vm.runInContext(`${source.slice(start, end)}\n${source.slice(segStart, segEnd)}`, context);
  return { context, elements };
}

test('nextAnnualDate returns today when birthday or anniversary is today', () => {
  const { context } = loadCelebrationHelpers('2026-11-28');
  assert.equal(context.nextAnnualDate('1995-11-28'), '2026-11-28');
  assert.equal(context.nextAnnualDate('2020-11-29'), '2026-11-29');
  assert.equal(context.nextAnnualDate('1992-11-27'), '2027-11-27');
});

test('birthdays and anniversaries are automatically added to reminders and due notifications', () => {
  const { context, elements } = loadCelebrationHelpers('2026-11-28');
  context.syncCelebrationOffers({
    birthday: { enabled: true, name: 'Birthday Treat', discountType: 'Percentage', discountValue: 20 },
    anniversary: { enabled: true, name: 'Anniversary Glow', discountType: 'Flat amount', discountValue: 500 }
  });

  context.state.customers.push(
    { id: 'MS-1', name: 'Riya Sen', phone: '9830045671', birthday: '1993-11-28', anniversary: '2021-05-10' },
    { id: 'MS-2', name: 'Meera Kapoor', phone: '9831022845', anniversary: '2019-11-28' }
  );

  const items = context.getReminderItems();
  // All 3 events (Riya birthday today, Riya anniversary in May, Meera anniversary today) are in reminders
  assert.equal(items.length, 3);
  const riyaBday = items.find((i) => i.customer === 'Riya Sen' && i.type === 'Birthday');
  const riyaAnniv = items.find((i) => i.customer === 'Riya Sen' && i.type === 'Anniversary');
  const meeraAnniv = items.find((i) => i.customer === 'Meera Kapoor' && i.type === 'Anniversary');

  assert.equal(riyaBday.status, 'Due');
  assert.equal(riyaBday.offerName, 'Birthday Treat');
  assert.match(riyaBday.detail, /Birthday Treat/);

  assert.equal(riyaAnniv.status, 'Upcoming');
  assert.equal(meeraAnniv.status, 'Due');
  assert.equal(meeraAnniv.offerName, 'Anniversary Glow');

  context.renderNotifications();
  assert.equal(elements['#notificationCount'].hidden, false);
  assert.equal(elements['#notificationCount'].textContent, '2');
  assert.match(elements['#notificationList'].innerHTML, /Riya Sen · Birthday/);
  assert.match(elements['#notificationList'].innerHTML, /Meera Kapoor · Anniversary/);

  const msg = context.reminderWhatsAppMessage(riyaBday);
  assert.match(msg, /wishing you a happy birthday/i);
  assert.match(msg, /Birthday Treat/);
  assert.match(msg, /20% off services/);
});

test('birthday and anniversary reminders use separate message templates', () => {
  const { context } = loadCelebrationHelpers('2026-11-28');
  context.state.settings.whatsappTemplates = {
    birthday: 'Birthday note for {customer} at {studio}.',
    anniversary: 'Anniversary note for {customer} at {studio}.'
  };

  assert.equal(context.reminderWhatsAppMessage({ type: 'Birthday', customer: 'Riya' }), 'Birthday note for Riya at Beau-Sense Studio.');
  assert.equal(context.reminderWhatsAppMessage({ type: 'Anniversary', customer: 'Meera' }), 'Anniversary note for Meera at Beau-Sense Studio.');

  context.state.settings.whatsappTemplates = { celebration: 'Old {occasion} message for {customer}.' };
  assert.equal(context.reminderWhatsAppMessage({ type: 'Birthday', customer: 'Riya' }), 'Old birthday message for Riya.');
  assert.equal(context.reminderWhatsAppMessage({ type: 'Anniversary', customer: 'Meera' }), 'Old anniversary message for Meera.');
});

test('celebration notifications start 7 days ahead by default and respect admin notifyDaysAhead setting', () => {
  const { context, elements } = loadCelebrationHelpers('2026-11-28');
  context.state.customers.push(
    { id: 'MS-7', name: 'Seven Days', phone: '9830000007', birthday: '1990-12-05' }, // 7 days ahead
    { id: 'MS-9', name: 'Nine Days', phone: '9830000009', anniversary: '2018-12-07' } // 9 days ahead
  );

  context.renderNotifications();
  assert.equal(elements['#notificationCount'].textContent, '1');
  assert.match(elements['#notificationList'].innerHTML, /Seven Days · Birthday/);
  assert.match(elements['#notificationList'].innerHTML, /In 7d/);
  assert.doesNotMatch(elements['#notificationList'].innerHTML, /Nine Days/);

  context.syncCelebrationOffers({
    notifyDaysAhead: 10,
    birthday: { enabled: false, name: 'Birthday Special', discountType: 'Percentage', discountValue: 15 },
    anniversary: { enabled: false, name: 'Anniversary Special', discountType: 'Percentage', discountValue: 15 }
  });

  context.renderNotifications();
  assert.equal(elements['#notificationCount'].textContent, '2');
  assert.match(elements['#notificationList'].innerHTML, /Nine Days · Anniversary/);
  assert.match(elements['#notificationList'].innerHTML, /In 9d/);
});

test('reading a notification removes it from the bell but keeps its reminder', () => {
  const { context, elements } = loadCelebrationHelpers('2026-11-28');
  context.state.customers.push({ id: 'C1', name: 'Read me', birthday: '1990-11-28' });

  context.renderNotifications();
  const [item] = context.getReminderItems();
  assert.match(elements['#notificationList'].innerHTML, /Read me · Birthday/);

  context.markNotificationsRead([item.id]);

  assert.equal(elements['#notificationCount'].hidden, true);
  assert.match(elements['#notificationList'].innerHTML, /You’re all caught up/);
  assert.equal(context.getReminderItems().some((reminder) => reminder.id === item.id), true);
  assert.equal(context.state.reminderHistory.length, 0);

  context.activeUser = { id: 2 };
  context.renderNotifications();
  assert.match(elements['#notificationList'].innerHTML, /Read me · Birthday/);
});

test('latest reminder action wins and stored appointment reminders are not duplicated', () => {
  const { context } = loadCelebrationHelpers('2026-11-28');
  context.state.customers.push({ id: 'C1', name: 'Riya', birthday: '1993-11-28' });
  const id='AUTO-Birthday-C1-2026-11-28';
  context.state.reminderHistory.push({id,status:'Snoozed',until:'2026-11-01'},{id,status:'Contacted'});
  context.state.appointments.push({id:'A1',date:'2026-11-28',status:'Booked',customer:'Riya',service:'Cut'});
  context.state.reminders.push({id:'RM-A1',appointmentId:'A1',type:'Appointment',customer:'Riya',date:'2026-11-28'});
  const items=context.getReminderItems();
  assert.equal(items.filter((item)=>item.id===id).length,0);
  assert.equal(items.filter((item)=>item.type==='Appointment').length,1);
});

test('past appointments are excluded from upcoming reminders even when dates are not zero-padded', () => {
  const { context } = loadCelebrationHelpers('2026-12-06');
  context.state.appointments.push(
    { id: 'APT-OLD', customer: 'Asha', date: '2026-12-4', status: 'Booked', service: 'Haircut', time: '10:00', staff: 'Sana' },
    { id: 'APT-TODAY', customer: 'Bela', date: '2026-12-06', status: 'Booked', service: 'Hair Spa', time: '11:00', staff: 'Nisha' },
    { id: 'APT-COMPLETE', customer: 'Cora', date: '2026-12-07', status: 'Completed', service: 'Facial', time: '12:00', staff: 'Sana' }
  );
  context.state.reminders.push({ id: 'RM-OLD', type: 'Appointment', customer: 'Asha', date: '2026-12-4', status: 'Upcoming' });

  const appointmentReminders = context.getReminderItems().filter((item) => item.type === 'Appointment');
  assert.equal(appointmentReminders.length, 1);
  assert.equal(appointmentReminders[0].customer, 'Bela');
  assert.equal(appointmentReminders[0].date, '2026-12-06');
});

test('past and completed appointments are excluded from reminders, including stale stored reminders', () => {
  const { context } = loadCelebrationHelpers('2026-11-28');
  context.state.appointments.push(
    { id:'PAST', date:'2026-11-27', status:'Booked', customer:'Past client', service:'Cut' },
    { id:'FUTURE', date:'2026-12-01', status:'Booked', customer:'Future client', service:'Color' },
    { id:'DONE', date:'2026-11-28', status:'Completed', customer:'Finished client', service:'Spa' }
  );
  context.state.reminders.push(
    { id:'RM-PAST', appointmentId:'PAST', type:'Appointment', customer:'Past client', date:'2026-11-27' },
    { id:'RM-FUTURE', appointmentId:'FUTURE', type:'Appointment', customer:'Future client', date:'2026-12-01' },
    { id:'RM-ORPHAN', type:'Appointment', customer:'Orphaned client', date:'2026-11-27' }
  );

  const appointmentReminders=context.getReminderItems().filter((item)=>item.type==='Appointment');
  assert.deepEqual(Array.from(appointmentReminders,(item)=>item.customer),['Future client']);
  assert.ok(appointmentReminders.every((item)=>item.date>='2026-11-28'));
});
