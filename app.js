let today = new Date();
const dateISO = (date = new Date()) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const shiftDate = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return dateISO(d); };
const fmtDate = (value, options = { month: 'short', day: 'numeric' }) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', options) : '—';
const currency = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '??';
const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
function getDayTotals(day, openingOverride) {
  const bills=(state.bills||[]).filter((bill)=>bill.date===day&&!bill.cancelled);
  const receipts=(state.paymentHistory||[]).filter((payment)=>payment.date===day);
  const billReceiptIds=new Set(receipts.map((payment)=>payment.billId).filter(Boolean));
  const collections={cash:0,upi:0,card:0,other:0};
  const addCollection=(mode,amount)=>{const key=/cash/i.test(mode)?'cash':/upi/i.test(mode)?'upi':/card/i.test(mode)?'card':'other';collections[key]+=Number(amount||0);};
  receipts.forEach((payment)=>addCollection(payment.mode,payment.amount));
  for(const bill of bills){
    if(billReceiptIds.has(bill.id))continue;
    const splits=bill.paymentSplits||[];
    if(splits.length)splits.forEach((payment)=>addCollection(payment.mode,payment.amount));
    else addCollection(bill.paymentMode,bill.paid);
  }
  const refunds=(state.bills||[]).flatMap((bill)=>bill.refunds||[]).filter((refund)=>refund.date===day&&refund.type!=='Cancel bill');
  const refundTotal=refunds.reduce((sum,item)=>sum+Number(item.amount||0),0);
  const expenses=(state.expenses||[]).filter((item)=>item.date===day).reduce((sum,item)=>sum+Number(item.amount||0),0);
  const cashExpenses=(state.expenses||[]).filter((item)=>item.date===day&&/cash/i.test(item.mode)).reduce((sum,item)=>sum+Number(item.amount||0),0);
  const supplierPayments=(state.supplierPayments||[]).filter((item)=>item.date===day);
  const supplierCash=supplierPayments.filter((item)=>/cash/i.test(item.mode)).reduce((sum,item)=>sum+Number(item.amount||0),0);
  const movements=(state.cashEntries||[]).filter((item)=>item.date===day);
  const otherCashIn=movements.filter((item)=>item.direction==='in'&&/cash/i.test(item.mode)).reduce((sum,item)=>sum+Number(item.amount||0),0);
  const otherCashOut=movements.filter((item)=>item.direction==='out'&&/cash/i.test(item.mode)).reduce((sum,item)=>sum+Number(item.amount||0),0);
  const refundCash=refunds.filter((refund)=>/cash/i.test(refund.mode)).reduce((sum,item)=>sum+Number(item.amount||0),0);
  const packageSales=(state.memberships||[]).filter((item)=>item.type==='Package'&&item.purchaseDate===day);
  const membershipSales=(state.memberships||[]).filter((item)=>item.type!=='Package'&&item.issueDate===day);
  const supplierPaymentTotal=supplierPayments.reduce((sum,item)=>sum+Number(item.amount||0),0);
  const priorClosing=(state.closings||[]).filter((item)=>item.date<day).sort((a,b)=>b.date.localeCompare(a.date))[0];
  const sameDayClosing=(state.closings||[]).find((item)=>item.date===day);
  const openingCash=Number(openingOverride??sameDayClosing?.openingCash??priorClosing?.actualCash??0);
  const sales=bills.reduce((sum,bill)=>sum+Math.max(0,Number(bill.total||0)-Number(bill.refunded||0)),0);
  const credit=bills.reduce((sum,bill)=>sum+Number(bill.due||0),0);
  const totalCollected=Object.values(collections).reduce((sum,value)=>sum+value,0)-refundTotal;
  const expectedCash=openingCash+collections.cash+otherCashIn-cashExpenses-supplierCash-otherCashOut-refundCash;
  return {sales,credit,totalCollected,collections,expenses,openingCash,expectedCash,refundTotal,supplierPaymentTotal,packageCount:packageSales.length,packageSales:packageSales.reduce((sum,item)=>sum+Number(item.amountPaid||0),0),membershipCount:membershipSales.length,membershipSales:membershipSales.reduce((sum,item)=>sum+Number(item.amountPaid||0),0)};
}
const iconColors = ['green', 'rose', 'gold', 'blue'];

const menuGroups = [
  { title: 'Workspace', items: [['dashboard', '◫', 'Overview'], ['appointments', '▦', 'Appointments'], ['customers', '♙', 'Customers'], ['reminders', '◷', 'Reminders']] },
  { title: 'Studio', items: [['billing', '▤', 'Billing'], ['services', '✳', 'Services & pricing'], ['inventory', '▧', 'Inventory'], ['finance', '₹', 'Expenses & cash'], ['team', '♧', 'Team']] },
  { title: 'Growth', items: [['engagement', '♡', 'Memberships & offers'], ['reports', '▥', 'Reports']] },
  { title: 'Manage', items: [['settings', '⚙', 'Settings']] }
];
const pageMeta = {
  dashboard: ['Overview', 'Good morning', 'Here’s what’s happening at your studio today.'],
  appointments: ['Appointments', 'Appointment diary', 'Keep the day flowing smoothly.'],
  customers: ['Customers', 'Your clients, remembered', 'Every visit is the beginning of a relationship.'],
  reminders: ['Reminders', 'A little note, right on time', 'Follow up with the people who make your studio special.'],
  billing: ['Billing', 'Bills & payments', 'A clear picture of every service and payment.'],
  services: ['Services & pricing', 'Your service menu', 'Keep your rate card and offerings up to date.'],
  inventory: ['Inventory', 'Stock, at a glance', 'Track retail products and studio essentials in one place.'],
  finance: ['Expenses & cash', 'Keep the books feeling simple', 'A little clarity on what came in, what went out and what is still due.'],
  team: ['Team', 'Your people, your craft', 'Attendance, performance and the people behind every visit.'],
  engagement: ['Memberships & offers', 'Thoughtful perks, lasting loyalty', 'Manage memberships, packages and seasonal promotions.'],
  reports: ['Reports', 'The bigger picture', 'See how your studio is growing, day by day.'],
  settings: ['Settings', 'Studio preferences', 'Keep your studio information and workspace in order.']
};
const whatsappTemplateDefinitions=[
  {key:'general',label:'General client message',help:'Used for WhatsApp messages from the client directory. Placeholders: {customer}, {studio}.',template:'Hello {customer}, a note from {studio}.'},
  {key:'billShare',label:'Bill summary',help:'Placeholders: {customer}, {studio}, {billId}, {service}, {date}, {total}.',template:'Hello {customer}, thank you for visiting {studio}! Your bill {billId} for {service} on {date} comes to {total}. I’ve attached the bill PDF for your reference. We hope you enjoyed your visit and look forward to welcoming you again!'},
  {key:'paymentDue',label:'Payment due',help:'Placeholders: {customer}, {studio}, {billId}, {balance}.',template:'Hello {customer}, your bill {billId} has an outstanding balance of {balance}. Please contact {studio} if you need help. Thank you.'},
  {key:'serviceReminder',label:'Service reminder',help:'Placeholders: {customer}, {studio}, {service}, {detail}, {date}.',template:'Hello {customer}, it may be time to plan your next {service} visit at {studio}. Reply if you would like to book.'},
  {key:'appointmentReminder',label:'Appointment reminder',help:'Placeholders: {customer}, {studio}, {service}, {date}, {time}, {detail}.',template:'Hello {customer}, this is a reminder from {studio}: your {service} appointment is on {date} at {time}. We look forward to seeing you.'},
  {key:'birthday',label:'Birthday greeting',help:'Used for birthday reminders. Placeholders: {customer}, {studio}, {offer}.',template:'Hello {customer}, wishing you a happy birthday from everyone at {studio}!'},
  {key:'anniversary',label:'Anniversary greeting',help:'Used for anniversary reminders. Placeholders: {customer}, {studio}, {offer}.',template:'Hello {customer}, wishing you a happy anniversary from everyone at {studio}!'},
  {key:'membershipReminder',label:'Membership and package',help:'Placeholders: {customer}, {studio}, {detail}, {date}.',template:'Hello {customer}, a reminder from {studio}: {detail}. Please contact us if you would like to know more.'},
  {key:'offerReminder',label:'Offer reminder',help:'Placeholders: {customer}, {studio}, {offer}, {benefit}, {expiry}.',template:'Hello {customer}, {studio} has a special offer for you: {offer} — {benefit}. Valid until {expiry}. Reply to know more.'},
  {key:'welcomeBack',label:'Welcome back',help:'Placeholders: {customer}, {studio}, {daysAway}.',template:'Hello {customer}, we miss you at {studio}! It has been {daysAway} days since your last visit. We would love to see you again.'}
];
const rolePages={
  Manager:Object.keys(pageMeta).filter((page)=>page!=='settings'),
  Receptionist:['dashboard','appointments','customers','reminders','billing','reports']
};
const pageModules={appointments:'appointments',customers:'crm',reminders:'crm',billing:'billing',services:'services',inventory:'inventory',finance:'finance',team:'team',engagement:'engagement',reports:'reports'};
function roleCanAccessPage(page) {
  const module=pageModules[page];
  return (!activeUser||activeUser.role==='Owner'||(rolePages[activeUser.role]||[]).includes(page))&&(!module||enabledModules.includes(module));
}
const seed = {
  customers: [
    { id: 'MS-1048', name: 'Riya Sen', phone: '98300 45671', email: 'riya.sen@email.com', status: 'Regular', since: shiftDate(-240), birthday: '1993-11-02', locality: 'Ballygunge', visits: 12, spent: 18450, lastVisit: shiftDate(-17), hair: 'Long', notes: 'Prefers a gentle, fragrance-free colour.' },
    { id: 'MS-1047', name: 'Meera Kapoor', phone: '98310 22845', email: 'meera.k@email.com', status: 'Gold member', since: shiftDate(-410), birthday: '1989-12-14', locality: 'Park Street', visits: 24, spent: 42300, lastVisit: shiftDate(-8), hair: 'Medium', notes: '' },
    { id: 'MS-1046', name: 'Tara Chatterjee', phone: '98745 10239', email: 'tara.c@email.com', status: 'Package customer', since: shiftDate(-135), birthday: '1995-10-30', locality: 'Alipore', visits: 7, spent: 12700, lastVisit: shiftDate(-35), hair: 'Long', notes: '' },
    { id: 'MS-1045', name: 'Naina Bose', phone: '99030 64713', email: 'naina.b@email.com', status: 'Regular', since: shiftDate(-290), birthday: '1991-04-18', locality: 'Bhowanipore', visits: 15, spent: 25600, lastVisit: shiftDate(-13), hair: 'Short', notes: 'Prefers appointments after 4 pm.' },
    { id: 'MS-1044', name: 'Anika Roy', phone: '98368 32019', email: 'anika.roy@email.com', status: 'New', since: shiftDate(-4), birthday: '1998-06-05', locality: 'Salt Lake', visits: 1, spent: 2200, lastVisit: shiftDate(-4), hair: 'Medium', notes: '' },
    { id: 'MS-1043', name: 'Ishita Dey', phone: '98744 91820', email: 'ishita.d@email.com', status: 'Silver member', since: shiftDate(-540), birthday: '1987-08-22', locality: 'New Alipore', visits: 18, spent: 32750, lastVisit: shiftDate(-62), hair: 'Extra Long', notes: '' },
    { id: 'MS-1042', name: 'Piya Mukherjee', phone: '98306 78211', email: 'piya.m@email.com', status: 'Regular', since: shiftDate(-90), birthday: '1994-10-29', locality: 'Ballygunge', visits: 4, spent: 8650, lastVisit: shiftDate(-21), hair: 'Long', notes: '' }
  ],
  appointments: [
    { id: 'APT-2401', customer: 'Meera Kapoor', customerId: 'MS-1047', service: 'Hair colour · Hair spa', staff: 'Sana', date: dateISO(), time: '10:00', status: 'Confirmed', duration: '90 min', amount: 4200 },
    { id: 'APT-2402', customer: 'Piya Mukherjee', customerId: 'MS-1042', service: 'Signature facial', staff: 'Ayesha', date: dateISO(), time: '11:30', status: 'Arrived', duration: '60 min', amount: 2800 },
    { id: 'APT-2403', customer: 'Riya Sen', customerId: 'MS-1048', service: 'Blow dry & styling', staff: 'Sana', date: dateISO(), time: '13:00', status: 'Booked', duration: '45 min', amount: 1200 },
    { id: 'APT-2404', customer: 'Tara Chatterjee', customerId: 'MS-1046', service: 'Hair spa', staff: 'Nisha', date: dateISO(), time: '15:30', status: 'Booked', duration: '60 min', amount: 1600 },
    { id: 'APT-2405', customer: 'Naina Bose', customerId: 'MS-1045', service: 'Manicure & pedicure', staff: 'Ayesha', date: dateISO(), time: '17:00', status: 'Booked', duration: '75 min', amount: 1900 }
  ],
  services: [
    { id: 'SV-01', name: 'Signature facial', category: 'Skin', short: 1800, medium: 2200, long: 2600, duration: '60 min', reminder: 45 },
    { id: 'SV-02', name: 'Hair colour', category: 'Hair', short: 2800, medium: 3400, long: 4200, duration: '90 min', reminder: 30 },
    { id: 'SV-03', name: 'Hair spa', category: 'Hair', short: 1100, medium: 1400, long: 1600, duration: '60 min', reminder: 30 },
    { id: 'SV-04', name: 'Blow dry & styling', category: 'Hair', short: 900, medium: 1200, long: 1500, duration: '45 min', reminder: 14 },
    { id: 'SV-05', name: 'Manicure & pedicure', category: 'Beauty', short: 1900, medium: 1900, long: 1900, duration: '75 min', reminder: 30 },
    { id: 'SV-06', name: 'Brow shaping', category: 'Beauty', short: 350, medium: 350, long: 350, duration: '20 min', reminder: 21 }
  ],
  products: [
    { id: 'PR-01', name: 'Botanical hair mask', category: 'Retail', stock: 12, minimum: 5, cost: 650, price: 980, expiry: shiftDate(210) },
    { id: 'PR-02', name: 'Colour protect shampoo', category: 'Retail', stock: 4, minimum: 6, cost: 520, price: 790, expiry: shiftDate(145) },
    { id: 'PR-03', name: 'Nourish treatment sachet', category: 'Consumable', stock: 28, minimum: 10, cost: 90, price: 0, expiry: shiftDate(70) },
    { id: 'PR-04', name: 'Hydrating facial kit', category: 'Consumable', stock: 8, minimum: 5, cost: 480, price: 0, expiry: shiftDate(20) }
  ],
  staff: [
    { name: 'Sana Rahman', roles: ['Senior stylist','Hair stylist'], status: 'Present', services: 42, commission: 8400, commissionRate: 10 },
    { name: 'Ayesha Paul', roles: ['Skin therapist','Beautician'], status: 'Present', services: 36, commission: 7200, commissionRate: 10 },
    { name: 'Nisha Das', roles: ['Hair stylist'], status: 'On leave', services: 28, commission: 5600, commissionRate: 10 },
    { name: 'Mitali Roy', roles: ['Nail artist'], status: 'Present', services: 31, commission: 4650, commissionRate: 10 }
  ],
  bills: [],
  expenses: [{ label: 'Fresh flowers & tea', category: 'Studio supplies', amount: 850, date: dateISO(), mode: 'UPI' }],
  feedback: [],
  complaints: [],
  followups: [],
  reminders: [
    { id: 'RM-01', type: 'Service due', customer: 'Ishita Dey', detail: 'Hair colour · Last visit 62 days ago', date: shiftDate(0), status: 'Due' },
    { id: 'RM-02', type: 'Birthday', customer: 'Tara Chatterjee', detail: 'A little birthday treat awaits', date: '2026-10-30', status: 'Upcoming' },
    { id: 'RM-03', type: 'Package', customer: 'Meera Kapoor', detail: 'Glow ritual · 2 sessions remaining', date: shiftDate(4), status: 'Upcoming' },
    { id: 'RM-04', type: 'Follow-up', customer: 'Anika Roy', detail: 'Check in after her first facial', date: shiftDate(0), status: 'Due' }
  ],
  reminderHistory: [],
  memberships: [
    { name: 'Gold Ritual', customer: 'Meera Kapoor', type: 'Gold', expiry: shiftDate(48), benefit: '15% off services', discountPercent:15, status: 'Active' },
    { id:'MBR-01', packageId:'PKG-01', name: 'Glow Package', customer: 'Meera Kapoor', type: 'Package', expiry: shiftDate(4), benefit: '2 sessions remaining', totalSessions:5, usedSessions:3, remainingSessions:2, sessionValue:700, status: 'Active' },
    { id:'MBR-02', packageId:'PKG-02', name: 'Skin Reset', customer: 'Tara Chatterjee', type: 'Package', expiry: shiftDate(60), benefit: '3 facials remaining', totalSessions:6, usedSessions:3, remainingSessions:3, sessionValue:950, status: 'Active' }
  ],
  packageMasters: [
    { id:'PKG-01', name:'Glow ritual', services:['Hair spa'], sessions:5, validityDays:120, price:3500, terms:'Valid for one client; appointments recommended.' },
    { id:'PKG-02', name:'Skin reset', services:['Signature facial'], sessions:6, validityDays:180, price:5700, terms:'Sessions are non-transferable.' }
  ],
  packageRedemptions: [],
  offerContacts: [],
  offers: [{ name: 'A little birthday glow', type: 'Birthday', benefit: '15% off one service', expiry: shiftDate(35), status: 'Active' }],
  activity: [{ label: 'Studio workspace created', date: dateISO(), user: 'Ananya Sen' }],
  settings: { name: 'Beau-Sense Studio', phone: '+91 98300 11223', branch: 'Park Street, Kolkata' },
  suppliers: [
    { name: 'Veda Haircare Co.', phone: '98310 22018', email: 'orders@vedahaircare.in', products: 'Colour care, hair spa', balance: 2400 },
    { name: 'Bare Essentials', phone: '98745 20211', email: 'hello@bareessentials.in', products: 'Skin & facial kits', balance: 0 }
  ],
  closings: [],
  cashEntries: [],
  attendance: [],
  leaves: [],
  salaries: []
};
let state = structuredClone(seed);
let activePage = 'dashboard';
let activeDate = dateISO();
let activeReportMonth = dateISO().slice(0,7);
let activeReportDate = dateISO();
let appointmentView = 'day';
let calendarDragOffsetY = 0;
let appointmentFilters = { staff: '', service: '', status: '' };
let inactiveThreshold = 60;
let billFilters = { search: '', date: '', mode: '', quick: '' };
let billingRegister = 'bills';
let inventoryFilter = 'all';
let inventoryFilters = { search: '', category: '', level: '' };
let activeUser = null;
let platformContext = null;
let enabledModules = [];
let platformModules = [];
let tenantContext = null;
let localDemoMode = false;
let branchList = [];
let activeBranchId = '';
let pricingMode = 'same';
let firstWorkspaceMount = true;
let saveQueue = Promise.resolve();
let lastPersistedState = null;
let whatsappConfig = null;
let whatsappConfigLoading = false;

function persist(message) {
  if(localDemoMode){
    lastPersistedState=structuredClone(state);
    if(message)toast(message);
    return true;
  }
  const snapshot = structuredClone(state);
  saveQueue = saveQueue.then(async () => {
    const changes=[];
    if(lastPersistedState){
      for(const [collection,nextRecords] of Object.entries(snapshot)){
        if(collection==='activity'||collection==='settings'||!Array.isArray(nextRecords))continue;
        const previousRecords=Array.isArray(lastPersistedState[collection])?lastPersistedState[collection]:[];
        const identity=(record,index)=>String(collection==='staff'?(record.id||record.name||index):(record.id??record.employeeId??record.email??record.name??index));
        const previous=new Map(previousRecords.map((record,index)=>[identity(record,index),record]));
        const next=new Map(nextRecords.map((record,index)=>[identity(record,index),record]));
        for(const [id,record] of next){
          const before=previous.get(id);
          if(!before||JSON.stringify(before)!==JSON.stringify(record)){
            const action=before?'Updated':'Added';
            const subject=record.name||record.customer||record.label||record.id||id;
            changes.push({id:`AUD-${Date.now()}-${changes.length}`,label:`${action} ${collection.replace(/([A-Z])/g,' $1').toLowerCase()}: ${subject}`,user:activeUser?.email||'Studio user',date:dateISO()});
          }
        }
        for(const [id,record] of previous){
          if(!next.has(id)){
            const subject=record.name||record.customer||record.label||record.id||id;
            changes.push({id:`AUD-${Date.now()}-${changes.length}`,label:`Deleted ${collection.replace(/([A-Z])/g,' $1').toLowerCase()}: ${subject}`,user:activeUser?.email||'Studio user',date:dateISO()});
          }
        }
      }
      if(JSON.stringify(snapshot.settings)!==JSON.stringify(lastPersistedState.settings)){
        changes.push({id:`AUD-${Date.now()}-settings`,label:'Updated studio settings',user:activeUser?.email||'Studio user',date:dateISO()});
      }
    }
    snapshot.activity=[...changes,...(state.activity||[])].slice(0,500);
    const response = await fetch(`/api/state?branchId=${encodeURIComponent(activeBranchId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ state: snapshot })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save studio data.');
    lastPersistedState=structuredClone(snapshot);
    const savedActivityRows=new Set(snapshot.activity.map((item)=>JSON.stringify(item)));
    state.activity=[...snapshot.activity,...(state.activity||[]).filter((item)=>!savedActivityRows.has(JSON.stringify(item)))].slice(0,500);
    if (message) toast(message);
    if(activePage==='settings')refreshAutomaticBackups();
    return true;
  }).catch((error) => {
    console.error('Could not save studio data to the server.', error);
    toast(`Save failed: ${error.message}`);
    return false;
  });
  return true;
}
function persistConfirmed(message) {
  if(localDemoMode) { persist(message); return Promise.resolve(true); }
  persist(message);
  return saveQueue;
}
function toast(message) {
  const region = document.querySelector('#toastRegion');
  const item = document.createElement('div');
  item.className = 'toast';
  item.textContent = message;
  region.append(item);
  setTimeout(() => item.remove(), 3100);
}
function logActivity(label) {
  state.activity.unshift({ id:`ACT-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,label,date: dateISO(), user: activeUser?.email||'Studio user' });
  state.activity = state.activity.slice(0, 500);
}
function currentCustomer(name) { return state.customers.find((item) => item.name === name); }
function statusClass(value) { return String(value || '').toLowerCase().replace(/\s+/g, '-'); }
const actionIconPaths={
  call:'<path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 3a14 14 0 0 1-6-6l3-2-2-5z"/>',
  message:'<path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.8 8.8 0 0 1-3.5-.7L4 20l1.5-3.5A7.2 7.2 0 0 1 4 11.5 7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 7.5z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>',
  profile:'<circle cx="12" cy="8" r="3"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
  repeat:'<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 1"/><path d="M18.5 15A7 7 0 0 1 6 18l-2-1"/>',
  receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  print:'<path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7zM17 11h.01"/>',
  payment:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h3"/>',
  refund:'<path d="m9 14-4-4 4-4"/><path d="M5 10h9a5 5 0 0 1 0 10h-2"/>',
  toggle:'<rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="15" cy="12" r="3"/>',
  renew:'<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 1M18.5 15A7 7 0 0 1 6 18l-2-1"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  upgrade:'<path d="m7 14 5-5 5 5"/><path d="M12 9v11"/>'
};
function actionIcon(name) { return `<svg class="action-icon-svg" aria-hidden="true" viewBox="0 0 24 24">${actionIconPaths[name]}</svg>`; }
function avatar(name, index = 0) { return `<span class="person-avatar ${['', 'pink', 'blue', 'green'][index % 4]}">${esc(initials(name))}</span>`; }
function pageHeader(title, subtitle, actions = '') {
  return `<div class="page-heading"><div><div class="eyebrow">${esc(pageMeta[activePage][0])}</div><h1>${title}</h1><p class="subtitle">${subtitle}</p></div><div class="heading-actions">${actions}</div></div>`;
}
function navMarkup() {
  document.querySelector('#navigation').innerHTML = menuGroups.map((group) => {
    const items=group.items.filter(([id])=>roleCanAccessPage(id));
    return items.length?`<div class="nav-group"><div class="nav-label">${group.title}</div>${items.map(([id, icon, label]) => {
      const count=id==='appointments'?state.appointments.filter((item)=>item.date===dateISO()&&!['Cancelled','No Show'].includes(item.status)).length:id==='reminders'?getReminderItems().filter((item)=>item.date<=dateISO()).length:0;
      return `<button class="nav-item ${activePage === id ? 'active' : ''}" data-page="${id}" aria-label="${label}" title="${label}"><span class="nav-icon">${icon}</span><span>${label}</span>${count ? `<span class="nav-count">${count}</span>` : ''}</button>`;
    }).join('')}</div>`:'';
  }).join('');
}
const tablePaginationRefreshers = new WeakMap();
function refreshTablePagination(container) {
  container.querySelectorAll('.table-wrap').forEach((wrap) => tablePaginationRefreshers.get(wrap)?.());
}
function mountTablePagination(scope) {
  const wraps = scope.classList?.contains('table-wrap') ? [scope] : [...scope.querySelectorAll('.table-wrap')];
  for (const wrap of wraps) {
    wrap.nextElementSibling?.classList.contains('table-pagination') && wrap.nextElementSibling.remove();
    tablePaginationRefreshers.delete(wrap);
    const table = wrap.querySelector('table.data-table');
    const body = table?.tBodies[0];
    if (!table || !body) continue;
    const rows = [...body.rows].filter((row) => !row.querySelector('.empty-state') && !row.matches('.filtered-reminder-empty, .no-reminders-empty'));
    if (!rows.length) continue;
    let page = 1;
    let pageSize = 10;
    const pagination = document.createElement('nav');
    pagination.className = 'table-pagination';
    pagination.setAttribute('aria-label', 'List pagination');
    pagination.innerHTML = '<span class="table-pagination-summary" aria-live="polite"></span><label class="table-page-size">Rows per page <select aria-label="Rows per page"><option value="10">10</option><option value="25">25</option><option value="50">50</option></select></label><div class="table-page-controls"><button type="button" class="button small" data-page-previous aria-label="Previous page">Previous</button><span class="table-page-number" aria-live="polite"></span><button type="button" class="button small" data-page-next aria-label="Next page">Next</button></div>';
    const summary = pagination.querySelector('.table-pagination-summary');
    const pageNumber = pagination.querySelector('.table-page-number');
    const previous = pagination.querySelector('[data-page-previous]');
    const next = pagination.querySelector('[data-page-next]');
    const refresh = () => {
      const visibleRows = rows.filter((row) => !row.hidden);
      const pageCount = Math.max(1, Math.ceil(visibleRows.length / pageSize));
      page = Math.min(page, pageCount);
      const start = (page - 1) * pageSize;
      const end = Math.min(start + pageSize, visibleRows.length);
      const pageRows = new Set(visibleRows.slice(start, end));
      rows.forEach((row) => row.classList.toggle('pagination-hidden', !pageRows.has(row)));
      summary.textContent = visibleRows.length ? `Showing ${start + 1}–${end} of ${visibleRows.length}` : 'Showing 0 of 0';
      pageNumber.textContent = `Page ${page} of ${pageCount}`;
      previous.disabled = page === 1;
      next.disabled = page === pageCount;
    };
    previous.addEventListener('click', () => { if (page > 1) { page--; refresh(); } });
    next.addEventListener('click', () => { page++; refresh(); });
    pagination.querySelector('select').addEventListener('change', (event) => {
      pageSize = Number(event.currentTarget.value);
      page = 1;
      refresh();
    });
    wrap.after(pagination);
    tablePaginationRefreshers.set(wrap, refresh);
    refresh();
  }
  if (!scope.classList?.contains('table-wrap') && !scope.dataset.paginationEventsBound) {
    scope.dataset.paginationEventsBound = 'true';
    scope.addEventListener('input', () => refreshTablePagination(scope));
    scope.addEventListener('change', () => refreshTablePagination(scope));
  }
}
function render() {
  updateDocumentTitle();
  if(!roleCanAccessPage(activePage))activePage='dashboard';
  navMarkup();
  document.querySelector('#crumb').textContent = pageMeta[activePage][0];
  document.querySelector('#todayLabel').textContent = today.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });
  const settings = { name: 'Beau-Sense Studio', branch: 'Park Street · Kolkata', ...state.settings };
  const branchSelector=document.querySelector('#branchSelector');
  if(branchSelector){
    branchSelector.innerHTML=branchList.filter((branch)=>branch.active).map((branch)=>`<option value="${esc(branch.id)}">${esc(branch.name)}</option>`).join('');
    branchSelector.value=activeBranchId;
    branchSelector.disabled=branchSelector.options.length<2;
  }
  document.querySelector('.branch-avatar').textContent=initials(settings.name||'Main');
  document.querySelector('.breadcrumbs > span').textContent=tenantContext?.name||settings.name||'Parlour';
  document.querySelector('#brandName').textContent=tenantContext?.name||settings.name||'Parlour';
  const brandMark=document.querySelector('#tenantBrandMark');
  if(brandMark){
    brandMark.innerHTML=tenantContext?.logoData?`<img src="${tenantContext.logoData}" alt="">`:'b<span>.</span>';
    brandMark.classList.toggle('has-logo',Boolean(tenantContext?.logoData));
  }
  document.querySelector('#userProfile strong').textContent=activeUser?.email||'Studio owner';
  document.querySelector('#userProfile small').textContent=activeUser?.role||'Owner';
  document.querySelector('.user-avatar').textContent=initials(activeUser?.email||'Owner');
  const view = document.querySelector('#pageContent');
  const renderers = { dashboard: renderDashboard, customers: renderCustomers, appointments: renderAppointments, reminders: renderReminders, billing: renderBilling, services: renderServices, inventory: renderInventory, finance: renderFinance, team: renderTeam, engagement: renderEngagement, reports: renderReports, settings: renderSettings };
  view.innerHTML = `${localDemoMode?'<div class="local-demo-banner" role="status"><span>Local demo · changes stay in this browser session and are not saved to the server.</span><button class="button small" id="exitLocalDemo" type="button">Exit demo</button></div>':''}${(renderers[activePage] || renderDashboard)()}`;
  mountDateEntries(view);
  bindPageEvents();
  mountTableRowDialogTargets(view);
  mountTablePagination(view);
  document.querySelector('#exitLocalDemo')?.addEventListener('click',exitLocalDemo);
  renderNotifications();
}
async function apiRequest(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`);
  return result;
}
async function signOut() {
  if(localDemoMode)return exitLocalDemo();
  try{
    await apiRequest('/api/logout',{method:'POST'});
    activeUser=null;
    document.querySelector('#appShell').hidden=true;
    document.querySelector('#authRoot').hidden=false;
    if(platformContext)renderPlatformAuth(platformContext);
    else renderAuth(false);
  }catch(error){toast(`Could not sign out: ${error.message}`);}
}
function updateDocumentTitle() {
  const parlourName=String(tenantContext?.name||'').trim();
  document.title=localDemoMode?'Beau-Sense — Local Demo':platformContext?'Beau-Sense — Platform Admin':parlourName?`${parlourName} — Beau-Sense`:'Beau-Sense — Parlour workspace';
}
function renderAuth(_needsSetup, errorMessage = '') {
  updateDocumentTitle();
  const root = document.querySelector('#authRoot');
  root.classList.remove('platform-mode');
  const name=tenantContext?.name||'Parlour';
  const logo=tenantContext?.logoData?`<img class="auth-logo" src="${tenantContext.logoData}" alt="">`:'b<span>.</span>';
  root.innerHTML = `<section class="auth-card"><div class="auth-brand"><span class="brand-mark ${tenantContext?.logoData?'has-logo':''}">${logo}</span><span class="brand-copy"><strong>${esc(name)}</strong><small>BEAUTY STUDIO</small></span></div><div class="eyebrow">PARLOUR SIGN-IN</div><h1>Welcome back.</h1><p>Sign in to continue to your parlour workspace.</p>${tenantContext?.status==='suspended'?'<p class="auth-message">This parlour account is currently suspended. Please contact the platform administrator.</p>':`<form id="authForm"><div class="form-field"><label>Email or phone</label><input class="form-control" type="text" name="email" required autocomplete="username"></div><div class="form-field"><label>Password</label><input class="form-control" type="password" name="password" required maxlength="200" autocomplete="current-password"></div><p class="auth-message" id="authMessage">${esc(errorMessage)}</p><button class="button primary" type="submit">Sign in</button></form>`}<div class="auth-footnote">Need access? Contact your parlour administrator.</div></section>`;
  const form=root.querySelector('#authForm');
  if(!form)return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type=submit]');
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    button.disabled = true;
    root.querySelector('#authMessage').textContent = '';
    try {
      const result = await apiRequest('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      activeUser = result.user;
      enabledModules=tenantContext?.modules||[];
      await mountWorkspace(null, '');
    } catch (error) {
      button.disabled = false;
      root.querySelector('#authMessage').textContent = error.message;
    }
  });
}
function renderPlatformAuth(context,errorMessage='') {
  updateDocumentTitle();
  const root=document.querySelector('#authRoot');
  root.classList.remove('platform-mode');
  const setup=Boolean(context.needsSetup);
  root.innerHTML=`<section class="auth-card"><div class="auth-brand"><span class="brand-mark">b<span>.</span></span><span class="brand-copy"><strong>Beau-Sense</strong><small>PLATFORM ADMIN</small></span></div><div class="eyebrow">${setup?'INITIAL PLATFORM SETUP':'SUPER ADMIN'}</div><h1>${setup?'Set up the platform.':'Welcome back.'}</h1><p>${setup?'Create the first Super Admin account. Parlours are added manually from this portal.':'Sign in to manage parlours, access and branding.'}</p><form id="platformAuthForm">${setup&&context.setupKeyRequired?'<div class="form-field"><label>Platform setup key</label><input class="form-control" name="setupKey" required autocomplete="off"></div>':''}<div class="form-field"><label>Email address</label><input class="form-control" type="email" name="email" required autocomplete="username"></div><div class="form-field"><label>Password</label><input class="form-control" type="password" name="password" required minlength="12" maxlength="200" autocomplete="${setup?'new-password':'current-password'}"></div>${setup?'<span class="form-hint">Use at least 12 characters and store the credentials securely.</span>':''}<p class="auth-message" id="platformAuthMessage">${esc(errorMessage)}</p><button class="button primary" type="submit">${setup?'Create Super Admin':'Sign in'}</button></form>${context.localDemoAvailable?'<button class="button local-demo-button" id="localDemoButton" type="button">Try local demo</button><p class="form-hint">Sample data only. Changes are not saved to the server.</p>':''}<div class="auth-footnote">Platform management is restricted to Super Admin accounts.</div></section>`;
  root.querySelector('#platformAuthForm').addEventListener('submit',async(event)=>{
    event.preventDefault();
    const form=event.currentTarget;
    const button=form.querySelector('button[type=submit]');
    button.disabled=true;
    const data=Object.fromEntries(new FormData(form).entries());
    try{
      const result=await apiRequest(setup?'/api/platform/setup':'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      activeUser=result.user;
      platformContext={...context,needsSetup:false};
      await renderPlatformAdmin();
    }catch(error){
      button.disabled=false;
      root.querySelector('#platformAuthMessage').textContent=error.message;
    }
  });
  root.querySelector('#localDemoButton')?.addEventListener('click',startLocalDemo);
}
function startLocalDemo() {
  if(!platformContext?.localDemoAvailable)return;
  localDemoMode=true;
  activeUser={email:'demo@local',role:'Manager'};
  enabledModules=[...new Set(Object.values(pageModules))];
  tenantContext={name:'Local demo salon',status:'active',modules:enabledModules};
  branchList=[{id:'local-demo',name:'Local demo branch',active:true,isPrimary:true}];
  activeBranchId='local-demo';
  pricingMode='same';
  state=structuredClone(seed);
  state.settings={...state.settings,name:'Local demo salon'};
  activePage='dashboard';
  lastPersistedState=structuredClone(state);
  document.querySelector('#authRoot').hidden=true;
  document.querySelector('#appShell').hidden=false;
  render();
}
function exitLocalDemo() {
  localDemoMode=false;
  activeUser=null;
  document.querySelector('#appShell').hidden=true;
  document.querySelector('#authRoot').hidden=false;
  renderPlatformAuth(platformContext);
}
function fileAsDataUrl(file) {
  if(!file)return Promise.resolve(undefined);
  if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>750000)throw new Error('Choose a PNG, JPEG or WebP logo up to 750 KB.');
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(new Error('Could not read the logo file.'));
    reader.readAsDataURL(file);
  });
}
function platformTenantUrl(slug) {
  const host=location.hostname;
  const port=location.port?`:${location.port}`:'';
  const domain=['localhost','127.0.0.1','::1','admin.localhost'].includes(host)?`${slug}.localhost`:host.replace(/^admin\./,'').replace(/^(?:www\.)/,'');
  return `${location.protocol}//${domain.includes('localhost')?domain:`${slug}.${domain}`}${port}`;
}
async function renderPlatformAdmin(errorMessage='') {
  updateDocumentTitle();
  const root=document.querySelector('#authRoot');
  root.classList.add('platform-mode');
  try{
    const [moduleResult,parlourResult]=await Promise.all([apiRequest('/api/admin/modules'),apiRequest('/api/admin/parlours')]);
    platformModules=moduleResult.modules;
    const moduleInputs=(selected=platformModules.map((module)=>module.key),name='modules')=>platformModules.map((module)=>`<label class="module-option"><input type="checkbox" name="${name}" value="${esc(module.key)}" ${selected.includes(module.key)?'checked':''}><span>${esc(module.label)}</span></label>`).join('');
    const cards=parlourResult.parlours.map((parlour)=>`<article class="platform-parlour" data-parlour-id="${parlour.id}"><form class="parlour-edit-form"><div class="platform-parlour-heading"><div>${parlour.logoData?`<img class="parlour-logo" src="${parlour.logoData}" alt="">`:'<span class="parlour-logo-placeholder">✦</span>'}<div><strong>${esc(parlour.name)}</strong><small>${esc(parlour.slug)} · ${esc(parlour.ownerEmail||'No owner')}</small></div></div><span class="status-pill ${parlour.status==='active'?'active':'suspended'}">${esc(parlour.status)}</span></div><div class="platform-fields"><label class="form-field">Parlour name<input class="form-control" name="name" required maxlength="100" value="${esc(parlour.name)}"></label><label class="form-field">Subdomain<input class="form-control" value="${esc(parlour.slug)}" disabled></label><label class="form-field">Status<select class="form-control" name="status"><option value="active" ${parlour.status==='active'?'selected':''}>Active</option><option value="suspended" ${parlour.status==='suspended'?'selected':''}>Suspended</option></select></label><label class="form-field">Replace logo<input class="form-control" type="file" name="logo" accept="image/png,image/jpeg,image/webp"></label></div><a class="tenant-link" target="_blank" rel="noopener" href="${esc(platformTenantUrl(parlour.slug))}">Open ${esc(parlour.slug)} workspace ↗</a><div class="module-grid">${moduleInputs(parlour.modules,'modules')}</div><button class="button secondary" type="submit">Save parlour</button><p class="platform-form-message" aria-live="polite"></p></form></article>`).join('');
    root.innerHTML=`<section class="platform-card"><header class="platform-header"><div><div class="eyebrow">SUPER ADMIN PORTAL</div><h1>Parlour management</h1><p>Create parlour workspaces and manage their modules, status and branding.</p></div><button class="button secondary" id="platformSignOut" type="button">Sign out</button></header><p class="auth-message" id="platformMessage">${esc(errorMessage)}</p><section class="platform-create"><h2>Onboard a parlour</h2><p>Create the parlour's database and database user in cPanel first. The credentials are stored encrypted and are never shown in the parlour list.</p><form id="createParlourForm"><div class="platform-fields"><label class="form-field">Parlour name<input class="form-control" name="name" required maxlength="100" placeholder="Rose & Radiance"></label><label class="form-field">Subdomain slug<input class="form-control" name="slug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxlength="40" placeholder="rose-radiance"></label><label class="form-field">First owner email<input class="form-control" type="email" name="ownerEmail" required autocomplete="off"></label><label class="form-field">First owner password<input class="form-control" type="password" name="ownerPassword" minlength="12" maxlength="200" required autocomplete="new-password"></label><label class="form-field">Client database name<input class="form-control" name="tenantDatabaseName" required maxlength="64" pattern="[A-Za-z0-9_]+" autocomplete="off"></label><label class="form-field">Client database username<input class="form-control" name="tenantDatabaseUser" required maxlength="32" pattern="[A-Za-z0-9_]+" autocomplete="off"></label><label class="form-field">Client database password<input class="form-control" type="password" name="tenantDatabasePassword" required maxlength="256" autocomplete="new-password"></label><label class="form-field">Logo (PNG/JPEG/WebP, max 750 KB)<input class="form-control" type="file" name="logo" accept="image/png,image/jpeg,image/webp"></label></div><div class="module-grid">${moduleInputs()}</div><button class="button primary" type="submit">Create parlour</button><p class="platform-form-message" aria-live="polite"></p></form></section><section class="platform-list"><h2>Parlours <span>${parlourResult.parlours.length}</span></h2>${cards||'<p class="empty-state">No parlours onboarded yet.</p>'}</section></section>`;
    if(moduleResult.localSharedDatabase){
      root.querySelector('.platform-create > p').textContent='Local testing mode: all parlours share the platform database.';
      for(const name of ['tenantDatabaseName','tenantDatabaseUser','tenantDatabasePassword'])root.querySelector(`[name="${name}"]`).closest('label').remove();
    }
    mountSearchableSelects(root);
    root.querySelector('#platformSignOut').addEventListener('click',signOut);
    root.querySelector('#createParlourForm').addEventListener('submit',async(event)=>{
      event.preventDefault();
      const form=event.currentTarget;
      const button=form.querySelector('button[type=submit]');
      const message=form.querySelector('.platform-form-message');
      button.disabled=true;message.textContent='';
      try{
        const values=Object.fromEntries(new FormData(form).entries());
        const logoData=await fileAsDataUrl(form.elements.logo.files[0]);
        const modules=[...form.querySelectorAll('input[name=modules]:checked')].map((input)=>input.value);
        await apiRequest('/api/admin/parlours',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,logoData:logoData||'',modules})});
        await renderPlatformAdmin('Parlour created. Share its subdomain and first-owner credentials securely.');
      }catch(error){button.disabled=false;message.textContent=error.message;}
    });
    root.querySelectorAll('.parlour-edit-form').forEach((form)=>{
      form.addEventListener('submit',async(event)=>{
        event.preventDefault();
        const target=event.currentTarget;
        const button=target.querySelector('button[type=submit]');
        const message=target.querySelector('.platform-form-message');
        button.disabled=true;message.textContent='';
        try{
          const values=Object.fromEntries(new FormData(target).entries());
          const logoData=await fileAsDataUrl(target.elements.logo.files[0]);
          const modules=[...target.querySelectorAll('input[name=modules]:checked')].map((input)=>input.value);
          await apiRequest(`/api/admin/parlours/${target.closest('[data-parlour-id]').dataset.parlourId}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,modules,...(logoData===undefined?{}:{logoData})})});
          await renderPlatformAdmin('Parlour settings saved.');
        }catch(error){button.disabled=false;message.textContent=error.message;}
      });
    });
  }catch(error){
    root.innerHTML=`<section class="auth-card"><h1>Platform portal</h1><p class="auth-message">${esc(error.message)}</p><button class="button secondary" id="platformRetry">Retry</button><button class="button secondary" id="platformSignOut">Sign out</button></section>`;
    root.querySelector('#platformRetry').addEventListener('click',()=>renderPlatformAdmin());
    root.querySelector('#platformSignOut').addEventListener('click',signOut);
  }
}
function readLegacyState() {
  try { return JSON.parse(localStorage.getItem('maison-state-v1')); }
  catch (error) { console.error('Could not read the previous browser data for migration.', error); return null; }
}
async function startApp() {
  document.querySelector('#appShell').hidden = true;
  document.querySelector('#authRoot').hidden = false;
  try {
    const context=await apiRequest('/api/context');
    if(context.kind==='admin'){
      platformContext=context;
      try{
        const session=(await apiRequest('/api/session')).user;
        if(session.role!=='SuperAdmin')throw new Error('A Super Admin account is required.');
        activeUser=session;
        return await renderPlatformAdmin();
      }catch(error){
        if(error.message==='Please sign in to continue.')return renderPlatformAuth(context);
        if(error.message==='A Super Admin account is required.')return renderPlatformAuth(context,error.message);
        throw error;
      }
    }
    if(context.kind!=='tenant')throw new Error('This host is not configured for the parlour platform.');
    tenantContext=context.tenant;
    enabledModules=tenantContext.modules||[];
    if(tenantContext.status!=='active')return renderAuth(false);
    try {
      activeUser=(await apiRequest('/api/session')).user;
      enabledModules=activeUser.enabledModules||enabledModules;
      await mountWorkspace(null,'');
    } catch (error) {
      if(error.message==='Please sign in to continue.') renderAuth(false);
      else throw error;
    }
  } catch (error) {
    renderAuth(false, `Cannot reach the server: ${error.message}`);
  }
}
async function mountWorkspace(localState, initialStudioName) {
  const branchData=await apiRequest('/api/branches');
  branchList=branchData.branches;
  pricingMode=branchData.pricingMode||'same';
  if(!branchList.some((branch)=>branch.id===activeBranchId&&branch.active))activeBranchId=branchList.find((branch)=>branch.active)?.id||'';
  const serverData=await apiRequest(`/api/state?branchId=${encodeURIComponent(activeBranchId)}`);
  const hasData=Object.values(serverData.state).some((value)=>Array.isArray(value)&&value.length);
  const emptyState=structuredClone(seed);
  for(const [key,value] of Object.entries(emptyState))if(Array.isArray(value))emptyState[key]=[];
  state={...emptyState,...serverData.state,...(localState||{})};
  firstWorkspaceMount=false;
  for(const product of state.products){
    product.openingStock??=Number(product.stock||0);
    product.purchased??=0;
    product.usedSold??=0;
    product.batches||=[{id:`BATCH-OPEN-${product.id}`,batch:'Opening stock',remaining:Number(product.stock||0),cost:Number(product.cost||0),expiry:product.expiry||''}];
  }
  for(const supplier of state.suppliers){
    const invoiceDue=(state.purchases||[]).filter((purchase)=>purchase.supplier===supplier.name).reduce((sum,purchase)=>sum+Number(purchase.outstanding||0),0);
    supplier.openingBalance??=Math.max(0,Number(supplier.balance||0)-invoiceDue);
  }
  if(initialStudioName&&!hasData) state.settings={...state.settings,name:initialStudioName};
  const legacyBrand=state.settings?.name==='Maison Studio';
  if(legacyBrand) state.settings.name='Beau-Sense Studio';
  lastPersistedState=structuredClone(state);
  if((!hasData||legacyBrand)&&(hasData||branchList.find((branch)=>branch.id===activeBranchId)?.isPrimary)) await apiRequest(`/api/state?branchId=${encodeURIComponent(activeBranchId)}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({state})});
  document.querySelector('#authRoot').hidden=true;
  document.querySelector('#appShell').hidden=false;
  render();
}
function addDays(value, days) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return dateISO(date);
}
function daysBetween(left, right) {
  return Math.floor((new Date(`${right}T12:00:00`) - new Date(`${left}T12:00:00`)) / 86400000);
}
function appointmentDateKey(value) {
  const match=String(value||'').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/);
  if(!match)return '';
  const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
  const date=new Date(year,month-1,day,12);
  if(date.getFullYear()!==year||date.getMonth()!==month-1||date.getDate()!==day)return '';
  return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
function isUpcomingAppointment(appointment,todayDate=dateISO()) {
  const date=appointmentDateKey(appointment?.date);
  return Boolean(date&&date>=appointmentDateKey(todayDate)&&!['Cancelled','No Show','Completed'].includes(appointment.status));
}
function nextAnnualDate(value) {
  if (!value) return '';
  const [, month, day] = value.split('-').map(Number);
  if (!month || !day) return '';
  const now = new Date(`${dateISO()}T12:00:00`);
  let date = new Date(now.getFullYear(), month - 1, day, 12, 0, 0);
  if (dateISO(date) < dateISO(now)) date = new Date(now.getFullYear() + 1, month - 1, day, 12, 0, 0);
  return dateISO(date);
}
function getCelebrationOffer(occasion) {
  const key = String(occasion || '').toLowerCase();
  if (key !== 'birthday' && key !== 'anniversary') return null;
  const autoId = `AUTO-OFFER-${key.toUpperCase()}`;
  return (state.offers || []).find((offer) => offer.id === autoId && offer.status === 'Active')
    || (state.offers || []).find((offer) => offer.status === 'Active' && (String(offer.type || '').toLowerCase() === key || offer.applicableSegment === key))
    || null;
}
function syncCelebrationOffers(celebrationOffers) {
  state.settings = { ...state.settings, celebrationOffers };
  state.offers ||= [];
  for (const [key, label] of [['birthday', 'Birthday'], ['anniversary', 'Anniversary']]) {
    const cfg = celebrationOffers[key] || {};
    const id = `AUTO-OFFER-${key.toUpperCase()}`;
    const discountType = cfg.discountType === 'Flat amount' ? 'Flat amount' : 'Percentage';
    const discountValue = Number(cfg.discountValue || 0);
    const name = String(cfg.name || `${label} Special`).trim() || `${label} Special`;
    const benefit = `${discountValue}${discountType === 'Percentage' ? '% off' : ' off'} services`;
    const offer = {
      id,
      name,
      type: label,
      startDate: '',
      expiry: '',
      applicableServices: [],
      discountType,
      discountValue,
      applicableCustomer: 'All customers',
      applicableSegment: key,
      packagePrice: 0,
      terms: `Automatically available for clients celebrating their ${key}.`,
      benefit,
      status: cfg.enabled ? 'Active' : 'Inactive'
    };
    const index = state.offers.findIndex((item) => item.id === id);
    if (index >= 0) state.offers[index] = { ...state.offers[index], ...offer };
    else state.offers.unshift(offer);
  }
}
function whatsappUrl(phone, message) {
  const number=String(phone||'').replace(/\D/g,'');
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(message)}` : '#';
}
function whatsappMessage(templateKey, values={}) {
  const definition=whatsappTemplateDefinitions.find((item)=>item.key===templateKey);
  const savedTemplates=state.settings?.whatsappTemplates;
  const legacyCelebration=['birthday','anniversary'].includes(templateKey)?savedTemplates?.celebration:undefined;
  const template=savedTemplates?.[templateKey]??legacyCelebration??definition?.template??'';
  return String(template).replace(/\{(\w+)\}/g,(token,key)=>values[key]===undefined?token:String(values[key]));
}
function reminderWhatsAppMessage(item) {
  const type=String(item.type||'').toLowerCase();
  const values={customer:item.customer,studio:state.settings.name||'Beau-Sense Studio',detail:item.detail||'',date:item.date?fmtDate(item.date):''};
  if(type.includes('outstanding')||type.includes('payment due')){
    return whatsappMessage('paymentDue',{...values,billId:item.billId||'',balance:currency(item.amount||0)});
  }
  if(type.includes('service')){
    return whatsappMessage('serviceReminder',{...values,service:String(item.detail||'').split(' · ')[0]});
  }
  if(type.includes('appointment')){
    const [service='',time='']=String(item.detail||'').split(' · ');
    return whatsappMessage('appointmentReminder',{...values,service,time});
  }
  if(type==='birthday'||type==='anniversary'){
    const offer=getCelebrationOffer(type);
    const offerText=offer?`${offer.name} (${offer.benefit})`:'';
    const base=whatsappMessage(type,{...values,occasion:type,offer:offerText});
    const template=state.settings?.whatsappTemplates?.[type]??state.settings?.whatsappTemplates?.celebration??'';
    return offer&&!String(template).includes('{offer}')?`${base} Enjoy ${offer.benefit} with our ${offer.name} offer!`:base;
  }
  if(type.includes('offer')||type.includes('promotion')){
    return whatsappMessage('offerReminder',{...values,offer:item.offer||item.detail||'',benefit:item.benefit||'',expiry:values.date});
  }
  if(type.includes('package')||type.includes('membership')){
    return whatsappMessage('membershipReminder',values);
  }
  return whatsappMessage('general',values);
}
function inactiveCustomers(threshold = 60) {
  return state.customers.map((customer) => ({...customer,daysAway:customer.lastVisit?daysBetween(customer.lastVisit,dateISO()):0}))
    .filter((customer)=>customer.lastVisit&&customer.daysAway>=threshold)
    .sort((a,b)=>b.daysAway-a.daysAway);
}
function getReminderItems() {
  const generated=[];
  const todayDate=dateISO();
  const history=state.reminderHistory||[];
  const add=(item)=>{
    const record=history.filter((entry)=>entry.id===item.id).at(-1);
    if(record?.status==='Contacted'||(record?.status==='Snoozed'&&record.until>todayDate)) return;
    generated.push({...item,status:item.date<=todayDate?'Due':'Upcoming',auto:true});
  };
  for(const customer of state.customers) {
    for(const [type,property] of [['Birthday','birthday'],['Anniversary','anniversary']]) {
      const due=nextAnnualDate(customer[property]);
      if(!due) continue;
      const offer=getCelebrationOffer(type);
      const detail=type==='Birthday'
        ?(offer?`Send birthday wishes · Offer: ${offer.name} (${offer.benefit})`:'Send birthday wishes or a special offer')
        :(offer?`Celebrate their anniversary · Offer: ${offer.name} (${offer.benefit})`:'Celebrate their anniversary with a thoughtful note');
      add({id:`AUTO-${type}-${customer.id}-${due}`,type,customer:customer.name,phone:customer.whatsapp||customer.phone,date:due,offerName:offer?.name||'',offerBenefit:offer?.benefit||'',detail});
    }
  }
  for(const bill of state.bills) {
    if(bill.cancelled) continue;
    const service=state.services.find((item)=>bill.service?.toLowerCase().includes(item.name.toLowerCase()));
    const customer=currentCustomer(bill.customer);
    if(!service?.reminder||!customer) continue;
    const due=addDays(bill.date,Number(service.reminder));
    if(daysBetween(todayDate,due)<=14) add({id:`AUTO-Service-${bill.id}`,type:'Service due',customer:customer.name,phone:customer.whatsapp||customer.phone,date:due,detail:`${service.name} · Last visit ${fmtDate(bill.date)}`});
  }
  for(const appointment of state.appointments) {
    if(['Cancelled','No Show','Completed'].includes(appointment.status)) continue;
    const appointmentDate=appointmentDateKey(appointment.date);
    if(!appointmentDate)continue;
    const days=daysBetween(todayDate,appointmentDate);
    if(days>=0&&(days<=1||(state.reminders||[]).some((item)=>item.type==='Appointment'&&item.appointmentId===appointment.id))) add({id:`AUTO-Appointment-${appointment.id}`,type:'Appointment',customer:appointment.customer,phone:appointment.phone||currentCustomer(appointment.customer)?.phone,date:appointmentDate,detail:`${appointment.service} · ${appointment.time} · ${appointment.staff}`});
  }
  for(const member of state.memberships) {
    const days=daysBetween(todayDate,member.expiry);
    if(member.status==='Active'&&days>=0&&days<=30) add({id:`AUTO-Membership-${member.name}-${member.customer}`,type:member.type==='Package'?'Package':'Membership',customer:member.customer,phone:currentCustomer(member.customer)?.phone,date:member.expiry,detail:`${member.name} · ${member.benefit}`});
    if(member.type==='Package'&&member.status==='Active'&&Number(member.remainingSessions)<=2) add({id:`AUTO-PackageSessions-${member.id||member.name}`,type:'Package',customer:member.customer,phone:currentCustomer(member.customer)?.phone,date:todayDate,detail:`${member.name} · ${member.remainingSessions} sessions remaining`});
  }
  for(const product of state.products) {
    if(product.stock<=product.minimum) add({id:`AUTO-LowStock-${product.id}`,type:'Low stock',customer:product.name,phone:'',date:todayDate,detail:`Current ${product.stock} · minimum ${product.minimum}`});
    const batches=product.batches?.length?product.batches:[{id:product.id,batch:'Untracked legacy stock',expiry:product.expiry,remaining:product.stock}];
    for(const batch of batches){
      if(!batch.expiry||Number(batch.remaining??batch.quantity??0)<=0)continue;
      const days=daysBetween(todayDate,batch.expiry);
      if(days<=30)add({id:`AUTO-Expiry-${product.id}-${batch.id||batch.batch}`,type:'Product expiry',customer:product.name,phone:'',date:batch.expiry,detail:`${batch.batch||'Batch'} · ${Number(batch.remaining??batch.quantity)} units · ${days<0?`${Math.abs(days)} days expired`:`${days} days until expiry`}`});
    }
  }
  for(const bill of state.bills.filter((item)=>!item.cancelled&&Number(item.due)>0)) {
    add({id:`AUTO-Outstanding-${bill.id}`,type:'Customer outstanding',customer:bill.customer,phone:currentCustomer(bill.customer)?.phone,date:bill.dueDate||todayDate,billId:bill.id,amount:Number(bill.due||0),detail:`Bill ${bill.id} · ${currency(bill.due)} outstanding`});
  }
  for(const supplier of state.suppliers.filter((item)=>Number(item.balance)>0)) {
    add({id:`AUTO-Supplier-${supplier.name}`,type:'Supplier payment',customer:supplier.name,phone:supplier.phone,date:supplier.dueDate||todayDate,detail:`${currency(supplier.balance)} outstanding`});
  }
  const manual=(state.reminders||[]).flatMap((item)=>{
    if(item.type!=='Appointment')return [item];
    const appointmentDate=appointmentDateKey(item.date);
    if(!appointmentDate||appointmentDate<todayDate)return [];
    return !item.appointmentId||!state.appointments.some((appointment)=>appointment.id===item.appointmentId)?[{...item,date:appointmentDate}]:[];
  });
  return [...manual,...generated].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
}
function celebrationNotifyDaysAhead() {
  const configured=state.settings?.celebrationOffers?.notifyDaysAhead;
  const parsed=Number(configured);
  return configured!==undefined&&configured!==''&&Number.isFinite(parsed)&&parsed>=0?parsed:7;
}
let shownNotificationIds=[];
// Read state is personal, so it stays with the signed-in user instead of the shared studio records.
function notificationReadKey() {
  return `maison-read-notifications:${activeUser?.id??activeUser?.email??''}:${activeBranchId}`;
}
function readNotificationIds() {
  try{return new Set(JSON.parse(localStorage.getItem(notificationReadKey())||'[]'));}
  catch(error){console.error('Could not restore read notifications.',error);return new Set();}
}
function markNotificationsRead(ids) {
  if(!ids.length)return;
  try{localStorage.setItem(notificationReadKey(),JSON.stringify([...new Set([...readNotificationIds(),...ids])]));}
  catch(error){console.error('Could not save read notifications.',error);}
  renderNotifications();
}
function renderNotifications() {
  const todayDate=dateISO();
  const notifyAhead=celebrationNotifyDaysAhead();
  const isNotificationItem=(item)=>{
    if(item.type==='Birthday'||item.type==='Anniversary') return daysBetween(todayDate,item.date)<=notifyAhead;
    return item.date<=todayDate||daysBetween(todayDate,item.date)<=30;
  };
  const isActionableNotification=(item)=>{
    if(item.type==='Birthday'||item.type==='Anniversary') return daysBetween(todayDate,item.date)<=notifyAhead;
    return item.date<=todayDate;
  };
  const readItems=readNotificationIds();
  const items=getReminderItems().filter((item)=>!readItems.has(item.id)&&isNotificationItem(item));
  shownNotificationIds=items.map((item)=>item.id);
  const dueCount=items.filter(isActionableNotification).length;
  const button=document.querySelector('#notificationButton');
  const count=document.querySelector('#notificationCount');
  const summary=document.querySelector('#notificationSummary');
  const list=document.querySelector('#notificationList');
  count.hidden=dueCount===0;
  count.textContent=dueCount>99?'99+':String(dueCount);
  button.setAttribute('aria-label',dueCount?`Notifications, ${dueCount} due`:'Notifications');
  summary.textContent=dueCount?`${dueCount} due`:'';
  const rows=items.map((item)=>{
    const days=daysBetween(todayDate,item.date);
    const dateLabel=days<0?'Due':days===0?'Today':(item.type==='Birthday'||item.type==='Anniversary')&&days<=notifyAhead?`In ${days}d`:fmtDate(item.date,{month:'short',day:'numeric'});
    return `<button class="notification-item" type="button" data-notification-reminder="${esc(item.id)}"><span class="notification-item-icon" aria-hidden="true">${item.type==='Birthday'||item.type==='Anniversary'?'♡':item.type==='Package'||item.type==='Membership'?'✦':'◷'}</span><span class="notification-item-copy"><strong>${esc(item.customer)} · ${esc(item.type)}</strong><span>${esc(item.detail)}</span></span><span class="notification-item-date">${dateLabel}</span></button>`;
  }).join('');
  list.innerHTML=rows||'<p class="notification-empty">You’re all caught up.</p>';
}
function mountTableRowDialogTargets(root) {
  root.querySelectorAll('.data-table tbody tr').forEach((row)=>{
    if(!row.cells.length||row.querySelector('.empty-state')||[...row.cells].some((cell)=>cell.colSpan>1))return;
    row.classList.add('table-row-clickable');
    row.tabIndex=0;
    row.setAttribute('aria-haspopup','dialog');
    if(!row.hasAttribute('aria-label'))row.setAttribute('aria-label',`View details for ${row.cells[0].innerText.trim()||'this item'}`);
  });
}
function openTableRowDialog(row) {
  if(row.hasAttribute('data-customer'))return;
  const headers=[...row.closest('table').querySelectorAll('thead tr:last-child th')];
  const rowActions=[];
  const fields=[...row.cells].map((cell,index)=>{
    const actions=[...cell.querySelectorAll('button')].filter((button)=>!button.classList.contains('panel-link')&&!button.closest('.searchable-select-wrapper')).map((button)=>{
      const actionIndex=rowActions.push(button)-1;
      return {
        index:actionIndex,
        className:button.className,
        label:button.textContent.trim()||button.getAttribute('aria-label')||button.title||'Action'
      };
    });
    const select=cell.querySelector('select');
    return {
      label:headers[index]?.innerText.trim()||(actions.length?'Actions':''),
      value:select?.selectedOptions[0]?.textContent.trim()||cell.innerText.trim(),
      actions
    };
  }).filter((field)=>field.label&&(field.value||field.actions.length));
  if(!fields.length)return;
  const title=fields[0].value;
  const hasRecordActions=fields.some((field)=>field.actions.length);
  const root=document.querySelector('#modalRoot');
  root.innerHTML=`<div class="modal-backdrop"><section class="modal ${hasRecordActions?'wide record-detail-modal':''}" role="dialog" aria-modal="true" aria-labelledby="tableRowDialogTitle"><div class="modal-header"><div><h2 id="tableRowDialogTitle">${esc(title)}</h2><p>Record information</p></div><button type="button" class="modal-close" aria-label="Close">×</button></div><div class="modal-body"><div class="form-grid">${fields.map((field)=>`<div class="form-field profile-detail ${field.actions.length?'full record-detail-action-field':''}"><label>${esc(field.label)}</label>${field.actions.length?`<div class="record-detail-actions">${field.actions.map((action)=>`<button type="button" class="button small" data-row-action="${action.index}">${esc(action.label)}</button>`).join('')}</div>`:`<span>${esc(field.value)}</span>`}</div>`).join('')}</div></div><div class="modal-footer"><button type="button" class="button" data-close-table-row>Close</button></div></section></div>`;
  root.querySelector('.modal-close').addEventListener('click',closeModal);
  root.querySelector('[data-close-table-row]').addEventListener('click',closeModal);
  root.querySelectorAll('[data-row-action]').forEach((button)=>button.addEventListener('click',()=>{
    const source=rowActions[Number(button.dataset.rowAction)];
    closeModal();
    source.click();
  }));
  root.querySelector('.modal-backdrop').addEventListener('click',(event)=>{if(event.target.classList.contains('modal-backdrop'))closeModal();});
}
function showNotificationDialog(item) {
  const root=document.querySelector('#modalRoot');
  const date=item.date?fmtDate(item.date,{weekday:'long',month:'long',day:'numeric',year:'numeric'}):'Date not set';
  const isCelebration=item.type==='Birthday'||item.type==='Anniversary';
  const wishUrl=isCelebration?whatsappUrl(item.phone,reminderWhatsAppMessage(item)):'#';
  const offerInfo=isCelebration&&item.offerName?detail('Configured offer',`${item.offerName} · ${item.offerBenefit}`):'';
  root.innerHTML=`<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="notificationDialogTitle"><div class="modal-header"><div><h2 id="notificationDialogTitle">${esc(item.type)}</h2><p>${esc(item.customer)} · ${date}</p></div><button type="button" class="modal-close" aria-label="Close">×</button></div><div class="modal-body"><div class="form-grid">${detail('Reminder',item.detail||'No additional details')}${offerInfo}${detail('Status',item.status||'Upcoming')}${item.phone?detail('Phone',item.phone):''}</div></div><div class="modal-footer"><button type="button" class="button" data-close-notification>Close</button>${isCelebration&&wishUrl!=='#'?`<a class="button" href="${wishUrl}" target="_blank" rel="noopener">Send wishes on WhatsApp</a>`:''}${isCelebration?`<button type="button" class="button" data-wish-contacted>Mark wished</button>`:''}<button type="button" class="button primary" data-open-reminder-center>View all reminders</button></div></section></div>`;
  root.querySelector('.modal-close').addEventListener('click',closeModal);
  root.querySelector('[data-close-notification]').addEventListener('click',closeModal);
  root.querySelector('[data-wish-contacted]')?.addEventListener('click',()=>{
    state.reminderHistory ||= [];
    state.reminderHistory.push({id:item.id,status:'Contacted',date:dateISO()});
    logActivity(`Sent ${item.type.toLowerCase()} wishes to ${item.customer}`);
    if(persist(`${item.customer} marked as wished`)){closeModal();render();}
  });
  root.querySelector('[data-open-reminder-center]').addEventListener('click',()=>{closeModal();navigate('reminders');});
  root.querySelector('.modal-backdrop').addEventListener('click',(event)=>{if(event.target.classList.contains('modal-backdrop'))closeModal();});
}
function salesToday() { return state.bills.filter((bill) => bill.date === dateISO() && !bill.cancelled).reduce((sum, bill) => sum + Math.max(0,Number(bill.total||0)-Number(bill.refunded||0)), 0); }
function renderDashboard() {
  const todays = state.appointments.filter((item) => appointmentDateKey(item.date) === dateISO());
  const arrived = todays.filter((item) => ['Arrived', 'Service Started'].includes(item.status)).length;
  const beingServed=todays.filter((item)=>item.status==='Service Started').length;
  const sales = salesToday();
  const dayTotals=getDayTotals(dateISO());
  const priorWeekDate=dateISO(new Date(new Date(`${dateISO()}T12:00:00`).setDate(new Date(`${dateISO()}T12:00:00`).getDate()-7)));
  const priorWeekSales=(state.bills||[]).filter((bill)=>bill.date===priorWeekDate&&!bill.cancelled).reduce((sum,bill)=>sum+Math.max(0,Number(bill.total||0)-Number(bill.refunded||0)),0);
  const salesTrend=priorWeekSales?`${sales>=priorWeekSales?'↑':'↓'} ${Math.abs((sales-priorWeekSales)/priorWeekSales*100).toFixed(1)}% vs. ${fmtDate(priorWeekDate)}`:'No comparable sales last week';
  const walkIns=todays.filter((item)=>item.walkIn||item.customerId==='Walk-in').length;
  const servedToday=new Set((state.bills||[]).filter((bill)=>bill.date===dateISO()&&!bill.cancelled).map((bill)=>bill.customerId||bill.customer)).size;
  const lowStockProducts=state.products.filter((item)=>item.stock<=item.minimum);
  const dueBills=state.bills.filter((bill)=>!bill.cancelled&&Number(bill.due||0)>0);
  const paymentsDue=dueBills.reduce((sum,bill)=>sum+Number(bill.due||0),0);
  const appointments = todays.slice(0, 4);
  const chartDays=Array.from({length:7},(_,index)=>{const date=new Date(`${dateISO()}T12:00:00`);date.setDate(date.getDate()-(6-index));const value=dateISO(date);return {date:value,sales:(state.bills||[]).filter((bill)=>bill.date===value&&!bill.cancelled).reduce((sum,bill)=>sum+Math.max(0,Number(bill.total||0)-Number(bill.refunded||0)),0)};});
  const chartMax=Math.max(1,...chartDays.map((item)=>item.sales));
  const chartBars=chartDays.map((item,index)=>{const height=Math.max(item.sales?4:0,item.sales/chartMax*86);const x=28+index*68;return `<rect x="${x}" y="${125-height}" width="28" height="${height}" rx="4" fill="${item.date===dateISO()?'#d9b78a':'#557564'}" opacity="${item.date===dateISO()?'.95':'.66'}"><title>${fmtDate(item.date)} · ${currency(item.sales)}</title></rect>`;}).join('');
  const appointmentRows = appointments.map((item, index) => `<div class="appointment-row"><span class="appointment-time">${esc(item.time)}</span>${avatar(item.customer, index)}<div class="appointment-person"><strong>${esc(item.customer)}</strong><span>${esc(item.service)} · ${esc(item.staff)}</span></div><span class="status ${statusClass(item.status)}">${esc(item.status)}</span></div>`).join('') || '<div class="empty-state">No appointments on the diary yet.</div>';
  const reminderItems = getReminderItems().slice(0, 3);
  const reminders = reminderItems.map((item) => `<div class="reminder-row"><span class="reminder-icon ${item.type === 'Package' ? 'gold' : ''}">${item.type === 'Birthday' || item.type === 'Anniversary' ? '♡' : item.type === 'Package' || item.type === 'Membership' ? '✦' : '◷'}</span><div class="reminder-copy"><strong>${esc(item.customer)} · ${esc(item.type)}</strong><span>${esc(item.detail)}</span></div><span class="reminder-date">${item.date === dateISO() ? 'Today' : fmtDate(item.date)}</span></div>`).join('');
  const has=(module)=>enabledModules.includes(module);
  const metrics=[
    has('appointments')?metric('Appointments today',todays.length,'◷','green',`${arrived} arrived · ${beingServed} in service · ${Math.max(0,todays.length-arrived)} to come`,'appointments'):'',
    has('billing')?metric('Studio revenue',currency(sales),'₹','gold',`${salesTrend} · cash ${currency(dayTotals.collections.cash)} · UPI ${currency(dayTotals.collections.upi)} · card ${currency(dayTotals.collections.card)}`,'billing'):'',
    has('crm')?metric('Clients served',servedToday,'♙','rose',`${walkIns} walk-ins · ${state.customers.length} clients in your circle`,'customers'):'',
    has('inventory')?metric('Low inventory',lowStockProducts.length,'▧','blue',`${lowStockProducts.length} products at or below minimum stock`,'inventory'):'',
    has('billing')?metric('Payments due',currency(paymentsDue),'₹','gold',`${dueBills.length} bills with outstanding balances`,'billing'):''
  ].filter(Boolean).join('');
  const quickActions=[
    has('crm')?'<button class="quick-action" data-action="customer"><span>♙</span>New client</button>':'',
    has('appointments')?'<button class="quick-action" data-action="appointment"><span>◷</span>Book a visit</button><button class="quick-action" data-action="walk-in"><span>＋</span>Walk-in client</button>':'',
    has('billing')?'<button class="quick-action" data-action="bill"><span>▤</span>Create a bill</button>':'',
    has('inventory')?'<button class="quick-action" data-action="stock"><span>▧</span>Update stock</button>':''
  ].join('');
  const headerActions=[has('finance')?'<button class="button" data-action="expense">＋ Add expense</button>':'',has('appointments')?'<button class="button primary" data-action="appointment">＋ New appointment</button>':''].join('');
  const appointmentPanel=has('appointments')?`<article class="panel"><div class="panel-header"><div><h2 class="panel-title">On today's diary</h2><p class="panel-subtitle">${todays.length} moments to make</p></div><button class="panel-link" data-page="appointments">See all →</button></div><div class="appointment-list">${appointmentRows}</div></article>`:'';
  const reminderPanel=has('crm')?`<article class="panel"><div class="panel-header"><div><h2 class="panel-title">Little things to remember</h2><p class="panel-subtitle">Your personal reminder centre</p></div><button class="panel-link" data-page="reminders">All reminders →</button></div>${reminders || '<div class="empty-state">Nothing waiting for you.</div>'}</article>`:'';
  const rawGreetingName=String(activeUser?.staffName||activeUser?.email?.split('@')[0]||'').trim().split(/[\s._-]+/)[0];
  const greetingName=rawGreetingName?rawGreetingName[0].toUpperCase()+rawGreetingName.slice(1):'';
  return `${pageHeader(`${pageMeta.dashboard[1]}${greetingName?`, ${esc(greetingName)}`:''}`, 'Here’s what’s happening at your studio today.', headerActions)}
    <section class="dashboard-hero"><div class="hero-copy"><div class="eyebrow">${today.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</div><h1>A beautiful day to make someone feel wonderful.</h1><p>${has('appointments')?`You have <strong>${todays.length} appointments</strong> today${arrived?` · ${arrived} already here`:''}. Take a breath, you’ve got this.`:'Your parlour workspace is ready.'}</p></div><div class="hero-decoration">m</div><div class="hero-actions">${has('crm')?'<button class="button light" data-action="customer">＋ Add a client</button>':''}${has('appointments')?'<button class="button hero-secondary" data-page="appointments">View today’s diary →</button>':''}</div></section>
    ${metrics?`    <section class="metric-grid dashboard-metrics">${metrics}</section>`:''}
    <section class="dashboard-grid">${has('billing')?`<article class="panel"><div class="panel-header"><div><h2 class="panel-title">A week at a glance</h2><p class="panel-subtitle">Recorded bill sales · last seven days</p></div><div class="chart-legend"><span><i class="legend-dot"></i>Sales</span><span><i class="legend-dot alt"></i>Today</span></div></div><div class="chart-area"><svg class="chart-svg" viewBox="0 0 500 145" preserveAspectRatio="none" role="img" aria-label="Recorded sales for the last seven days"><line x1="20" y1="126" x2="490" y2="126" stroke="#eeece6"/><line x1="20" y1="82" x2="490" y2="82" stroke="#f1efea" stroke-dasharray="3 5"/><line x1="20" y1="39" x2="490" y2="39" stroke="#f1efea" stroke-dasharray="3 5"/>${chartBars}${chartDays.map((item,index)=>`<text x="${28+index*68}" y="142" fill="#999991" font-size="9">${fmtDate(item.date,{weekday:'short'})}</text>`).join('')}</svg></div></article>`:''}${appointmentPanel}</section>
    <section class="dashboard-lower">${reminderPanel}${quickActions?`<article class="panel"><div class="panel-header"><div><h2 class="panel-title">A few quick things</h2><p class="panel-subtitle">Make a start, in just a tap</p></div></div><div class="quick-grid">${quickActions}</div></article>`:''}</section>`;
}
function metric(label, value, icon, color, note, page = '', filterKey = '', filterType = 'reminder') {
  const filterAttribute=filterType==='billing'?'data-billing-filter':filterType==='inventory'?'data-inventory-filter':'data-reminder-filter';
  const filterList=filterType==='billing'?'billingRegister':filterType==='inventory'?'stockRegister':'reminderRows';
  const attributes=page?`class="metric-card metric-card-link" data-page="${esc(page)}" role="link" tabindex="0" aria-label="Open ${esc(label)} section"`:filterKey?`class="metric-card metric-card-filter" ${filterAttribute}="${esc(filterKey)}" role="button" tabindex="0" aria-controls="${filterList}" aria-label="Show ${esc(label)} list"`:'class="metric-card"';
  return `<article ${attributes}><div class="metric-top"><span>${label}</span><span class="metric-icon ${color}">${icon}</span></div><div class="metric-value">${value}</div><div class="metric-note">${note}</div></article>`;
}
function renderCustomers() {
  const actions = `<div class="table-toolbar"><input class="inline-search" id="tableSearch" placeholder="Search client name, ID, phone or package..." /><select class="filter-select" id="customerFilter"><option value="">All relationships</option><option>Regular</option><option>New</option><option>Gold member</option><option>Silver member</option><option>Package customer</option><option>Privilege Member</option></select><select class="filter-select" id="customerSegment"><option value="">All segments</option>${[['new','New clients'],['regular','Regular clients'],['high-spending','High spending'],['privilege','Privilege members'],['package','Package clients'],['birthday','Birthday this month'],['anniversary','Anniversary this month'],['inactive','Inactive 60+ days'],['lost','Lost 1+ year']].map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}${(state.savedSegments||[]).map((item)=>`<option value="saved:${esc(item.id)}">Saved · ${esc(item.name)}</option>`).join('')}</select><button class="button" data-action="save-segment">Save list</button><button class="button" data-export="customer-segment">Export list</button><button class="button primary" data-action="customer">＋ New client</button></div>`;
  const rows = state.customers.map((item, index) => `<tr data-customer="${esc(item.id)}"><td><div class="table-person">${avatar(item.name,index)}<span><strong>${esc(item.name)}</strong><small>${esc(item.id)}</small></span></div></td><td>${esc(item.phone)}</td><td>${esc(item.locality || '—')}</td><td>${item.visits} visits</td><td>${fmtDate(item.lastVisit)}</td><td>${currency(item.spent)}</td><td><span class="status ${statusClass(item.status)}">${esc(item.status)}</span></td><td><div class="table-actions"><a class="icon-action" href="tel:${encodeURIComponent(item.phone||'')}" title="Call client">${actionIcon('call')}</a><a class="icon-action" href="${whatsappUrl(item.whatsapp||item.phone,whatsappMessage('general',{customer:item.name,studio:state.settings.name||'Beau-Sense Studio'}))}" target="_blank" rel="noopener" title="WhatsApp client">${actionIcon('message')}</a><button class="icon-action" data-profile="${esc(item.id)}" aria-label="View profile">${actionIcon('profile')}</button></div></td></tr>`).join('');
  return `${pageHeader('Your clients, remembered', 'A thoughtful record of everyone who walks through your door.', actions)}<div class="notice-banner"><span>✦</span><span><strong>Every client is unique.</strong> Add beauty preferences, sensitivities and special notes to make their next visit feel personal.</span></div><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Client directory</h2><p class="panel-subtitle">${state.customers.length} clients · ${state.customers.filter((c) => c.status.toLowerCase().includes('member')).length} members</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Client</th><th>Phone</th><th>Locality</th><th>Visits</th><th>Last visit</th><th>Lifetime value</th><th>Relationship</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="8"><div class="empty-state"><strong>No clients here yet</strong>Add your first client to begin.</div></td></tr>'}</tbody></table></div><div class="table-footer">Client IDs are generated automatically</div></article>`;
}
function renderAppointments() {
  const date = new Date(`${activeDate}T12:00:00`);
  let start = new Date(date), end = new Date(date);
  const rangeView = appointmentView === 'week' || appointmentView === 'month' ? appointmentView : 'day';
  if (rangeView === 'week') {
    start.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    end = new Date(start); end.setDate(start.getDate() + 7);
  } else if (rangeView === 'month') {
    const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
    start = new Date(monthStart);
    start.setDate(monthStart.getDate() - ((monthStart.getDay() + 6) % 7));
    end = new Date(date.getFullYear(), date.getMonth() + 1, 1);
    end.setDate(end.getDate() + (7 - ((end.getDay() + 6) % 7)) % 7);
  } else end.setDate(date.getDate() + 1);
  const from = dateISO(start), until = dateISO(end);
  const appointments = state.appointments.filter((item) => appointmentDateKey(item.date) >= from && appointmentDateKey(item.date) < until)
    .filter((item) => !appointmentFilters.staff || item.staff === appointmentFilters.staff)
    .filter((item) => !appointmentFilters.service || (item.services || [item.service]).some((name) => name.toLowerCase().includes(appointmentFilters.service.toLowerCase())))
    .filter((item) => !appointmentFilters.status || item.status === appointmentFilters.status);
  appointments.sort((a,b) => `${appointmentDateKey(a.date)}${a.time}`.localeCompare(`${appointmentDateKey(b.date)}${b.time}`));
  const period = rangeView === 'month' ? date.toLocaleDateString('en-IN',{month:'long',year:'numeric'}) : rangeView === 'week' ? `${fmtDate(from,{month:'short',day:'numeric'})} – ${fmtDate(dateISO(new Date(end.getTime()-86400000)),{month:'short',day:'numeric'})}` : activeDate === dateISO() ? "Today's appointments" : fmtDate(activeDate, { weekday: 'long', month: 'long', day: 'numeric' });
  const hours=Array.from({length:14},(_,index)=>index+8);
  const dayAppointments=(dayDate)=>appointments.filter((item)=>appointmentDateKey(item.date)===dayDate);
  const slotButtons=(dayDate)=>hours.map((hour)=>`<button class="calendar-slot" data-calendar-slot="${dayDate}|${String(hour).padStart(2,'0')}:00" aria-label="Add appointment on ${fmtDate(dayDate,{weekday:'long',month:'long',day:'numeric'})} at ${hour}:00"></button>`).join('');
  const timelineEvents=(dayDate)=>{
    const items=dayAppointments(dayDate).map((item)=>{
      const match=String(item.time||'').match(/^(\d{1,2}):(\d{2})$/);
      const hour=Number(match?.[1]),minute=Number(match?.[2]);
      const start=match&&hour<24&&minute<60?hour*60+minute:8*60;
      return {item,start,end:start+Math.max(15,appointmentDurationMinutes(item.duration)||60)};
    }).sort((a,b)=>a.start-b.start||a.end-b.end);
    const groups=[];
    let group=[],groupEnd=-1;
    for(const entry of items){
      if(group.length&&entry.start>=groupEnd){groups.push(group);group=[];groupEnd=-1;}
      group.push(entry);groupEnd=Math.max(groupEnd,entry.end);
    }
    if(group.length)groups.push(group);
    return groups.flatMap((entries)=> {
      const columns=[];
      entries.forEach((entry)=>{
        let column=columns.findIndex((columnEnd)=>columnEnd<=entry.start);
        if(column<0)column=columns.length;
        columns[column]=entry.end;
        entry.column=column;
      });
      const count=columns.length;
      return entries.map(({item,start:minutes,column})=>{
        const top=Math.max(0,Math.min(hours.length*56-42,(minutes-8*60)*56/60));
        const height=Math.max(38,Math.min(190,(Math.max(15,appointmentDurationMinutes(item.duration)||60))*56/60-4));
        const left=`calc(${column*100/count}% + 2px)`;
        const width=`calc(${100/count}% - 4px)`;
        const service=(item.services||[item.service]).join(' · ');
        return `<button class="calendar-event status-${statusClass(item.status)}" draggable="true" style="top:${top}px;height:${height}px;left:${left};width:${width}" data-edit-appointment="${esc(item.id)}" data-drag-appointment="${esc(item.id)}" title="Drag to reschedule · ${esc(`${item.time} · ${item.customer} · ${service} · ${item.staff}`)}"><strong>${esc(item.time)} · ${esc(item.customer)}</strong><span>${esc(service)}</span><small>${esc(item.staff)} · ${esc(item.status)}</small></button>`;
      });
    }).join('');
  };
  const weekDates=Array.from({length:7},(_,index)=>{const current=new Date(start);current.setDate(start.getDate()+index);return dateISO(current);});
  const weekHeader=`<div class="calendar-time-spacer"></div>${weekDates.map((dayDate)=>`<div class="calendar-day-heading ${dayDate===dateISO()?'is-today':''}"><span>${fmtDate(dayDate,{weekday:'short'})}</span><strong>${Number(dayDate.slice(-2))}</strong><small>${dayAppointments(dayDate).length} visits</small></div>`).join('')}`;
  const dayHeader=`<div class="calendar-time-spacer"></div><div class="calendar-day-heading is-single ${activeDate===dateISO()?'is-today':''}"><span>${fmtDate(activeDate,{weekday:'long'})}</span><strong>${Number(activeDate.slice(-2))}</strong><small>${dayAppointments(activeDate).length} visits</small></div>`;
  const hourLabels=hours.map((hour)=>`<div class="calendar-hour-label">${String(hour).padStart(2,'0')}:00</div>`).join('');
  const weekCalendar=`<div class="calendar-scroll"><div class="calendar-grid calendar-week-grid"><div class="calendar-grid-header">${weekHeader}</div><div class="calendar-grid-body"><div class="calendar-hours">${hourLabels}</div>${weekDates.map((dayDate)=>`<div class="calendar-day-column" data-drop-date="${dayDate}"><div class="calendar-slot-stack">${slotButtons(dayDate)}</div>${timelineEvents(dayDate)}</div>`).join('')}</div></div></div>`;
  const dayCalendar=`<div class="calendar-scroll calendar-day-scroll"><div class="calendar-grid calendar-single-grid"><div class="calendar-grid-header">${dayHeader}</div><div class="calendar-grid-body"><div class="calendar-hours">${hourLabels}</div><div class="calendar-day-column" data-drop-date="${activeDate}"><div class="calendar-slot-stack">${slotButtons(activeDate)}</div>${timelineEvents(activeDate)}</div></div></div></div>`;
  const monthStart=new Date(start);
  const totalDays=Math.round((end.getTime()-monthStart.getTime())/86400000);
  const monthCells=Array.from({length:totalDays},(_,index)=>{
    const cellDate=new Date(monthStart);cellDate.setDate(monthStart.getDate()+index);
    const dayDate=dateISO(cellDate);
    const entries=dayAppointments(dayDate);
    return `<section class="calendar-month-cell ${cellDate.getMonth()===date.getMonth()?'':'is-outside'} ${dayDate===dateISO()?'is-today':''}" data-drop-date="${dayDate}"><button class="calendar-date-link" data-calendar-date="${dayDate}" aria-label="View ${fmtDate(dayDate,{weekday:'long',month:'long',day:'numeric'})}">${cellDate.getDate()}</button>${entries.slice(0,3).map((item)=>`<button class="calendar-month-event status-${statusClass(item.status)}" draggable="true" data-drag-appointment="${esc(item.id)}" data-edit-appointment="${esc(item.id)}" title="Drag to reschedule · ${esc(`${item.time} · ${item.customer} · ${(item.services||[item.service]).join(' · ')}`)}"><strong>${esc(item.time)}</strong> ${esc(item.customer)}</button>`).join('')}${entries.length>3?`<span class="calendar-more">+${entries.length-3} more</span>`:''}<button class="calendar-month-add" data-calendar-slot="${dayDate}|10:00" aria-label="Add appointment on ${fmtDate(dayDate,{month:'long',day:'numeric'})}">＋</button></section>`;
  }).join('');
  const monthCalendar=`<div class="calendar-month-scroll"><div class="calendar-month-grid"><div class="calendar-month-weekdays">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((label)=>`<span>${label}</span>`).join('')}</div>${monthCells}</div></div>`;
  const calendar=appointmentView==='week'?weekCalendar:appointmentView==='month'?monthCalendar:dayCalendar;
  return `${pageHeader('Appointment diary','A little time set aside for the people who matter.',`<button class="button" data-action="customer">＋ Walk-in client</button><button class="button primary" data-action="appointment">＋ New appointment</button>`)}<article class="panel appointment-calendar-panel"><div class="panel-header appointment-calendar-toolbar"><div><h2 class="panel-title">${period}</h2><p class="panel-subtitle">${appointments.length} visits scheduled · Select a visit to edit or an open time to book.</p><div class="heading-actions calendar-view-switcher" role="group" aria-label="Calendar view">${[['day','Day'],['week','Week'],['month','Month']].map(([view,label])=>`<button class="button small ${appointmentView===view?'primary':''}" data-calendar-view="${view}" aria-pressed="${appointmentView===view}">${label}</button>`).join('')}</div></div><div class="table-toolbar calendar-date-controls"><button class="button small" data-date-offset="-1" aria-label="Previous ${rangeView}">←</button>${dateEntryMarkup('appointmentDate','',activeDate,'filter-select',false,'appointment date')}<button class="button small" data-date-offset="1" aria-label="Next ${rangeView}">→</button><button class="button small ${activeDate===dateISO()?'primary':''}" data-date-today>Today</button></div></div><div class="panel-header appointment-calendar-filters"><div class="table-toolbar"><select class="filter-select" data-appointment-filter="staff"><option value="">All beauticians</option>${state.staff.map((staff)=>`<option ${appointmentFilters.staff===staff.name?'selected':''}>${esc(staff.name)}</option>`).join('')}</select><select class="filter-select" data-appointment-filter="service"><option value="">All services</option>${state.services.map((service)=>`<option ${appointmentFilters.service===service.name?'selected':''}>${esc(service.name)}</option>`).join('')}</select><select class="filter-select" data-appointment-filter="status"><option value="">All statuses</option>${['Booked','Confirmed','Arrived','Service Started','Completed','Cancelled','No Show'].map((status)=>`<option ${appointmentFilters.status===status?'selected':''}>${status}</option>`).join('')}</select></div></div>${calendar}<div class="table-footer">Appointments are stored in the studio database</div></article>`;
}
function renderReminders() {
  const items = getReminderItems();
  const rows = items.map((item,index) => `<tr data-reminder-type="${esc(item.type)}" data-reminder-date="${esc(item.date)}"><td><span class="status ${statusClass(item.type === 'Birthday' || item.type === 'Anniversary' ? 'active' : item.type === 'Package' || item.type === 'Membership' ? 'booked' : 'in-progress')}">${esc(item.type)}</span></td><td><div class="table-person">${avatar(item.customer,index)}<span><strong>${esc(item.customer)}</strong><small>${esc(item.detail)}</small></span></div></td><td>${fmtDate(item.date, { month: 'short', day: 'numeric', year: 'numeric' })}</td><td><span class="status ${statusClass(item.status)}">${esc(item.status)}</span></td><td><a class="icon-action" href="tel:${encodeURIComponent(item.phone || '')}" title="Call ${esc(item.customer)}">${actionIcon('call')}</a><a class="icon-action" href="${whatsappUrl(item.phone,reminderWhatsAppMessage(item))}" target="_blank" rel="noopener" title="WhatsApp">${actionIcon('message')}</a><a class="icon-action" href="sms:${encodeURIComponent(item.phone || '')}?body=${encodeURIComponent(`Hello ${item.customer}, a note from Beau-Sense Studio: ${item.detail}`)}" title="SMS">${actionIcon('message')}</a><button class="button small" data-contact="${esc(item.id)}">Mark contacted</button> <button class="icon-action" data-snooze="${esc(item.id)}" title="Snooze 7 days">${actionIcon('clock')}</button></td></tr>`).join('');
  return `${pageHeader('A little note, right on time', 'Birthdays, anniversaries, service cycles, packages and follow-ups.', `<button class="button" data-action="followup">＋ Add follow-up</button>`)}<div class="metric-grid">${metric('Due today', items.filter((item) => item.date <= dateISO()).length, '◷', 'rose', 'Ready for a friendly reach-out', '', 'due')}${metric('Birthday & anniversary', items.filter((item) => item.type === 'Birthday' || item.type === 'Anniversary').length, '♡', 'gold', 'Celebrate the little things', '', 'birthday')}${metric('Service reminders', items.filter((item) => item.type === 'Service due').length, '✳', 'green', 'Bring a favourite ritual back', '', 'service')}${metric('Packages & memberships', items.filter((item) => ['Package','Membership'].includes(item.type)).length, '✦', 'blue', 'Usage and renewal nudges', '', 'packages')}</div><article class="panel" id="reminderCenter"><div class="panel-header"><div><h2 class="panel-title">Reminder centre</h2><p class="panel-subtitle">Generated from client birthdays, anniversaries, visit dates, appointments, packages, stock and account balances.</p></div><select class="filter-select" id="reminderFilter"><option value="">All reminders</option><option value="due">Due</option><option value="upcoming">Upcoming</option><option value="birthday">Birthdays & anniversaries</option><option value="service">Service reminders</option><option value="packages">Packages & memberships</option></select></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Reminder</th><th>Client & note</th><th>Due date</th><th>Status</th><th>Actions</th></tr></thead><tbody id="reminderRows">${rows || '<tr class="no-reminders-empty"><td colspan="5"><div class="empty-state">No reminders to show.</div></td></tr>'}<tr class="filtered-reminder-empty" hidden><td colspan="5"><div class="empty-state">No reminders match this filter.</div></td></tr></tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Clients to welcome back</h2><p class="panel-subtitle">Automatically identified from each client’s last visit date.</p></div><select class="filter-select" id="inactiveThreshold">${[[30,'Away 30+ days'],[60,'Away 60+ days'],[90,'Away 90+ days'],[180,'Away 6+ months'],[365,'Away 1+ year']].map(([value,label])=>`<option value="${value}" ${value===inactiveThreshold?'selected':''}>${label}</option>`).join('')}</select></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Client</th><th>Last visit</th><th>Days away</th><th>Lifetime value</th><th>Actions</th></tr></thead><tbody>${inactiveCustomers(inactiveThreshold).map((customer)=>`<tr><td><strong>${esc(customer.name)}</strong></td><td>${fmtDate(customer.lastVisit)}</td><td>${customer.daysAway} days</td><td>${currency(customer.spent)}</td><td><a class="icon-action" href="tel:${encodeURIComponent(customer.phone)}" title="Call">${actionIcon('call')}</a><a class="icon-action" href="${whatsappUrl(customer.phone,whatsappMessage('welcomeBack',{customer:customer.name,studio:state.settings.name||'Beau-Sense Studio',daysAway:customer.daysAway}))}" target="_blank" rel="noopener" title="WhatsApp">${actionIcon('message')}</a></td></tr>`).join('') || '<tr><td colspan="5"><div class="empty-state">No clients have crossed this interval.</div></td></tr>'}</tbody></table></div></article>`;
}
function renderBilling() {
  const all=state.bills.slice().reverse();
  const bills=all.filter((bill)=>{
    const client=currentCustomer(bill.customer);
    const terms=`${bill.id} ${bill.date} ${bill.customer} ${client?.phone||''} ${bill.paymentMode} ${bill.service}`.toLowerCase();
    const quickMatch=billFilters.quick==='today'?!bill.cancelled&&bill.date===dateISO():billFilters.quick==='pending'?!bill.cancelled&&Number(bill.due)>0:true;
    return quickMatch&&(!billFilters.search||terms.includes(billFilters.search.toLowerCase()))&&(!billFilters.date||bill.date===billFilters.date)&&(!billFilters.mode||bill.paymentMode===billFilters.mode);
  });
  const rows = bills.map((bill) => `<tr><td><button class="panel-link" data-view-bill="${esc(bill.id)}"><strong>${esc(bill.id)}</strong></button></td><td>${fmtDate(bill.date, { month: 'short', day: 'numeric', year: 'numeric' })}</td><td>${esc(bill.customer)}<small class="muted-cell"> · ${esc(currentCustomer(bill.customer)?.phone||'')}</small></td><td>${esc(bill.service)}</td><td>${currency(bill.total)}</td><td>${esc(bill.paymentMode)}${bill.paymentSplits?`<small class="muted-cell"> · ${bill.paymentSplits.map((p)=>`${p.mode} ${currency(p.amount)}`).join(', ')}</small>`:''}</td><td><span class="status ${bill.cancelled?'cancelled':statusClass(bill.due ? 'Pending' : 'Paid')}">${bill.cancelled?'Cancelled':bill.due?`${currency(bill.due)} due`:'Paid'}</span></td><td><div class="table-actions bill-actions"><button class="icon-action bill-action bill-action-print" data-print-bill="${esc(bill.id)}" title="Print bill" aria-label="Print bill">${actionIcon('print')}</button>${!bill.cancelled?`<button class="icon-action bill-action bill-action-share" data-share-bill="${esc(bill.id)}" title="Share bill on WhatsApp" aria-label="Share bill with client on WhatsApp">${actionIcon('message')}</button>`:''}${!bill.cancelled&&bill.due>0?`<button class="icon-action bill-action bill-action-payment" data-collect-payment="${esc(bill.id)}" title="Record payment" aria-label="Record payment for bill">${actionIcon('payment')}</button>`:''}${!bill.cancelled&&Number(bill.due||0)<=0&&Number(bill.paid||0)>Number(bill.refunded||0)?`<button class="icon-action bill-action bill-action-refund" data-refund-bill="${esc(bill.id)}" title="Refund" aria-label="Refund bill">${actionIcon('refund')}</button>`:''}</div></td></tr>`).join('');
  const expenseRows=state.expenses.slice().reverse().map((item)=>`<tr><td>${fmtDate(item.date,{month:'short',day:'numeric',year:'numeric'})}</td><td><strong>${esc(item.label)}</strong><small class="muted-cell"> · ${esc(item.remarks||'')}</small></td><td>${esc(item.category)}</td><td>${esc(item.mode)}</td><td>${currency(item.amount)}</td></tr>`).join('');
  const outstanding=state.bills.filter((bill)=>!bill.cancelled).reduce((sum,bill)=>sum+Number(bill.due||0),0);
  const billRegisterTitle={today:'Today’s collection',pending:'Pending payments',all:'All bills'}[billFilters.quick]||'Bill register';
  const register=billingRegister==='expenses'
    ? `<div class="panel-header"><div><h2 class="panel-title">Expense register</h2><p class="panel-subtitle">${state.expenses.length} recorded expenses · Category, payment mode, notes and amount.</p></div><button class="button small" data-export="expenses">Download CSV</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>What it was for</th><th>Category</th><th>Paid by</th><th>Amount</th></tr></thead><tbody>${expenseRows||'<tr><td colspan="5"><div class="empty-state">No expenses recorded yet.</div></td></tr>'}</tbody></table></div>`
    : `<div class="panel-header"><div><h2 class="panel-title">${billRegisterTitle}</h2><p class="panel-subtitle">${bills.length} of ${state.bills.length} records · Search by bill, client, mobile or payment mode.</p></div><div class="table-toolbar"><input class="inline-search" id="billSearch" placeholder="Bill, client or phone" value="${esc(billFilters.search)}">${dateEntryMarkup('billDate','',billFilters.date,'filter-select',false,'bill date')}<select class="filter-select" id="billMode"><option value="">All payment modes</option>${['Cash','UPI','Debit Card','Credit','Bank Transfer','Multiple'].map((mode)=>`<option ${billFilters.mode===mode?'selected':''}>${mode}</option>`).join('')}</select><button class="button small" data-export="bills">Download CSV</button></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Bill no.</th><th>Date</th><th>Client / mobile</th><th>Services & products</th><th>Amount</th><th>Payment</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows || '<tr><td colspan="8"><div class="empty-state"><strong>No bills match</strong>Create a bill or adjust your search filters.</div></td></tr>'}</tbody></table></div>`;
  return `${pageHeader('Bills & payments', 'A graceful finish to every visit.', `<button class="button primary" data-action="bill">＋ Create a bill</button>`)}<section class="metric-grid">${metric('Today’s collection', currency(salesToday()), '₹', 'green', 'Net of cancelled bills', '', 'today', 'billing')}${metric('Pending payments', currency(outstanding), '◷', 'gold', 'Client balances to follow up', '', 'pending', 'billing')}${metric('Bills created', state.bills.length, '▤', 'blue', 'Historical records stay unchanged', '', 'all', 'billing')}${metric('Recorded expenses', currency(state.expenses.reduce((sum,item) => sum + Number(item.amount||0),0)), '↘', 'rose', 'Add studio expenses as they happen', '', 'expenses', 'billing')}</section><article class="panel" id="billingRegister">${register}</article>`;
}
function renderServices() {
  const rows = state.services.map((service) => `<tr><td><strong>${esc(service.name)}</strong><small class="muted-cell"> · ${esc(service.id)}</small></td><td><span class="status in-progress">${esc(service.category)}</span></td><td>${service.priceType==='Fixed'?currency(service.fixedPrice??service.medium):currency(service.short)}</td><td>${service.priceType==='Fixed'?currency(service.fixedPrice??service.medium):currency(service.medium)}</td><td>${service.priceType==='Fixed'?currency(service.fixedPrice??service.medium):`${currency(service.long)} / ${currency(service.extraLong??service.long)}`}</td><td>${esc(service.duration)}</td><td>${service.reminder ? `${service.reminder} days` : '—'}</td><td><span class="status ${service.active===false?'inactive':'active'}">${service.active===false?'Inactive':'Active'}</span></td><td><button class="icon-action" data-edit-service="${esc(service.id)}" title="Edit rate" aria-label="Edit rate">${actionIcon('edit')}</button><button class="icon-action ${service.active===false?'is-inactive':'is-active'}" data-toggle-service="${esc(service.id)}" title="Toggle active status" aria-label="Toggle active status">${actionIcon('toggle')}</button></td></tr>`).join('');
  return `${pageHeader('Your service menu', 'Every detail, from the first hello to the right rate.', `<button class="button" data-export="services">Download rate card</button><button class="button primary" data-action="service">＋ Add a service</button>`)}<div class="notice-banner"><span>✳</span><span><strong>Flexible pricing.</strong> Set a fixed price or hair-length rates, add tax and choose whether discounts are allowed. Price changes keep a dated rate history.</span></div><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Services & rate card</h2><p class="panel-subtitle">${state.services.filter((s)=>s.active!==false).length} active services · Prices in Indian rupees</p></div><select class="filter-select" id="serviceFilter"><option value="">All categories</option>${[...new Set(state.services.map((s) => s.category))].map((cat) => `<option>${esc(cat)}</option>`).join('')}</select></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Service</th><th>Category</th><th>Short / fixed</th><th>Medium</th><th>Long / extra long</th><th>Duration</th><th>Reminder</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
}
function renderInventory() {
  const expiresSoon=(batch)=>batch.expiry&&Number(batch.remaining??batch.quantity??0)>0&&daysBetween(dateISO(),batch.expiry)<=45&&daysBetween(dateISO(),batch.expiry)>=0;
  const search=inventoryFilters.search.trim().toLowerCase();
  const filteredProducts=state.products.filter((item)=>{
    const matchesCardFilter=inventoryFilter==='low'?item.stock<=item.minimum:inventoryFilter==='retail'?['Retail','Both'].includes(item.category):inventoryFilter==='expiring'?(item.batches||[]).some(expiresSoon):true;
    const terms=`${item.name||''} ${item.brand||''} ${item.id||''} ${item.category||''} ${item.unit||''}`.toLowerCase();
    const matchesLevel=inventoryFilters.level==='low'?item.stock>0&&item.stock<=item.minimum:inventoryFilters.level==='out'?item.stock<=0:inventoryFilters.level==='in-stock'?item.stock>item.minimum:true;
    return matchesCardFilter&&(!search||terms.includes(search))&&(!inventoryFilters.category||item.category===inventoryFilters.category)&&matchesLevel;
  });
  const rows = filteredProducts.map((item) => {
    const batches=(item.batches||[]).filter((batch)=>Number(batch.remaining??batch.quantity??0)>0);
    const expiringDates=batches.filter(expiresSoon).map((batch)=>batch.expiry).sort();
    const earliestExpiry=(inventoryFilter==='expiring'?expiringDates[0]:batches.map((batch)=>batch.expiry).filter(Boolean).sort()[0])||item.expiry;
    return `<tr><td><div class="table-person"><span class="metric-icon ${item.category === 'Retail' ? 'green' : 'gold'}">${item.category === 'Retail' ? '▤' : '✳'}</span><span><strong>${esc(item.name)}</strong><small>${esc(item.brand||item.id)} · ${esc(item.category)} · ${esc(item.unit||'units')} · ${batches.length} live batches</small></span></div></td><td>${item.openingStock??item.stock}</td><td>${item.purchased||0}</td><td>${item.usedSold||0}</td><td><strong>${item.stock}</strong> ${item.stock<=0?'<span class="status overdue">Out</span>':item.stock<=item.minimum?'<span class="status pending">Low</span>':'units'}</td><td>${item.minimum}</td><td>${currency(item.cost)}</td><td>${item.price ? currency(item.price) : 'Studio use'}</td><td>${fmtDate(earliestExpiry)}</td><td><div class="table-actions"><button class="button small" data-edit-product="${esc(item.id)}">Edit</button><button class="button small" data-adjust-stock="${esc(item.id)}">Adjust</button></div></td></tr>`;
  }).join('');
  const suppliers = state.suppliers.map((supplier) => `<tr><td><strong>${esc(supplier.name)}</strong><small class="muted-cell"> · ${esc(supplier.contactPerson||'')}</small></td><td>${esc(supplier.phone)}${supplier.whatsapp?` · WA ${esc(supplier.whatsapp)}`:''}</td><td>${esc(supplier.products || '—')}</td><td>${currency(supplier.balance)}</td><td><span class="status ${supplier.balance ? 'pending' : 'paid'}">${supplier.balance ? 'Outstanding' : 'Clear'}</span></td><td>${supplier.balance?`<button class="button small" data-supplier-payment="${esc(supplier.name)}">Pay</button>`:''}</td></tr>`).join('');
  const purchases=(state.purchases||[]).slice().reverse().map((purchase)=>`<tr><td>${fmtDate(purchase.date)}</td><td>${esc(purchase.supplier)}</td><td>${esc(purchase.invoiceNumber||'—')}</td><td>${esc(purchase.product)} · ${purchase.quantity}</td><td>${currency(purchase.total)}</td><td>${currency(purchase.paid)}</td><td>${currency(purchase.outstanding)}</td><td>${fmtDate(purchase.expiry)}</td></tr>`).join('');
  const transferButton=branchList.filter((item)=>item.active).length>1&&activeUser?.role!=='Receptionist'?'<button class="button" data-action="transfer">⇄ Transfer stock</button>':'';
  const expiringCount=state.products.filter((product)=>(product.batches||[]).some(expiresSoon)).length;
  const registerTitle={all:'Current stock',low:'Need a top-up',retail:'Retail stock',expiring:'Expiring soon'}[inventoryFilter]||'Current stock';
  const categoryOptions=[...new Set(state.products.map((item)=>item.category).filter(Boolean))].sort().map((category)=>`<option value="${esc(category)}" ${inventoryFilters.category===category?'selected':''}>${esc(category)}</option>`).join('');
  const stockSearch=`<form class="table-toolbar stock-filters" id="stockSearchForm"><div class="search-control"><input class="inline-search" id="stockSearch" aria-label="Search current stock" placeholder="Product, brand or ID" value="${esc(inventoryFilters.search)}"><button class="search-button" type="submit">Search</button></div><select class="filter-select" id="stockCategoryFilter" aria-label="Filter by product category"><option value="">All categories</option>${categoryOptions}</select><select class="filter-select" id="stockLevelFilter" aria-label="Filter by stock level"><option value="">All stock levels</option><option value="in-stock" ${inventoryFilters.level==='in-stock'?'selected':''}>Above minimum</option><option value="low" ${inventoryFilters.level==='low'?'selected':''}>Low stock</option><option value="out" ${inventoryFilters.level==='out'?'selected':''}>Out of stock</option></select></form>`;
  return `${pageHeader('Stock, at a glance', 'Retail favourites and back-bar essentials, all in one place.', `<button class="button" data-action="supplier">＋ Supplier</button><button class="button" data-action="purchase">＋ Record purchase</button>${transferButton}<button class="button primary" data-action="product">＋ Add product</button>`)}<section class="metric-grid">${metric('Product lines', state.products.length, '▧', 'green', 'Retail & consumables', '', 'all', 'inventory')}${metric('Need a top-up', state.products.filter((p) => p.stock <= p.minimum).length, '!', 'rose', 'At or below your minimum level', '', 'low', 'inventory')}${metric('Retail on hand', currency(state.products.filter((p) => ['Retail','Both'].includes(p.category)).reduce((sum,p) => sum + Number(p.stock||0)*Number(p.cost||0),0)), '₹', 'gold', 'Estimated purchase value', '', 'retail', 'inventory')}${metric('Expiring soon', expiringCount, '◷', 'blue', 'Live batches within 45 days', '', 'expiring', 'inventory')}</section><article class="panel" id="stockRegister"><div class="panel-header"><div><h2 class="panel-title">${registerTitle}</h2><p class="panel-subtitle">${filteredProducts.length} of ${state.products.length} product lines · On hand is the live quantity; minimum is the reorder threshold.</p></div></div>${stockSearch}<div class="table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Opening</th><th>Purchased</th><th>Used / sold</th><th>On hand</th><th>Minimum</th><th>Unit cost</th><th>Retail price</th><th>Expiry</th><th>Action</th></tr></thead><tbody>${rows||'<tr><td colspan="10"><div class="empty-state">No products match this filter.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Supplier register</h2><p class="panel-subtitle">${state.suppliers.length} suppliers · Contact, supplied products and open balances.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Supplier / contact person</th><th>Mobile / WhatsApp</th><th>Products</th><th>Outstanding</th><th>Status</th><th></th></tr></thead><tbody>${suppliers || '<tr><td colspan="6"><div class="empty-state">No suppliers recorded yet.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Purchase register</h2><p class="panel-subtitle">Invoice, product, quantity, rate, paid and outstanding supplier balance.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Supplier</th><th>Invoice</th><th>Product / quantity</th><th>Total</th><th>Paid</th><th>Outstanding</th><th>Expiry</th></tr></thead><tbody>${purchases||'<tr><td colspan="8"><div class="empty-state">No purchases recorded yet.</div></td></tr>'}</tbody></table></div></article>`;
}
function renderFinance() {
  const totals=getDayTotals(dateISO());
  const expenseRows=state.expenses.slice().reverse().map((item)=>`<tr><td>${fmtDate(item.date,{month:'short',day:'numeric',year:'numeric'})}</td><td><strong>${esc(item.label)}</strong><small class="muted-cell"> · ${esc(item.remarks||'')}</small></td><td>${esc(item.category)}</td><td>${esc(item.mode)}</td><td>${currency(item.amount)}</td></tr>`).join('');
  const closingRows=state.closings.slice().reverse().map((item)=>`<tr><td>${fmtDate(item.date,{month:'short',day:'numeric',year:'numeric'})}</td><td>${currency(item.sales)}</td><td>${currency(item.cash)}</td><td>${currency(item.upi)}</td><td>${currency(item.card)}</td><td>${currency(item.credit)}</td><td>${currency(item.packageSales||0)} · ${item.packageCount||0}</td><td>${currency(item.membershipSales||0)} · ${item.membershipCount||0}</td><td>${currency(item.expenses||0)}</td><td>${currency(item.supplierPayments||0)}</td><td>${currency(item.refunds||0)}</td><td>${currency(item.expectedCash)}</td><td>${currency(item.actualCash)}</td><td><span class="status ${Number(item.difference)===0?'paid':'pending'}">${currency(item.difference)}</span></td></tr>`).join('');
  const cashRows=(state.cashEntries||[]).slice().reverse().map((item)=>`<tr><td>${fmtDate(item.date)}</td><td><span class="status ${item.direction==='in'?'paid':'pending'}">${item.direction==='in'?'Money in':'Money out'}</span></td><td>${esc(item.category)}</td><td>${esc(item.description||'')}</td><td>${esc(item.mode)}</td><td>${currency(item.amount)}</td></tr>`).join('');
  const supplierPayRows=(state.supplierPayments||[]).slice().reverse().map((item)=>`<tr><td>${fmtDate(item.date)}</td><td>${esc(item.supplier)}</td><td>${esc(item.mode)}</td><td>${currency(item.amount)}</td></tr>`).join('');
  return `${pageHeader('Keep the books feeling simple', 'Studio expenses, cash movement and an end-of-day reconciliation.', `<button class="button" data-action="cash-entry">＋ Cash movement</button><button class="button" data-action="expense">＋ Add expense</button><button class="button primary" data-action="closing">Close day</button>`)}<section class="metric-grid">${metric('Net sales today',currency(totals.sales),'₹','green','Cancelled bills excluded')}${metric('Expenses today',currency(totals.expenses),'↘','rose','Cash, UPI and card spend')}${metric('Expected cash',currency(totals.expectedCash),'▤','gold',`Opening ${currency(totals.openingCash)} + cash in − cash out`)}${metric('Supplier balances',currency(state.suppliers.reduce((sum,item)=>sum+Number(item.balance||0),0)),'◷','blue','Outstanding purchase payments')}</section><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Expense register</h2><p class="panel-subtitle">Simple daily records, with category, payment mode and notes.</p></div><button class="button small" data-export="expenses">Download CSV</button></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>What it was for</th><th>Category</th><th>Paid by</th><th>Amount</th></tr></thead><tbody>${expenseRows||'<tr><td colspan="5"><div class="empty-state">No expenses recorded yet.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Cash register · money in / out</h2><p class="panel-subtitle">Other income and cash movement. Expenses, supplier payments and refunds remain in their registers.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Movement</th><th>Category</th><th>Description</th><th>Mode</th><th>Amount</th></tr></thead><tbody>${cashRows||'<tr><td colspan="6"><div class="empty-state">No other cash movements recorded.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Supplier payments</h2><p class="panel-subtitle">Payments reduce purchase outstanding balances.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Supplier</th><th>Mode</th><th>Amount</th></tr></thead><tbody>${supplierPayRows||'<tr><td colspan="4"><div class="empty-state">No supplier payments recorded.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Daily closing</h2><p class="panel-subtitle">Sales, payment modes, package and membership receipts, expenses and cash variance.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Sales</th><th>Cash</th><th>UPI</th><th>Card</th><th>Credit</th><th>Packages sold</th><th>Memberships sold</th><th>Expenses</th><th>Supplier payments</th><th>Refunds</th><th>Expected cash</th><th>Actual cash</th><th>Difference</th></tr></thead><tbody>${closingRows||'<tr><td colspan="14"><div class="empty-state">No daily closings recorded. Use Close day to reconcile today.</div></td></tr>'}</tbody></table></div></article>`;
}
function renderTeam() {
  const month=dateISO().slice(0,7);
  const rows=state.staff.map((member,index)=>{
    const attendance=(state.attendance||[]).find((item)=>item.staff===member.name&&item.date===dateISO());
    const memberBills=state.bills.filter((bill)=>bill.staff===member.name&&bill.date.startsWith(month)&&!bill.cancelled);
    const visits=memberBills.reduce((sum,bill)=>sum+(bill.lineItems||[]).filter((line)=>line.type==='Service').length,0);
    const serviceLines=memberBills.flatMap((bill)=>bill.lineItems||[]).filter((line)=>line.type==='Service');
    const productLines=memberBills.flatMap((bill)=>bill.lineItems||[]).filter((line)=>line.type==='Retail product');
    const serviceValue=memberBills.reduce((sum,bill)=>sum+(bill.lineItems||[]).filter((line)=>line.type==='Service').reduce((total,line)=>total+Number(line.quantity||1)*Number(line.unitPrice||0),0),0);
    const billDiscounts=memberBills.reduce((sum,bill)=>sum+Number(bill.discount||0),0);
    const rate=Number(member.commissionRate||0),type=member.commissionType||'Percentage of service value';
    const earned=memberBills.length?type==='Fixed amount per service'?serviceLines.reduce((sum,line)=>sum+Number(line.quantity||1)*rate,0):type==='Percentage of product sales'?productLines.reduce((sum,line)=>sum+Number(line.quantity||1)*Number(line.unitPrice||0),0)*rate/100:Math.max(0,serviceValue-billDiscounts)*rate/100:Number(member.commission||0);
    const status=attendance?.status||member.status||'Not marked';
    return `<tr><td><div class="table-person">${avatar(member.name,index)}<span><strong>${esc(member.name)}</strong><small>${esc(teamMemberRoles(member).join(' · '))} · ${esc(type)} ${rate?`${rate}${type==='Fixed amount per service'?' ₹':'%'}`:''}</small></span></div></td><td><span class="status ${status==='Present'?'active':status==='On leave'?'pending':'cancelled'}">${esc(status)}</span></td><td>${visits||Number(member.services||0)} this month</td><td>${currency(earned)}</td><td><div class="table-actions"><button class="button small" data-attendance="${esc(member.name)}">Mark attendance</button><button class="icon-action" data-edit-staff="${esc(member.name)}" title="Edit team member" aria-label="Edit team member">${actionIcon('edit')}</button></div></td></tr>`;
  }).join('');
  const leaveRows=(state.leaves||[]).slice().reverse().map((item)=>`<tr><td><strong>${esc(item.staff)}</strong></td><td>${fmtDate(item.startDate)} – ${fmtDate(item.endDate)}</td><td>${esc(item.reason)}</td><td><span class="status ${item.status==='Approved'?'paid':item.status==='Rejected'?'cancelled':'pending'}">${esc(item.status)}</span></td><td>${item.status==='Pending'?`<button class="button small" data-leave-action="approve" data-leave="${esc(item.id)}">Approve</button> <button class="button small" data-leave-action="reject" data-leave="${esc(item.id)}">Reject</button>`:'—'}</td></tr>`).join('');
  const salaryRows=(state.salaries||[]).slice().reverse().map((item)=>{const due=Math.max(0,item.net-Number(item.paid||0)-Number(item.advances||0));return `<tr><td>${fmtDate(item.payDate)}</td><td><strong>${esc(item.staff)}</strong></td><td>${esc(item.month)}</td><td>${currency(item.net)}</td><td>${currency(item.advances||0)}</td><td>${currency(item.paid||0)}</td><td>${currency(due)}</td><td><span class="status ${due===0?'paid':'pending'}">${due===0?'Paid':'Part paid'}</span></td><td>${due?`<button class="button small" data-salary-payment="${esc(item.id)}">Pay</button>`:'—'}</td></tr>`;}).join('');
  const serviceLedger=(state.bills||[]).filter((bill)=>bill.date.startsWith(month)&&!bill.cancelled).flatMap((bill)=>(bill.lineItems||[]).filter((line)=>line.type==='Service').map((line)=>`<tr><td>${fmtDate(bill.date)}</td><td>${esc(bill.customer)}</td><td>${esc(line.name)}</td><td>${esc(bill.staff||'Not attributed')}</td><td>${Number(line.quantity||1)}</td><td>${currency(Number(line.quantity||1)*Number(line.unitPrice||0))}</td><td>${esc(bill.id)}</td></tr>`)).join('');
  return `${pageHeader('Your people, your craft', 'A team register with attendance, leave, pay and service commission.', `<button class="button" data-action="leave">＋ Leave request</button><button class="button" data-action="attendance">Mark attendance</button><button class="button primary" data-action="staff">＋ Add team member</button>`)}<article class="panel"><div class="panel-header"><div><h2 class="panel-title">Studio team</h2><p class="panel-subtitle">${state.staff.filter((person)=>person.employmentStatus!=='Inactive'&&((state.attendance||[]).find((item)=>item.staff===person.name&&item.date===dateISO())?.status||person.status)==='Present').length} of ${state.staff.filter((person)=>person.employmentStatus!=='Inactive').length} active team members present today</p></div><div class="heading-actions"><button class="button small" data-action="salary">＋ Record salary</button><button class="button small" data-action="salary-advance">＋ Salary advance</button></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Team member / employee ID</th><th>Attendance today</th><th>Services</th><th>Commission earned</th><th>Update</th></tr></thead><tbody>${rows||'<tr><td colspan="5"><div class="empty-state">Add your first team member to get started.</div></td></tr>'}</tbody></table></div><div class="table-footer">Commission is calculated from this month’s assigned service lines and the team member’s rate; legacy figures are shown when no bill detail exists.</div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Customer-level staff service ledger</h2><p class="panel-subtitle">Bill-attributed service line, client, date and value for the selected month.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Date</th><th>Customer</th><th>Service</th><th>Team member</th><th>Quantity</th><th>Line value</th><th>Bill</th></tr></thead><tbody>${serviceLedger||'<tr><td colspan="7"><div class="empty-state">No service lines recorded this month.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Leave requests</h2><p class="panel-subtitle">Review requests and keep the approval status recorded.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Team member</th><th>Dates</th><th>Reason</th><th>Status</th><th>Decision</th></tr></thead><tbody>${leaveRows||'<tr><td colspan="5"><div class="empty-state">No leave requests recorded.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Salary register</h2><p class="panel-subtitle">Gross pay, deductions, additions, advances, collections and remaining balance.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Pay date</th><th>Team member</th><th>Month</th><th>Net pay</th><th>Advances</th><th>Paid after payroll</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>${salaryRows||'<tr><td colspan="9"><div class="empty-state">No salary records yet.</div></td></tr>'}</tbody></table></div></article>`;
}
function teamMemberRoles(member) {
  const savedRoles=Array.isArray(member?.roles)?member.roles.filter((role)=>typeof role==='string'&&role.trim()):[];
  return [...new Set(savedRoles)];
}
function renderEngagement() {
  const rows = state.memberships.map((item) => `<tr><td><strong>${esc(item.name)}</strong><small class="muted-cell"> · ${esc(item.cardNumber||item.id||'')}</small></td><td>${esc(item.customer)}</td><td><span class="status ${item.type === 'Package' ? 'booked' : 'in-progress'}">${esc(item.type)}</span></td><td>${item.type==='Package'?`${Number(item.remainingSessions||0)} / ${Number(item.totalSessions||0)} sessions · `:''}${esc(item.benefit||'')}</td><td>${fmtDate(item.expiry)}</td><td>${currency(item.pendingAmount||0)} due</td><td><span class="status ${statusClass(item.status)}">${esc(item.status)}</span></td><td><div class="table-actions">${item.type==='Package'&&item.status==='Active'?`<button class="button small" data-member-action="redeem" data-member="${esc(item.name)}|${esc(item.customer)}">Redeem</button>`:''}<button class="icon-action" data-member-action="renew" data-member="${esc(item.name)}|${esc(item.customer)}" title="Renew" aria-label="Renew">${actionIcon('renew')}</button><button class="icon-action" data-member-action="extend" data-member="${esc(item.name)}|${esc(item.customer)}" title="Extend" aria-label="Extend">${actionIcon('add')}</button><button class="icon-action" data-member-action="upgrade" data-member="${esc(item.name)}|${esc(item.customer)}" title="Upgrade" aria-label="Upgrade">${actionIcon('upgrade')}</button><button class="icon-action" data-member-action="cancel" data-member="${esc(item.name)}|${esc(item.customer)}" title="Cancel" aria-label="Cancel">${actionIcon('close')}</button></div></td></tr>`).join('');
  const offerRows = state.offers.map((item,index) => `<tr><td><strong>${esc(item.name)}</strong></td><td>${esc(item.type)}</td><td>${esc(item.benefit)}</td><td>${fmtDate(item.expiry)}</td><td><span class="status ${statusClass(item.status)}">${esc(item.status)}</span></td><td>${item.status==='Active'?`<button class="button small" data-share-offer="${index}">Share on WhatsApp</button>`:'—'}</td></tr>`).join('');
  const packageRows=(state.packageMasters||[]).map((item)=>`<tr><td><strong>${esc(item.name)}</strong></td><td>${esc(item.services.join(' · '))}</td><td>${item.sessions} sessions</td><td>${item.validityDays} days</td><td>${currency(item.price)}</td><td><button class="button small" data-issue-package="${esc(item.id)}">Issue to client</button></td></tr>`).join('');
  return `${pageHeader('Thoughtful perks, lasting loyalty', 'Give people a reason to return to the rituals they love.', `<button class="button" data-action="offer">＋ Create an offer</button><button class="button" data-action="package-master">＋ Create package</button><button class="button primary" data-action="membership">＋ Add membership</button>`)}<section class="content-grid"><article class="panel info-card"><span class="metric-icon green">✦</span><h3>Memberships</h3><p>Recognise loyal clients with meaningful benefits, a card number and a clear expiry date.</p><div class="info-stat"><span>Active members</span><strong>${state.memberships.filter((m) => m.type !== 'Package'&&m.status==='Active').length}</strong></div></article><article class="panel info-card"><span class="metric-icon rose">♡</span><h3>Service packages</h3><p>Keep sessions and validity visible. Redeem a visit and the remaining balance updates with it.</p><div class="info-stat"><span>Sessions remaining</span><strong>${state.memberships.filter((m) => m.type === 'Package').reduce((sum,m)=>sum+Number(m.remainingSessions||0),0)}</strong></div></article><article class="panel info-card"><span class="metric-icon gold">☼</span><h3>Offers & promotions</h3><p>Bring seasonal offers to life, from birthday treats to a little monsoon care.</p><div class="info-stat"><span>Running offers</span><strong>${state.offers.filter((o) => o.status === 'Active').length}</strong></div></article></section><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Package master</h2><p class="panel-subtitle">Define included services, session counts, validity, price and terms.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Package</th><th>Included services</th><th>Sessions</th><th>Validity</th><th>Price</th><th></th></tr></thead><tbody>${packageRows||'<tr><td colspan="6"><div class="empty-state">Create a package master to begin.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Membership & package register</h2><p class="panel-subtitle">Track card, sessions, payments and expiry with lifecycle actions.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Membership / package</th><th>Client</th><th>Type</th><th>Benefit / sessions</th><th>Valid until</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows || '<tr><td colspan="8"><div class="empty-state">No memberships yet.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Offers & promotions</h2><p class="panel-subtitle">A small reason to celebrate every season.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Offer</th><th>Occasion</th><th>Perk</th><th>Valid until</th><th>Status</th><th>Actions</th></tr></thead><tbody>${offerRows || '<tr><td colspan="6"><div class="empty-state">Create a first offer to share with your clients.</div></td></tr>'}</tbody></table></div></article>`;
}
function getReportData(month) {
  const bills=(state.bills||[]).filter((bill)=>String(bill.date||'').startsWith(month));
  const activeBills=bills.filter((bill)=>!bill.cancelled);
  const sales=activeBills.reduce((sum,bill)=>sum+Math.max(0,Number(bill.total||0)-Number(bill.refunded||0)),0);
  const discounts=activeBills.reduce((sum,bill)=>sum+Number(bill.discount||0),0);
  const monthPayments=(state.paymentHistory||[]).filter((payment)=>String(payment.date||'').startsWith(month));
  const payments={cash:0,upi:0,card:0,credit:0,other:0};
  const addPayment=(mode,amount)=>{const key=/cash/i.test(mode)?'cash':/upi/i.test(mode)?'upi':/card/i.test(mode)?'card':/credit/i.test(mode)?'credit':'other';payments[key]+=Number(amount||0);};
  monthPayments.forEach((payment)=>addPayment(payment.mode,payment.amount));
  const recordedBillIds=new Set(monthPayments.map((payment)=>payment.billId).filter(Boolean));
  for(const bill of activeBills){
    if(recordedBillIds.has(bill.id))continue;
    if(bill.paymentSplits?.length)bill.paymentSplits.forEach((payment)=>addPayment(payment.mode,payment.amount));
    else addPayment(bill.paymentMode,bill.paid);
  }
  const refunds=(state.bills||[]).flatMap((bill)=>bill.refunds||[]).filter((refund)=>String(refund.date||'').startsWith(month)&&refund.type!=='Cancel bill');
  const expenses=(state.expenses||[]).filter((item)=>String(item.date||'').startsWith(month));
  const expenseTotal=expenses.reduce((sum,item)=>sum+Number(item.amount||0),0);
  const packageSales=(state.memberships||[]).filter((item)=>item.type==='Package'&&String(item.purchaseDate||'').startsWith(month));
  const membershipSales=(state.memberships||[]).filter((item)=>item.type!=='Package'&&String(item.issueDate||item.purchaseDate||'').startsWith(month));
  const serviceMap=new Map(),staffMap=new Map();
  for(const bill of activeBills){
    const lines=(bill.lineItems||[]).filter((line)=>line.type==='Service');
    const serviceValue=lines.reduce((sum,line)=>sum+Number(line.quantity||1)*Number(line.unitPrice||0),0);
    for(const line of lines){
      const item=serviceMap.get(line.name)||{name:line.name,count:0,value:0};
      const gross=Number(line.quantity||1)*Number(line.unitPrice||0);
      item.count+=Number(line.quantity||1);item.value+=gross*(serviceValue?Math.max(0,1-Number(bill.discount||0)/Math.max(1,Number(bill.subtotal||serviceValue))):1);
      serviceMap.set(line.name,item);
    }
    if(bill.staff){
      const item=staffMap.get(bill.staff)||{name:bill.staff,customers:new Set(),services:0,revenue:0,productSales:0,commission:0};
      item.customers.add(bill.customer);
      const servicesPerformed=lines.reduce((sum,line)=>sum+Number(line.quantity||1),0);
      item.services+=servicesPerformed;
      const gross=lines.reduce((sum,line)=>sum+Number(line.quantity||1)*Number(line.unitPrice||0),0);
      const netService=gross*(serviceValue?Math.max(0,1-Number(bill.discount||0)/Math.max(1,Number(bill.subtotal||serviceValue))):1);
      const productSales=(bill.lineItems||[]).filter((line)=>line.type==='Retail product').reduce((sum,line)=>sum+Number(line.quantity||1)*Number(line.unitPrice||0),0);
      item.revenue+=netService+productSales;
      item.productSales+=productSales;
      const staff=state.staff.find((member)=>member.name===bill.staff);
      const rate=Number(staff?.commissionRate||0),commissionType=staff?.commissionType||'Percentage of service value';
      item.commission+=commissionType==='Fixed amount per service'?servicesPerformed*rate:commissionType==='Percentage of product sales'?productSales*rate/100:commissionType==='No commission'?0:netService*rate/100;
      staffMap.set(bill.staff,item);
    }
  }
  const monthCustomers=(state.customers||[]).filter((customer)=>String(customer.since||'').startsWith(month));
  const customersByName=new Map();
  const customerTotals=new Map();
  const outstandingTotals=new Map();
  for(const bill of activeBills){
    customersByName.set(bill.customer,(customersByName.get(bill.customer)||0)+1);
    const item=customerTotals.get(bill.customer)||{name:bill.customer,bills:0,spend:0,due:0};
    item.bills+=1;item.spend+=Math.max(0,Number(bill.total||0)-Number(bill.refunded||0));item.due+=Number(bill.due||0);
    customerTotals.set(bill.customer,item);
  }
  for(const bill of (state.bills||[]).filter((record)=>!record.cancelled)){
    const item=outstandingTotals.get(bill.customer)||{name:bill.customer,due:0,oldestDueDate:bill.dueDate||bill.date,bills:0};
    item.due+=Number(bill.due||0);
    if(Number(bill.due||0)>0){item.bills+=1;item.oldestDueDate=[item.oldestDueDate,bill.dueDate||bill.date].filter(Boolean).sort()[0];}
    outstandingTotals.set(bill.customer,item);
  }
  const repeatCustomers=[...customersByName.values()].filter((count)=>count>1).length;
  const expenseByCategory=new Map();
  for(const item of expenses)expenseByCategory.set(item.category,(expenseByCategory.get(item.category)||0)+Number(item.amount||0));
  const inventoryBatches=(state.products||[]).flatMap((product)=>(product.batches||[]).map((batch)=>({...batch,product:product.name,productId:product.id,remaining:Number(batch.remaining??batch.quantity??0)})));
  const inventory={stockValue:(state.products||[]).reduce((sum,item)=>sum+Number(item.stock||0)*Number(item.cost||0),0),units:(state.products||[]).reduce((sum,item)=>sum+Number(item.stock||0),0),lowStock:(state.products||[]).filter((item)=>Number(item.stock||0)<=Number(item.minimum||0)).length,expired:inventoryBatches.filter((batch)=>batch.expiry&&batch.expiry<dateISO()&&batch.remaining>0).length,expiring:inventoryBatches.filter((batch)=>batch.expiry&&batch.expiry>=dateISO()&&batch.expiry<=shiftDate(45)&&batch.remaining>0).length,batches:inventoryBatches};
  const packageRevenue=packageSales.reduce((sum,item)=>sum+Number(item.packagePrice||0),0);
  const membershipRevenue=membershipSales.reduce((sum,item)=>sum+Number(item.fee||0),0);
  const totalCollections=Object.values(payments).reduce((sum,value)=>sum+value,0)-refunds.reduce((sum,item)=>sum+Number(item.amount||0),0);
  return {
    bills:activeBills,sales,discounts,payments,totalCollections,expenses:expenseTotal,expenseCategories:[...expenseByCategory.entries()].map(([category,amount])=>({category,amount})).sort((a,b)=>b.amount-a.amount),approxSurplus:sales+packageRevenue+membershipRevenue-expenseTotal,
    refunds:refunds.reduce((sum,item)=>sum+Number(item.amount||0),0),
    packageSales,membershipSales,packageRevenue,membershipRevenue,inventory,serviceRows:[...serviceMap.values()].sort((a,b)=>b.value-a.value),
    staffRows:[...staffMap.values()].sort((a,b)=>b.revenue-a.revenue),
    newCustomers:monthCustomers.length,repeatCustomers,averageBill:activeBills.length?sales/activeBills.length:0,
    customerOutstanding:(state.bills||[]).filter((bill)=>!bill.cancelled).reduce((sum,bill)=>sum+Number(bill.due||0),0),
    customerRows:[...customerTotals.values()].sort((a,b)=>b.spend-a.spend),
    outstandingRows:[...outstandingTotals.values()].filter((item)=>item.due>0).sort((a,b)=>b.due-a.due),
    supplierOutstanding:(state.suppliers||[]).reduce((sum,item)=>sum+Number(item.balance||0),0),
    newMemberships:membershipSales,
    packageRedemptions:(state.packageRedemptions||[]).filter((item)=>String(item.date||'').startsWith(month)),
    inventoryMovements:(state.stockMovements||[]).filter((item)=>String(item.date||'').startsWith(month)),
    lifetimeCustomers:(state.customers||[]).map((customer)=>{
      const customerBills=(state.bills||[]).filter((bill)=>bill.customerId===customer.id||bill.customer===customer.name);
      const lastVisit=customerBills.filter((bill)=>!bill.cancelled).map((bill)=>bill.date).sort().at(-1)||customer.lastVisit||'';
      return {...customer,visitCount:customerBills.filter((bill)=>!bill.cancelled).length||Number(customer.visits||0),lifetimeSpend:customerBills.filter((bill)=>!bill.cancelled).reduce((sum,bill)=>sum+Number(bill.total||0)-Number(bill.refunded||0),0)||Number(customer.spent||0),lastVisit,daysInactive:lastVisit?daysBetween(lastVisit,dateISO()):null};
    })
  };
}
function renderReports() {
  const data=getReportData(activeReportMonth);
  const [reportYear,reportMonthNumber]=activeReportMonth.split('-').map(Number);
  const previousMonthDate=new Date(reportYear,reportMonthNumber-2,1);
  const previousMonth=`${previousMonthDate.getFullYear()}-${String(previousMonthDate.getMonth()+1).padStart(2,'0')}`;
  const previousData=getReportData(previousMonth);
  const daily=getDayTotals(activeReportDate);
  const totalRevenue=data.sales+data.packageRevenue+data.membershipRevenue;
  const previousRevenue=previousData.sales+previousData.packageRevenue+previousData.membershipRevenue;
  const selectedMonthAppointments=(state.appointments||[]).filter((item)=>String(item.date||'').startsWith(activeReportMonth)&&item.status!=='Cancelled').length;
  const previousMonthAppointments=(state.appointments||[]).filter((item)=>String(item.date||'').startsWith(previousMonth)&&item.status!=='Cancelled').length;
  const hasPreviousRevenue=previousData.bills.length>0||previousData.packageSales.length>0||previousData.membershipSales.length>0;
  const hasPreviousAppointments=(state.appointments||[]).some((item)=>String(item.date||'').startsWith(previousMonth));
  const compareToPrevious=(current,previous,hasBaseline)=>{
    if(!hasBaseline)return 'No previous-month activity to compare.';
    if(previous===0)return current===0?'Unchanged from a zero baseline':'Activity after a zero baseline';
    const change=(current-previous)/Math.abs(previous)*100;
    return Math.abs(change)<0.05?'No change vs previous month':`${change>0?'Up':'Down'} ${Math.abs(change).toFixed(1)}% vs previous month`;
  };
  const customerKeyForBill=(bill)=>String(bill.customerId||currentCustomer(bill.customer)?.id||bill.customer||'');
  const currentMonthCustomers=new Set(data.bills.map(customerKeyForBill).filter(Boolean));
  const earlierCustomers=new Set((state.bills||[]).filter((bill)=>!bill.cancelled&&String(bill.date||'')<`${activeReportMonth}-01`).map(customerKeyForBill).filter(Boolean));
  const returningCustomers=[...currentMonthCustomers].filter((customer)=>earlierCustomers.has(customer)).length;
  const returningRate=currentMonthCustomers.size?`${(returningCustomers/currentMonthCustomers.size*100).toFixed(0)}%`:'—';
  const customersToReconnect=data.lifetimeCustomers.filter((customer)=>customer.daysInactive!==null&&customer.daysInactive>=60).length;
  const insightCard=(title,value,note)=>`<article class="metric-card"><span class="metric-label">${esc(title)}</span><strong class="metric-value">${esc(value)}</strong><span class="metric-note">${esc(note)}</span></article>`;
  const performanceInsights=`<article class="panel" style="margin-bottom:14px"><div class="panel-header"><div><h2 class="panel-title">Performance signals</h2><p class="panel-subtitle">Explainable month-over-month metrics for ${esc(activeReportMonth)}. No predictions are inferred from sparse history.</p></div><button class="button small" data-page="reminders">Review reminders</button></div><div class="metric-grid dashboard-metrics" style="padding:0 14px 14px">${insightCard('Monthly revenue',currency(totalRevenue),compareToPrevious(totalRevenue,previousRevenue,hasPreviousRevenue))}${insightCard('Appointments',selectedMonthAppointments,`${compareToPrevious(selectedMonthAppointments,previousMonthAppointments,hasPreviousAppointments)} · excludes cancellations`)}${insightCard('Returning billed customers',returningRate,`${returningCustomers} of ${currentMonthCustomers.size} billed customers also had a bill before this month`)}${insightCard('Customers to reconnect',customersToReconnect,'At least 60 days since their last recorded bill or profile visit')}</div></article>`;
  const customerCohorts=new Map();
  const visitDatesByCustomer=new Map();
  for(const bill of state.bills||[]){
    const date=String(bill.date||'');
    const customer=customerKeyForBill(bill);
    if(bill.cancelled||!customer||!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
    const dates=visitDatesByCustomer.get(customer)||new Set();
    dates.add(date);
    visitDatesByCustomer.set(customer,dates);
  }
  for(const datesSet of visitDatesByCustomer.values()){
    const dates=[...datesSet].sort();
    const firstVisit=dates[0];
    const cohort=customerCohorts.get(firstVisit.slice(0,7))||{customers:0,returnedWithin60:0};
    cohort.customers+=1;
    if(dates[1]&&daysBetween(firstVisit,dates[1])<=60)cohort.returnedWithin60+=1;
    customerCohorts.set(firstVisit.slice(0,7),cohort);
  }
  const cohortRows=[...customerCohorts.entries()].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,12).map(([month,cohort])=>{
    const [year,monthNumber]=month.split('-').map(Number);
    const monthEnd=dateISO(new Date(year,monthNumber,0));
    const mature=daysBetween(monthEnd,dateISO())>=60;
    return `<tr><td>${esc(month)}</td><td>${cohort.customers}</td><td>${mature?cohort.returnedWithin60:'Still maturing'}</td><td>${mature?`${(cohort.returnedWithin60/cohort.customers*100).toFixed(1)}%`:'—'}</td></tr>`;
  }).join('');
  const preparedOfferDrafts=(state.offerContacts||[]).filter((contact)=>String(contact.date||'').startsWith(activeReportMonth)).length;
  const monthlyOfferUses=data.bills.filter((bill)=>bill.offerId||bill.offerName).length+(state.memberships||[]).filter((member)=>String(member.purchaseDate||'').startsWith(activeReportMonth)&&(member.offerId||member.offerName)).length;
  const monthlyOfferDiscount=data.bills.reduce((sum,bill)=>sum+Number(bill.offerDiscount||0),0)+(state.memberships||[]).filter((member)=>String(member.purchaseDate||'').startsWith(activeReportMonth)).reduce((sum,member)=>sum+Number(member.packageOfferDiscount||0),0);
  const reportCards=[
    ['Daily sales',`Net bill sales · cash ${currency(daily.collections.cash)} · UPI ${currency(daily.collections.upi)} · card ${currency(daily.collections.card)} · packages ${currency(daily.packageSales)} · memberships ${currency(daily.membershipSales)}.`,currency(daily.sales+daily.packageSales+daily.membershipSales)],
    ['Monthly revenue',`Bills ${currency(data.sales)} · packages ${currency(data.packageRevenue)} · memberships ${currency(data.membershipRevenue)} · expenses ${currency(data.expenses)}.`,currency(totalRevenue)],
    ['Collections & average bill',`${currency(data.totalCollections)} collected · ${data.bills.length} bills · average ${currency(data.averageBill)}.`,currency(data.totalCollections)],
    ['Customer activity',`${data.newCustomers} new profiles · ${data.repeatCustomers} clients with 2+ bills this month.`,`${state.customers.length} clients`],
    ['Service performance','Service counts and revenue by treatment.',`${data.serviceRows.length} services sold`],
    ['Team performance','Customers handled, services, service value and commission.',`${data.staffRows.reduce((sum,item)=>sum+item.services,0)} services`],
    ['Inventory health','Stock value, current stock and expiry status.',`${data.inventory.lowStock} low · ${data.inventory.expired} expired · ${data.inventory.expiring} expiring · ${currency(data.inventory.stockValue)} stock value`],
    ['Packages & memberships',`${data.packageSales.length} packages · ${data.membershipSales.length} memberships sold this month.`,`${data.packageSales.length+data.membershipSales.length} sold`],
    ['Expenses & operating surplus','Approximate revenue less recorded expenses; not audited profit.',currency(data.approxSurplus)],
    ['Outstanding balances','Customer receivables and supplier payables.',`${currency(data.customerOutstanding)} / ${currency(data.supplierOutstanding)}`],
    ['Refunds & discounts','Adjustments and discounts recorded this month.',`${currency(data.refunds)} / ${currency(data.discounts)}`],
    ['Offer performance','Staff-prepared WhatsApp drafts and recorded redemptions; WhatsApp delivery is not tracked.',`${preparedOfferDrafts} drafts · ${monthlyOfferUses} uses · ${currency(monthlyOfferDiscount)} discount`]
  ];
  const serviceRows=data.serviceRows.map((item)=>`<tr><td>${esc(item.name)}</td><td>${item.count}</td><td>${currency(item.value)}</td><td>${currency(item.value/item.count)}</td></tr>`).join('');
  const staffRows=data.staffRows.map((item)=>`<tr><td>${esc(item.name)}</td><td>${item.customers.size}</td><td>${item.services}</td><td>${currency(item.revenue-item.productSales)}</td><td>${currency(item.productSales)}</td><td>${currency(item.commission)}</td></tr>`).join('');
  const customerRows=data.customerRows.map((item)=>`<tr><td>${esc(item.name)}</td><td>${item.bills}</td><td>${currency(item.spend)}</td></tr>`).join('');
  const expenseRows=data.expenseCategories.map((item)=>`<tr><td>${esc(item.category)}</td><td>${currency(item.amount)}</td></tr>`).join('');
  const outstandingRows=data.outstandingRows.map((item)=>`<tr><td>${esc(item.name)}</td><td>${currency(item.due)}</td></tr>`).join('');
  const productSales=new Map();
  for(const bill of data.bills){
    for(const line of (bill.lineItems||[]).filter((entry)=>entry.type==='Retail product')){
      const current=productSales.get(line.name)||{quantity:0,revenue:0};
      current.quantity+=Number(line.quantity||1);
      current.revenue+=Number(line.quantity||1)*Number(line.unitPrice||0);
      productSales.set(line.name,current);
    }
  }
  const inventoryRows=state.products.flatMap((item)=>{
    const batches=item.batches?.length?item.batches:[{batch:'Untracked legacy stock',expiry:item.expiry,remaining:item.stock}];
    const sold=productSales.get(item.name)||{quantity:0,revenue:0};
    return batches.filter((batch)=>Number(batch.remaining??batch.quantity??0)>0).map((batch)=>`<tr><td>${esc(item.name)}<small class="muted-cell"> · ${esc(batch.batch||'Unlabelled batch')}</small></td><td>${Number(batch.remaining??batch.quantity??0)}</td><td>${item.purchased||0}</td><td>${item.usedSold||0}<small class="muted-cell"> · ${sold.quantity} retail units sold · ${currency(sold.revenue)}</small></td><td>${currency(Number(batch.remaining??batch.quantity??0)*Number(batch.cost??item.cost??0))}</td><td>${fmtDate(batch.expiry)}</td></tr>`);
  }).join('');
  const packageRows=state.memberships.filter((item)=>item.type==='Package').map((item)=>`<tr><td>${esc(item.name)}</td><td>${esc(item.customer)}</td><td>${Number(item.remainingSessions||0)} / ${Number(item.totalSessions||0)}</td><td>${fmtDate(item.expiry)}</td><td>${esc(item.status)}</td></tr>`).join('');
  const memberRows=state.memberships.filter((item)=>item.type!=='Package').map((item)=>`<tr><td>${esc(item.name)}</td><td>${esc(item.customer)}</td><td>${esc(item.type)}</td><td>${fmtDate(item.expiry)}</td><td>${esc(item.status)}</td></tr>`).join('');
  const supplierRows=state.suppliers.filter((item)=>Number(item.balance||0)>0).map((item)=>`<tr><td>${esc(item.name)}</td><td>${currency(item.balance)}</td></tr>`).join('');
  const offerRows=state.offers.map((item)=>{const uses=data.bills.filter((bill)=>bill.offerId===item.id||bill.offerName===item.name);return `<tr><td>${esc(item.name)}</td><td>${esc(item.type)}</td><td>${esc(item.status)}</td><td>${uses.length}</td><td>${currency(uses.reduce((sum,bill)=>sum+Number(bill.offerDiscount||0),0))}</td><td>${currency(uses.reduce((sum,bill)=>sum+Number(bill.total||0),0))}</td><td>${fmtDate(item.expiry)}</td></tr>`;}).join('');
  const dailyBills=(state.bills||[]).filter((bill)=>bill.date===activeReportDate).map((bill)=>{
    const lines=(bill.lineItems||[]).map((line)=>`${line.name} × ${Number(line.quantity||1)}`).join(' · ')||bill.service||'—';
    const payments=(bill.paymentSplits||[]).map((split)=>`${split.mode} ${currency(split.amount)}`).join(' · ')||`${bill.paymentMode||'—'} ${currency(bill.paid)}`;
    return `<tr><td>${esc(bill.id)}</td><td>${esc(bill.customer)}</td><td>${esc(lines)}</td><td>${currency(bill.subtotal??bill.total)}</td><td>${currency(bill.discount||0)}</td><td>${currency(bill.refunded||0)}</td><td>${currency(bill.cancelled?0:Number(bill.total||0)-Number(bill.refunded||0))}</td><td>${esc(payments)}</td><td>${currency(bill.due||0)}</td><td>${bill.cancelled?'Cancelled':'Active'}</td></tr>`;
  }).join('');
  const monthlyDays=new Map();
  const dayRow=(date)=>{
    const row=monthlyDays.get(date)||{date,bills:0,sales:0,refunds:0,packages:0,memberships:0};
    monthlyDays.set(date,row);
    return row;
  };
  for(const bill of data.bills){
    const row=dayRow(bill.date);
    row.bills+=1;row.sales+=Math.max(0,Number(bill.total||0)-Number(bill.refunded||0));
    row.refunds+=(bill.refunds||[]).filter((refund)=>refund.type!=='Cancel bill').reduce((sum,refund)=>sum+Number(refund.amount||0),0);
  }
  for(const item of data.packageSales){const row=dayRow(item.purchaseDate);row.packages+=Number(item.amountPaid||0);}
  for(const item of data.membershipSales){const row=dayRow(item.issueDate||item.purchaseDate);row.memberships+=Number(item.amountPaid||0);}
  for(const item of [...(state.expenses||[]),...(state.paymentHistory||[]),...(state.cashEntries||[]),...(state.stockMovements||[])]){
    if(String(item.date||'').startsWith(activeReportMonth))dayRow(item.date);
  }
  const dailySummaryRows=[...monthlyDays.values()].sort((a,b)=>a.date.localeCompare(b.date)).map((item)=>{
    const day=getDayTotals(item.date);
    const expenses=(state.expenses||[]).filter((expense)=>expense.date===item.date).reduce((sum,expense)=>sum+Number(expense.amount||0),0);
    return `<tr><td>${fmtDate(item.date,{month:'short',day:'numeric',year:'numeric'})}</td><td>${item.bills}</td><td>${currency(item.sales)}</td><td>${currency(item.packages)}</td><td>${currency(item.memberships)}</td><td>${currency(day.collections.cash)}</td><td>${currency(day.collections.upi)}</td><td>${currency(day.collections.card)}</td><td>${currency(day.credit)}</td><td>${currency(item.refunds)}</td><td>${currency(expenses)}</td></tr>`;
  }).join('');
  const lifetimeCustomerRows=data.lifetimeCustomers.slice().sort((a,b)=>b.lifetimeSpend-a.lifetimeSpend).map((item)=>`<tr><td>${esc(item.name)}</td><td>${item.visitCount}</td><td>${currency(item.lifetimeSpend)}</td><td>${fmtDate(item.lastVisit)}</td><td>${item.daysInactive===null?'No visit':`${item.daysInactive} days`}</td><td>${item.daysInactive===null||item.daysInactive>=90?'Inactive':'Active'}</td></tr>`).join('');
  const agedReceivableRows=(state.bills||[]).filter((bill)=>!bill.cancelled&&Number(bill.due||0)>0).map((bill)=>{
    const dueDate=bill.dueDate||bill.date;
    const age=Math.max(0,daysBetween(dueDate,dateISO()));
    const bucket=age<=30?'0–30':age<=60?'31–60':age<=90?'61–90':'90+';
    return `<tr><td>${esc(bill.customer)}</td><td>${esc(bill.id)}</td><td>${fmtDate(dueDate)}</td><td>${bucket} days</td><td>${currency(bill.due)}</td></tr>`;
  }).join('');
  const supplierAgingRows=(state.purchases||[]).filter((purchase)=>Number(purchase.outstanding||0)>0).map((purchase)=>{
    const age=Math.max(0,daysBetween(purchase.dueDate||purchase.date,dateISO()));
    const bucket=age<=30?'0–30':age<=60?'31–60':age<=90?'61–90':'90+';
    return `<tr><td>${esc(purchase.supplier)}</td><td>${esc(purchase.invoiceNumber||purchase.id)}</td><td>${fmtDate(purchase.dueDate||purchase.date)}</td><td>${bucket} days</td><td>${currency(purchase.outstanding)}</td></tr>`;
  }).join('');
  const packageAnalytics=(state.memberships||[]).filter((item)=>item.type==='Package').map((item)=>{
    const redemptions=(state.packageRedemptions||[]).filter((entry)=>entry.memberId===item.id);
    const sold=String(item.purchaseDate||'').startsWith(activeReportMonth);
    return `<tr><td>${esc(item.name)}</td><td>${esc(item.customer)}</td><td>${sold?'Sold in period':'Existing'}</td><td>${sold?currency(item.amountPaid||item.packagePrice||0):'—'}</td><td>${redemptions.filter((entry)=>String(entry.date||'').startsWith(activeReportMonth)).length}</td><td>${Number(item.remainingSessions||0)} / ${Number(item.totalSessions||0)}</td><td>${fmtDate(item.expiry)}</td><td>${esc(item.status)}</td></tr>`;
  }).join('');
  const membershipAnalytics=(state.memberships||[]).filter((item)=>item.type!=='Package').map((item)=>{
    const issued=String(item.issueDate||item.purchaseDate||'').startsWith(activeReportMonth);
    return `<tr><td>${esc(item.name)}</td><td>${esc(item.customer)}</td><td>${issued?'Issued in period':'Existing'}</td><td>${issued?currency(item.amountPaid||item.fee||0):'—'}</td><td>${fmtDate(item.issueDate||item.purchaseDate)}</td><td>${fmtDate(item.expiry)}</td><td>${esc(item.status)}</td></tr>`;
  }).join('');
  const movementRows=data.inventoryMovements.map((item)=>`<tr><td>${fmtDate(item.date)}</td><td>${esc(item.product)}</td><td>${esc(item.movement)}</td><td>${item.quantity}</td><td>${esc(item.batch||'—')}</td><td>${esc(item.note||'')}</td></tr>`).join('');
  const lifetimeOfferRows=state.offers.map((offer)=>{
    const matchesOffer=(record)=>Boolean(offer.id&&record.offerId===offer.id)||record.offerName===offer.name;
    const uses=(state.bills||[]).filter((bill)=>String(bill.date||'').startsWith(activeReportMonth)&&matchesOffer(bill));
    const packageUses=(state.memberships||[]).filter((member)=>String(member.purchaseDate||'').startsWith(activeReportMonth)&&matchesOffer(member));
    const prepared=(state.offerContacts||[]).filter((contact)=>String(contact.date||'').startsWith(activeReportMonth)&&matchesOffer(contact)).length;
    const cohort=state.customers.filter((customer)=>(!offer.applicableCustomer||offer.applicableCustomer==='All customers'||offer.applicableCustomer===customer.name)&&(!offer.applicableSegment||matchesSegment(customer,offer.applicableSegment)));
    const eligible=cohort.length;
    const redeemingCustomers=new Set([...uses.map(customerKeyForBill),...packageUses.map((member)=>currentCustomer(member.customer)?.id||member.customer)].filter(Boolean)).size;
    const discount=uses.reduce((sum,bill)=>sum+Number(bill.offerDiscount||0),0)+packageUses.reduce((sum,member)=>sum+Number(member.packageOfferDiscount||0),0);
    const attributedSales=uses.reduce((sum,bill)=>sum+Number(bill.total||0),0)+packageUses.reduce((sum,member)=>sum+Number(member.amountPaid||member.packagePrice||0),0);
    return `<tr><td>${esc(offer.name)}</td><td>${eligible}</td><td>${prepared}</td><td>${redeemingCustomers}</td><td>${uses.length+packageUses.length}</td><td>${currency(discount)}</td><td>${currency(attributedSales)}</td></tr>`;
  }).join('');
  const reportPanel=(title,description,head,rows,empty,colspan)=>`<article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">${title}</h2><p class="panel-subtitle">${description}</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr>${head}</tr></thead><tbody>${rows||`<tr><td colspan="${colspan}"><div class="empty-state">${empty}</div></td></tr>`}</tbody></table></div></article>`;
  const reportCardsHtml=reportCards.map(([title,description,value],index)=>`<article class="panel info-card"><span class="metric-icon ${iconColors[index%4]}">${['₹','↗','₹','♙','✳','♧','▧','♡','↘','◷','↶','✦'][index]}</span><h3>${title}</h3><p>${description}</p><div class="info-stat"><span>${index===8?'Approximate surplus':'Selected period'}</span><strong>${value}</strong></div></article>`).join('');
  const reportPanels=[
    reportPanel('Daily bill reconciliation',`Bills, lines, discounts, refunds, payments and balances for ${fmtDate(activeReportDate,{month:'long',day:'numeric',year:'numeric'})}.`,'<th>Bill</th><th>Customer</th><th>Services / products</th><th>Subtotal</th><th>Discount</th><th>Refund</th><th>Net sales</th><th>Payments</th><th>Due</th><th>Status</th>',dailyBills,'No bills were recorded on this date.',10),
    reportPanel('Monthly daily sales','Daily bill totals, package/member receipts, payment collection and expenses.','<th>Date</th><th>Bills</th><th>Net sales</th><th>Package receipts</th><th>Membership receipts</th><th>Cash</th><th>UPI</th><th>Card</th><th>Credit</th><th>Refunds</th><th>Expenses</th>',dailySummaryRows,'No financial activity was recorded this month.',11),
    reportPanel('Service performance','Service counts and approximate revenue after bill discounts.','<th>Service</th><th>Performed</th><th>Revenue</th><th>Average value</th>',serviceRows,'No service bills in this month.',4),
    reportPanel('Monthly customer report','Customers ranked by billed spend for the selected month.','<th>Customer</th><th>Bills</th><th>Spend</th>',customerRows,'No customer bills in this month.',3),
    reportPanel('First-bill return cohorts','Customers are grouped by the month of their first recorded non-cancelled bill. A return means a second billed day within 60 days; recent cohorts remain unscored until the full window passes.','<th>First bill month</th><th>Customers</th><th>Returned within 60 days</th><th>Return rate</th>',cohortRows,'No first-bill cohorts are available.',4),
    reportPanel('Customer lifetime & retention','All customer visits and billed spend, with inactivity based on the last recorded bill or profile visit.','<th>Customer</th><th>Visits</th><th>Lifetime spend</th><th>Last visit</th><th>Inactive for</th><th>Lifecycle</th>',lifetimeCustomerRows,'No customers are on record.',6),
    reportPanel('Staff service report','Customers handled, service and product value, and commission.','<th>Team member</th><th>Customers</th><th>Services</th><th>Service value</th><th>Product sales</th><th>Commission</th>',staffRows,'No staff-attributed bills in this month.',6),
    reportPanel('Inventory report','Current balances, purchases, usage and stock value; expiry is displayed per tracked batch where available.','<th>Product / batch</th><th>Current batch units</th><th>Purchased</th><th>Used / sold</th><th>Batch value</th><th>Expiry</th>',inventoryRows,'No products in the inventory.',6),
    reportPanel('Inventory movement report','Stock movements recorded in the selected month.','<th>Date</th><th>Product</th><th>Movement</th><th>Quantity</th><th>Batch</th><th>Note</th>',movementRows,'No stock movements in this month.',6),
    reportPanel('Expense report','Expenses grouped by category for the selected month. Approximate operating surplus is not audited profit.','<th>Category</th><th>Amount</th>',expenseRows,'No expenses in this month.',2),
    reportPanel('Customer outstanding','Open customer receivables across all bills.','<th>Customer</th><th>Balance</th>',outstandingRows,'No customer balances are outstanding.',2),
    reportPanel('Receivable aging','Open bill balances aged by due date (or bill date when no due date was recorded).','<th>Customer</th><th>Bill</th><th>Due date</th><th>Age</th><th>Balance</th>',agedReceivableRows,'No customer balances are outstanding.',5),
    reportPanel('Supplier outstanding','Open supplier balances.','<th>Supplier</th><th>Balance</th>',supplierRows,'No supplier balances are outstanding.',2),
    reportPanel('Supplier purchase aging','Open purchase invoices aged by due date; opening supplier balances without an invoice are not included here.','<th>Supplier</th><th>Invoice</th><th>Due date</th><th>Age</th><th>Balance</th>',supplierAgingRows,'No open supplier purchase invoices.',5),
    reportPanel('Package report','Sales, amount received, redemptions, remaining sessions and expiry for all packages.','<th>Package</th><th>Customer</th><th>Period status</th><th>Received</th><th>Redemptions this month</th><th>Sessions left</th><th>Expiry</th><th>Status</th>',packageAnalytics,'No packages are on record.',8),
    reportPanel('Membership report','Issue/renewal period, amount received, validity and current status.','<th>Membership</th><th>Customer</th><th>Period status</th><th>Received</th><th>Issue date</th><th>Expiry</th><th>Status</th>',membershipAnalytics,'No memberships are on record.',7),
    reportPanel('Offer performance','Staff-prepared WhatsApp drafts, redemption activity, discounts and attributed sales. Draft counts do not confirm message delivery. The eligible count reflects current offer rules.','<th>Offer</th><th>Currently eligible</th><th>Drafts prepared</th><th>Redeeming customers</th><th>Uses</th><th>Discount</th><th>Sales</th>',lifetimeOfferRows,'No offers are on record.',7)
  ].join('');
  return `${pageHeader('The bigger picture','Data-derived sales, customer, service, team and operations snapshots.',`<button class="button" data-export="report">Download overview</button><button class="button primary" data-action="closing">＋ Daily closing</button>`)}<div class="panel table-toolbar" style="margin-bottom:14px"><label>Report month <input class="filter-select" type="month" id="reportMonth" value="${esc(activeReportMonth)}"></label><label>Daily report date ${dateEntryMarkup('reportDate','',activeReportDate,'filter-select',false,'daily report date')}</label></div>${performanceInsights}<div class="content-grid">${reportCardsHtml}</div>${reportPanels}`;
}
function renderSettings() {
  const settings={name:'Beau-Sense Studio',phone:'',branch:'',manager:'',openingHours:'',gstNumber:'',...state.settings};
  const owner=activeUser?.role==='Owner';
  const branchRows=branchList.map((branch)=>`<tr><td><strong>${esc(branch.name)}</strong>${branch.isPrimary?' · Primary':''}</td><td>${esc(branch.address||'—')}</td><td>${esc(branch.manager||'—')}</td><td><span class="status ${branch.active?'active':'inactive'}">${branch.active?'Active':'Inactive'}</span></td><td>${owner?`<button class="button small" data-branch-edit="${esc(branch.id)}">Edit</button> ${branch.isPrimary?'':`<button class="button small danger" data-branch-toggle="${esc(branch.id)}">${branch.active?'Deactivate':'Activate'}</button>`}`:'—'}</td></tr>`).join('');
  const ownerControls=owner?`<button class="button primary" data-action="branch">＋ Add branch</button>`:'';
  return `${pageHeader('Studio preferences','Branch details, access and data portability.',`<button class="button" data-action="logout">Sign out</button>${owner?'<button class="button primary" data-save-settings>Save changes</button>':''}`)}<div class="dashboard-grid"><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Current branch</h2><p class="panel-subtitle">Branch identity and contact details used in the workspace and printed bills.</p></div></div><div class="modal-body"><div class="form-grid"><div class="form-field"><label>Branch name</label><input class="form-control" value="${esc(settings.name)}" id="settingName" ${owner?'':'disabled'}></div><div class="form-field"><label>Phone</label><input class="form-control" value="${esc(settings.phone)}" id="settingPhone" ${owner?'':'disabled'}></div><div class="form-field"><label>Address / locality</label><input class="form-control" value="${esc(settings.branch)}" id="settingBranch" ${owner?'':'disabled'}></div><div class="form-field"><label>Branch manager</label><input class="form-control" value="${esc(settings.manager)}" id="settingManager" ${owner?'':'disabled'}></div><div class="form-field"><label>Opening hours</label><input class="form-control" value="${esc(settings.openingHours)}" id="settingHours" ${owner?'':'disabled'}></div><div class="form-field"><label>GST number</label><input class="form-control" value="${esc(settings.gstNumber)}" id="settingGST" ${owner?'':'disabled'}></div></div></div></article><article class="panel"><div class="panel-header"><div><h2 class="panel-title">Data portability</h2><p class="panel-subtitle">Customer profiles are shared across branches; operational records are branch-scoped.</p></div></div><div class="quick-grid" style="grid-template-columns:1fr"><button class="quick-action" data-backup><span>↧</span>Download a data backup</button><button class="quick-action" data-restore><span>↥</span>Restore a data backup</button><button class="quick-action" data-import><span>＋</span>Import customers from CSV</button><button class="quick-action" data-open-export><span>▤</span>Export data (module &amp; timeframe)</button><input id="importFile" type="file" accept=".csv,text/csv" hidden><input id="restoreFile" type="file" accept=".json,application/json" hidden></div></article></div>${renderWhatsAppSettings(owner)}<article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Access and branches</h2><p class="panel-subtitle">Manage active locations and assign each sign-in account to permitted branches.</p></div>${ownerControls}</div>${owner?`<div class="panel-header"><div><h2 class="panel-title">Service pricing policy</h2><p class="panel-subtitle">Use one shared service rate card or maintain rates independently per branch.</p></div><div><select class="form-control" id="pricingMode"><option value="same" ${pricingMode==='same'?'selected':''}>Same rates at all branches</option><option value="branch-specific" ${pricingMode==='branch-specific'?'selected':''}>Branch-specific rates</option></select><button class="button small" data-pricing-save>Save policy</button></div></div>`:''}<div class="table-wrap"><table class="data-table"><thead><tr><th>Branch</th><th>Address</th><th>Manager</th><th>Status</th><th></th></tr></thead><tbody>${branchRows||'<tr><td colspan="5"><div class="empty-state">No branches available.</div></td></tr>'}</tbody></table></div></article><article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">Recent activity</h2><p class="panel-subtitle">A simple activity history for this branch.</p></div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>What happened</th><th>Who</th><th>When</th></tr></thead><tbody>${state.activity.map((item) => `<tr><td>${esc(item.label)}</td><td>${esc(item.user)}</td><td>${fmtDate(item.date, { month: 'short', day: 'numeric', year: 'numeric' })}</td></tr>`).join('') || '<tr><td colspan="3"><div class="empty-state">No activity recorded yet.</div></td></tr>'}</tbody></table></div></article>`;
}

function renderWhatsAppSettings(owner) {
  if(!owner)return '';
  if(localDemoMode)return '<article class="panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">WhatsApp Cloud API</h2><p class="panel-subtitle">Connect Meta WhatsApp Business in a saved parlour workspace; local demo mode does not send messages.</p></div></div></article>';
  const config=whatsappConfig||{};
  const automation={appointmentsEnabled:false,appointmentLeadHours:24,birthdayEnabled:false,anniversaryEnabled:false,billEnabled:false,greetingTime:'09:00',timeZone:'Asia/Kolkata',templates:{},...config.automation};
  const templates=automation.templates||{};
  const disabled=!config.configuredStateLoaded||Boolean(config.loadFailed);
  const fieldFor=(label,id,value,type='text',extra='')=>`<div class="form-field"><label for="${id}">${label}</label><input class="form-control" id="${id}" type="${type}" value="${esc(value??'')}" ${disabled?'disabled':''} ${extra}></div>`;
  const checkFor=(id,label,checked)=>`<label class="whatsapp-check" for="${id}"><input id="${id}" type="checkbox" ${checked?'checked':''} ${disabled?'disabled':''}><span>${label}</span></label>`;
  const templateFields=(key,label)=>`<div class="whatsapp-template-row"><div class="whatsapp-template-title">${label}</div><div class="whatsapp-meta-grid">${fieldFor('Approved template name',`waTemplate${key}`,templates[key]?.name||'')}${fieldFor('Language code',`waLanguage${key}`,templates[key]?.languageCode||'en_US')}</div></div>`;
  return `<article class="panel whatsapp-business-panel" style="margin-top:14px"><div class="panel-header"><div><h2 class="panel-title">WhatsApp Business</h2><p class="panel-subtitle">Send approved Meta templates from this parlour’s WhatsApp Business number. Credentials are encrypted on the server and never returned to the browser.</p></div><span class="status ${config.configured?'active':'booked'}">${config.configured?'Connected':'Not configured'}</span></div><div class="modal-body"><div class="form-grid">${fieldFor('WhatsApp phone number ID','waPhoneNumberId',config.phoneNumberId||'')}${fieldFor('Permanent system-user access token','waAccessToken','','password','placeholder="Leave blank to keep the saved token" autocomplete="new-password"')}</div><p class="form-hint whatsapp-section-hint">Use the phone number ID from Meta API Setup, not the phone number itself. The token must have whatsapp_business_messaging permission. This connection is per parlour and shared by its branches.</p><div class="section-label">Automations</div><div class="whatsapp-toggle-grid">${checkFor('waAppointmentsEnabled','Appointment reminders',automation.appointmentsEnabled)}${checkFor('waBirthdayEnabled','Birthday greetings',automation.birthdayEnabled)}${checkFor('waAnniversaryEnabled','Anniversary greetings',automation.anniversaryEnabled)}${checkFor('waBillEnabled','Bill summary after a visit is billed',automation.billEnabled)}</div><div class="whatsapp-timing-grid">${fieldFor('Hours before appointment','waAppointmentLeadHours',automation.appointmentLeadHours,'number','min="1" max="720"')}${fieldFor('Greeting send time','waGreetingTime',automation.greetingTime,'time')}${fieldFor('IANA time zone','waTimeZone',automation.timeZone)}</div><p class="form-hint whatsapp-section-hint">The scheduler checks once a minute. Greetings run at the configured local time. Each automatic send requires the client’s recorded WhatsApp consent. Appointment and greeting templates are sent as approved templates, including outside Meta’s 24-hour service window.</p><div class="section-label">Approved Meta templates</div><p class="form-hint whatsapp-section-hint">Create and approve these templates in WhatsApp Manager. Body placeholders must appear in this exact order: appointment — customer, studio, service, date, time; birthday/anniversary — customer, studio, occasion; bill — customer, studio, bill ID, service, date, total. Bill automation sends a text summary, not a PDF attachment.</p><div class="whatsapp-template-list">${templateFields('appointment','Appointment reminder')}${templateFields('birthday','Birthday greeting')}${templateFields('anniversary','Anniversary greeting')}${templateFields('bill','Bill summary')}</div></div><div class="modal-footer">${config.loadFailed?'<button class="button" type="button" data-reload-whatsapp>Retry loading settings</button>':''}${config.configured?'<button class="button danger" type="button" data-disconnect-whatsapp>Disconnect WhatsApp</button>':''}<button class="button primary" type="button" data-save-whatsapp ${disabled?'disabled':''}>Save WhatsApp settings</button></div></article>`;
}

function mountCelebrationOfferSettings() {
  const anchor=document.querySelector('#pageContent .dashboard-grid');
  if(!anchor||document.querySelector('#celebrationOfferSettings'))return;
  const saved=state.settings?.celebrationOffers||{};
  const notifyDaysAhead=celebrationNotifyDaysAhead();
  const birthday={enabled:false,name:'Birthday Special',discountType:'Percentage',discountValue:15,...saved.birthday};
  const anniversary={enabled:false,name:'Anniversary Special',discountType:'Percentage',discountValue:15,...saved.anniversary};
  const block=(key,title,cfg)=>`<div class="section-label" style="grid-column:1 / -1">${esc(title)}</div><div class="form-field"><label for="celebrationEnabled-${key}">Enable ${esc(title.toLowerCase())}</label><select class="form-control" id="celebrationEnabled-${key}"><option value="Yes" ${cfg.enabled?'selected':''}>Yes</option><option value="No" ${!cfg.enabled?'selected':''}>No</option></select></div><div class="form-field"><label for="celebrationName-${key}">Offer name</label><input class="form-control" id="celebrationName-${key}" type="text" value="${esc(cfg.name)}"></div><div class="form-field"><label for="celebrationType-${key}">Discount type</label><select class="form-control" id="celebrationType-${key}"><option value="Percentage" ${cfg.discountType==='Percentage'?'selected':''}>Percentage</option><option value="Flat amount" ${cfg.discountType==='Flat amount'?'selected':''}>Flat amount</option></select></div><div class="form-field"><label for="celebrationValue-${key}">Discount value</label><input class="form-control" id="celebrationValue-${key}" type="number" min="0" value="${esc(cfg.discountValue)}"></div>`;
  const panel=document.createElement('article');
  panel.className='panel';
  panel.id='celebrationOfferSettings';
  panel.style.marginTop='14px';
  panel.innerHTML=`<div class="panel-header"><div><h2 class="panel-title">Birthday & anniversary offers</h2><p class="panel-subtitle">Configure automatic offers and how many days ahead notifications start for birthdays and anniversaries.</p></div></div><div class="modal-body"><div class="form-grid"><div class="form-field full"><label for="celebrationNotifyDaysAhead">Notify ahead (days)</label><input class="form-control" id="celebrationNotifyDaysAhead" type="number" min="0" value="${esc(notifyDaysAhead)}"><span class="form-hint">Notifications start this many days before a client’s birthday or anniversary (default: 7 days).</span></div>${block('birthday','Birthday offer',birthday)}${block('anniversary','Anniversary offer',anniversary)}</div></div><div class="modal-footer"><button class="button primary" type="button" data-save-celebration-offers>Save celebration offers</button></div>`;
  anchor.after(panel);
  panel.querySelector('[data-save-celebration-offers]').addEventListener('click',()=>{
    const read=(key)=>({
      enabled:panel.querySelector(`#celebrationEnabled-${key}`).value==='Yes',
      name:panel.querySelector(`#celebrationName-${key}`).value.trim(),
      discountType:panel.querySelector(`#celebrationType-${key}`).value,
      discountValue:Number(panel.querySelector(`#celebrationValue-${key}`).value||0)
    });
    const notifyDays=Number(panel.querySelector('#celebrationNotifyDaysAhead').value);
    if(!Number.isInteger(notifyDays)||notifyDays<0)return toast('Enter a whole number of days (0 or more) for notify ahead.');
    const next={notifyDaysAhead:notifyDays,birthday:read('birthday'),anniversary:read('anniversary')};
    for(const [label,cfg] of [['Birthday',next.birthday],['Anniversary',next.anniversary]]){
      if(!cfg.name)return toast(`Enter an offer name for ${label}.`);
      if(!Number.isFinite(cfg.discountValue)||cfg.discountValue<0||(cfg.discountType==='Percentage'&&cfg.discountValue>100))return toast(`Check the discount value for ${label}.`);
    }
    syncCelebrationOffers(next);
    logActivity('Updated birthday and anniversary offers');
    if(persist('Birthday & anniversary offers saved'))render();
  });
}
function mountWhatsappTemplateSettings() {
  const anchor=document.querySelector('#pageContent .dashboard-grid');
  if(!anchor||document.querySelector('#whatsappTemplateSettings'))return;
  const panel=document.createElement('article');
  panel.className='panel';
  panel.id='whatsappTemplateSettings';
  panel.style.marginTop='14px';
  panel.innerHTML=`<div class="panel-header"><div><h2 class="panel-title">WhatsApp message templates</h2><p class="panel-subtitle">Customize the pre-filled message for each action. WhatsApp opens the draft for you to review and send.</p></div></div><div class="modal-body"><div class="form-grid">${whatsappTemplateDefinitions.map((definition)=>`<div class="form-field"><label for="whatsappTemplate-${definition.key}">${esc(definition.label)}</label><textarea class="form-control" rows="3" id="whatsappTemplate-${definition.key}" data-whatsapp-template="${definition.key}">${esc(state.settings?.whatsappTemplates?.[definition.key]??definition.template)}</textarea><span class="form-hint">${esc(definition.help)}</span></div>`).join('')}</div></div><div class="modal-footer"><button class="button primary" type="button" data-save-whatsapp-templates>Save templates</button></div>`;
  anchor.after(panel);
  panel.querySelector('[data-save-whatsapp-templates]').addEventListener('click',()=>{
    const whatsappTemplates=Object.fromEntries(whatsappTemplateDefinitions.map(({key})=>[key,panel.querySelector(`[data-whatsapp-template="${key}"]`).value.trim()]));
    if(Object.values(whatsappTemplates).some((template)=>!template))return toast('Please fill in every WhatsApp template.');
    state.settings={...state.settings,whatsappTemplates};
    logActivity('Updated WhatsApp message templates');
    if(persist('WhatsApp templates saved'))render();
  });
}

async function mountUserManagement() {
  if(activeUser?.role!=='Owner')return;
  const panel=[...document.querySelectorAll('#pageContent .panel')].find((item)=>item.querySelector('.panel-title')?.textContent==='Access and branches');
  if(!panel)return;
  const subtitle=panel.querySelector('.panel-subtitle');
  subtitle.textContent='Create manager and receptionist accounts. Updates to protected records are checked by the server.';
  let table=panel.querySelector('#userManagement');
  if(!table){
    panel.insertAdjacentHTML('beforeend','<div class="panel-header"><div><h2 class="panel-title">Sign-in accounts</h2><p class="panel-subtitle">Owner credentials remain separate; choose least-privilege roles.</p></div><button class="button primary" data-action="user">＋ Add account</button></div><div class="table-wrap" id="userManagement"><div class="empty-state">Loading accounts…</div></div>');
    table=panel.querySelector('#userManagement');
    panel.querySelector('[data-action="user"]').addEventListener('click',()=>openUserForm());
  }else table.innerHTML='<div class="empty-state">Loading accounts…</div>';
  try{
    const {users}=await apiRequest('/api/users');
    if(!table.isConnected)return;
    table.innerHTML=`<table class="data-table"><thead><tr><th>Email / phone</th><th>Role</th><th>Branches</th><th>Created</th><th></th></tr></thead><tbody>${users.map((user)=>{
      let ids=[];try{ids=JSON.parse(user.allowed_branch_ids||'[]');}catch(error){console.error(`Invalid branch assignments for ${user.email}.`,error);}
      if(!ids.length)ids=[branchList.find((branch)=>branch.isPrimary)?.id].filter(Boolean);
      const assigned=branchList.filter((branch)=>ids.includes(branch.id)).map((branch)=>branch.name).join(', ')||'No active branch';
      return `<tr><td>${esc(user.email||'')}${user.phone?`<br>${esc(user.phone)}`:''}</td><td>${esc(user.role)}</td><td>${esc(assigned)}</td><td>${fmtDate(String(user.created_at||'').slice(0,10),{month:'short',day:'numeric',year:'numeric'})}</td><td>${user.id===activeUser.id?'Current account':`<button class="button small" data-user-edit="${user.id}">Edit access</button> <button class="button small danger" data-user-delete="${user.id}">Remove</button>`}</td></tr>`;
    }).join('')||'<tr><td colspan="5"><div class="empty-state">No team accounts created yet.</div></td></tr>'}</tbody></table>`;
    mountTablePagination(table);
    table.querySelectorAll('[data-user-edit]').forEach((button)=>button.addEventListener('click',()=>{
      const account=users.find((item)=>item.id===Number(button.dataset.userEdit));
      if(account)openUserForm(account);
    }));
    table.querySelectorAll('[data-user-delete]').forEach((button)=>button.addEventListener('click',async()=>{
      if(!confirm(`Remove sign-in access for ${button.closest('tr').cells[0].textContent}?`))return;
      try{await apiRequest(`/api/users/${button.dataset.userDelete}`,{method:'DELETE'});toast('Sign-in account removed.');mountUserManagement();}
      catch(error){toast(`Could not remove account: ${error.message}`);}
    }));
  }catch(error){
    console.error('Could not load studio sign-in accounts.',error);
    table.innerHTML=`<div class="empty-state">Could not load accounts: ${esc(error.message)}</div>`;
  }
}
function openUserForm(account=null) {
  let assigned=[];try{assigned=JSON.parse(account?.allowed_branch_ids||'[]');}catch(error){console.error(`Invalid branch assignments for ${account?.email||'new account'}.`,error);}
  if(account&&!assigned.length)assigned=[branchList.find((branch)=>branch.isPrimary)?.id].filter(Boolean);
  const choices=branchList.filter((branch)=>branch.active).map((branch)=>`<option value="${esc(branch.id)}" ${assigned.includes(branch.id)?'selected':''}>${esc(branch.name)}</option>`).join('');
  const content=`<div class="form-grid">${account?'':`${field('Email address (optional)','email','email',null,'',false)}${field('Phone number (optional)','phone','tel',null,'',false)}<span class="form-hint">Enter an email, a phone number, or both for sign-in.</span>${field('Temporary password','password','password',null,'',true,'At least 12 characters. Share it directly and ask the user to change it out of band.')}`}${field('Role','role',null,['Manager','Receptionist'],account?.role||'Receptionist',true)}<div class="form-field full"><label>Assigned branches</label><select class="form-control" name="branchIds" multiple size="4" required>${choices}</select><span class="form-hint">Search for branches, then select any number.</span></div></div>`;
  modalForm(account?'Update account access':'Create a team sign-in',account?`Choose the role and branches available to ${account.email}.`:'Give an individual a password, role and permitted branch access.',content,account?'Save access':'Create account',async(data,form)=>{
    data.branchIds=[...form.querySelector('[name="branchIds"]').selectedOptions].map((item)=>item.value);
    if(!data.branchIds.length)return showFormError('Assign the account to at least one branch.');
    try{
      await apiRequest(account?`/api/users/${account.id}`:'/api/users',{method:account?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      closeModal();
      toast(account?'Account access updated.':'Sign-in account created.');
      mountUserManagement();
    }catch(error){showFormError(error.message);}
  });
}
function openBranchForm(branch=null){
  const content=`<div class="form-grid">${field('Branch name','name','text',null,branch?.name||'',true)}${field('Address','address','text',null,branch?.address||'')}${field('Phone','phone','tel',null,branch?.phone||'')}${field('Branch manager','manager','text',null,branch?.manager||'')}${field('Opening hours','openingHours','text',null,branch?.openingHours||'')}${field('GST number','gstNumber','text',null,branch?.gstNumber||'')}</div>`;
  modalForm(branch?'Edit branch':'Add a branch',branch?'Update this location’s master details.':'Create a branch with its own operational records and stock.',content,branch?'Save branch':'Add branch',async(data)=>{
    try{
      await apiRequest(branch?`/api/branches/${encodeURIComponent(branch.id)}`:'/api/branches',{method:branch?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      closeModal();
      await mountWorkspace(undefined,'');
      activePage='settings';render();
      toast(branch?'Branch updated.':'Branch added.');
    }catch(error){showFormError(`Could not save branch: ${error.message}`);}
  });
}
function openStockTransferForm(){
  const destinations=branchList.filter((branch)=>branch.active&&branch.id!==activeBranchId);
  if(!destinations.length)return toast('Add or activate another branch before transferring stock.');
  const products=state.products.filter((item)=>Number(item.stock||0)>0);
  if(!products.length)return toast('There is no available stock to transfer from this branch.');
  const content=`<div class="form-grid">${field('Destination branch','destinationBranchId',null,destinations.map((item)=>`${item.id}|${item.name}`),`${destinations[0].id}|${destinations[0].name}`,true)}${field('Product','productId',null,products.map((item)=>`${item.id}|${item.name} · ${item.stock} ${item.unit||'units'}`),`${products[0].id}|${products[0].name} · ${products[0].stock} ${products[0].unit||'units'}`,true)}${field('Quantity','quantity','number',null,'1',true)}${field('Transfer date','date','date',null,dateISO(),true)}${field('Note','note','text')}</div><span class="form-hint">The product must also exist in the destination branch catalogue. Batch expiry and cost information will travel with the units.</span>`;
  modalForm('Transfer stock between branches','Stock leaves this branch and is received by the selected branch as one transaction.',content,'Transfer stock',async(data)=>{
    const [destinationBranchId]=data.destinationBranchId.split('|');
    const [productId]=data.productId.split('|');
    const quantity=Number(data.quantity);
    if(!Number.isInteger(quantity)||quantity<1)return showFormError('Enter a positive whole-number quantity.');
    try{
      await saveQueue;
      const result=await apiRequest('/api/transfers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sourceBranchId:activeBranchId,destinationBranchId,productId,quantity,date:data.date,note:data.note||''})});
      closeModal();
      await mountWorkspace(undefined,'');
      activePage='inventory';render();
      toast(`Transferred ${result.quantity} ${result.product} to ${result.destination}.`);
    }catch(error){showFormError(`Transfer failed: ${error.message}`);}
  });
}

function bindPageEvents() {
  if(activePage==='settings'){mountAutomaticBackupControls();mountUserManagement();if(activeUser?.role==='Owner'){mountWhatsappTemplateSettings();mountCelebrationOfferSettings();}}
  if(activePage==='settings'&&activeUser?.role==='Owner'&&!localDemoMode&&!whatsappConfig&&!whatsappConfigLoading){
    whatsappConfigLoading=true;
    apiRequest('/api/whatsapp/config').then((config)=>{
      whatsappConfig={...config,configuredStateLoaded:true};
      if(activePage==='settings')render();
    }).catch((error)=>{
      whatsappConfig={configuredStateLoaded:true,loadFailed:true,configured:false,phoneNumberId:'',automation:{}};
      toast(`Could not load WhatsApp settings: ${error.message}`);
      if(activePage==='settings')render();
    }).finally(()=>{whatsappConfigLoading=false;});
  }
  const hasMultipleActiveBranches=branchList.filter((branch)=>branch.active).length>1;
  if(['dashboard','reports'].includes(activePage)&&(activePage==='reports'||hasMultipleActiveBranches)&&activeUser?.role==='Owner'&&enabledModules.includes('reports'))mountConsolidatedReport();
  document.querySelectorAll('#pageContent [data-page]').forEach((el) => el.addEventListener('click', () => navigate(el.dataset.page)));
  document.querySelectorAll('#pageContent .metric-card-link').forEach((el)=>el.addEventListener('keydown',(event)=>{
    if(event.key!=='Enter'&&event.key!==' ')return;
    event.preventDefault();
    navigate(el.dataset.page);
  }));
  document.querySelectorAll('#pageContent [data-reminder-filter]').forEach((el)=>{
    const applyFilter=()=>{
      const filter=document.querySelector('#reminderFilter');
      if(!filter)return;
      filter.value=el.dataset.reminderFilter;
      filterReminderTable();
      document.querySelector('#reminderCenter')?.scrollIntoView({behavior:'smooth',block:'start'});
    };
    el.addEventListener('click',applyFilter);
    el.addEventListener('keydown',(event)=>{
      if(event.key!=='Enter'&&event.key!==' ')return;
      event.preventDefault();
      applyFilter();
    });
  });
  document.querySelectorAll('#pageContent [data-billing-filter]').forEach((el)=>{
    const applyFilter=()=>{
      const filter=el.dataset.billingFilter;
      billingRegister=filter==='expenses'?'expenses':'bills';
      billFilters={...billFilters,search:'',date:'',mode:'',quick:filter==='expenses'?'':filter};
      render();
      document.querySelector('#billingRegister')?.scrollIntoView({behavior:'smooth',block:'start'});
    };
    el.addEventListener('click',applyFilter);
    el.addEventListener('keydown',(event)=>{
      if(event.key!=='Enter'&&event.key!==' ')return;
      event.preventDefault();
      applyFilter();
    });
  });
  document.querySelectorAll('#pageContent [data-inventory-filter]').forEach((el)=>{
    const applyFilter=()=>{
      inventoryFilter=el.dataset.inventoryFilter;
      inventoryFilters={search:'',category:'',level:''};
      render();
      document.querySelector('#stockRegister')?.scrollIntoView({behavior:'smooth',block:'start'});
    };
    el.addEventListener('click',applyFilter);
    el.addEventListener('keydown',(event)=>{
      if(event.key!=='Enter'&&event.key!==' ')return;
      event.preventDefault();
      applyFilter();
    });
  });
  document.querySelector('#stockSearch')?.addEventListener('input',(event)=>{inventoryFilters.search=event.target.value;});
  document.querySelector('#stockSearchForm')?.addEventListener('submit',(event)=>{
    event.preventDefault();
    inventoryFilters.search=document.querySelector('#stockSearch').value.trim();
    render();
    document.querySelector('#stockRegister')?.scrollIntoView({behavior:'smooth',block:'start'});
  });
  document.querySelector('#stockCategoryFilter')?.addEventListener('change',(event)=>{inventoryFilters.category=event.target.value;render();});
  document.querySelector('#stockLevelFilter')?.addEventListener('change',(event)=>{inventoryFilters.level=event.target.value;render();});
  document.querySelectorAll('[data-action]').forEach((el) => el.addEventListener('click', () => runAction(el.dataset.action)));
  document.querySelectorAll('[data-branch-edit]').forEach((el)=>el.addEventListener('click',()=>openBranchForm(branchList.find((branch)=>branch.id===el.dataset.branchEdit))));
  document.querySelectorAll('[data-branch-toggle]').forEach((el)=>el.addEventListener('click',async()=>{
    const branch=branchList.find((item)=>item.id===el.dataset.branchToggle);
    if(!branch)return;
    try{
      await apiRequest(`/api/branches/${encodeURIComponent(branch.id)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({active:!branch.active})});
      await mountWorkspace(undefined,'');
      activePage='settings';render();
      toast(`Branch ${branch.active?'deactivated':'activated'}.`);
    }catch(error){toast(`Could not update branch: ${error.message}`);}
  }));
  document.querySelector('[data-pricing-save]')?.addEventListener('click',async()=>{
    const mode=document.querySelector('#pricingMode').value;
    try{await apiRequest('/api/branches/pricing',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode})});pricingMode=mode;await mountWorkspace(undefined,'');activePage='settings';render();toast('Service pricing policy saved.');}
    catch(error){toast(`Could not save pricing policy: ${error.message}`);}
  });
  document.querySelectorAll('[data-profile]').forEach((el) => el.addEventListener('click', (event) => { event.stopPropagation(); showProfile(el.dataset.profile); }));
  document.querySelectorAll('[data-customer]').forEach((el) => el.addEventListener('click', (event) => {
    if(event.target.closest('a,button,input,select,textarea,[role="button"]'))return;
    showProfile(el.dataset.customer);
  }));
  const customerSearch=document.querySelector('#tableSearch');
  if(customerSearch){customerSearch.placeholder='Search client name, ID, phone or package...';customerSearch.addEventListener('input',filterCustomerTable);}
  document.querySelector('#customerFilter')?.addEventListener('change', filterCustomerTable);
  document.querySelector('#customerSegment')?.addEventListener('change', filterCustomerTable);
  document.querySelector('#serviceFilter')?.addEventListener('change', filterServiceTable);
  document.querySelector('#reminderFilter')?.addEventListener('change', filterReminderTable);
  document.querySelector('#billSearch')?.addEventListener('input',(event)=>{billFilters.search=event.target.value;render();const input=document.querySelector('#billSearch');input.focus();input.setSelectionRange(input.value.length,input.value.length);});
  document.querySelector('#billDate')?.addEventListener('change',(event)=>{const date=readDateEntry(event.target);if(date!==null){billFilters.date=date;render();}});
  document.querySelector('#billMode')?.addEventListener('change',(event)=>{billFilters.mode=event.target.value;render();});
  document.querySelector('#reportMonth')?.addEventListener('change',(event)=>{activeReportMonth=event.target.value||dateISO().slice(0,7);render();});
  document.querySelector('#reportDate')?.addEventListener('change',(event)=>{const date=readDateEntry(event.target);if(date!==null){activeReportDate=date||dateISO();render();}});
  document.querySelector('#appointmentDate')?.addEventListener('change', (event) => { const date=readDateEntry(event.target);if(date!==null){activeDate=date||dateISO();render();} });
  document.querySelectorAll('[data-date-offset]').forEach((el) => el.addEventListener('click', () => { const d = new Date(`${activeDate}T12:00:00`); const offset=Number(el.dataset.dateOffset); if(appointmentView==='week') d.setDate(d.getDate()+offset*7); else if(appointmentView==='month') d.setMonth(d.getMonth()+offset); else d.setDate(d.getDate()+offset); activeDate = dateISO(d); render(); }));
  document.querySelectorAll('[data-calendar-view]').forEach((el) => el.addEventListener('click', () => { appointmentView=el.dataset.calendarView; render(); }));
  document.querySelectorAll('[data-calendar-slot]').forEach((el)=>el.addEventListener('click',()=>{
    const [date,time]=el.dataset.calendarSlot.split('|');
    openAppointmentForm(null,{date,time});
  }));
  document.querySelectorAll('[data-drag-appointment]').forEach((el)=>{
    el.addEventListener('dragstart',(event)=>{
      event.dataTransfer.setData('text/plain',el.dataset.dragAppointment);
      event.dataTransfer.effectAllowed='move';
      calendarDragOffsetY=event.clientY-el.getBoundingClientRect().top;
      el.classList.add('is-dragging');
    });
    el.addEventListener('dragend',()=>{
      el.classList.remove('is-dragging');
      document.querySelectorAll('.is-drop-target').forEach((target)=>target.classList.remove('is-drop-target'));
    });
  });
  document.querySelectorAll('[data-drop-date]').forEach((el)=>{
    el.addEventListener('dragover',(event)=>{
      event.preventDefault();
      if(event.dataTransfer)event.dataTransfer.dropEffect='move';
      el.classList.add('is-drop-target');
    });
    el.addEventListener('dragleave',(event)=>{
      if(!event.relatedTarget||!el.contains(event.relatedTarget))el.classList.remove('is-drop-target');
    });
    el.addEventListener('drop',(event)=>{
      event.preventDefault();
      el.classList.remove('is-drop-target');
      const id=event.dataTransfer?.getData('text/plain');
      if(!id)return;
      const date=el.dataset.dropDate;
      let time=state.appointments.find((item)=>item.id===id)?.time||'08:00';
      const dayColumn=event.target.closest('.calendar-day-column');
      if(dayColumn){
        const offset=Math.max(0,event.clientY-dayColumn.getBoundingClientRect().top-calendarDragOffsetY);
        const quarter=Math.min(55,Math.floor(offset/56*4));
        const minutes=8*60+quarter*15;
        time=`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;
      }
      rescheduleCalendarAppointment(id,date,time);
    });
  });
  document.querySelectorAll('[data-calendar-date]').forEach((el)=>el.addEventListener('click',()=>{
    activeDate=el.dataset.calendarDate;
    appointmentView='day';
    render();
  }));
  document.querySelectorAll('[data-appointment-filter]').forEach((el) => el.addEventListener('change', () => { appointmentFilters[el.dataset.appointmentFilter]=el.value; render(); }));
  document.querySelector('[data-date-today]')?.addEventListener('click', () => { activeDate = dateISO(); render(); });
  document.querySelectorAll('[data-status-id]').forEach((el) => el.addEventListener('change', () => { const item = state.appointments.find((a) => a.id === el.dataset.statusId); if(item) { item.status = el.value; logActivity(`${item.customer}'s appointment marked ${el.value.toLowerCase()}`); persist('Appointment updated'); render(); } }));
  document.querySelectorAll('[data-cancel-appointment]').forEach((el) => el.addEventListener('click', () => { const item = state.appointments.find((a) => a.id === el.dataset.cancelAppointment); if(item) { item.status = 'Cancelled'; logActivity(`Cancelled appointment ${item.id} for ${item.customer}`); persist('Appointment cancelled'); render(); } }));
  document.querySelectorAll('[data-edit-appointment]').forEach((el) => el.addEventListener('click', () => openAppointmentForm(state.appointments.find((a)=>a.id===el.dataset.editAppointment))));
  document.querySelectorAll('[data-repeat-appointment]').forEach((el) => el.addEventListener('click', () => {
    const item=state.appointments.find((a)=>a.id===el.dataset.repeatAppointment);
    if(!item) return;
    const date=new Date(`${item.date}T12:00:00`); date.setDate(date.getDate()+7);
    const copy={...item,id:`APT-${Date.now()}`,date:dateISO(date),status:'Booked'};
    state.appointments.push(copy);
    state.reminders.push({id:`RM-${copy.id}`,appointmentId:copy.id,type:'Appointment',customer:copy.customer,detail:`${copy.service} · ${copy.time} · ${copy.staff}`,date:copy.date,status:'Upcoming'});
    logActivity(`Repeated appointment for ${copy.customer}`);
    if(persist('Appointment repeated for next week')) { activeDate=copy.date; render(); }
  }));
  document.querySelectorAll('[data-bill-appointment]').forEach((el) => el.addEventListener('click', () => openBillForm(state.appointments.find((a) => a.id === el.dataset.billAppointment))));
  document.querySelectorAll('[data-contact]').forEach((el) => el.addEventListener('click', () => {
    const item=getReminderItems().find((reminder)=>reminder.id===el.dataset.contact);
    if(item?.auto) { state.reminderHistory ||= []; state.reminderHistory.push({id:item.id,status:'Contacted',at:new Date().toISOString()}); }
    else state.reminders=state.reminders.filter((reminder)=>reminder.id!==el.dataset.contact);
    if(item?.followupId) {
      const followup=state.followups.find((entry)=>entry.id===item.followupId);
      if(followup) followup.status='Completed';
    }
    logActivity(`Contacted ${item?.customer || 'client'} about ${item?.type?.toLowerCase() || 'reminder'}`);
    persist('Marked as contacted'); render();
  }));
  document.querySelectorAll('[data-snooze]').forEach((el) => el.addEventListener('click', () => {
    const item=getReminderItems().find((reminder)=>reminder.id===el.dataset.snooze);
    if(!item) return;
    if(item.auto) { state.reminderHistory ||= []; state.reminderHistory.push({id:item.id,status:'Snoozed',until:shiftDate(7)}); }
    else { item.date=shiftDate(7); item.status='Upcoming'; }
    persist('Reminder snoozed for 7 days'); render();
  }));
  document.querySelector('#inactiveThreshold')?.addEventListener('change',(event)=>{inactiveThreshold=Number(event.target.value)||60;render();});
  document.querySelectorAll('[data-edit-product]').forEach((el) => el.addEventListener('click', () => openProductForm(state.products.find((product) => product.id === el.dataset.editProduct))));
  document.querySelectorAll('[data-adjust-stock]').forEach((el) => el.addEventListener('click', () => openStockForm(el.dataset.adjustStock)));
  document.querySelectorAll('[data-supplier-payment]').forEach((el)=>el.addEventListener('click',()=>openSupplierPayment(state.suppliers.find((supplier)=>supplier.name===el.dataset.supplierPayment))));
  document.querySelectorAll('[data-edit-service]').forEach((el)=>el.addEventListener('click',()=>openServiceForm(state.services.find((service)=>service.id===el.dataset.editService))));
  document.querySelectorAll('[data-toggle-service]').forEach((el)=>el.addEventListener('click',()=>{
    const service=state.services.find((entry)=>entry.id===el.dataset.toggleService);
    if(service){service.active=service.active===false;logActivity(`${service.name} ${service.active?'activated':'deactivated'}`);persist('Service availability updated');render();}
  }));
  document.querySelectorAll('[data-member-action]').forEach((el)=>el.addEventListener('click',()=>{
    const [name,customerName]=el.dataset.member.split('|');
    const member=state.memberships.find((item)=>item.name===name&&item.customer===customerName);
    if(member) openMemberAction(member,el.dataset.memberAction);
  }));
  document.querySelectorAll('[data-issue-package]').forEach((el)=>el.addEventListener('click',()=>issuePackage(state.packageMasters.find((item)=>item.id===el.dataset.issuePackage))));
  document.querySelectorAll('[data-share-offer]').forEach((el)=>el.addEventListener('click',()=>openOfferShareForm(state.offers[Number(el.dataset.shareOffer)])));
  document.querySelectorAll('[data-attendance]').forEach((el)=>el.addEventListener('click',()=>openAttendanceForm(el.dataset.attendance)));
  document.querySelectorAll('[data-edit-staff]').forEach((el)=>el.addEventListener('click',()=>openStaffForm(state.staff.find((member)=>member.name===el.dataset.editStaff))));
  document.querySelectorAll('[data-salary-payment]').forEach((el)=>el.addEventListener('click',()=>openSalaryPayment(state.salaries.find((salary)=>salary.id===el.dataset.salaryPayment))));
  document.querySelectorAll('[data-leave-action]').forEach((el)=>el.addEventListener('click',()=>{
    const leave=state.leaves.find((item)=>item.id===el.dataset.leave);
    if(!leave||leave.status!=='Pending')return;
    leave.status=el.dataset.leaveAction==='approve'?'Approved':'Rejected';
    leave.decidedAt=new Date().toISOString();
    logActivity(`${leave.status} leave request for ${leave.staff}`);
    if(persist(`Leave request ${leave.status.toLowerCase()}`))render();
  }));
  document.querySelectorAll('[data-export]').forEach((el) => el.addEventListener('click', () => exportData(el.dataset.export)));
  document.querySelector('[data-open-export]')?.addEventListener('click', openDataExportModal);
  document.querySelector('[data-backup]')?.addEventListener('click', downloadBackup);
  document.querySelector('[data-restore]')?.addEventListener('click',()=>document.querySelector('#restoreFile')?.click());
  document.querySelector('#restoreFile')?.addEventListener('change',restoreBackup);
  document.querySelector('[data-import]')?.addEventListener('click', () => document.querySelector('#importFile').click());
  document.querySelector('#importFile')?.addEventListener('change', importCustomers);
  document.querySelector('[data-save-settings]')?.addEventListener('click', async() => {
    const name = document.querySelector('#settingName').value.trim();
    const phone = document.querySelector('#settingPhone').value.trim();
    const branch = document.querySelector('#settingBranch').value.trim();
    const manager=document.querySelector('#settingManager').value.trim();
    const openingHours=document.querySelector('#settingHours').value.trim();
    const gstNumber=document.querySelector('#settingGST').value.trim();
    if (!name || !phone || !branch) return toast('Please complete the branch name, phone and address.');
    try{
      await apiRequest(`/api/branches/${encodeURIComponent(activeBranchId)}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,phone,address:branch,manager,openingHours,gstNumber})});
    }catch(error){return toast(`Could not save branch details: ${error.message}`);}
    state.settings = { ...state.settings,name, phone, branch,manager,openingHours,gstNumber };
    branchList=branchList.map((item)=>item.id===activeBranchId?{...item,name,phone,address:branch,manager,openingHours,gstNumber}:item);
    logActivity('Updated studio preferences');
    if (persist('Studio settings saved')) {
      render();
    }
  });
  document.querySelector('[data-reload-whatsapp]')?.addEventListener('click',()=>{
    whatsappConfig=null;
    render();
  });
  document.querySelector('[data-save-whatsapp]')?.addEventListener('click',async(event)=>{
    const button=event.currentTarget;
    button.disabled=true;
    const templates=Object.fromEntries(['appointment','birthday','anniversary','bill'].map((key)=>[key,{
      name:document.querySelector(`#waTemplate${key}`).value.trim(),
      languageCode:document.querySelector(`#waLanguage${key}`).value.trim()
    }]));
    const payload={
      phoneNumberId:document.querySelector('#waPhoneNumberId').value.trim(),
      accessToken:document.querySelector('#waAccessToken').value,
      automation:{
        appointmentsEnabled:document.querySelector('#waAppointmentsEnabled').checked,
        appointmentLeadHours:Number(document.querySelector('#waAppointmentLeadHours').value),
        birthdayEnabled:document.querySelector('#waBirthdayEnabled').checked,
        anniversaryEnabled:document.querySelector('#waAnniversaryEnabled').checked,
        billEnabled:document.querySelector('#waBillEnabled').checked,
        greetingTime:document.querySelector('#waGreetingTime').value,
        timeZone:document.querySelector('#waTimeZone').value.trim(),
        templates
      }
    };
    try{
      whatsappConfig={...(await apiRequest('/api/whatsapp/config',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})),configuredStateLoaded:true};
      toast('WhatsApp settings saved.');
      render();
    }catch(error){
      button.disabled=false;
      toast(`Could not save WhatsApp settings: ${error.message}`);
    }
  });
  document.querySelector('[data-disconnect-whatsapp]')?.addEventListener('click',async()=>{
    if(!confirm('Disconnect this parlour’s WhatsApp Business account? Pending automated messages will be cancelled.'))return;
    try{
      await apiRequest('/api/whatsapp/config',{method:'DELETE'});
      whatsappConfig=null;
      toast('WhatsApp Business disconnected.');
      render();
    }catch(error){toast(`Could not disconnect WhatsApp: ${error.message}`);}
  });
  document.querySelectorAll('[data-print-bill]').forEach((el) => el.addEventListener('click', () => printBill(el.dataset.printBill)));
  document.querySelectorAll('[data-share-bill]').forEach((el) => el.addEventListener('click', () => {
    const bill=state.bills.find((item)=>item.id===el.dataset.shareBill);
    if(bill)shareBill(bill);
  }));
  document.querySelectorAll('[data-view-bill]').forEach((el)=>el.addEventListener('click',()=>showBill(el.dataset.viewBill)));
  document.querySelectorAll('[data-refund-bill]').forEach((el)=>el.addEventListener('click',()=>openRefundForm(state.bills.find((bill)=>bill.id===el.dataset.refundBill))));
  document.querySelectorAll('[data-collect-payment]').forEach((el)=>el.addEventListener('click',()=>openPaymentForm(state.bills.find((bill)=>bill.id===el.dataset.collectPayment))));
  mountSearchableSelects(document);
  mountSearchButtons(document);
}
function mountConsolidatedReport(){
  const heading=document.querySelector('#pageContent .page-heading');
  if(!heading||document.querySelector('#consolidatedBranchReport'))return;
  const panel=document.createElement('article');
  panel.className='panel';
  panel.id='consolidatedBranchReport';
  panel.style.marginBottom='14px';
  panel.innerHTML=`<div class="panel-header"><div><h2 class="panel-title">Owner · all-branch summary</h2><p class="panel-subtitle">Compare branch performance for a selected month.</p></div><label>Month <input class="filter-select" type="month" id="consolidatedMonth" value="${esc(activeReportMonth)}"></label></div><div class="empty-state">Loading consolidated branch data…</div>`;
  heading.after(panel);
  let latestLoad=0;
  const load=async()=>{
    const loadId=++latestLoad;
    const month=panel.querySelector('#consolidatedMonth').value||dateISO().slice(0,7);
    try{
      let pending;
      do{pending=saveQueue;await pending;}while(pending!==saveQueue);
      if(!panel.isConnected||loadId!==latestLoad)return;
      const report=await apiRequest(`/api/branches/summary?month=${encodeURIComponent(month)}`);
      if(!panel.isConnected||loadId!==latestLoad)return;
      panel.querySelector('.empty-state')?.remove();
      const values=[['Sales',currency(report.totals.sales)],['Expenses',currency(report.totals.expenses)],['Shared customers',report.totals.customers],['Appointments',report.totals.appointments],['Low-stock lines',report.totals.lowStock],['Best branch',report.totals.bestBranch]];
      panel.insertAdjacentHTML('beforeend',`<section class="metric-grid" style="margin:0 14px 14px">${values.map(([label,value])=>`<div class="metric-card"><span class="metric-label">${esc(label)}</span><strong class="metric-value">${esc(value)}</strong></div>`).join('')}</section><div class="table-wrap"><table class="data-table"><thead><tr><th>Branch</th><th>Sales</th><th>Expenses</th><th>Customers billed</th><th>Appointments</th><th>Low stock</th><th>Top service</th></tr></thead><tbody>${report.branches.map((item)=>`<tr><td><strong>${esc(item.name)}</strong></td><td>${currency(item.sales)}</td><td>${currency(item.expenses)}</td><td>${item.customers}</td><td>${item.appointments}</td><td>${item.lowStock}</td><td>${esc(item.topService)}</td></tr>`).join('')||'<tr><td colspan="7"><div class="empty-state">No active branches are available.</div></td></tr>'}</tbody></table></div>`);
      mountTablePagination(panel.querySelector('.table-wrap'));
    }catch(error){
      if(panel.isConnected&&loadId===latestLoad)panel.querySelector('.empty-state').textContent=`Could not load consolidated report: ${error.message}`;
    }
  };
  panel.querySelector('#consolidatedMonth').addEventListener('change',()=>{
    panel.querySelectorAll('.metric-grid,.table-wrap').forEach((item)=>item.remove());
    if(!panel.querySelector('.empty-state'))panel.insertAdjacentHTML('beforeend','<div class="empty-state">Loading consolidated branch data…</div>');
    load();
  });
  load();
}
function navigate(page) {
  if (!pageMeta[page]||!roleCanAccessPage(page)) return;
  activePage = page;
  document.querySelector('#sidebar').classList.remove('open');
  render();
}
let searchableSelectEventsBound = false;
let searchableSelectId = 0;
function searchableSelectLabel(select) {
  const fieldLabel=select.closest('.form-field')?.querySelector('label, legend')?.textContent.trim();
  const identifier=select.id||select.name||'';
  const guessedLabel=identifier.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/filter$/i,'').trim();
  return select.getAttribute('aria-label')||fieldLabel||guessedLabel||'options';
}
function closeSearchableSelect(wrapper) {
  wrapper.classList.remove('is-open');
  wrapper.querySelector('.select-search-menu').hidden=true;
  wrapper.querySelector('.select-search-trigger').setAttribute('aria-expanded','false');
}
function closeSearchableSelects(except = null) {
  document.querySelectorAll('.searchable-select-wrapper.is-open').forEach((wrapper)=>{
    if(wrapper!==except)closeSearchableSelect(wrapper);
  });
}
function separateSelectFromLabel(select) {
  const label=select.closest('label');
  if(!label)return;
  const labelText=[...label.childNodes].filter((node)=>node!==select).map((node)=>node.textContent).join('').trim();
  if(!labelText||!label.parentNode)return;
  const field=document.createElement('div');
  field.className=label.className;
  const caption=document.createElement('label');
  if(!select.id)select.id=`searchable-select-source-${++searchableSelectId}`;
  caption.htmlFor=select.id;
  caption.textContent=labelText;
  label.parentNode.insertBefore(field,label);
  field.append(caption,select);
  [...label.children].filter((child)=>child!==select).forEach((child)=>field.append(child));
  label.remove();
}
function filterSearchableOptions(wrapper) {
  const query=wrapper.querySelector('.select-search-input').value.trim().toLowerCase();
  let visibleCount=0;
  wrapper.querySelectorAll('.select-search-option').forEach((option)=>{
    option.hidden=!option.dataset.searchText.includes(query);
    if(!option.hidden)visibleCount+=1;
  });
  wrapper.querySelector('.select-search-empty').hidden=visibleCount>0;
}
function syncSearchableSelect(select) {
  const wrapper=select.closest('.searchable-select-wrapper');
  if(!wrapper)return;
  const trigger=wrapper.querySelector('.select-search-trigger');
  const summary=wrapper.querySelector('[data-select-summary]');
  const selected=[...select.selectedOptions];
  const text=select.multiple
    ? selected.map((option)=>option.textContent.trim()).join(', ')||'Choose one or more options'
    : selected[0]?.textContent.trim()||'Choose an option';
  summary.textContent=text;
  summary.title=text;
  trigger.disabled=select.disabled||select.options.length===0;
  wrapper.querySelectorAll('.select-search-option').forEach((row)=>{
    const option=select.options[Number(row.dataset.optionIndex)];
    if(!option)return;
    row.setAttribute('aria-selected',String(option.selected));
    if(select.multiple){
      row.querySelector('input').checked=option.selected;
    }
  });
  const error=wrapper.querySelector('.select-search-error');
  const missing=select.required&&(select.multiple?selected.length===0:!select.value);
  if(!missing){
    error.hidden=true;
    wrapper.classList.remove('has-error');
  }
}
function renderSearchableOptions(select) {
  const wrapper=select.closest('.searchable-select-wrapper');
  const signature=JSON.stringify([...select.options].map((option)=>[option.value,option.textContent,option.disabled]));
  if(wrapper.dataset.optionSignature!==signature){
    const list=wrapper.querySelector('.select-search-options');
    list.innerHTML='';
    [...select.options].forEach((option,index)=>{
      const row=document.createElement(select.multiple?'label':'button');
      row.className='select-search-option';
      row.dataset.optionIndex=String(index);
      row.dataset.searchText=option.textContent.trim().toLowerCase();
      if(select.multiple){
        const checkbox=document.createElement('input');
        row.setAttribute('role','option');
        checkbox.type='checkbox';
        checkbox.dataset.optionIndex=String(index);
        checkbox.setAttribute('aria-label',option.textContent.trim());
        checkbox.disabled=option.disabled;
        const label=document.createElement('span');
        label.textContent=option.textContent.trim();
        row.append(checkbox,label);
      }else{
        row.type='button';
        row.setAttribute('role','option');
        row.textContent=option.textContent.trim();
        row.disabled=option.disabled;
      }
      list.append(row);
    });
    wrapper.dataset.optionSignature=signature;
  }
  syncSearchableSelect(select);
  filterSearchableOptions(wrapper);
}
function bindSearchableSelectEvents() {
  if(searchableSelectEventsBound)return;
  searchableSelectEventsBound=true;
  document.addEventListener('click',(event)=>{
    const trigger=event.target.closest('.select-search-trigger');
    if(trigger){
      const wrapper=trigger.closest('.searchable-select-wrapper');
      if(trigger.disabled)return;
      const opening=!wrapper.classList.contains('is-open');
      closeSearchableSelects(wrapper);
      if(opening){
        wrapper.classList.add('is-open');
        wrapper.querySelector('.select-search-menu').hidden=false;
        trigger.setAttribute('aria-expanded','true');
        const search=wrapper.querySelector('.select-search-input');
        search.value='';
        filterSearchableOptions(wrapper);
        search.focus();
      }else closeSearchableSelect(wrapper);
      event.preventDefault();
      return;
    }
    const row=event.target.closest('.select-search-option');
    if(row){
      const wrapper=row.closest('.searchable-select-wrapper');
      const select=wrapper.querySelector('select');
      if(select.multiple)return;
      const option=select.options[Number(row.dataset.optionIndex)];
      if(!option||option.disabled)return;
      select.selectedIndex=Number(row.dataset.optionIndex);
      closeSearchableSelect(wrapper);
      select.dispatchEvent(new Event('change',{bubbles:true}));
      return;
    }
    if(!event.target.closest('.searchable-select-wrapper'))closeSearchableSelects();
  });
  document.addEventListener('input',(event)=>{
    const search=event.target.closest('.select-search-input');
    if(search)filterSearchableOptions(search.closest('.searchable-select-wrapper'));
  });
  document.addEventListener('change',(event)=>{
    const checkbox=event.target.closest('.select-search-option input[type="checkbox"]');
    if(!checkbox)return;
    const wrapper=checkbox.closest('.searchable-select-wrapper');
    const select=wrapper.querySelector('select');
    const option=select.options[Number(checkbox.dataset.optionIndex)];
    if(!option||option.disabled)return;
    option.selected=checkbox.checked;
    select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  document.addEventListener('keydown',(event)=>{
    const wrapper=event.target.closest('.searchable-select-wrapper');
    if(!wrapper||!wrapper.classList.contains('is-open'))return;
    if(event.key==='Escape'){
      closeSearchableSelect(wrapper);
      wrapper.querySelector('.select-search-trigger').focus();
      event.preventDefault();
    }else if(event.key==='ArrowDown'&&event.target.matches('.select-search-input')){
      const select=wrapper.querySelector('select');
      const first=select.multiple
        ? wrapper.querySelector('.select-search-option:not([hidden]) input:not(:disabled)')
        : wrapper.querySelector('.select-search-option:not([hidden]):not(:disabled)');
      first?.focus();
      event.preventDefault();
    }else if(['ArrowDown','ArrowUp'].includes(event.key)&&event.target.matches('.select-search-option')){
      const options=[...wrapper.querySelectorAll('.select-search-option:not([hidden]):not(:disabled)')];
      const current=options.indexOf(event.target);
      const step=event.key==='ArrowDown'?1:-1;
      options[(current+step+options.length)%options.length]?.focus();
      event.preventDefault();
    }
  });
}
function mountSearchableSelects(root = document) {
  bindSearchableSelectEvents();
  root.querySelectorAll('select').forEach((select)=>{
    let wrapper=select.closest('.searchable-select-wrapper');
    if(!wrapper){
      separateSelectFromLabel(select);
      wrapper=document.createElement('div');
      wrapper.className='searchable-select-wrapper';
      if(select.classList.contains('form-control'))wrapper.classList.add('is-form-control');
      if(select.classList.contains('filter-select'))wrapper.classList.add('is-filter');
      if(select.closest('.branch-copy'))wrapper.classList.add('is-branch');
      if(select.multiple)wrapper.classList.add('is-multiple');
      select.parentNode.insertBefore(wrapper,select);
      wrapper.append(select);
      const label=searchableSelectLabel(select);
      const menuId=`searchable-select-menu-${++searchableSelectId}`;
      const trigger=document.createElement('button');
      trigger.type='button';
      trigger.className='select-search-trigger';
      if(select.classList.contains('form-control'))trigger.classList.add('form-control');
      if(select.classList.contains('filter-select'))trigger.classList.add('filter-select');
      trigger.setAttribute('aria-label',label);
      trigger.setAttribute('aria-haspopup','listbox');
      trigger.setAttribute('aria-expanded','false');
      trigger.setAttribute('aria-controls',menuId);
      trigger.innerHTML='<span data-select-summary></span><span class="select-search-chevron" aria-hidden="true">⌄</span>';
      const menu=document.createElement('div');
      menu.className='select-search-menu';
      menu.id=menuId;
      menu.hidden=true;
      const search=document.createElement('input');
      search.type='search';
      search.className='select-search-input';
      search.placeholder=`Search ${label.toLowerCase()}...`;
      search.setAttribute('aria-label',`Search ${label.toLowerCase()}`);
      search.autocomplete='off';
      const options=document.createElement('div');
      options.className='select-search-options';
      options.setAttribute('role','listbox');
      options.setAttribute('aria-multiselectable',String(select.multiple));
      const empty=document.createElement('div');
      empty.className='select-search-empty';
      empty.textContent='No matching options.';
      empty.hidden=true;
      menu.append(search,options,empty);
      const error=document.createElement('span');
      error.className='select-search-error';
      error.textContent=`${label} is required.`;
      error.hidden=true;
      wrapper.append(trigger,menu,error);
      select.classList.add('select-search-native');
      select.tabIndex=-1;
      select.setAttribute('aria-hidden','true');
      if(select.required)trigger.setAttribute('aria-required','true');
      select.addEventListener('change',()=>refreshSearchableSelect(select));
      select.addEventListener('invalid',(event)=>{
        event.preventDefault();
        wrapper.classList.add('has-error','is-open');
        wrapper.querySelector('.select-search-error').hidden=false;
        wrapper.querySelector('.select-search-menu').hidden=false;
        trigger.setAttribute('aria-expanded','true');
        wrapper.querySelector('.select-search-input').focus();
      });
    }
    refreshSearchableSelect(select);
  });
}
function refreshSearchableSelect(select) {
  if(!select.closest('.searchable-select-wrapper'))return;
  renderSearchableOptions(select);
}
function mountSearchButtons(root = document) {
  root.querySelectorAll('input[type="search"], input.inline-search').forEach((input)=>{
    if(input.closest('.global-search, .search-control'))return;
    const control=document.createElement('div');
    control.className='search-control';
    input.parentNode.insertBefore(control,input);
    control.append(input);
    const button=document.createElement('button');
    button.type='button';
    button.className='search-button';
    button.dataset.searchButton='';
    button.setAttribute('aria-label',input.getAttribute('aria-label')||'Search');
    button.textContent='Search';
    control.append(button);
  });
}
function runAction(action) {
  const requiredModule={customer:'crm',appointment:'appointments','walk-in':'appointments',bill:'billing',expense:'finance',stock:'inventory',service:'services',product:'inventory',purchase:'inventory',staff:'team',followup:'crm',offer:'engagement',membership:'engagement','package-master':'engagement',supplier:'inventory','cash-entry':'finance',attendance:'team',leave:'team',salary:'team','salary-advance':'team'}[action];
  if(requiredModule&&!enabledModules.includes(requiredModule)){toast(`The ${requiredModule} module is not enabled for this parlour.`);return;}
  if (action === 'customer') openCustomerForm();
  else if (action === 'appointment') openAppointmentForm();
  else if (action === 'walk-in') {
    openAppointmentForm();
    setTimeout(()=>{
      const customer=document.querySelector('#activeForm [name="customer"]');
      if(customer){customer.value='Walk-in client';customer.dispatchEvent(new Event('change'));}
    },0);
  }
  else if (action === 'bill') openBillForm();
  else if (action === 'expense') openExpenseForm();
  else if (action === 'stock') openStockForm();
  else if (action === 'service') openServiceForm();
  else if (action === 'product') openProductForm();
  else if (action === 'purchase') openPurchaseForm();
  else if (action === 'staff') openStaffForm();
  else if (action === 'followup') openFollowUpForm();
  else if (action === 'offer') openOfferForm();
  else if (action === 'membership') openMembershipForm();
  else if (action === 'package-master') openPackageMasterForm();
  else if (action === 'supplier') openSupplierForm();
  else if (action === 'cash-entry') openCashEntryForm();
  else if (action === 'attendance') openAttendanceForm();
  else if (action === 'leave') openLeaveForm();
  else if (action === 'salary') openSalaryForm();
  else if (action === 'salary-advance') openSalaryAdvanceForm();
  else if (action === 'user') openUserForm();
  else if (action === 'branch') openBranchForm();
  else if (action === 'transfer') openStockTransferForm();
  else if (action === 'logout') signOut();
  else if (action === 'save-segment') openSaveSegmentForm();
  else if (action === 'closing') openClosingForm();
}
function field(label, name, type = 'text', options = null, value = '', required = false, hint = '', step = '') {
  const id=`form-${name}`;
  const control = options ? `<select id="${esc(id)}" class="form-control" name="${name}" ${required ? 'required' : ''}>${options.map((option) => `<option value="${esc(option)}" ${value === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}</select>` : type === 'textarea' ? `<textarea id="${esc(id)}" class="form-control" name="${name}" ${required ? 'required' : ''}>${esc(value)}</textarea>` : type === 'date' ? dateEntryMarkup(id,name,value,'form-control',required,label) : `<input id="${esc(id)}" class="form-control" name="${name}" type="${type}" ${step ? `step="${esc(step)}" ` : ''}value="${esc(value)}" ${required ? 'required' : ''}>`;
  return `<div class="form-field"><label for="${esc(id)}">${label}${required ? ' <span style="color:#be7666">*</span>' : ''}</label>${control}${hint ? `<span class="form-hint">${hint}</span>` : ''}</div>`;
}
function formatDateEntry(isoDate) {
  const match=String(isoDate||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match?`${match[3]} ${match[2]} ${match[1]}`:'';
}
function parseDateEntry(displayDate) {
  const value=String(displayDate||'').trim();
  if(!value)return '';
  const match=value.match(/^(\d{2})\s+(\d{2})\s+(\d{4})$/);
  if(!match)return null;
  const day=Number(match[1]),month=Number(match[2]),year=Number(match[3]);
  const parsed=new Date(year,month-1,day);
  if(parsed.getFullYear()!==year||parsed.getMonth()!==month-1||parsed.getDate()!==day)return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}
function readDateEntry(input) {
  const isoDate=parseDateEntry(input.value);
  if(isoDate===null){
    input.setCustomValidity('Enter a valid date in DD MM YYYY format.');
    input.reportValidity();
    return null;
  }
  input.setCustomValidity('');
  return isoDate;
}
function dateEntryMarkup(id,name,value,className='form-control',required=false,label='date') {
  const isoDate=String(value||'');
  const nameAttr=name?`name="${esc(name)}" `:'';
  return `<div class="date-entry-pair" style="position:relative;display:flex;align-items:center;min-width:0;"><input id="${esc(id)}" class="${esc(className)} date-entry-text" ${nameAttr}type="text" inputmode="numeric" placeholder="DD MM YYYY" autocomplete="off" value="${esc(formatDateEntry(isoDate))}" ${required?'required':''}><button type="button" class="date-entry-trigger" aria-label="Choose ${esc(label)} from calendar" title="Choose from calendar" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);width:26px;height:26px;border:0;background:transparent;padding:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;"><svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M3 8.5h14M6.5 2.75v3.5M13.5 2.75v3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button><input class="date-entry-picker" type="date" tabindex="-1" aria-hidden="true" value="${esc(isoDate)}" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);width:26px;height:26px;opacity:0;pointer-events:none;border:0;padding:0;"></div>`;
}
function mountDateEntries(root) {
  root.querySelectorAll('.date-entry-text').forEach((textInput)=>{
    const pair=textInput.closest('.date-entry-pair');
    const picker=pair?.querySelector('.date-entry-picker');
    const trigger=pair?.querySelector('.date-entry-trigger');
    if(!picker)return;
    trigger?.addEventListener('click',()=>{
      if(textInput.disabled)return;
      if(typeof picker.showPicker==='function'){
        try{picker.showPicker();return;}catch{}
      }
      picker.focus();
      picker.click();
    });
    textInput.addEventListener('input',()=>{
      const isoDate=parseDateEntry(textInput.value);
      picker.value=isoDate||'';
      textInput.setCustomValidity('');
    });
    textInput.addEventListener('change',()=>{
      const isoDate=parseDateEntry(textInput.value);
      picker.value=isoDate||'';
    });
    picker.addEventListener('input',()=>{
      textInput.value=formatDateEntry(picker.value);
      textInput.setCustomValidity('');
      textInput.dispatchEvent(new Event('input',{bubbles:true}));
    });
    picker.addEventListener('change',()=>{
      textInput.value=formatDateEntry(picker.value);
      textInput.setCustomValidity('');
      textInput.dispatchEvent(new Event('change',{bubbles:true}));
    });
  });
}
function hairLengthField(value = 'Medium') {
  const options=[['','Not applicable'],['Short','Short'],['Medium','Medium'],['Long','Long'],['Extra Long','Extra Long']];
  return `<div class="form-field"><label>Hair length</label><select class="form-control" name="hair">${options.map(([optionValue,label])=>`<option value="${esc(optionValue)}" ${value===optionValue?'selected':''}>${esc(label)}</option>`).join('')}</select></div>`;
}
function serviceChoices(services, selected = [], variant = 'default') {
  if(!services.length)return '<div class="form-field full"><span class="form-hint">No services are on the rate card yet. Add a service before continuing.</span></div>';
  const dropdownStyle=variant==='cards'||variant==='appointment';
  const choices=services.map((service)=>dropdownStyle
    ? `<label class="service-choice-option"><input type="checkbox" name="services" value="${esc(service.name)}" ${selected.includes(service.name)?'checked':''}><span class="service-choice-details"><strong>${esc(service.name)}</strong><small>${esc(service.category)} · ${esc(service.duration)}</small></span><span class="service-choice-price"><small>${service.priceType==='Fixed'?'Fixed price':'Medium rate'}</small><strong>${currency(service.priceType==='Fixed'?service.fixedPrice??service.medium:service.medium)}</strong></span></label>`
    : `<label class="service-choice"><input type="checkbox" name="services" value="${esc(service.name)}" ${selected.includes(service.name)?'checked':''}><span>${esc(service.name)}</span><small>${currency(service.priceType==='Fixed'?service.fixedPrice??service.medium:service.medium)}</small></label>`
  ).join('');
  if(dropdownStyle) {
    const summary=selected.length?selected.join(', '):'Choose one or more services';
    return `<fieldset class="service-choice-group service-choice-dropdown form-field full"><legend>Services <span style="color:#be7666">*</span></legend><button type="button" class="service-choice-trigger" data-service-dropdown-toggle aria-expanded="false" aria-controls="service-choice-menu"><span data-service-selection-summary aria-live="polite">${esc(summary)}</span><span class="service-choice-chevron" aria-hidden="true">⌄</span></button><div class="service-choice-menu" id="service-choice-menu" data-service-dropdown-menu hidden><input type="search" class="service-choice-search" placeholder="Search services..." aria-label="Search services" autocomplete="off"><div class="service-choice-options">${choices}</div><p class="service-choice-empty" hidden>No services match your search.</p></div><span class="form-hint">Select any number of services. Prices shown use the current rate card.</span></fieldset>`;
  }
  return `<fieldset class="service-choice-group form-field full"><legend>Services <span style="color:#be7666">*</span></legend><div class="service-choice-list">${choices}</div><span class="form-hint">Tap each service to include it. You can choose more than one.</span></fieldset>`;
}
function selectedServices(form) {
  return [...form.querySelectorAll('[name="services"]:checked')].map((input)=>input.value);
}
function servicesNeedHairLength(services) {
  return services.some((name)=>state.services.find((service)=>service.name===name)?.priceType!=='Fixed');
}
function updateHairLengthSelection(form) {
  const hairLength=form.querySelector('[name="hair"]');
  if(!hairLength||!form.querySelector('[name="services"]'))return;
  const needsHairLength=servicesNeedHairLength(selectedServices(form));
  if(needsHairLength&&!hairLength.value)hairLength.value='Medium';
  else if(!needsHairLength)hairLength.value='';
  refreshSearchableSelect(hairLength);
}
function updateServiceChoiceSummary(group) {
  const selected=selectedServices(group);
  const summary=group.querySelector('[data-service-selection-summary]');
  summary.textContent=selected.length?selected.join(', '):'Choose one or more services';
  summary.title=selected.join(', ');
}
function modalForm(title, subtitle, content, submitLabel, onSubmit, wide = false, onClose = closeModal) {
  const root = document.querySelector('#modalRoot');
  const previousFocus=document.activeElement;
  root.innerHTML = `<div class="modal-backdrop"><form class="modal ${wide ? 'wide' : ''}" id="activeForm" role="dialog" aria-modal="true" aria-labelledby="activeFormTitle"><div class="modal-header"><div><h2 id="activeFormTitle">${title}</h2><p>${subtitle}</p></div><button type="button" class="modal-close" aria-label="Close">×</button></div><div class="modal-body">${content}<p class="error-text" id="formError" role="alert" hidden></p></div><div class="modal-footer"><button type="button" class="button" data-close>Cancel</button><button type="submit" class="button primary">${submitLabel}</button></div></form></div>`;
  const form=root.querySelector('#activeForm');
  mountDateEntries(form);
  const dismiss=()=>{onClose();if(!form.isConnected&&previousFocus?.isConnected)previousFocus.focus();};
  root.querySelector('.modal-backdrop').addEventListener('click', (event) => { if (event.target.classList.contains('modal-backdrop')) dismiss(); });
  root.querySelectorAll('[data-close], .modal-close').forEach((el) => el.addEventListener('click', dismiss));
  form.addEventListener('click',(event)=>{
    const toggle=event.target.closest('[data-service-dropdown-toggle]');
    if(toggle) {
      const dropdown=toggle.closest('.service-choice-dropdown');
      const menu=dropdown.querySelector('[data-service-dropdown-menu]');
      menu.hidden=!menu.hidden;
      toggle.setAttribute('aria-expanded',String(!menu.hidden));
      if(!menu.hidden)menu.querySelector('.service-choice-search').focus();
      return;
    }
    if(!event.target.closest('.service-choice-dropdown'))form.querySelectorAll('.service-choice-dropdown').forEach((dropdown)=>{
      dropdown.querySelector('[data-service-dropdown-menu]').hidden=true;
      dropdown.querySelector('[data-service-dropdown-toggle]').setAttribute('aria-expanded','false');
    });
  });
  form.addEventListener('change',(event)=>{
    if(event.target.matches('.service-choice-dropdown [name="services"]')) {
      updateServiceChoiceSummary(event.target.closest('.service-choice-dropdown'));
      updateHairLengthSelection(form);
    }
  });
  form.addEventListener('input',(event)=>{
    const search=event.target.closest('.service-choice-search');
    if(!search)return;
    const query=search.value.trim().toLowerCase();
    const menu=search.closest('[data-service-dropdown-menu]');
    let visible=0;
    menu.querySelectorAll('.service-choice-option').forEach((option)=>{
      option.hidden=!option.textContent.toLowerCase().includes(query);
      if(!option.hidden)visible+=1;
    });
    menu.querySelector('.service-choice-empty').hidden=visible>0;
  });
  form.addEventListener('keydown',(event)=>{
    if(event.key!=='Escape')return;
    const dropdown=event.target.closest('.service-choice-dropdown');
    if(!dropdown)return;
    const menu=dropdown.querySelector('[data-service-dropdown-menu]');
    if(menu.hidden)return;
    menu.hidden=true;
    const toggle=dropdown.querySelector('[data-service-dropdown-toggle]');
    toggle.setAttribute('aria-expanded','false');
    toggle.focus();
    event.preventDefault();
  });
  form.addEventListener('keydown',(event)=>{
    if(event.key==='Escape'&&!event.defaultPrevented&&!event.target.closest('.searchable-select-wrapper.is-open')) { event.preventDefault(); dismiss(); }
    if(event.key!=='Tab')return;
    const focusable=[...form.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')].filter((el)=>el.offsetParent!==null);
    if(!focusable.length)return;
    const first=focusable[0],last=focusable[focusable.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const dateInputs=[...form.querySelectorAll('.date-entry-text')];
    for(const input of dateInputs){
      const isoDate=parseDateEntry(input.value);
      if(isoDate===null||(input.required&&!isoDate)){
        input.setCustomValidity('Enter a valid date in DD MM YYYY format.');
        input.reportValidity();
        return;
      }
      input.setCustomValidity('');
    }
    const data=Object.fromEntries(new FormData(event.currentTarget).entries());
    dateInputs.forEach((input)=>{data[input.name]=parseDateEntry(input.value)||'';});
    onSubmit(data,event.currentTarget);
  });
  updateHairLengthSelection(form);
  mountSearchableSelects(form);
  mountSearchButtons(form);
  form.querySelector('.modal-close')?.focus();
}
function closeModal() { document.querySelector('#modalRoot').innerHTML = ''; }
function customerId() { return `MS-${1049 + state.customers.length - 7}`; }
function openCustomerForm(customer = null) {
  const c = customer || {};
  const body = `<div class="section-label">Basic details</div><div class="form-grid">${field('Full name','name','text',null,c.name || '',true)}${field('Mobile number','phone','tel',null,c.phone || '',true,'Required for quick registration and duplicate checking.')}${field('Alternate mobile','alternateMobile','tel',null,c.alternateMobile || '')}${field('WhatsApp number','whatsapp','tel',null,c.whatsapp || '')}${field('Email address','email','email',null,c.email || '')}${field('Gender','gender',null,['Not specified','Female','Male','Non-binary','Prefer not to say'],c.gender || 'Not specified')}${field('Date of birth','birthday','date',null,c.birthday || '')}${field('Anniversary','anniversary','date',null,c.anniversary || '')}<div class="form-field full"><label><input type="checkbox" name="whatsappConsent" value="yes" ${c.whatsappConsent?'checked':''}> Client agrees to receive appointment, billing, birthday and anniversary WhatsApp messages.</label><span class="form-hint">Only send automated messages when this consent is recorded. Leave unchecked unless the client has opted in.</span></div>${field('Address','address','text',null,c.address || '')}${field('Area / locality','locality','text',null,c.locality || '')}${field('City','city','text',null,c.city || '')}${field('PIN code','pincode','text',null,c.pincode || '')}${field('Referral source','referralSource',null,['Walk-in','Google','Instagram','Friend / family','Existing client','Other'],c.referralSource || 'Walk-in')}${field('Referred by','referredBy','text',null,c.referredBy || '')}${field('Client relationship','status',null,['New','Regular','Privilege Member','Package Customer','Inactive','Blocked'],c.status || 'New')}<div class="form-field full">${field('Remarks / notes','notes','textarea',null,c.notes || '')}</div></div><div class="section-label">Optional beauty profile</div><div class="form-grid">${field('Hair length','hair',null,['Not specified','Short','Medium','Long','Extra Long',"Kids' Hair"],c.hair || 'Not specified')}${field('Hair type','hairType','text',null,c.hairType || '')}${field('Skin type','skinType',null,['Not specified','Normal','Dry','Oily','Combination','Sensitive'],c.skinType || 'Not specified')}${field('Known allergies / sensitivities','allergies','text',null,c.allergies || '')}${field('Preferred products','preferredProducts','text',null,c.preferredProducts || '')}${field('Preferred beautician','preferredBeautician',null,['Not specified',...state.staff.map((s)=>s.name)],c.preferredBeautician || 'Not specified')}<div class="form-field full">${field('Special instructions','specialInstructions','textarea',null,c.specialInstructions || '')}</div></div>`;
  modalForm(customer ? 'Update client details' : 'A new client', customer ? 'Keep their preferences and details close at hand.' : 'The essentials are enough to begin; the little details can come later.', body, customer ? 'Save changes' : 'Save client', (data) => {
    const duplicate = state.customers.find((item) => item.id !== customer?.id && item.phone.replace(/\D/g,'') === data.phone.replace(/\D/g,''));
    if (duplicate) return showFormError(`This mobile number already belongs to ${duplicate.name}. Open their profile instead.`);
    const record = customer
      ? { ...customer, ...data, whatsappConsent:data.whatsappConsent==='yes', changedAt: new Date().toISOString() }
      : { ...data, whatsappConsent:data.whatsappConsent==='yes', id: customerId(), since: dateISO(), visits: 0, spent: 0, lastVisit: '' };
    if (customer) state.customers = state.customers.map((item) => item.id === customer.id ? record : item);
    else state.customers.unshift(record);
    logActivity(`${customer ? 'Updated' : 'Added'} client ${record.name}`);
    if (persist(`${record.name} ${customer ? 'updated' : 'added to your client list'}`)) { closeModal(); if (!customer) activePage = 'customers'; render(); }
  });
}
function openSaveSegmentForm() {
  const segments=[['','All customers'],['new','New clients'],['regular','Regular clients'],['high-spending','High spending'],['privilege','Privilege members'],['package','Package clients'],['birthday','Birthday this month'],['anniversary','Anniversary this month'],['inactive','Inactive 60+ days'],['lost','Lost 1+ year'],...(state.savedSegments||[]).map((item)=>[`saved:${item.id}`,`Saved · ${item.name}`])];
  const selected=document.querySelector('#customerSegment')?.value||'';
  const content=`<div class="form-grid">${field('List name','name','text',null,'',true)}<div class="form-field"><label>Customer segment</label><select class="form-control" name="segment" required>${segments.map(([value,label])=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`).join('')}</select></div></div>`;
  modalForm('Save a customer list','Save a reusable segment for filtering and CSV export.',content,'Save list',(data)=>{
    const segment=data.segment;
    const title=data.name.trim();
    if(!title)return showFormError('Enter a name for this customer list.');
    state.savedSegments||=[];
    if(state.savedSegments.some((item)=>item.name.toLowerCase()===title.toLowerCase()))return showFormError('A saved customer list already uses that name.');
    const label=segments.find(([value])=>value===segment)?.[1]||'All customers';
    state.savedSegments.unshift({id:`SEG-${Date.now()}`,name:title,segment,label,createdAt:new Date().toISOString()});
    logActivity(`Saved customer list ${title}`);
    if(persist('Customer list saved')){closeModal();render();}
  });
}
function showFormError(message) { const error = document.querySelector('#formError'); error.textContent = message; error.hidden = false; }
function appointmentDurationMinutes(value) {
  const match=String(value||'').trim().match(/^(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|h(?:ou)?rs?)$/i);
  if(!match) return null;
  const minutes=Number(match[1])*(match[2].toLowerCase().startsWith('h')?60:1);
  return Number.isFinite(minutes)&&minutes>0?minutes:null;
}
function appointmentConflicts(data, appointments, excludeId) {
  const duration=appointmentDurationMinutes(data.duration);
  if(duration===null) return {error:'Enter an expected duration such as 60 min or 1 hour.',conflicts:[],unknown:[]};
  const start=new Date(`${data.date}T${data.time}:00`).getTime();
  const relevant=appointments.filter((item)=>item.id!==excludeId&&item.staff===data.staff&&!['Cancelled','No Show'].includes(item.status));
  const conflicts=[],unknown=[];
  for(const item of relevant) {
    const otherStart=new Date(`${item.date}T${item.time}:00`).getTime();
    const otherDuration=appointmentDurationMinutes(item.duration);
    if(!Number.isFinite(otherStart)||otherDuration===null) {
      if(item.date===data.date) unknown.push(item);
      continue;
    }
    if(start<otherStart+otherDuration*60000&&otherStart<start+duration*60000) conflicts.push(item);
  }
  return {error:'',conflicts,unknown};
}
function resolveLatestAppointment(appointment, appointments) {
  if(!appointment?.id)return appointment;
  return appointments.find((item)=>item.id===appointment.id)||appointment;
}
function confirmedModalSave(onSuccess) {
  let pending=false, saving=false;
  return {
    get pending() { return pending; },
    async save(form, message) {
      if(saving)return;
      pending=true;
      saving=true;
      form.querySelectorAll('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button').forEach((control)=>{control.disabled=true;});
      const submit=form.querySelector('[type="submit"]');
      submit.disabled=true;
      const saved=await persistConfirmed(message);
      saving=false;
      if(!saved){
        submit.disabled=false;
        submit.textContent='Retry save';
        showFormError('Changes were not confirmed saved. Retry saving before closing this form.');
        return;
      }
      pending=false;
      onSuccess();
    },
    close() {
      if(pending){showFormError('Changes were not confirmed saved. Retry saving before closing this form.');return;}
      closeModal();
    }
  };
}
async function rescheduleCalendarAppointment(id, date, time) {
  const appointment=state.appointments.find((item)=>item.id===id);
  if(!appointment||appointmentDateKey(appointment.date)===date&&appointment.time===time)return false;
  const check=appointmentConflicts({staff:appointment.staff,date,time,duration:appointment.duration},state.appointments,id);
  if(check.error){toast(check.error);return false;}
  if(check.conflicts.length||check.unknown.length){
    const details=check.conflicts.map((item)=>`${item.customer} · ${item.date} ${item.time} · ${item.duration}`).join('\n');
    const unknown=check.unknown.length?`\n${check.unknown.length} other booking(s) have an unavailable time or duration; check the diary.`:'';
    if(!confirm(`This beautician may already be booked:\n${details}${unknown}\n\nMove this appointment anyway?`))return false;
  }
  const previousAppointments=state.appointments;
  const previousReminders=state.reminders;
  const previousActivity=(state.activity||[]).slice();
  const next={...appointment,date,time};
  state.appointments=state.appointments.map((item)=>item.id===id?next:item);
  state.reminders=(state.reminders||[]).filter((item)=>!(item.type==='Appointment'&&item.appointmentId===id));
  state.reminders.push({id:`RM-${next.id}`,appointmentId:next.id,type:'Appointment',customer:next.customer,detail:`${next.service||next.services?.join(' · ')||''} · ${time} · ${next.staff}`,date,status:'Upcoming'});
  logActivity(`Rescheduled ${next.customer}'s appointment to ${date} at ${time}`);
  const saved=await persistConfirmed('Appointment rescheduled');
  if(!saved){
    state.appointments=previousAppointments;
    state.reminders=previousReminders;
    state.activity=previousActivity;
    render();
    return false;
  }
  render();
  return true;
}
function openAppointmentForm(appointment = null, defaults = {}) {
  appointment=resolveLatestAppointment(appointment,state.appointments);
  const customerOptions = ['Select a client', 'Walk-in client', ...state.customers.map((c) => c.name)];
  const chosenServices = appointment?.services || (appointment?.service ? appointment.service.split(' · ') : []);
  const isWalkIn = appointment?.customerId === 'Walk-in';
  const staffNames=['',...new Set([...state.staff.map((s)=>s.name),appointment?.staff].filter(Boolean))];
  const saveState=confirmedModalSave(()=>{closeModal();activePage='appointments';activeDate=savedDate;render();});
  let savedDate='';
  const body = `<div class="form-grid">${field('Client','customer',null,customerOptions,appointment?.customer || 'Select a client',true)}<div class="form-field" data-walkin-field hidden><label>Walk-in name</label><input class="form-control" name="walkInName" value="${isWalkIn ? esc(appointment.customer) : ''}"></div><div class="form-field" data-walkin-field hidden><label>Walk-in mobile</label><input class="form-control" name="walkInPhone" type="tel" value="${isWalkIn ? esc(appointment.phone || '') : ''}"></div>${field('Visit date','date','date',null,appointment?.date || defaults.date || dateISO(),true)}${field('Time','time','time',null,appointment?.time || defaults.time || '10:00',true)}<div class="form-field full" data-appointment-services>${serviceChoices(state.services.filter((service)=>service.active!==false||chosenServices.includes(service.name)),chosenServices,'appointment')}</div>${hairLengthField(appointment?.hair)}${field('Beautician','staff',null,staffNames,appointment?.staff || '',true)}${field('Expected duration','duration','text',null,appointment?.duration || '60 min')}${field('Notes','notes','textarea',null,appointment?.notes || '')}</div>`;
  modalForm(appointment ? 'Update appointment' : 'Book a little time', 'Add a visit to the studio diary. Multiple services can be included.', body, appointment ? 'Save appointment' : 'Add appointment', async (data, form) => {
    if(saveState.pending){await saveState.save(form,appointment?'Appointment updated':'Appointment added to the diary');return;}
    const selected = selectedServices(form);
    if (!selected.length) return showFormError('Choose at least one service.');
    if(servicesNeedHairLength(selected)&&!data.hair)return showFormError('Choose a hair length for services priced by hair length.');
    if(data.customer==='Select a client')return showFormError('Choose an existing client or select Walk-in client.');
    if(!data.staff)return showFormError('Choose a beautician for this appointment.');
    const check=appointmentConflicts(data,state.appointments,appointment?.id);
    if(check.error)return showFormError(check.error);
    if(check.conflicts.length||check.unknown.length) {
      const details=check.conflicts.map((item)=>`${item.customer} · ${item.date} ${item.time} · ${item.duration}`).join('\n');
      const unknown=check.unknown.length?`\n${check.unknown.length} other booking(s) have an unavailable time or duration; check the diary.`:'';
      if(!confirm(`This beautician may already be booked:\n${details}${unknown}\n\nSave this appointment anyway?`))return;
    }
    let customer = currentCustomer(data.customer);
    if(data.customer === 'Walk-in client') {
      if(!data.walkInName.trim() || !data.walkInPhone.trim()) return showFormError('Enter the walk-in client’s name and mobile number.');
      customer = state.customers.find((item)=>item.phone.replace(/\D/g,'')===data.walkInPhone.replace(/\D/g,''));
      if(!customer) {
        customer = { id:customerId(), name:data.walkInName.trim(), phone:data.walkInPhone.trim(), status:'New', since:dateISO(), visits:0, spent:0, lastVisit:'' };
        state.customers.unshift(customer);
      }
    }
    const hairKey=data.hair==='Extra Long'?'extraLong':String(data.hair||'Medium').toLowerCase();
    const amount=selected.reduce((sum,name)=>{const service=state.services.find((item)=>item.name===name);return sum+Number(service?.[hairKey]??service?.medium??0);},0);
    const next={...appointment,id:appointment?.id||`APT-${Date.now()}`,customer:customer?.name||data.customer,customerId:customer?.id||'Walk-in',walkIn:data.customer==='Walk-in client',phone:customer?.phone||'',services:selected,service:selected.join(' · '),staff:data.staff,date:data.date,time:data.time,status:appointment?.status||'Booked',duration:data.duration||'60 min',hair:data.hair,amount,notes:data.notes};
    if(appointment) state.appointments=state.appointments.map((item)=>item.id===appointment.id?next:item);
    else state.appointments.push(next);
    state.reminders=state.reminders.filter((item)=>!(item.type==='Appointment'&&item.appointmentId===next.id));
    state.reminders.push({id:`RM-${next.id}`,appointmentId:next.id,type:'Appointment',customer:next.customer,detail:`${next.service} · ${next.time} · ${next.staff}`,date:next.date,status:'Upcoming'});
    logActivity(`${appointment?'Updated':'Booked'} ${next.customer} for ${next.service}`);
    savedDate=data.date;
    await saveState.save(form,appointment?'Appointment updated':'Appointment added to the diary');
  },false,saveState.close);
  const clientSelect = document.querySelector('#activeForm [name="customer"]');
  const walkInFields = [...document.querySelectorAll('#activeForm [data-walkin-field]')];
  const updateWalkInFields = () => walkInFields.forEach((container) => {
    const input=container.querySelector('input');
    const visible=clientSelect.value==='Walk-in client';
    container.hidden=!visible;
    input.required=visible;
  });
  clientSelect.addEventListener('change', updateWalkInFields);
  updateWalkInFields();
}
function roundCurrencyAmount(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}
function billItemKey(type, name) {
  return `${type}:${name}`;
}
function readBillItemDiscounts(data) {
  const map = new Map();
  if (data.itemDiscounts && typeof data.itemDiscounts === 'object') {
    for (const [key, entry] of Object.entries(data.itemDiscounts)) {
      if (!entry) continue;
      map.set(key, { value: Number(entry.value ?? entry.discountInput ?? 0), type: entry.type === 'Percent (%)' ? 'Percent (%)' : 'Flat (₹)' });
    }
  }
  for (const [fieldName, key] of Object.entries(data)) {
    if (!fieldName.startsWith('itemDiscountKey_')) continue;
    const index = fieldName.slice('itemDiscountKey_'.length);
    const value = Number(data[`itemDiscount_${index}`] || 0);
    const type = data[`itemDiscountType_${index}`] === 'Percent (%)' ? 'Percent (%)' : 'Flat (₹)';
    map.set(String(key), { value, type });
  }
  return map;
}
function calculateBillBreakup(data, services, memberships, options = {}) {
  const { existingProductQuantities = null, existingRedemptionMemberId = '', refundedAmount = 0 } = options;
  const product = state.products.find((item) => (data.product || '').startsWith(item.name));
  const quantity = Number(data.quantity || 1);
  if (!services.length && !product) return { error: 'Choose at least one service or retail product.', lineItems: [], subtotal: 0, itemDiscount: 0, packageAdjustment: 0, membershipRate: 0, membershipAmount: 0, offer: null, offerAmount: 0, otherDiscount: 0, discount: 0, taxable: 0, taxPercent: Number(data.taxPercent || 0), tax: 0, rawTotal: 0, total: 0, roundOff: 0, paid: 0, due: 0, splitValues: [], product: null, quantity: 1, packageRedeemed: false, member: null, includedService: '' };
  if (servicesNeedHairLength(services) && !data.hair) return { error: 'Choose a hair length for services priced by hair length.', lineItems: [], subtotal: 0, itemDiscount: 0, packageAdjustment: 0, membershipRate: 0, membershipAmount: 0, offer: null, offerAmount: 0, otherDiscount: 0, discount: 0, taxable: 0, taxPercent: Number(data.taxPercent || 0), tax: 0, rawTotal: 0, total: 0, roundOff: 0, paid: 0, due: 0, splitValues: [], product: null, quantity: 1, packageRedeemed: false, member: null, includedService: '' };
  const hairKey = data.hair === 'Extra Long' ? 'extraLong' : String(data.hair || 'Medium').toLowerCase();
  const lineItems = services.map((name) => {
    const service = state.services.find((item) => item.name === name);
    if (!service) return null;
    const amount = service.priceType === 'Fixed' ? Number(service.fixedPrice ?? service.medium) : Number(service[hairKey] ?? service.long ?? service.medium);
    return { type: 'Service', name, quantity: 1, unitPrice: amount, taxPercent: Number(service.taxPercent || 0), discountAllowed: service.discountAllowed !== false };
  });
  if (lineItems.some((item) => !item || !Number.isFinite(item.unitPrice) || item.unitPrice <= 0)) {
    return { error: 'One of the selected services has no valid price. Update its rate card before billing.', lineItems: [], subtotal: 0, itemDiscount: 0, packageAdjustment: 0, membershipRate: 0, membershipAmount: 0, offer: null, offerAmount: 0, otherDiscount: 0, discount: 0, taxable: 0, taxPercent: Number(data.taxPercent || 0), tax: 0, rawTotal: 0, total: 0, roundOff: 0, paid: 0, due: 0, splitValues: [], product: null, quantity: 1, packageRedeemed: false, member: null, includedService: '' };
  }
  let error = '';
  const maxProductStock = product ? Number(product.stock || 0) + Number(existingProductQuantities?.get(product.id) || 0) : 0;
  if (product && (!Number.isInteger(quantity) || quantity < 1 || quantity > maxProductStock)) {
    error = `Enter a whole quantity between 1 and ${maxProductStock} for ${product.name}.`;
  }
  const productPrice=Number(product?.price);
  if (!error && product && (!Number.isFinite(productPrice)||productPrice<=0)) {
    error = `Set a valid retail price for ${product.name} before adding it to a bill.`;
  }
  if (product && Number.isInteger(quantity) && quantity >= 1 && Number.isFinite(productPrice) && productPrice>0) {
    lineItems.push({ type: 'Retail product', name: product.name, quantity, unitPrice: productPrice, taxPercent: 0 });
  }
  const itemDiscountMap = readBillItemDiscounts(data);
  let itemDiscount = 0;
  for (const item of lineItems) {
    const entry = itemDiscountMap.get(billItemKey(item.type, item.name)) || itemDiscountMap.get(item.name);
    const lineGross = roundCurrencyAmount(item.quantity * item.unitPrice);
    const discountInput = Number(entry?.value ?? 0);
    const discountType = entry?.type === 'Percent (%)' ? 'Percent (%)' : 'Flat (₹)';
    if (!error && (!Number.isFinite(discountInput) || discountInput < 0 || (discountType === 'Percent (%)' && discountInput > 100))) {
      error = `Enter a valid item discount for ${item.name}.`;
    }
    if (!error && item.discountAllowed === false && discountInput > 0) error = `Discounts are not allowed for ${item.name}.`;
    const discountAmount = item.discountAllowed !== false && discountInput > 0
      ? roundCurrencyAmount(discountType === 'Percent (%)' ? Math.min(lineGross, lineGross * Math.min(100, discountInput) / 100) : Math.min(lineGross, Math.max(0, discountInput)))
      : 0;
    if (!error && discountInput > 0 && discountAmount === 0) error = `The discount for ${item.name} rounds to ₹0. Enter a larger amount.`;
    item.discountInput = discountInput;
    item.discountType = discountType;
    item.discountAmount = discountAmount;
    itemDiscount = roundCurrencyAmount(itemDiscount + discountAmount);
  }
  const subtotal = roundCurrencyAmount(lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
  const member = memberships.find((item) => data.membership === `${item.name} · ${item.customer}`);
  if (!error && member && member.customer !== data.customer) error = 'The selected membership or package belongs to another customer.';
  if (!error && member && data.date && ((member.issueDate && data.date < member.issueDate) || (member.purchaseDate && data.date < member.purchaseDate) || (member.expiry && data.date > member.expiry))) error = 'This membership or package is not active on the bill date.';
  const offer = state.offers.find((item) => item.name === data.offer);
  const offerValue = Number(offer?.discountValue ?? ((offer?.benefit || '').match(/(\d+(?:\.\d+)?)/)?.[1] || 0));
  const packageRedeemed = data.redeemPackage === 'Yes' && member?.type === 'Package';
  if (!error && data.redeemPackage === 'Yes' && member?.type !== 'Package') error = 'Choose an active package before redeeming a session.';
  const keepingExistingSession = Boolean(packageRedeemed && existingRedemptionMemberId && String(member?.id || '') === String(existingRedemptionMemberId));
  if (!error && packageRedeemed && !keepingExistingSession && Number(member.remainingSessions ?? 0) <= 0) error = 'This package has no remaining sessions.';
  const packageMaster = packageRedeemed ? state.packageMasters.find((item) => item.id === member.packageId) : null;
  if (!error && packageRedeemed && !packageMaster) error = 'The selected package no longer has a service definition.';
  if (!error && packageRedeemed && packageMaster && !services.some((name) => packageMaster.services.includes(name))) error = 'The selected service is not included in this package.';
  const includedService = packageMaster?.services.find((name) => services.includes(name)) || '';
  const includedLine = lineItems.find((item) => item.name === includedService);
  const packageAdjustment = roundCurrencyAmount(packageRedeemed && includedLine ? Math.min(Math.max(0, includedLine.quantity * includedLine.unitPrice - Number(includedLine.discountAmount || 0)), Number(member.sessionValue || includedLine.unitPrice || 0)) : 0);
  const membershipRate = Number(data.membershipDiscount ?? member?.discountPercent ?? 0);
  const discountableSubtotal = lineItems.filter((item) => item.discountAllowed !== false).reduce((sum, item) => sum + Math.max(0, item.quantity * item.unitPrice - Number(item.discountAmount || 0)), 0);
  const packageDiscountableReduction = includedLine?.discountAllowed !== false ? Math.min(discountableSubtotal, packageAdjustment) : 0;
  const baseAfterPackage = Math.max(0, discountableSubtotal - packageDiscountableReduction);
  const membershipAmount = roundCurrencyAmount(baseAfterPackage * membershipRate / 100);
  let offerAmount = 0;
  if (offer) {
    if (offer.status !== 'Active' || offer.startDate && data.date < offer.startDate || offer.expiry && data.date > offer.expiry) {
      if (!error) error = 'This offer is not active on the bill date.';
    } else if (offer.applicableCustomer && offer.applicableCustomer !== 'All customers' && offer.applicableCustomer !== data.customer) {
      if (!error) error = 'This offer is not available for the selected customer.';
    } else {
      const offerCustomer = currentCustomer(data.customer);
      if (offer.applicableSegment && (!offerCustomer || !matchesSegment(offerCustomer, offer.applicableSegment))) {
        if (!error) error = 'The selected customer does not match this offer’s target segment.';
      } else {
        const applicableNames = offer.applicableServices || [];
        const eligibleOfferLines = lineItems.filter((item) => item.type === 'Service' && item.discountAllowed !== false && (!applicableNames.length || applicableNames.includes(item.name)));
        if (!eligibleOfferLines.length) {
          if (!error) error = 'This offer does not apply to a discount-eligible service on this bill.';
        } else {
          const eligibleGross = eligibleOfferLines.reduce((sum, item) => sum + Math.max(0, item.quantity * item.unitPrice - Number(item.discountAmount || 0)), 0);
          const packageReduction = packageRedeemed && includedService && eligibleOfferLines.some((item) => item.name === includedService) ? Math.min(eligibleGross, packageAdjustment) : 0;
          const eligibleAfterPackage = Math.max(0, eligibleGross - packageReduction);
          const offerBase = Math.max(0, eligibleAfterPackage - (baseAfterPackage > 0 ? membershipAmount * eligibleAfterPackage / baseAfterPackage : 0));
          if (!error && (!Number.isFinite(offerValue) || offerValue < 0 || (offer.discountType !== 'Flat amount' && offerValue > 100))) error = 'The selected offer has an invalid discount value.';
          offerAmount = roundCurrencyAmount(offer.discountType === 'Flat amount' ? Math.min(offerValue, offerBase) : offerBase * Math.min(100, offerValue) / 100);
        }
      }
    }
  }
  const otherDiscountInput = Number(data.discount || 0);
  if (!error && (!Number.isFinite(otherDiscountInput) || otherDiscountInput < 0 || (data.discountType === 'Percent (%)' && otherDiscountInput > 100))) error = 'Enter a valid other discount; percentages must be between 0 and 100.';
  let otherDiscount = Number.isFinite(otherDiscountInput) && otherDiscountInput >= 0 ? otherDiscountInput : 0;
  const remainingDiscountBase = Math.max(0, baseAfterPackage - membershipAmount - offerAmount);
  if (data.discountType === 'Percent (%)') otherDiscount = roundCurrencyAmount(remainingDiscountBase * otherDiscount / 100);
  else otherDiscount = roundCurrencyAmount(Math.min(otherDiscount, remainingDiscountBase));
  const discount = roundCurrencyAmount(itemDiscount + packageAdjustment + membershipAmount + offerAmount + otherDiscount);
  const taxPercent = Number(data.taxPercent || 0);
  if (!error && ([membershipRate, otherDiscount, taxPercent].some((value) => !Number.isFinite(value) || value < 0) || membershipRate > 100 || taxPercent > 100)) {
    error = 'Discount and tax percentages must be between 0 and 100.';
  }
  if (!error && (
    otherDiscountInput > 0 && otherDiscount === 0 ||
    membershipRate > 0 && membershipAmount === 0 ||
    offerValue > 0 && offerAmount === 0
  )) {
    const excludedServices = lineItems.filter((item) => item.discountAllowed === false).map((item) => item.name);
    const reason = excludedServices.length && !lineItems.some((item) => item.discountAllowed !== false)
      ? `Discounts are not allowed for: ${excludedServices.join(', ')}. In Services & pricing, edit the services and set Allow discounts? to Yes.`
      : 'Check whether an eligible amount remains after other discounts or package adjustments, or enter a larger discount.';
    error = `A requested discount is ₹0. ${reason}`;
  }
  if (!error && discount > subtotal) error = 'Discounts cannot exceed the service and product amount.';
  const taxable = roundCurrencyAmount(Math.max(0, subtotal - discount));
  const tax = roundCurrencyAmount(taxable * taxPercent / 100);
  const rawTotal = roundCurrencyAmount(taxable + tax);
  const total = Math.floor(rawTotal);
  const roundOff = roundCurrencyAmount(rawTotal - total);
  const splitValues = [['Cash', Number(data.cashSplit || 0)], ['UPI', Number(data.upiSplit || 0)], ['Debit Card', Number(data.cardSplit || 0)], ['Bank Transfer', Number(data.bankSplit || 0)]].filter(([, amount]) => amount > 0);
  const paid = data.paymentMode === 'Multiple' ? roundCurrencyAmount(splitValues.reduce((sum, [, amount]) => sum + amount, 0)) : roundCurrencyAmount(Number(data.paid || 0));
  const netPaid = roundCurrencyAmount(Math.max(0, paid - Number(refundedAmount || 0)));
  if (!error && (!Number.isFinite(paid) || paid < 0 || netPaid > total || splitValues.some(([, amount]) => !Number.isFinite(amount) || amount < 0))) {
    error = 'Payment amounts must be non-negative and cannot exceed the bill total.';
  }
  if (!error && data.paymentMode === 'Multiple' && !splitValues.length) error = 'Enter at least one payment split.';
  if (data.paymentMode !== 'Multiple' && data.paymentMode !== 'Credit' && paid > 0) splitValues.splice(0, splitValues.length, [data.paymentMode, paid]);
  const due = roundCurrencyAmount(Math.max(0, total - netPaid));
  return { error, lineItems, subtotal, itemDiscount, packageAdjustment, membershipRate, membershipAmount, offer, offerAmount, otherDiscount, discount, taxable, taxPercent, tax, rawTotal, total, roundOff, paid, due, splitValues, product, quantity, packageRedeemed, member, includedService };
}
function billDiscountTotal(bill) {
  return Number(bill.discount??(Number(bill.itemDiscount||0)+Number(bill.packageAdjustment||0)+Number(bill.membershipDiscount||0)+Number(bill.offerDiscount||0)+Number(bill.otherDiscount||0)));
}
function billDiscountBreakdown(bill) {
  const itemDiscount = Number(bill.itemDiscount || 0);
  const packageAdjustment = Number(bill.packageAdjustment || 0);
  const membershipDiscount = Number(bill.membershipDiscount || 0);
  const offerDiscount = Number(bill.offerDiscount || 0);
  const breakdown = [];
  if (itemDiscount > 0) breakdown.push({ label: 'Item discounts', amount: itemDiscount });
  if (membershipDiscount > 0) breakdown.push({ label: 'Membership discount', amount: membershipDiscount });
  if (offerDiscount > 0) breakdown.push({ label: bill.offerName ? `Offer · ${bill.offerName}` : 'Offer discount', amount: offerDiscount });
  const recordedDiscount=billDiscountTotal(bill);
  const unclassifiedDiscount=Math.max(0,recordedDiscount-itemDiscount-packageAdjustment-membershipDiscount-offerDiscount);
  if(unclassifiedDiscount>0)breakdown.push({label:Number(bill.otherDiscount||0)>0?'Other discount':'Discounts',amount:unclassifiedDiscount});
  return breakdown;
}
function billFormContent({
  customerNames, customer = '', availableServices, preselectedServices = [], hair = 'Medium',
  staffNames, staff = '', productChoices, product = 'No product', quantity = '1',
  membershipChoices, membership = 'No membership or package', redeemPackage = 'No',
  membershipDiscount = '0', offerChoices, offer = 'No offer', discount = '0',
  discountType = 'Flat (₹)', taxPercent = '0', paymentMode = 'UPI', paid = '0',
  cashSplit = '0', upiSplit = '0', cardSplit = '0', bankSplit = '0',
  dueDate = '', date = '', notes = ''
}) {
  return `<div class="form-grid">${field('Client','customer',null,customerNames,customer,true)}${serviceChoices(availableServices,preselectedServices,'cards')}<div class="form-field full"><span class="form-hint">Service rates and retail product prices are used for this bill. Add a service or a retail product.</span></div>${hairLengthField(hair)}${field('Beautician','staff',null,staffNames,staff)}${field('Retail product','product',null,productChoices,product)}${field('Product quantity','quantity','number',null,String(quantity))}<div class="form-field full" id="billItemDiscounts"></div>${field('Membership / package','membership',null,membershipChoices,membership)}${field('Redeem one package session?','redeemPackage',null,['No','Yes'],redeemPackage)}${field('Membership discount (%)','membershipDiscount','number',null,String(membershipDiscount),false,'','any')}${field('Offer','offer',null,offerChoices,offer)}${field('Other discount','discount','number',null,String(discount),false,'','any')}${field('Other discount type','discountType',null,['Flat (₹)','Percent (%)'],discountType)}${field('GST / tax (%)','taxPercent','number',null,String(taxPercent),false,'','any')}${field('Payment mode','paymentMode',null,['Cash','UPI','Debit Card','Bank Transfer','Credit','Multiple'],paymentMode)}${field('Amount received (₹)','paid','number',null,String(paid),false,'','any')}${field('Cash split (₹)','cashSplit','number',null,String(cashSplit),false,'','any')}${field('UPI split (₹)','upiSplit','number',null,String(upiSplit),false,'','any')}${field('Card split (₹)','cardSplit','number',null,String(cardSplit),false,'','any')}${field('Bank transfer split (₹)','bankSplit','number',null,String(bankSplit),false,'','any')}${field('Due date','dueDate','date',null,dueDate)}${field('Bill date','date','date',null,date,true)}${field('Note','notes','textarea',null,notes)}<div class="form-field full"><span class="form-hint">Unpaid balances are recorded as customer credit. Multiple mode adds cash, UPI, card and bank transfer splits.</span></div></div><section class="bill-breakup" id="billBreakup" aria-live="polite"></section>`;
}
function mountBillFormPreview(billForm, memberships, options = {}) {
  if(!billForm)return;
  const { autoCelebrationOffer = false, calcOptions = {}, refundedAmount = 0, initialItemDiscounts = {} } = options;
  const breakupEl=billForm.querySelector('#billBreakup');
  const itemDiscountsEl=billForm.querySelector('#billItemDiscounts');
  const itemDiscountState=new Map(Object.entries(initialItemDiscounts||{}).map(([key,entry])=>[key,{value:Number(entry?.value||0),type:entry?.type==='Percent (%)'?'Percent (%)':'Flat (₹)'}]));
  let lastItemSignature='';
  const syncItemDiscountInputs=()=>{
    if(!itemDiscountsEl)return;
    itemDiscountsEl.querySelectorAll('[data-item-discount-key]').forEach((row)=>{
      const key=row.dataset.itemDiscountKey;
      const value=Number(row.querySelector('[data-item-discount-value]')?.value||0);
      const type=row.querySelector('[data-item-discount-type]')?.value==='Percent (%)'?'Percent (%)':'Flat (₹)';
      itemDiscountState.set(key,{value,type});
    });
  };
  const renderItemDiscountInputs=(calc)=>{
    if(!itemDiscountsEl)return;
    const signature=calc.lineItems.map((item)=>`${item.type}:${item.name}:${item.quantity}:${item.unitPrice}`).join('|');
    if(signature===lastItemSignature)return;
    lastItemSignature=signature;
    if(!calc.lineItems.length){itemDiscountsEl.innerHTML='';return;}
    const rows=calc.lineItems.map((item,index)=>{
      const key=billItemKey(item.type,item.name);
      const saved=itemDiscountState.get(key)||{value:0,type:'Flat (₹)'};
      const gross=roundCurrencyAmount(item.quantity*item.unitPrice);
      return `<div class="bill-item-discount-row" data-item-discount-key="${esc(key)}"><input type="hidden" name="itemDiscountKey_${index}" value="${esc(key)}"><div class="bill-item-discount-label"><strong>${esc(item.name)}${item.quantity>1?` × ${item.quantity}`:''}</strong><small>${esc(item.type)} · ${currency(gross)}${item.discountAllowed===false?' · Discounts not allowed':''}</small></div><div class="bill-item-discount-controls"><input class="form-control" type="number" min="0" step="any" name="itemDiscount_${index}" data-item-discount-value value="${esc(String(saved.value||0))}" aria-label="Discount for ${esc(item.name)}"><select class="form-control" name="itemDiscountType_${index}" data-item-discount-type aria-label="Discount type for ${esc(item.name)}"><option value="Flat (₹)" ${saved.type==='Flat (₹)'?'selected':''}>Flat (₹)</option><option value="Percent (%)" ${saved.type==='Percent (%)'?'selected':''}>Percent (%)</option></select></div></div>`;
    }).join('');
    itemDiscountsEl.innerHTML=`<div class="bill-item-discounts"><div class="section-label" style="margin-top:0">Item-specific discounts</div>${rows}</div>`;
  };
  const applyCelebrationOfferForCustomer=()=>{
    const customerSelect=billForm.querySelector('[name="customer"]');
    const offerSelect=billForm.querySelector('[name="offer"]');
    if(!customerSelect||!offerSelect||offerSelect.value!=='No offer')return;
    const customer=currentCustomer(customerSelect.value);
    if(!customer)return;
    const birthdayOffer=matchesSegment(customer,'birthday')?getCelebrationOffer('Birthday'):null;
    const anniversaryOffer=matchesSegment(customer,'anniversary')?getCelebrationOffer('Anniversary'):null;
    const match=birthdayOffer||anniversaryOffer;
    if(match&&[...offerSelect.options].some((option)=>option.value===match.name)){
      offerSelect.value=match.name;
      refreshSearchableSelect(offerSelect);
    }
  };
  const renderBillBreakup=()=>{
    if(!breakupEl)return;
    syncItemDiscountInputs();
    const baseData=Object.fromEntries(new FormData(billForm).entries());
    const billDateInput=billForm.querySelector('.date-entry-text[name="date"]');
    const billDate=billDateInput ? parseDateEntry(billDateInput.value) : baseData.date;
    if(billDateInput)baseData.date=billDate||'';
    const services=selectedServices(billForm);
    const previewCalc=calculateBillBreakup(baseData,services,memberships,calcOptions);
    renderItemDiscountInputs(previewCalc);
    const data=Object.fromEntries(new FormData(billForm).entries());
    if(billDateInput)data.date=billDate||'';
    const calc=calculateBillBreakup(data,services,memberships,calcOptions);
    if(billDateInput&&!billDate)calc.error='Enter a valid bill date.';
    const itemsHtml=calc.lineItems.map((item)=>`<div class="bill-breakup-row"><span>${esc(item.name)}${item.quantity>1?` × ${item.quantity}`:''} <small>(${esc(item.type)}${item.discountAllowed===false?' · discounts not allowed':''}${item.discountAmount>0?` · − ${currency(item.discountAmount)} item discount`:''})</small></span><strong>${currency(item.quantity*item.unitPrice)}</strong></div>`).join('');
    const discountRows=[];
    if(calc.itemDiscount>0) discountRows.push(`<div class="bill-breakup-row is-discount"><span>Item discounts</span><strong>− ${currency(calc.itemDiscount)}</strong></div>`);
    if(calc.packageAdjustment>0) discountRows.push(`<div class="bill-breakup-row is-discount"><span>Package adjustment</span><strong>− ${currency(calc.packageAdjustment)}</strong></div>`);
    if(calc.membershipRate>0) discountRows.push(`<div class="bill-breakup-row is-discount"><span>Membership discount (${calc.membershipRate}%)</span><strong>${calc.membershipAmount>0?'− ':''}${currency(calc.membershipAmount)}</strong></div>`);
    if(calc.offerAmount>0) discountRows.push(`<div class="bill-breakup-row is-discount"><span>Offer · ${esc(calc.offer?.name||'Discount')}</span><strong>− ${currency(calc.offerAmount)}</strong></div>`);
    if(Number(data.discount)>0) discountRows.push(`<div class="bill-breakup-row is-discount"><span>Other discount${data.discountType==='Percent (%)'?` (${Number(data.discount||0)}%)`:''}</span><strong>${calc.otherDiscount>0?'− ':''}${currency(calc.otherDiscount)}</strong></div>`);
    discountRows.push(`<div class="bill-breakup-row is-discount"><span>Total discounts</span><strong>${calc.discount>0?'− ':''}${currency(calc.discount)}</strong></div>`);
    const taxRow=calc.tax>0||calc.taxPercent>0?`<div class="bill-breakup-row"><span>GST / tax (${calc.taxPercent}%)</span><strong>${currency(calc.tax)}</strong></div>`:'';
    const roundOffRow=calc.roundOff>0?`<div class="bill-breakup-row is-discount"><span>Round-off adjustment</span><strong>− ${currency(calc.roundOff)}</strong></div>`:'';
    const refundedRow=Number(refundedAmount||0)>0?`<div class="bill-breakup-row is-discount"><span>Refunded</span><strong>− ${currency(refundedAmount)}</strong></div>`:'';
    const note=calc.error||(calc.lineItems.length&&calc.discount===0?'No discount applied. Enter an item-specific, membership or other discount, or choose an offer above.':'');
    const noteHtml=note?`<p class="bill-breakup-note">${esc(note)}</p>`:'';
    breakupEl.innerHTML=`<div class="bill-breakup-header"><strong>Bill breakup</strong><span>Confirm amounts before saving & printing</span></div>${noteHtml}<div class="bill-breakup-rows">${itemsHtml}<div class="bill-breakup-row is-subtotal"><span>Subtotal</span><strong>${currency(calc.subtotal)}</strong></div>${discountRows.join('')}${taxRow}${roundOffRow}<div class="bill-breakup-row is-total"><span>Total payable</span><strong>${currency(calc.total)}</strong></div><div class="bill-breakup-row is-payment"><span>Amount received · ${esc(data.paymentMode||'UPI')}</span><strong>${currency(calc.paid)}</strong></div>${refundedRow}<div class="bill-breakup-row is-payment"><span>Balance due</span><strong>${currency(calc.due)}</strong></div></div>`;
  };
  if(autoCelebrationOffer){
    applyCelebrationOfferForCustomer();
    billForm.querySelector('[name="customer"]')?.addEventListener('change',applyCelebrationOfferForCustomer);
  }
  const membershipSelect=billForm.querySelector('[name="membership"]');
  const membershipDiscountInput=billForm.querySelector('[name="membershipDiscount"]');
  membershipSelect?.addEventListener('change',()=>{
    const member=memberships.find((item)=>membershipSelect.value===`${item.name} · ${item.customer}`);
    if(membershipDiscountInput)membershipDiscountInput.value=String(member?.discountPercent||0);
  });
  billForm.addEventListener('input',renderBillBreakup);
  billForm.addEventListener('change',renderBillBreakup);
  renderBillBreakup();
}
function openBillForm(appointment = null) {
  appointment=resolveLatestAppointment(appointment,state.appointments);
  const customerNames = state.customers.map((c) => c.name);
  const preselectedServices=appointment?.services||appointment?.service?.split(' · ')||[];
  const memberships=state.memberships.filter((item)=>item.status==='Active');
  const productChoices=['No product',...state.products.filter((item)=>['Retail','Both'].includes(item.category)).map((item)=>`${item.name} (${item.stock} in stock)`)];
  const availableServices=state.services.filter((service)=>service.active!==false||preselectedServices.includes(service.name));
  let pendingBill=null;
  let savingBill=false;
  let printAfterSave=false;
  const savePendingBill=async(form,shouldPrint=false)=>{
    if(savingBill)return;
    savingBill=true;
    const submit=form.querySelector('[type="submit"]');
    submit.disabled=true;
    const printWindow=shouldPrint?window.open('about:blank','_blank'):null;
    const saved=await persistConfirmed(`Bill ${pendingBill.id} saved`);
    savingBill=false;
    if(!saved) {
      printWindow?.close();
      submit.disabled=false;
      submit.textContent='Retry save';
      showFormError('Bill not confirmed saved. Retry saving before closing this form.');
      return;
    }
    const id=pendingBill.id;
    pendingBill=null;
    printAfterSave=false;
    closeModal();
    activePage='billing';
    render();
    if(shouldPrint&&printWindow)printBill(id,'a4',printWindow);
    else if(shouldPrint)toast('Bill saved. Allow pop-ups to print it, or use the print action in the bill register.');
  };
  const content=billFormContent({
    customerNames,
    customer: appointment?.customer || '',
    availableServices,
    preselectedServices,
    hair: appointment?.hair || 'Medium',
    staffNames: [...new Set([...state.staff.map((s) => s.name),appointment?.staff].filter(Boolean))],
    staff: appointment?.staff || state.staff[0]?.name || '',
    productChoices,
    membershipChoices: ['No membership or package',...memberships.map((item)=>`${item.name} · ${item.customer}`)],
    offerChoices: ['No offer',...state.offers.filter((offer)=>offer.status==='Active').map((offer)=>offer.name)],
    dueDate: shiftDate(14),
    date: dateISO()
  });
  modalForm('Create a bill', 'Services, retail products, discounts, tax and split payments.', content, 'Save bill', async(data,form) => {
    if(savingBill)return;
    if(pendingBill){printAfterSave=false;await savePendingBill(form,false);return;}
    const services=selectedServices(form);
    const calc=calculateBillBreakup(data,services,memberships);
    if(calc.error) return showFormError(calc.error);
    const { lineItems, subtotal, itemDiscount, packageAdjustment, membershipAmount, offer, offerAmount, otherDiscount, discount, taxPercent, tax, total, roundOff, paid, due, splitValues, product, quantity, packageRedeemed, member, includedService } = calc;
    const batchAllocations=product?consumeProductBatches(product,quantity):[];
    if(product&&!batchAllocations)return showFormError('Product batch balances do not match current stock. Reconcile inventory batches before billing this product.');
    const bill={id:`MSB-${String(1001+state.bills.length).padStart(4,'0')}`,date:data.date,dueDate:data.dueDate,customer:data.customer,mobile:currentCustomer(data.customer)?.phone||'',hair:data.hair||'',notes:String(data.notes||'').trim(),service:services.join(' · ')||lineItems.map((item)=>item.name).join(' · '),services,lineItems,products:product?[{id:product.id,name:product.name,quantity,unitPrice:product.price}]:[],staff:data.staff,subtotal,itemDiscount,packageAdjustment,membershipLabel:member?`${member.name} · ${member.customer}`:'',membershipRate:calc.membershipRate,membershipDiscount:membershipAmount,offerId:offer?.id||'',offerName:offer?.name||'',offerDiscount:offerAmount,otherDiscount,discount,discountInput:Number(data.discount||0),discountType:data.discountType,taxPercent,tax,roundOff,total,paid,due,paymentMode:data.paymentMode,paymentSplits:splitValues.map(([mode,amount])=>({mode,amount})),paymentHistory:splitValues.map(([mode,amount])=>({mode,amount,date:data.date})),refunds:[],cancelled:false};
    state.bills.push(bill);
    const customer = currentCustomer(data.customer);
    if(customer) { customer.spent=Number(customer.spent||0)+total; customer.visits=Number(customer.visits||0)+1; customer.lastVisit = data.date; }
    if(product) { product.stock=Number(product.stock||0)-quantity;product.usedSold=Number(product.usedSold||0)+quantity; state.stockMovements ||= []; state.stockMovements.push({id:`ST-${Date.now()}`,productId:product.id,product:product.name,quantity:-quantity,movement:'Retail sale',date:data.date,billId:bill.id,batchAllocations}); }
    if(packageRedeemed) {
      member.remainingSessions=Number(member.remainingSessions)-1;
      member.usedSessions=Number(member.usedSessions||0)+1;
      member.benefit=`${member.remainingSessions} sessions remaining`;
      if(member.remainingSessions===0) member.status='Exhausted';
      state.memberships=state.memberships.map((item)=>item.id===member.id?member:item);
      state.packageRedemptions ||= [];
      state.packageRedemptions.unshift({id:`RED-${Date.now()}`,memberId:member.id,package:member.name,customer:member.customer,service:includedService||services[0],staff:data.staff,date:data.date,billId:bill.id});
    }
    state.paymentHistory ||= [];
    state.paymentHistory.push(...splitValues.map(([mode,amount])=>({id:`PAY-${Date.now()}-${mode}`,billId:bill.id,customer:data.customer,mode,amount,date:data.date})));
    logActivity(`Created ${bill.id} for ${bill.customer}`);
    pendingBill=bill;
    form.querySelectorAll('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button').forEach((control)=>{control.disabled=true;});
    await savePendingBill(form,printAfterSave);
  }, true, ()=>{
    if(pendingBill){showFormError('Bill not confirmed saved. Retry saving before closing this form.');return;}
    closeModal();
  });
  const billForm=document.querySelector('#activeForm');
  const printButton=document.createElement('button');
  printButton.type='button';
  printButton.className='button';
  printButton.textContent='Print bill';
  printButton.addEventListener('click',()=>{
    if(savingBill)return;
    if(pendingBill){printAfterSave=true;savePendingBill(billForm,true);return;}
    printAfterSave=true;
    billForm.requestSubmit();
  });
  billForm?.querySelector('.modal-footer')?.append(printButton);
  mountBillFormPreview(billForm,memberships,{autoCelebrationOffer:true});
}
function showBill(id) {
  const savedBill=state.bills.find((item)=>item.id===id);
  if(!savedBill) return;
  const bill=savedBill;
  const payments=bill.paymentHistory||state.paymentHistory?.filter((item)=>item.billId===id)||[];
  const refunds=bill.refunds||[];
  const breakupRows=[
    `<div class="reminder-row"><div class="reminder-copy"><strong>Subtotal</strong></div><strong>${currency(bill.subtotal??bill.total)}</strong></div>`,
    Number(bill.packageAdjustment||0)?`<div class="reminder-row"><div class="reminder-copy"><strong>Package adjustment</strong></div><strong>− ${currency(bill.packageAdjustment)}</strong></div>`:'',
    ...billDiscountBreakdown(bill).map((discount)=>`<div class="reminder-row"><div class="reminder-copy"><strong>${esc(discount.label)}</strong></div><strong>− ${currency(discount.amount)}</strong></div>`),
    Number(bill.discount||0)?`<div class="reminder-row"><div class="reminder-copy"><strong>Total discounts</strong></div><strong>− ${currency(bill.discount)}</strong></div>`:'',
    Number(bill.tax||0)?`<div class="reminder-row"><div class="reminder-copy"><strong>Tax (${Number(bill.taxPercent||0)}%)</strong></div><strong>${currency(bill.tax)}</strong></div>`:'',
    Number(bill.roundOff||0)?`<div class="reminder-row"><div class="reminder-copy"><strong>Round-off adjustment</strong></div><strong>− ${currency(bill.roundOff)}</strong></div>`:'',
    `<div class="reminder-row"><div class="reminder-copy"><strong>Total</strong></div><strong>${currency(bill.total)}</strong></div>`
  ].filter(Boolean).join('');
  document.querySelector('#modalRoot').innerHTML=`<div class="modal-backdrop"><section class="modal"><div class="modal-header"><div><h2>Bill ${esc(bill.id)}</h2><p>${fmtDate(bill.date,{month:'long',day:'numeric',year:'numeric'})} · ${esc(bill.customer)}</p></div><button class="modal-close" aria-label="Close">×</button></div><div class="modal-body"><div class="profile-stats"><div class="profile-stat"><span>Total</span><strong>${currency(bill.total)}</strong></div><div class="profile-stat"><span>Paid</span><strong>${currency(bill.paid)}</strong></div><div class="profile-stat"><span>Balance</span><strong>${currency(bill.due)}</strong></div></div>  <div class="section-label">Services & products</div>${(bill.lineItems||[]).map((item)=>`<div class="reminder-row"><div class="reminder-copy"><strong>${esc(item.name)} · ${item.quantity}</strong><span>${esc(item.type)} · ${currency(item.unitPrice)} each${Number(item.discountAmount||0)>0?` · − ${currency(item.discountAmount)} discount`:''}</span></div><strong>${currency(item.quantity*item.unitPrice)}</strong></div>`).join('')||`<div class="reminder-row"><div class="reminder-copy"><strong>${esc(bill.service)}</strong><span>${esc(bill.staff||'')}</span></div><strong>${currency(bill.total)}</strong></div>`}<div class="section-label">Bill breakup</div>${breakupRows}${bill.notes?`<div class="section-label">Note</div><div class="notice-banner bill-note">${esc(bill.notes)}</div>`:''}<div class="section-label">Payment history</div>${payments.map((item)=>`<div class="reminder-row"><span class="reminder-icon green">₹</span><div class="reminder-copy"><strong>${esc(item.mode)} · ${currency(item.amount)}</strong><span>${fmtDate(item.date)}</span></div></div>`).join('')||'<div class="empty-state">No payments recorded.</div>'}<div class="section-label">Refunds & adjustments</div>${refunds.map((item)=>`<div class="reminder-row"><span class="reminder-icon">↶</span><div class="reminder-copy"><strong>${esc(item.type)} · ${currency(item.amount)}</strong><span>${esc(item.reason)} · ${fmtDate(item.date)} · Approved by ${esc(item.approvedBy)}</span></div></div>`).join('')||'<div class="empty-state">No refunds or cancellations recorded.</div>'}</div><div class="modal-footer"><button class="button" data-bill-modal-print="${esc(bill.id)}">Print bill</button>${!bill.cancelled?`<button class="button" data-bill-modal-edit="${esc(bill.id)}">Edit bill</button><button class="button danger" data-bill-modal-cancel="${esc(bill.id)}">Cancel bill</button>`:''}${bill.due>0?`<button class="button" data-bill-modal-payment="${esc(bill.id)}">Record payment</button>`:''}${!bill.cancelled&&Number(bill.due||0)<=0&&Number(bill.paid||0)>Number(bill.refunded||0)?`<button class="button danger" data-bill-modal-refund="${esc(bill.id)}">Refund</button>`:''}</div></section></div>`;
  const root=document.querySelector('#modalRoot');
  root.querySelector('.modal-close').addEventListener('click',closeModal);
  root.querySelector('.modal-backdrop').addEventListener('click',(event)=>{if(event.target.classList.contains('modal-backdrop'))closeModal();});
  root.querySelector('[data-bill-modal-print]')?.addEventListener('click',()=>printBill(id));
  const thermalButton=document.createElement('button');
  thermalButton.className='button';
  thermalButton.type='button';
  thermalButton.textContent='Thermal receipt';
  thermalButton.addEventListener('click',()=>printBill(id,'thermal'));
  root.querySelector('.modal-footer')?.prepend(thermalButton);
  if(!bill.cancelled) {
    const shareButton=document.createElement('button');
    shareButton.className='button';
    shareButton.type='button';
    shareButton.textContent='Share on WhatsApp';
    shareButton.addEventListener('click',()=>shareBill(bill));
    root.querySelector('.modal-footer')?.append(shareButton);
  }
  root.querySelector('[data-bill-modal-payment]')?.addEventListener('click',()=>openPaymentForm(savedBill));
  root.querySelector('[data-bill-modal-edit]')?.addEventListener('click',()=>openBillEditForm(savedBill));
  root.querySelector('[data-bill-modal-cancel]')?.addEventListener('click',()=>openCancelBillForm(savedBill));
  root.querySelector('[data-bill-modal-refund]')?.addEventListener('click',()=>openRefundForm(savedBill));
}
function openBillEditForm(bill) {
  if(!bill||bill.cancelled)return toast('Cancelled bills cannot be edited.');
  const customerNames=[...new Set([...(state.customers||[]).map((c)=>c.name),bill.customer].filter(Boolean))];
  const preselectedServices=Array.isArray(bill.services)&&bill.services.length
    ?bill.services
    :(bill.lineItems||[]).filter((item)=>item.type==='Service').map((item)=>item.name);
  const serviceList=preselectedServices.length?preselectedServices:String(bill.service||'').split(' · ').filter((name)=>name&&!bill.products?.some((product)=>product.name===name));
  const availableServices=(state.services||[]).filter((service)=>service.active!==false||serviceList.includes(service.name));
  const previousProducts=bill.products?.length
    ?bill.products.map((item)=>({...item}))
    :(bill.lineItems||[]).filter((item)=>item.type==='Retail product').map((item)=>({id:state.products.find((product)=>product.name===item.name)?.id||'',name:item.name,quantity:item.quantity,unitPrice:item.unitPrice}));
  const firstProduct=previousProducts[0]||null;
  const oldQuantities=new Map();
  for(const item of previousProducts){
    const product=state.products.find((entry)=>entry.id===item.id||entry.name===item.name);
    if(product)oldQuantities.set(product.id,(oldQuantities.get(product.id)||0)+Number(item.quantity||0));
  }
  const retailProducts=(state.products||[]).filter((item)=>['Retail','Both'].includes(item.category)||oldQuantities.has(item.id));
  const productChoices=['No product',...retailProducts.map((item)=>`${item.name} (${item.stock} in stock)`)];
  const initialProductObj=firstProduct?retailProducts.find((item)=>item.id===firstProduct.id||item.name===firstProduct.name):null;
  const initialProduct=initialProductObj?`${initialProductObj.name} (${initialProductObj.stock} in stock)`:'No product';
  const priorRedemption=(state.packageRedemptions||[]).find((item)=>item.billId===bill.id);
  const memberships=(state.memberships||[]).filter((item)=>item.status==='Active'||String(item.id||'')===String(priorRedemption?.memberId||''));
  const membershipChoices=['No membership or package',...memberships.map((item)=>`${item.name} · ${item.customer}`)];
  const priorMember=priorRedemption?memberships.find((item)=>String(item.id||'')===String(priorRedemption.memberId||'')):memberships.find((item)=>`${item.name} · ${item.customer}`===bill.membershipLabel);
  const initialMembership=priorMember?`${priorMember.name} · ${priorMember.customer}`:(bill.membershipLabel&&membershipChoices.includes(bill.membershipLabel)?bill.membershipLabel:'No membership or package');
  const offerChoices=['No offer',...new Set([...(state.offers||[]).filter((offer)=>offer.status==='Active').map((offer)=>offer.name),bill.offerName].filter(Boolean))];
  const staffNames=[...new Set([...(state.staff||[]).map((s)=>s.name),bill.staff].filter(Boolean))];
  const splits=bill.paymentSplits||[];
  const splitAmount=(mode)=>splits.find((item)=>item.mode===mode)?.amount??0;
  const initialHair=bill.hair||(servicesNeedHairLength(serviceList)?'Medium':'');
  const initialMembershipRate=bill.membershipRate??(Number(bill.membershipDiscount||0)>0&&Number(bill.subtotal||0)>0?roundCurrencyAmount(Number(bill.membershipDiscount)*100/Math.max(1,Number(bill.subtotal)-Number(bill.packageAdjustment||0))):0);
  const initialDiscount=bill.discountInput??bill.otherDiscount??Math.max(0,Number(bill.discount||0)-Number(bill.packageAdjustment||0)-Number(bill.membershipDiscount||0)-Number(bill.offerDiscount||0));
  const refundedAmount=Number(bill.refunded||0);
  const content=billFormContent({
    customerNames,
    customer: bill.customer||'',
    availableServices,
    preselectedServices: serviceList,
    hair: initialHair,
    staffNames,
    staff: bill.staff||staffNames[0]||'',
    productChoices,
    product: initialProduct,
    quantity: String(firstProduct?.quantity||1),
    membershipChoices,
    membership: initialMembership,
    redeemPackage: priorRedemption||Number(bill.packageAdjustment||0)>0?'Yes':'No',
    membershipDiscount: String(initialMembershipRate||0),
    offerChoices,
    offer: bill.offerName||'No offer',
    discount: String(initialDiscount||0),
    discountType: bill.discountType==='Percent (%)'?'Percent (%)':'Flat (₹)',
    taxPercent: String(bill.taxPercent||0),
    paymentMode: bill.paymentMode||'UPI',
    paid: String(bill.paid||0),
    cashSplit: String(splitAmount('Cash')),
    upiSplit: String(splitAmount('UPI')),
    cardSplit: String(splitAmount('Debit Card')),
    bankSplit: String(splitAmount('Bank Transfer')),
    dueDate: bill.dueDate||'',
    date: bill.date||dateISO(),
    notes: bill.notes||''
  });
  modalForm(`Edit bill · ${bill.id}`,'Services, retail products, discounts, tax and split payments.',content,'Save changes',(data,form)=>{
    if(data.dueDate&&data.dueDate<data.date)return showFormError('The due date cannot be before the bill date.');
    const services=selectedServices(form);
    const calc=calculateBillBreakup(data,services,memberships,{
      existingProductQuantities: oldQuantities,
      existingRedemptionMemberId: priorRedemption?.memberId||'',
      refundedAmount
    });
    if(calc.error)return showFormError(calc.error);
    const { lineItems, subtotal, packageAdjustment, membershipAmount, offer, offerAmount, otherDiscount, discount, taxPercent, tax, total, roundOff, paid, due, splitValues, product, quantity, packageRedeemed, member, includedService } = calc;
    const newQuantities=new Map();
    if(product)newQuantities.set(product.id,quantity);
    const saleMovement=(state.stockMovements||[]).find((item)=>item.billId===bill.id&&item.movement==='Retail sale');
    for(const id of new Set([...oldQuantities.keys(),...newQuantities.keys()])){
      const target=state.products.find((item)=>item.id===id);
      const oldQty=oldQuantities.get(id)||0;
      const newQty=newQuantities.get(id)||0;
      if(!target||Number(target.stock||0)+oldQty<newQty)return showFormError(`Not enough stock to update ${target?.name||'the selected product'}.`);
      const batchCapacity=target.batches?.length?target.batches.reduce((sum,batch)=>sum+Number(batch.remaining||0),0)+oldQty:Number(target.stock||0)+oldQty;
      if(newQty>batchCapacity)return showFormError(`Product batches do not contain enough stock for ${target.name}.`);
    }
    const nextMember=packageRedeemed?member:null;
    const oldMember=priorRedemption?(state.memberships||[]).find((item)=>String(item.id)===String(priorRedemption.memberId)):null;
    const redemptionChanges=String(nextMember?.id||'')!==String(priorRedemption?.memberId||'')||Boolean(nextMember)!==Boolean(priorRedemption);
    if(nextMember&&redemptionChanges&&Number(nextMember.remainingSessions||0)<=0)return showFormError('The selected package has no remaining sessions.');
    const oldCustomer=(state.customers||[]).find((item)=>item.name===bill.customer);
    const newCustomer=(state.customers||[]).find((item)=>item.name===data.customer);
    if(oldCustomer&&oldCustomer!==newCustomer){
      oldCustomer.spent=Math.max(0,Number(oldCustomer.spent||0)-Number(bill.total||0));
      oldCustomer.visits=Math.max(0,Number(oldCustomer.visits||0)-1);
    }
    if(newCustomer&&oldCustomer!==newCustomer){
      newCustomer.spent=Number(newCustomer.spent||0)+total;
      newCustomer.visits=Number(newCustomer.visits||0)+1;
    }else if(newCustomer){
      newCustomer.spent=Math.max(0,Number(newCustomer.spent||0)-Number(bill.total||0)+total);
    }
    for(const id of new Set([...oldQuantities.keys(),...newQuantities.keys()])){
      const target=state.products.find((item)=>item.id===id);
      const oldQty=oldQuantities.get(id)||0;
      const newQty=newQuantities.get(id)||0;
      if(oldQty===newQty)continue;
      const oldAllocations=saleMovement?.productId===id||!saleMovement?.productId&&oldQuantities.size===1?saleMovement?.batchAllocations||[]:[];
      if(!target.batches?.length&&Number(target.stock||0)>0)consumeProductBatches(target,0);
      let restored=0;
      for(const allocation of oldAllocations){
        const allocQty=Math.min(Number(allocation.quantity||0),Math.max(0,oldQty-restored));
        if(allocQty<=0)continue;
        let batch=target.batches?.find((item)=>item.id===allocation.batchId||item.batch===allocation.batch);
        if(!batch){target.batches||=[];batch={id:allocation.batchId||`BATCH-EDIT-${Date.now()}-${restored}`,batch:allocation.batch||'Restored bill stock',remaining:0,expiry:allocation.expiry||'',cost:Number(target.cost||0)};target.batches.push(batch);}
        batch.remaining=Number(batch.remaining||0)+allocQty;
        restored+=allocQty;
      }
      if(restored<oldQty){target.batches||=[];target.batches.push({id:`BATCH-EDIT-${Date.now()}-${id}`,batch:'Bill edit adjustment',remaining:oldQty-restored,expiry:'',cost:Number(target.cost||0)});}
      target.stock=Number(target.stock||0)+oldQty;
      const batchAllocations=newQty?consumeProductBatches(target,newQty):[];
      if(newQty&&!batchAllocations)return showFormError(`Product batches do not contain enough stock for ${target.name}.`);
      target.stock-=newQty;
      target.usedSold=Math.max(0,Number(target.usedSold||0)+newQty-oldQty);
      state.stockMovements||=[];
      state.stockMovements.push({id:`ST-${Date.now()}-${id}`,productId:id,product:target.name,quantity:oldQty-newQty,movement:'Bill edit adjustment',date:data.date,billId:bill.id,batchAllocations});
    }
    if(priorRedemption&&redemptionChanges&&oldMember){
      oldMember.remainingSessions=Number(oldMember.remainingSessions||0)+1;
      oldMember.usedSessions=Math.max(0,Number(oldMember.usedSessions||0)-1);
      if(oldMember.status==='Exhausted')oldMember.status='Active';
      oldMember.benefit=`${oldMember.remainingSessions} sessions remaining`;
    }
    if(nextMember&&redemptionChanges){
      nextMember.remainingSessions=Number(nextMember.remainingSessions||0)-1;
      nextMember.usedSessions=Number(nextMember.usedSessions||0)+1;
      nextMember.status=nextMember.remainingSessions===0?'Exhausted':'Active';
      nextMember.benefit=`${nextMember.remainingSessions} sessions remaining`;
    }
    state.packageRedemptions||=[];
    const redemptionIndex=state.packageRedemptions.findIndex((item)=>item.billId===bill.id);
    if(nextMember){
      const updatedRedemption={...(priorRedemption||{}),id:priorRedemption?.id||`RED-${Date.now()}`,memberId:nextMember.id,package:nextMember.name,customer:data.customer,service:includedService||services[0],staff:data.staff,date:data.date,billId:bill.id};
      if(redemptionIndex>=0)state.packageRedemptions[redemptionIndex]=updatedRedemption;
      else state.packageRedemptions.unshift(updatedRedemption);
    }else if(redemptionIndex>=0)state.packageRedemptions.splice(redemptionIndex,1);
    const existingPayments=bill.paymentHistory?.length?bill.paymentHistory:(state.paymentHistory||[]).filter((item)=>item.billId===bill.id);
    const existingSplitsKey=JSON.stringify((bill.paymentSplits||[]).map((item)=>[item.mode,Number(item.amount||0)]));
    const nextSplitsKey=JSON.stringify(splitValues);
    const paymentUnchanged=Number(bill.paid||0)===paid&&bill.paymentMode===data.paymentMode&&existingSplitsKey===nextSplitsKey&&existingPayments.length>0;
    const nextPayments=paymentUnchanged
      ?existingPayments.map((item)=>({...item,customer:data.customer}))
      :splitValues.map(([mode,amount])=>({id:`PAY-${Date.now()}-${mode}`,billId:bill.id,customer:data.customer,mode,amount,date:data.date}));
    bill.customer=data.customer;
    bill.mobile=currentCustomer(data.customer)?.phone||bill.mobile||'';
    bill.date=data.date;
    bill.dueDate=data.dueDate||'';
    bill.hair=data.hair||'';
    bill.notes=String(data.notes||'').trim();
    bill.staff=data.staff;
    bill.services=services;
    bill.service=services.join(' · ')||lineItems.map((item)=>item.name).join(' · ');
    bill.lineItems=lineItems;
    bill.products=product?[{id:product.id,name:product.name,quantity,unitPrice:product.price}]:[];
    bill.subtotal=subtotal;
    bill.itemDiscount=calc.itemDiscount;
    bill.packageAdjustment=packageAdjustment;
    bill.membershipLabel=member?`${member.name} · ${member.customer}`:'';
    bill.membershipRate=calc.membershipRate;
    bill.membershipDiscount=membershipAmount;
    bill.offerId=offer?.id||'';
    bill.offerName=offer?.name||'';
    bill.offerDiscount=offerAmount;
    bill.otherDiscount=otherDiscount;
    bill.discount=discount;
    bill.discountInput=Number(data.discount||0);
    bill.discountType=data.discountType;
    bill.taxPercent=taxPercent;
    bill.tax=tax;
    bill.roundOff=roundOff;
    bill.total=total;
    bill.paid=paid;
    bill.due=due;
    bill.paymentMode=data.paymentMode;
    bill.paymentSplits=splitValues.map(([mode,amount])=>({mode,amount}));
    bill.paymentHistory=nextPayments;
    if(!paymentUnchanged){
      state.paymentHistory||=[];
      state.paymentHistory=state.paymentHistory.filter((item)=>item.billId!==bill.id);
      state.paymentHistory.push(...nextPayments);
    }
    if(newCustomer&&(!newCustomer.lastVisit||data.date>newCustomer.lastVisit))newCustomer.lastVisit=data.date;
    logActivity(`Updated bill ${bill.id}`);
    if(persist('Bill updated')){closeModal();render();}
  },true);
  const billForm=document.querySelector('#activeForm');
  const initialItemDiscounts={};
  for(const item of bill.lineItems||[]){
    const value=Number(item.discountInput??item.discountAmount??0);
    if(value>0)initialItemDiscounts[billItemKey(item.type||'Service',item.name)]={value,type:item.discountType==='Percent (%)'?'Percent (%)':'Flat (₹)'};
  }
  mountBillFormPreview(billForm,memberships,{
    calcOptions: {
      existingProductQuantities: oldQuantities,
      existingRedemptionMemberId: priorRedemption?.memberId||'',
      refundedAmount
    },
    refundedAmount,
    initialItemDiscounts
  });
}
function openCancelBillForm(bill) {
  if(!bill||bill.cancelled)return toast('This bill is already cancelled.');
  modalForm(`Cancel bill · ${bill.id}`,'The bill will remain in history and be marked as cancelled.',`<div class="form-grid">${field('Reason','reason','textarea',null,'',true)}${field('Cancelled by','approvedBy','text',null,activeUser?.email||'Owner',true)}${field('Date','date','date',null,dateISO(),true)}</div>`,'Cancel bill',(data)=>{
    bill.refunds||=[];
    bill.refunds.push({id:`RF-${Date.now()}`,type:'Cancel bill',amount:0,reason:data.reason,approvedBy:data.approvedBy,date:data.date});
    bill.cancelled=true;
    bill.due=0;
    logActivity(`Cancelled bill ${bill.id}`);
    if(persist('Bill cancelled; original record retained')){closeModal();render();}
  });
}
function openPaymentForm(bill) {
  if(!bill||bill.due<=0) return toast('This bill has no outstanding balance.');
  modalForm(`Receive payment · ${bill.id}`,`Outstanding balance: ${currency(bill.due)}.`, `<div class="form-grid">${field('Amount received (₹)','amount','number',null,String(bill.due),true)}${field('Payment mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'UPI')}${field('Payment date','date','date',null,dateISO(),true)}${field('Note','note','text')}</div>`, 'Record payment', (data) => {
    const amount=Number(data.amount);
    if(!Number.isFinite(amount)||amount<=0||amount>bill.due) return showFormError(`Enter an amount between ₹1 and ${currency(bill.due)}.`);
    const payment={id:`PAY-${Date.now()}`,billId:bill.id,customer:bill.customer,mode:data.mode,amount,date:data.date,note:data.note||''};
    bill.paymentHistory ||= [];
    bill.paymentHistory.push(payment);
    state.paymentHistory ||= [];
    state.paymentHistory.push(payment);
    bill.paid=Number(bill.paid||0)+amount;
    bill.due=Math.max(0,Number(bill.total)-Number(bill.refunded||0)-bill.paid);
    logActivity(`Recorded ${currency(amount)} ${data.mode} payment for ${bill.id}`);
    if(persist('Payment recorded')) { closeModal(); render(); }
  });
}
function openRefundForm(bill) {
  if(!bill||bill.cancelled) return toast('This bill is already cancelled.');
  if(Number(bill.due||0)>0)return toast('Refunds are unavailable while this bill has an outstanding balance.');
  const refundableAmount=Number(bill.paid||0)-Number(bill.refunded||0);
  if(refundableAmount<=0)return toast('This bill has no refundable payment.');
  modalForm(`Refund · ${bill.id}`,'The original bill remains in history for audit.', `<div class="form-grid">${field('Action','type',null,['Partial refund','Full refund'],'Partial refund')}${field('Refund amount (₹)','amount','number',null,String(refundableAmount))}${field('Reason','reason','textarea',null,'',true)}${field('Approved by','approvedBy','text',null,activeUser?.email||'Owner',true)}${field('Refund mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'UPI')}${field('Date','date','date',null,dateISO(),true)}</div>`, 'Save refund', (data) => {
    const refundAmount=Number(data.amount||0);
    if(refundAmount<=0||refundAmount>Number(bill.paid)-Number(bill.refunded||0)) return showFormError('Refund cannot be greater than the amount already paid.');
    const refund={id:`RF-${Date.now()}`,type:data.type,amount:refundAmount,reason:data.reason,approvedBy:data.approvedBy,mode:data.mode,date:data.date};
    bill.refunds ||= [];
    bill.refunds.push(refund);
    bill.refunded=Number(bill.refunded||0)+refund.amount;
    if(data.type==='Full refund') { bill.cancelled=true; bill.due=0; }
    logActivity(`${data.type} recorded for ${bill.id}`);
    if(persist(`${data.type} recorded; original bill retained`)) { closeModal(); render(); }
  });
}
function openExpenseForm() {
  modalForm('Record an expense', 'Keep today’s studio spending close at hand.', `<div class="form-grid">${field('What was it for?','label','text',null,'',true)}${field('Category','category',null,['Rent','Electricity','Water','Salary','Commission','Product Purchase','Laundry','Maintenance','Marketing','Internet','Telephone','Refreshments','Cleaning','Repairs','Miscellaneous'],'Miscellaneous')}${field('Amount (₹)','amount','number',null,'',true)}${field('Payment mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'Cash')}${field('Date','date','date',null,dateISO(),true)}${field('Remarks','remarks','textarea')}</div>`, 'Save expense', (data) => {
    const amount=Number(data.amount);
    if(!Number.isFinite(amount)||amount<=0)return showFormError('Enter an expense amount greater than zero.');
    state.expenses.push({...data,amount});
    logActivity(`Recorded expense: ${data.label} · ${data.category}`);
    if(persist('Expense recorded')){closeModal();render();}
  });
}
function openCashEntryForm() {
  modalForm('Record a cash movement','Log other money received or paid out. Sales, expenses and supplier payments are tracked in their own registers.',`<div class="form-grid">${field('Direction','direction',null,['in','out'],'in',true)}${field('Category','category',null,['Other income','Owner contribution','Cash withdrawal','Petty cash','Miscellaneous'],'Other income')}${field('Description','description','text',null,'',true)}${field('Amount (₹)','amount','number',null,'',true)}${field('Payment mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'Cash')}${field('Date','date','date',null,dateISO(),true)}</div>`,'Save movement',(data)=>{
    const amount=Number(data.amount);
    if(!Number.isFinite(amount)||amount<=0)return showFormError('Enter an amount greater than zero.');
    state.cashEntries||=[];
    state.cashEntries.unshift({...data,id:`CASH-${Date.now()}`,amount});
    logActivity(`Cash ${data.direction==='in'?'in':'out'} · ${data.description}`);
    if(persist('Cash movement recorded')){closeModal();render();}
  });
}
function consumeProductBatches(product, quantity) {
  if(!product.batches?.length&&Number(product.stock||0)>0)product.batches=[{id:`BATCH-LEGACY-${product.id}`,batch:'Legacy stock',remaining:Number(product.stock),cost:Number(product.cost||0),expiry:product.expiry||''}];
  product.batches||=[];
  const batches=product.batches.filter((batch)=>Number(batch.remaining||0)>0).sort((a,b)=>(a.expiry||'9999-12-31').localeCompare(b.expiry||'9999-12-31'));
  if(batches.reduce((sum,batch)=>sum+Number(batch.remaining||0),0)<quantity)return null;
  const allocations=[];
  let remaining=quantity;
  for(const batch of batches){
    const consumed=Math.min(remaining,Number(batch.remaining||0));
    if(consumed){
      batch.remaining-=consumed;
      allocations.push({batchId:batch.id||'',batch:batch.batch||'',quantity:consumed,expiry:batch.expiry||''});
      remaining-=consumed;
    }
    if(!remaining)break;
  }
  return allocations;
}
function openStockForm(productId = '') {
  const product = state.products.find((item) => item.id === productId);
  const content = `<div class="form-grid">${field('Product','product',null,state.products.map((item) => item.name),product?.name || state.products[0]?.name,true)}${field('Movement reason','movement',null,['Adjustment in','Service consumption','Product sale','Damage','Expiry','Internal use','Adjustment out'],'Adjustment in')}${field('Quantity','quantity','number',null,'1',true)}${field('Batch / lot (for stock in)','batch','text')}${field('Batch expiry (for stock in)','expiry','date',null,'')}${field('Date','date','date',null,dateISO(),true)}${field('Note','note','textarea')}</div>`;
  modalForm(product ? 'Adjust stock' : 'Stock in / out', 'Record a delivery or product used in a treatment.', content, 'Save stock movement', (data) => {
    const item = state.products.find((entry) => entry.name === data.product);
    const qty = Number(data.quantity);
    const stockIn=data.movement==='Adjustment in';
    if (!item || !Number.isInteger(qty) || qty <= 0) return showFormError('Choose a product and enter a whole quantity greater than zero.');
    if (!stockIn && qty > item.stock) return showFormError(`Only ${item.stock} units are currently in stock.`);
    item.openingStock ??= Number(item.stock||0);
    if(!item.batches?.length&&Number(item.stock||0)>0)item.batches=[{id:`BATCH-LEGACY-${item.id}`,batch:'Legacy stock',remaining:Number(item.stock),cost:Number(item.cost||0),expiry:item.expiry||''}];
    item.batches ||= [];
    if(stockIn){
      item.batches.push({id:`BATCH-${Date.now()}`,batch:data.batch||'Adjustment stock',remaining:qty,cost:Number(item.cost||0),expiry:data.expiry||''});
    }else{
      if(!consumeProductBatches(item,qty))return showFormError('Batch balances do not match current stock. Reconcile inventory batches before recording stock out.');
    }
    item.stock = Number(item.stock||0) + (stockIn ? qty : -qty);
    if(stockIn) item.purchased=Number(item.purchased||0)+qty;
    else item.usedSold=Number(item.usedSold||0)+qty;
    state.stockMovements ||= [];
    state.stockMovements.unshift({id:`ST-${Date.now()}`,productId:item.id,product:item.name,quantity:stockIn?qty:-qty,movement:data.movement,date:data.date,batch:data.batch||'',expiry:data.expiry||'',note:data.note||''});
    logActivity(`${data.movement} · ${item.name} (${qty})`);
    if(persist('Stock movement saved')) { closeModal(); render(); }
  });
}
function openServiceForm(service = null) {
  const s=service||{};
  const categories=[...new Map(['Hair','Haircut','Hair Coloring','Hair Styling','Hair Treatments','Hair Spa','Hair Extensions','Skin','Skin Care','Facials','Clean-ups','Bleach & De-tan','Waxing','Threading','Nails','Manicure','Pedicure','Nail Art','Makeup','Bridal','Lashes & Brows','Mehendi','Massage','Body Treatments','Spa & Wellness',"Men's Grooming","Kids' Services",'Beauty','Other',s.category,...state.services.map((item)=>item.category)].map((category)=>String(category||'').trim()).filter(Boolean).map((category)=>[category.toLowerCase(),category])).values()];
  const selectedCategory=categories.find((category)=>category.toLowerCase()===String(s.category||'Hair').toLowerCase())||'Hair';
  const suggestions=[['Kids haircut','Hair'],['Facial','Skin'],['Manicure','Nails'],['Pedicure','Nails'],['Nail art','Nails']];
  const nameField=`<div class="form-field"><label>Service name <span style="color:#be7666">*</span></label><input class="form-control" name="name" list="serviceNameSuggestions" value="${esc(s.name||'')}" required><datalist id="serviceNameSuggestions">${suggestions.map(([name])=>`<option value="${name}"></option>`).join('')}</datalist><span class="form-hint">Starter ideas: facial, nails and kids haircut. Set your own prices before saving.</span></div>`;
  const categoryField=`<div class="form-field"><label>Category <span style="color:#be7666">*</span></label><select class="form-control" name="category" required>${categories.map((category)=>`<option value="${esc(category)}" ${category===selectedCategory?'selected':''}>${esc(category)}</option>`).join('')}<option value="__add_new_category__">+ Add a new category...</option></select><span class="form-hint">Choose a category or select "Add a new category..." to create one.</span></div>`;
  const customCategoryField=`<div class="form-field full" data-custom-category hidden><label>New category</label><input class="form-control" name="customCategory" type="text" maxlength="60" placeholder="Enter a category name" disabled></div>`;
  const body=`<div class="form-grid">${nameField}${categoryField}${customCategoryField}${field('Pricing model','priceType',null,['Fixed','Hair length'],s.priceType||'Hair length')}${field('Fixed price (₹)','fixedPrice','number',null,String(s.fixedPrice??(s.priceType==='Fixed'?s.medium??0:0)))}${field('Short price (₹)','short','number',null,String(s.short??''))}${field('Medium price (₹)','medium','number',null,String(s.medium??''))}${field('Long price (₹)','long','number',null,String(s.long??''))}${field('Extra long price (₹)','extraLong','number',null,String(s.extraLong??s.long??''))}${field('GST / tax (%)','taxPercent','number',null,String(s.taxPercent??0))}${field('Allow discounts?','discountAllowed',null,['Yes','No'],s.discountAllowed===false?'No':'Yes')}${field('Expected duration','duration','text',null,s.duration||'45 min')}${field('Remind after (days)','reminder','number',null,String(s.reminder??30))}${field('Active','active',null,['Active','Inactive'],s.active===false?'Inactive':'Active')}</div>`;
  modalForm(service?'Edit service & rate':'Add a service', 'Choose fixed or hair-length pricing. Previous rates remain in the rate history.', body, service?'Save rate changes':'Add to rate card', (data) => {
    if(data.category==='__add_new_category__') {
      const enteredCategory=String(data.customCategory||'').trim();
      if(!enteredCategory)return showFormError('Enter a category name.');
      data.category=categories.find((category)=>category.toLowerCase()===enteredCategory.toLowerCase())||enteredCategory;
    }
    delete data.customCategory;
    if(state.services.some((item)=>item.id!==service?.id&&item.name.toLowerCase()===data.name.toLowerCase())) return showFormError('That service is already on your rate card.');
    const priceType=data.priceType;
    const fixed=Number(data.fixedPrice||0);
    if(priceType==='Fixed'&&fixed<=0) return showFormError('Enter a fixed price greater than zero.');
    if(priceType==='Hair length'&&[data.short,data.medium,data.long,data.extraLong||data.long].some((value)=>Number(value)<=0)) return showFormError('Enter a price greater than zero for each hair length.');
    if(Number(data.taxPercent)<0||Number(data.taxPercent)>100) return showFormError('Tax must be between 0 and 100 percent.');
    const next={...service,...data,id:service?.id||`SV-${String(state.services.length+1).padStart(2,'0')}`,priceType,fixedPrice:fixed,short:priceType==='Fixed'?fixed:Number(data.short||0),medium:priceType==='Fixed'?fixed:Number(data.medium||0),long:priceType==='Fixed'?fixed:Number(data.long||0),extraLong:priceType==='Fixed'?fixed:Number(data.extraLong||data.long||0),taxPercent:Number(data.taxPercent||0),discountAllowed:data.discountAllowed==='Yes',active:data.active==='Active',reminder:Number(data.reminder||0)};
    if(service) {
      state.priceHistory ||= [];
      state.priceHistory.unshift({id:`RATE-${Date.now()}`,serviceId:service.id,service:service.name,changedAt:new Date().toISOString(),previous:{priceType:service.priceType||'Hair length',fixedPrice:service.fixedPrice,short:service.short,medium:service.medium,long:service.long,extraLong:service.extraLong},current:{priceType:next.priceType,fixedPrice:next.fixedPrice,short:next.short,medium:next.medium,long:next.long,extraLong:next.extraLong}});
      state.services=state.services.map((item)=>item.id===service.id?next:item);
    } else state.services.push(next);
    logActivity(`${service?'Updated rate for':'Added service'} ${next.name}`);
    if(persist(service?'Service rate updated; history retained':'Service added to rate card')) { closeModal(); render(); }
  });
  const categorySelect=document.querySelector('#activeForm [name="category"]');
  const customCategoryInput=document.querySelector('#activeForm [name="customCategory"]');
  const customCategoryContainer=document.querySelector('#activeForm [data-custom-category]');
  const updateCustomCategory=()=>{
    const addingCategory=categorySelect.value==='__add_new_category__';
    customCategoryContainer.hidden=!addingCategory;
    customCategoryInput.disabled=!addingCategory;
    customCategoryInput.required=addingCategory;
    if(!addingCategory)customCategoryInput.value='';
  };
  categorySelect.addEventListener('change',updateCustomCategory);
  updateCustomCategory();
  document.querySelector('#activeForm [name="name"]').addEventListener('change',(event)=>{
    const suggestion=suggestions.find(([name])=>name.toLowerCase()===event.target.value.trim().toLowerCase());
    if(!suggestion)return;
    categorySelect.value=suggestion[1];
    categorySelect.dispatchEvent(new Event('change',{bubbles:true}));
    document.querySelector('#activeForm [name="priceType"]').value='Fixed';
  });
}
function openProductForm(product = null) {
  const isEdit=Boolean(product);
  const supplierOptions=['Not specified',...new Set([...(state.suppliers||[]).map((s)=>s.name),product?.supplier].filter(Boolean))];
  const stockField=isEdit?'':field('Opening stock','stock','number',null,'0',true);
  const body=`<div class="form-grid">${field('Product name','name','text',null,product?.name||'',true)}${field('Type','category',null,['Consumable','Retail','Both'],product?.category||'Retail')}${field('Brand','brand','text',null,product?.brand||'')}${field('Unit','unit',null,['Units','Bottle','Pack','Tube','Kg','Litre'],product?.unit||'Units')}${field('Supplier','supplier',null,supplierOptions,product?.supplier||'Not specified')}${stockField}${field('Low-stock alert at','minimum','number',null,String(product?.minimum??5),true)}${field('Unit cost (₹)','cost','number',null,String(product?.cost??0))}${field('Retail price (₹)','price','number',null,String(product?.price??0))}${field('Expiry date','expiry','date',null,product?.expiry||shiftDate(180))}</div>`;
  modalForm(isEdit?`Edit product · ${product.name}`:'Add a product',isEdit?'Update product details, unit cost and retail selling price. Use Adjust for stock changes.':'Keep retail products and studio consumables separate.',body,isEdit?'Save changes':'Save product',(data)=>{
    const name=String(data.name||'').trim();
    if(!name)return showFormError('Enter a product name.');
    const duplicate=state.products.find((item)=>item.id!==product?.id&&String(item.name||'').trim().toLowerCase()===name.toLowerCase());
    if(duplicate)return showFormError(`A product named ${duplicate.name} already exists.`);
    const stock=isEdit?Number(product.stock||0):Number(data.stock);
    const minimum=Number(data.minimum),cost=Number(data.cost||0),price=Number(data.price||0);
    if((!isEdit&&(!Number.isInteger(stock)||stock<0))||!Number.isInteger(minimum)||minimum<0||!Number.isFinite(cost)||cost<0||!Number.isFinite(price)||price<0){
      return showFormError('Enter whole non-negative stock quantities and valid prices.');
    }
    if(['Retail','Both'].includes(data.category)&&price<=0){
      return showFormError('Set a retail price greater than ₹0 for retail products.');
    }
    const supplier=data.supplier==='Not specified'?'':data.supplier;
    if(isEdit){
      Object.assign(product,{name,category:data.category,brand:data.brand,unit:data.unit,supplier,minimum,cost,price,expiry:data.expiry||''});
      logActivity(`Updated product ${product.name}`);
      if(persist('Product updated')){closeModal();render();}
      return;
    }
    const id=`PR-${String(state.products.length+1).padStart(2,'0')}`;
    state.products.push({...data,name,id,stock,openingStock:stock,purchased:0,usedSold:0,batches:stock?[{id:`BATCH-OPEN-${id}`,batch:'Opening stock',remaining:stock,cost,expiry:data.expiry||''}]:[],minimum,cost,price,supplier});
    logActivity(`Added product ${name}`);
    if(persist('Product added to stock list')){closeModal();render();}
  });
}
function openStaffForm(member=null) {
  const memberRoles=teamMemberRoles(member);
  const selectedRoles=memberRoles.length?memberRoles:['Hair stylist'];
  const roles=['Senior stylist','Hair stylist','Skin therapist','Beautician','Nail artist','Makeup artist','Receptionist','Manager','Helper',...(state.roles||[]).map((role)=>typeof role==='string'?role:role.name),...selectedRoles].filter((role,index,list)=>role&&list.indexOf(role)===index);
  const roleOptions=roles.map((role)=>`<option value="${esc(role)}" ${selectedRoles.includes(role)?'selected':''}>${esc(role)}</option>`).join('');
  const saveState=confirmedModalSave(()=>{closeModal();render();});
  const addedRoles=[];
  let saveMessage='';
  const body=`<div class="form-grid">${field('Full name','name','text',null,member?.name||'',true)}<div class="form-field full"><label for="form-roles">Roles / specializations</label><select id="form-roles" class="form-control" name="roles" multiple required>${roleOptions}</select><span class="form-hint">Choose all roles and specializations that apply.</span></div><div class="form-field full"><label for="form-customRole">New specialization</label><div class="staff-specialization-add"><input id="form-customRole" class="form-control" name="customRole" type="text"><button class="button" type="button" data-add-specialization>Add specialization</button></div><span class="form-hint">Added specializations are available for other team members after saving.</span></div>${field('Employee ID','employeeId','text',null,member?.employeeId||'')}${field('Mobile number','phone','tel',null,member?.phone||'',true)}${field('Email (optional)','email','email',null,member?.email||'')}${field('Address','address','text',null,member?.address||'')}${field('Emergency contact','emergencyContact','tel',null,member?.emergencyContact||'')}${field('Monthly salary master (₹)','salaryMaster','number',null,String(member?.salaryMaster??0))}${field('Employment status','employmentStatus',null,['Active','Inactive'],member?.employmentStatus||'Active')}${field('Commission type','commissionType',null,['No commission','Fixed amount per service','Percentage of service value','Percentage of product sales'],member?.commissionType||'Percentage of service value',true)}${field('Commission amount / rate','commissionRate','number',null,String(member?.commissionRate??10),true)}${field('First day','date','date',null,member?.date||dateISO())}</div>`;
  modalForm(member?'Edit team member':'Welcome a team member',member?'Update roles, contact and commission settings.':'Add a new name to your studio team.',body,member?'Save team member':'Add team member',async(data,form)=>{
    if(saveState.pending){await saveState.save(form,saveMessage);return;}
    const name=data.name.trim(),phone=String(data.phone||'').trim(),rate=Number(data.commissionRate),salaryMaster=Number(data.salaryMaster||0);
    const customRole=data.customRole.trim();
    const roleSelect=form.querySelector('[name="roles"]');
    const existingRole=[...roleSelect.options].find((option)=>option.value.toLowerCase()===customRole.toLowerCase());
    const roles=[...new Set([...roleSelect.selectedOptions].map((option)=>option.value).concat(customRole?[existingRole?.value||customRole]:[]))];
    if(!phone)return showFormError('Enter the team member’s mobile number.');
    if(!name||!roles.length||!Number.isFinite(rate)||rate<0||rate>100||!Number.isFinite(salaryMaster)||salaryMaster<0)return showFormError('Enter a name, at least one role, valid monthly salary and a commission rate from 0 to 100%.');
    const conflict=state.staff.find((item)=>item.name.toLowerCase()===name.toLowerCase()&&item!==member);
    if(conflict)return showFormError('A team member with that name already exists.');
    if(data.employeeId&&state.staff.some((item)=>item.employeeId===data.employeeId&&item!==member))return showFormError('That employee ID is already in use.');
    const newRoles=[...addedRoles,...(customRole&&!existingRole?[customRole]:[])];
    if(newRoles.length){
      state.roles||=[];
      for(const role of newRoles){
        if(!state.roles.some((item)=>String(typeof item==='string'?item:item.name).toLowerCase()===role.toLowerCase()))state.roles.push({id:`ROLE-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,name:role});
      }
    }
    if(member){
      const oldName=member.name;
      Object.assign(member,{...data,name,phone,roles,commissionRate:rate,salaryMaster,employmentStatus:data.employmentStatus||'Active'});
      if(oldName!==name){
        for(const collection of [state.appointments,state.bills,state.attendance,state.leaves,state.salaries,state.salaryAdvances,state.packageRedemptions,state.serviceHistory,state.feedback,state.complaints])for(const record of collection||[])if(record.staff===oldName)record.staff=name;
        for(const customer of state.customers||[])if(customer.preferredBeautician===oldName)customer.preferredBeautician=name;
        for(const reminder of state.reminders||[]){
          const visit=state.appointments.find((item)=>item.id===reminder.appointmentId);
          if(reminder.type==='Appointment'&&visit?.staff===name)reminder.detail=`${visit.service} · ${visit.time} · ${visit.staff}`;
        }
      }
      logActivity(`Updated team member ${name}`);
    }else{
      state.staff.push({...data,id:`EMP-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,name,phone,roles,commissionRate:rate,salaryMaster,employmentStatus:data.employmentStatus||'Active',status:'Present',services:0,commission:0});
      logActivity(`Added team member ${name}`);
    }
    saveMessage=member?'Team member updated':`${name} added to the team`;
    await saveState.save(form,saveMessage);
  },false,saveState.close);
  const form=document.querySelector('#activeForm');
  form.querySelector('[data-add-specialization]').addEventListener('click',()=>{
    const input=form.querySelector('[name="customRole"]');
    const role=input.value.trim();
    if(!role)return showFormError('Enter a specialization to add.');
    const select=form.querySelector('[name="roles"]');
    let option=[...select.options].find((item)=>item.value.toLowerCase()===role.toLowerCase());
    if(!option){
      option=document.createElement('option');
      option.value=role;
      option.textContent=role;
      select.append(option);
      addedRoles.push(role);
    }
    option.selected=true;
    input.value='';
    refreshSearchableSelect(select);
    select.dispatchEvent(new Event('change',{bubbles:true}));
    const error=form.querySelector('#formError');
    if(error)error.hidden=true;
  });
}
function openAttendanceForm(staffName='') {
  const todayRecord=(state.attendance||[]).find((item)=>item.staff===staffName&&item.date===dateISO());
  const staff=state.staff.find((item)=>item.name===staffName);
  modalForm('Record attendance','Save attendance status and optional shift times for a team member.',`<div class="form-grid">${field('Team member','staff',null,state.staff.filter((item)=>item.employmentStatus!=='Inactive').map((item)=>item.name),staffName||state.staff.find((item)=>item.employmentStatus!=='Inactive')?.name||'',true)}${field('Date','date','date',null,dateISO(),true)}${field('Status','status',null,['Present','Absent','Half day','On leave'],todayRecord?.status||staff?.status||'Present',true)}${field('Check-in','checkIn','time',null,todayRecord?.checkIn||'')}${field('Check-out','checkOut','time',null,todayRecord?.checkOut||'')}${field('Notes','notes','textarea')}</div>`,'Save attendance',(data)=>{
    const member=state.staff.find((item)=>item.name===data.staff);
    if(!member)return showFormError('Choose a team member.');
    if(data.checkIn&&data.checkOut&&data.checkOut<=data.checkIn)return showFormError('Check-out time must be after check-in time.');
    state.attendance||=[];
    const record=state.attendance.find((item)=>item.staff===data.staff&&item.date===data.date);
    const attendance={staff:data.staff,date:data.date,status:data.status,checkIn:data.checkIn||'',checkOut:data.checkOut||'',notes:data.notes||''};
    if(record)Object.assign(record,attendance);else state.attendance.unshift({id:`ATT-${Date.now()}`,...attendance});
    if(data.date===dateISO())member.status=data.status;
    logActivity(`${data.staff} marked ${data.status.toLowerCase()} for ${data.date}`);
    if(persist('Attendance recorded')){closeModal();render();}
  });
}
function openLeaveForm() {
  modalForm('Request team leave','Record a leave request for approval.',`<div class="form-grid">${field('Team member','staff',null,state.staff.map((item)=>item.name),state.staff[0]?.name||'',true)}${field('Start date','startDate','date',null,dateISO(),true)}${field('End date','endDate','date',null,dateISO(),true)}${field('Reason','reason',null,['Annual leave','Sick leave','Personal','Unpaid leave','Other'],'Annual leave',true)}${field('Notes','notes','textarea')}</div>`,'Submit request',(data)=>{
    if(data.endDate<data.startDate)return showFormError('The leave end date must be on or after the start date.');
    state.leaves||=[];
    state.leaves.unshift({id:`LV-${Date.now()}`,staff:data.staff,startDate:data.startDate,endDate:data.endDate,reason:data.reason,notes:data.notes||'',status:'Pending',requestedAt:new Date().toISOString()});
    logActivity(`Leave requested by ${data.staff}`);
    if(persist('Leave request submitted')){closeModal();render();}
  });
}
function openSalaryForm() {
  const activeStaff=state.staff.filter((item)=>item.employmentStatus!=='Inactive');
  const defaultStaff=activeStaff[0];
  modalForm('Record salary','Capture gross pay, deductions, incentives, recorded advances and subsequent payments.',`<div class="form-grid">${field('Team member','staff',null,activeStaff.map((item)=>item.name),defaultStaff?.name||'',true)}${field('Salary month','month','month',null,dateISO().slice(0,7),true)}${field('Pay date','payDate','date',null,dateISO(),true)}${field('Gross salary (₹)','gross','number',null,String(defaultStaff?.salaryMaster||0),true)}${field('Deductions (₹)','deductions','number',null,'0')}${field('Bonus (₹)','bonus','number',null,'0')}${field('Incentives (₹)','incentives','number',null,'0')}${field('Additional amount paid now (₹)','paid','number',null,'0',true)}${field('Payment mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'Bank Transfer')}${field('Reference / notes','notes','textarea')}</div>`,'Save salary record',(data)=>{
    const gross=Number(data.gross),deductions=Number(data.deductions||0),bonus=Number(data.bonus||0),incentives=Number(data.incentives||0),paid=Number(data.paid);
    const salaryAdvances=(state.salaryAdvances||[]).filter((item)=>item.staff===data.staff&&item.month===data.month&&!item.salaryId);
    const advances=salaryAdvances.reduce((sum,item)=>sum+Number(item.amount||0),0);
    const net=gross-deductions+bonus+incentives;
    if([gross,deductions,bonus,incentives,paid].some((value)=>!Number.isFinite(value)||value<0)||gross<=0||net<0||advances>net||paid>net-advances)return showFormError('Check salary and advance amounts; payments plus recorded advances cannot exceed net salary.');
    const salary={id:`SAL-${Date.now()}`,staff:data.staff,month:data.month,payDate:data.payDate,gross,deductions,bonus,incentives,advances,net,paid,mode:data.mode,notes:data.notes||''};
    state.salaries||=[];
    state.salaries.unshift(salary);
    salaryAdvances.forEach((item)=>{item.salaryId=salary.id;});
    if(paid){state.expenses.push({id:`EXP-${Date.now()}`,label:`Salary · ${data.staff}`,category:'Salaries',amount:paid,date:data.payDate,mode:data.mode,remarks:`${data.month} · ${data.notes||''}`});}
    logActivity(`Salary recorded for ${data.staff} · ${data.month}`);
    if(persist('Salary record saved')){closeModal();render();}
  });
}
function openSalaryAdvanceForm() {
  const staff=state.staff.filter((item)=>item.employmentStatus!=='Inactive');
  modalForm('Record a salary advance','Record an advance payment against a salary month; it is deducted when payroll is recorded.',`<div class="form-grid">${field('Team member','staff',null,staff.map((item)=>item.name),staff[0]?.name||'',true)}${field('Salary month','month','month',null,dateISO().slice(0,7),true)}${field('Date paid','date','date',null,dateISO(),true)}${field('Advance amount (₹)','amount','number',null,'',true)}${field('Payment mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'Bank Transfer')}${field('Note','note','text')}</div>`,'Save advance',(data)=>{
    const amount=Number(data.amount);
    if(!Number.isFinite(amount)||amount<=0)return showFormError('Enter an advance amount greater than zero.');
    const salary=state.salaries.find((item)=>item.staff===data.staff&&item.month===data.month);
    if(salary&&amount>Math.max(0,Number(salary.net||0)-Number(salary.paid||0)-Number(salary.advances||0)))return showFormError('The advance exceeds the remaining net salary balance.');
    const advance={id:`ADV-${Date.now()}`,staff:data.staff,month:data.month,date:data.date,amount,mode:data.mode,note:data.note||'',salaryId:salary?.id||''};
    state.salaryAdvances||=[];
    state.salaryAdvances.unshift(advance);
    if(salary)salary.advances=Number(salary.advances||0)+amount;
    state.expenses.push({id:`EXP-${Date.now()}`,label:`Salary advance · ${data.staff}`,category:'Salary advances',amount,date:data.date,mode:data.mode,remarks:`${data.month} · ${data.note||''}`});
    logActivity(`Salary advance recorded for ${data.staff}`);
    if(persist('Salary advance recorded')){closeModal();render();}
  });
}
function openSalaryPayment(salary) {
  const due=salary?Math.max(0,Number(salary.net||0)-Number(salary.paid||0)-Number(salary.advances||0)):0;
  if(!salary||due<=0)return toast('This salary has no remaining balance.');
  modalForm(`Pay ${salary.staff}`,`Remaining salary balance: ${currency(due)}.`, `<div class="form-grid">${field('Amount (₹)','amount','number',null,String(due),true)}${field('Date','date','date',null,dateISO(),true)}${field('Payment mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'Bank Transfer')}${field('Reference / note','note','text')}</div>`,'Record payment',(data)=>{
    const amount=Number(data.amount);
    if(!Number.isFinite(amount)||amount<=0||amount>due)return showFormError(`Enter an amount between ₹0.01 and ${currency(due)}.`);
    salary.paid=Number(salary.paid||0)+amount;
    salary.payDate=data.date;
    salary.mode=data.mode;
    (salary.payments||=[]).push({id:`SALPAY-${Date.now()}`,amount,date:data.date,mode:data.mode,note:data.note||''});
    state.expenses.push({id:`EXP-${Date.now()}`,label:`Salary · ${salary.staff}`,category:'Salaries',amount,date:data.date,mode:data.mode,remarks:`${salary.month} · ${data.note||''}`});
    logActivity(`Salary payment recorded for ${salary.staff}`);
    if(persist('Salary payment recorded')){closeModal();render();}
  });
}
function openFollowUpForm() {
  const list = state.customers.map((c) => c.name);
  modalForm('Add a thoughtful follow-up', 'A call after a treatment can mean the world.', `<div class="form-grid">${field('Client','customer',null,list,'',true)}${field('Reason','reason',null,['After a treatment','Facial experience','Bridal enquiry','Package enquiry','Membership renewal','Other'],'After a treatment')}${field('Follow-up date','date','date',null,dateISO(),true)}${field('Next follow-up','nextDate','date',null,'')}${field('Notes','notes','textarea')}</div>`, 'Add reminder', (data) => {
    const id=`FU-${Date.now()}`;
    const followup={id,customer:data.customer,reason:data.reason,date:data.date,nextDate:data.nextDate||'',notes:data.notes,status:'Pending'};
    state.followups ||= [];
    state.followups.unshift(followup);
    state.reminders.unshift({ id:`RM-${id}`, followupId:id, type:'Follow-up', customer:data.customer, detail:`${data.reason}${data.notes ? ` · ${data.notes}` : ''}`, date:data.nextDate||data.date, status:'Due' });
    logActivity(`Added follow-up for ${data.customer}`);
    if(persist('Follow-up saved to reminders')) { closeModal(); activePage='reminders'; render(); }
  });
}
function openOfferForm() {
  const segmentOptions=[['','Any customer'],['new','New clients'],['regular','Regular clients'],['high-spending','High spending'],['privilege','Privilege members'],['package','Package clients'],['birthday','Birthday this month'],['anniversary','Anniversary this month'],['inactive','Inactive 60+ days'],['lost','Lost 1+ year'],...(state.savedSegments||[]).map((item)=>[`saved:${item.id}`,`Saved · ${item.name}`])];
  const content=`<div class="form-grid">${field('Offer name','name','text',null,'',true)}${field('Occasion','type',null,['Seasonal','Birthday','Anniversary','Service offer','Other'],'Seasonal')}${field('Start date','startDate','date',null,dateISO(),true)}${field('End date','expiry','date',null,shiftDate(30),true)}<div class="form-field full"><label>Applicable services</label><select class="form-control" name="applicableServices" multiple size="4">${state.services.map((service)=>`<option value="${esc(service.name)}">${esc(service.name)}</option>`).join('')}</select><span class="form-hint">Leave blank to apply to all services.</span></div>${field('Discount type','discountType',null,['Percentage','Flat amount'],'Percentage')}${field('Discount value','discountValue','number',null,'10',true)}${field('Applicable customer','applicableCustomer',null,['All customers',...state.customers.map((item)=>item.name)],'All customers')}${field('Customer segment','applicableSegment',null,segmentOptions.map(([value,label])=>`${value}|${label}`),'|Any customer')}${field('Package price (₹)','packagePrice','number',null,'0')}${field('Terms','terms','textarea')}</div>`;
  modalForm('Create a little something special','Schedule a promotion and optionally limit it to services or a client.',content,'Save offer',(data,form)=>{
    const discountValue=Number(data.discountValue),packagePrice=Number(data.packagePrice||0);
    if(data.expiry<data.startDate||!Number.isFinite(discountValue)||discountValue<0||data.discountType==='Percentage'&&discountValue>100||!Number.isFinite(packagePrice)||packagePrice<0)return showFormError('Check the date range, discount and package price.');
    const applicableServices=[...form.querySelector('[name="applicableServices"]').selectedOptions].map((option)=>option.value);
    const [applicableSegment]=data.applicableSegment.split('|');
    const offer={id:`OFR-${Date.now()}`,name:data.name.trim(),type:data.type,startDate:data.startDate,expiry:data.expiry,applicableServices,discountType:data.discountType,discountValue,applicableCustomer:data.applicableCustomer,applicableSegment,packagePrice,terms:data.terms||'',benefit:packagePrice?`Package price ${currency(packagePrice)}`:`${discountValue}${data.discountType==='Percentage'?'% off':' off'}${applicableServices.length?` · ${applicableServices.join(', ')}`:' services'}`,status:'Active'};
    state.offers.unshift(offer);
    logActivity(`Created offer ${offer.name}`);
    if(persist('Offer is ready to share')){closeModal();render();}
  });
}
function openOfferShareForm(offer) {
  if(!offer||offer.status!=='Active')return toast('This offer is not currently active.');
  const customers=state.customers.filter((customer)=>
    (!offer.applicableCustomer||offer.applicableCustomer==='All customers'||offer.applicableCustomer===customer.name)&&
    (!offer.applicableSegment||matchesSegment(customer,offer.applicableSegment))&&
    Boolean(customer.whatsapp||customer.phone)
  );
  if(!customers.length)return toast('No eligible clients with a mobile number are available for this offer.');
  const options=customers.map((customer)=>`<option value="${esc(customer.id)}">${esc(customer.name)} · ${esc(customer.whatsapp||customer.phone)}</option>`).join('');
  const content=`<div class="form-field full"><label for="offerShareCustomer">Client</label><select class="form-control" id="offerShareCustomer" name="customerId" required><option value="">Choose a client</option>${options}</select><span class="form-hint">Only eligible clients with a mobile number are listed. WhatsApp opens a pre-filled draft for you to review and send.</span></div>`;
  modalForm('Share offer on WhatsApp',`Choose a client for “${esc(offer.name)}”.`,content,'Open WhatsApp',(data)=>{
    const customer=customers.find((item)=>item.id===data.customerId);
    if(!customer)return showFormError('Choose an eligible client.');
    const message=whatsappMessage('offerReminder',{customer:customer.name,studio:state.settings.name||'Beau-Sense Studio',offer:offer.name,benefit:offer.benefit,expiry:fmtDate(offer.expiry)});
    const url=whatsappUrl(customer.whatsapp||customer.phone,message);
    if(url==='#')return showFormError('Add a mobile number to this client before sharing.');
    state.offerContacts||=[];
    state.offerContacts.unshift({id:`OFC-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,offerId:offer.id||'',offerName:offer.name,customerId:customer.id,date:dateISO(),preparedAt:new Date().toISOString(),status:'Prepared'});
    state.offerContacts=state.offerContacts.slice(0,5000);
    logActivity(`Prepared WhatsApp offer draft: ${offer.name}`);
    persist('Offer draft prepared. WhatsApp delivery is not tracked.');
    window.open(url,'_blank','noopener');
    closeModal();
  });
}

function openMembershipForm() {
  modalForm('Issue a membership card', 'Set its card number, validity, fee and member benefits.', `<div class="form-grid">${field('Membership name','name','text',null,'',true)}${field('Client','customer',null,state.customers.map((c)=>c.name),'',true)}${field('Membership type','type',null,['Silver','Gold','Premium'],'Gold')}${field('Card number','cardNumber','text',null,`MS-M-${Date.now().toString().slice(-6)}`)}${field('Membership fee (₹)','fee','number',null,'0')}${field('Amount paid (₹)','amountPaid','number',null,'0')}${field('Payment mode','paymentMode',null,['Cash','UPI','Debit Card','Bank Transfer'],'Cash')}${field('Discount (%)','discountPercent','number',null,'0')}${field('Issue date','issueDate','date',null,dateISO(),true)}${field('Expiry date','expiry','date',null,shiftDate(365),true)}${field('Applicable services','applicableServices','text')}${field('Applicable products','applicableProducts','text')}${field('Special benefits','benefit','textarea',null,'',true)}</div>`, 'Issue membership', (data) => {
    const fee=Number(data.fee||0),paid=Number(data.amountPaid||0),discount=Number(data.discountPercent||0);
    if(fee<0||paid<0||paid>fee||discount<0||discount>100) return showFormError('Check the fee, paid amount and discount.');
    const member={...data,id:`MBR-${Date.now()}`,status:'Active',fee,amountPaid:paid,pendingAmount:fee-paid,discountPercent:discount};
    state.memberships.unshift(member);
    state.paymentHistory||=[];
    if(paid)state.paymentHistory.push({id:`PAY-${Date.now()}`,memberId:member.id,customer:member.customer,mode:data.paymentMode||'Cash',amount:paid,date:data.issueDate});
    logActivity(`Issued ${data.type} membership to ${data.customer}`);
    if(persist('Membership card issued')) { closeModal(); render(); }
  });
}
function openPackageMasterForm() {
  const content=`<div class="form-grid">${field('Package name','name','text',null,'',true)}${serviceChoices(state.services.filter((service)=>service.active!==false))}${field('Number of sessions','sessions','number',null,'5',true)}${field('Validity (days)','validityDays','number',null,'120',true)}${field('Package price (₹)','price','number',null,'0',true)}${field('Terms','terms','textarea')}</div>`;
  modalForm('Create a service package','Define the sessions and rules before issuing it to a client.',content,'Save package master',(data,form)=>{
    const services=selectedServices(form);
    const sessions=Number(data.sessions),validityDays=Number(data.validityDays),price=Number(data.price);
    if(!services.length||sessions<1||validityDays<1||price<=0) return showFormError('Select services and enter positive session, validity and price values.');
    const master={id:`PKG-${Date.now()}`,name:data.name.trim(),services,sessions,validityDays,price,terms:data.terms};
    state.packageMasters ||= [];
    state.packageMasters.unshift(master);
    logActivity(`Created package ${master.name}`);
    if(persist('Package master saved')) { closeModal(); render(); }
  });
}
function issuePackage(master) {
  if(!master) return;
  const packageOffers=state.offers.filter((offer)=>Number(offer.packagePrice)>0&&offer.status==='Active');
  const content=`<div class="form-grid">${field('Client','customer',null,state.customers.map((c)=>c.name),'',true)}${field('Purchase date','purchaseDate','date',null,dateISO(),true)}${field('Package offer','offer',null,['No offer',...packageOffers.map((offer)=>offer.name)],'No offer')}${field('Amount paid (₹)','amountPaid','number',null,String(master.price),true)}${field('Payment mode','paymentMode',null,['Cash','UPI','Debit Card','Bank Transfer'],'UPI')}<div class="form-field full"><span class="form-hint">Included services: ${esc(master.services.join(' · '))}. The expiry date is calculated from purchase date. Selecting an eligible package-price offer updates the amount due.</span></div></div>`;
  modalForm(`Issue ${master.name}`,`${master.sessions} sessions · ${master.validityDays} days · ${currency(master.price)}`,content,'Issue package',(data)=>{
    const offer=packageOffers.find((item)=>item.name===data.offer);
    if(offer&&(data.purchaseDate<offer.startDate||data.purchaseDate>offer.expiry))return showFormError('This package offer is outside its active date range.');
    if(offer?.applicableCustomer&&offer.applicableCustomer!=='All customers'&&offer.applicableCustomer!==data.customer)return showFormError('This package offer is not available for the selected customer.');
    const customer=currentCustomer(data.customer);
    if(offer?.applicableSegment&&(!customer||!matchesSegment(customer,offer.applicableSegment)))return showFormError('The selected customer does not match this package offer’s target segment.');
    const packagePrice=offer?Math.min(master.price,Number(offer.packagePrice)):master.price;
    const paid=Number(data.amountPaid);
    if(paid<0||paid>packagePrice) return showFormError(`Paid amount must be between zero and the package price ${currency(packagePrice)}.`);
    const member={id:`MBR-${Date.now()}`,packageId:master.id,name:master.name,customer:data.customer,type:'Package',purchaseDate:data.purchaseDate,expiry:addDays(data.purchaseDate,master.validityDays),benefit:`${master.sessions} sessions`,totalSessions:master.sessions,usedSessions:0,remainingSessions:master.sessions,sessionValue:packagePrice/master.sessions,packagePrice,regularPackagePrice:master.price,offerId:offer?.id||'',offerName:offer?.name||'',packageOfferDiscount:master.price-packagePrice,amountPaid:paid,pendingAmount:packagePrice-paid,paymentMode:data.paymentMode,status:'Active'};
    state.memberships.unshift(member);
    state.paymentHistory ||= [];
    if(paid) state.paymentHistory.push({id:`PAY-${Date.now()}`,memberId:member.id,customer:member.customer,mode:data.paymentMode,amount:paid,date:data.purchaseDate});
    logActivity(`Issued ${master.name} package to ${data.customer}`);
    if(persist('Package issued to client')) { closeModal(); render(); }
  });
  const offerSelect=document.querySelector('#activeForm [name="offer"]');
  const paidInput=document.querySelector('#activeForm [name="amountPaid"]');
  offerSelect.addEventListener('change',()=>{
    const offer=packageOffers.find((item)=>item.name===offerSelect.value);
    paidInput.value=String(offer?Math.min(master.price,Number(offer.packagePrice)):master.price);
  });
}
function openMemberAction(member, action) {
  if(action==='redeem') {
    const master=state.packageMasters.find((item)=>item.id===member.packageId);
    const services=master?.services||state.services.map((item)=>item.name);
    modalForm(`Redeem a session · ${member.name}`,`${member.remainingSessions} of ${member.totalSessions} sessions remain.`, `<div class="form-grid">${field('Service','service',null,services,'',true)}${field('Beautician','staff',null,state.staff.map((s)=>s.name),'',true)}${field('Visit date','date','date',null,dateISO(),true)}${field('Notes','notes','textarea')}</div>`,'Redeem session',(data)=>{
      if(member.status!=='Active'||member.remainingSessions<=0||member.expiry<dateISO()) return showFormError('This package is expired, inactive or out of sessions.');
      member.remainingSessions-=1;member.usedSessions=Number(member.usedSessions||0)+1;
      member.benefit=`${member.remainingSessions} sessions remaining`;
      if(member.remainingSessions===0) member.status='Exhausted';
      state.packageRedemptions ||= [];
      state.packageRedemptions.unshift({id:`RED-${Date.now()}`,memberId:member.id,package:member.name,customer:member.customer,service:data.service,staff:data.staff,date:data.date,notes:data.notes});
      state.serviceHistory ||= [];
      state.serviceHistory.unshift({id:`VIS-${Date.now()}`,customer:member.customer,service:data.service,staff:data.staff,date:data.date,package:member.name,amount:0});
      logActivity(`Redeemed ${data.service} for ${member.customer} · ${member.name}`);
      if(persist('Package session redeemed')) { closeModal(); render(); }
    });
    return;
  }
  if(action==='cancel') {
    modalForm(`Cancel · ${member.name}`,'The membership record will remain in the register for history.',`<div class="form-grid">${field('Reason','reason','textarea',null,'',true)}${field('Approved by','approvedBy','text',null,activeUser?.email||'Owner',true)}</div>`,'Cancel membership',(data)=>{
      member.status='Cancelled';member.cancelledAt=dateISO();member.cancelReason=data.reason;
      logActivity(`Cancelled ${member.name} for ${member.customer}`);
      if(persist('Membership cancelled; record retained')) { closeModal(); render(); }
    });
    return;
  }
  modalForm(`${action==='renew'?'Renew':action==='upgrade'?'Upgrade':'Extend'} · ${member.name}`,'Update validity and preserve the membership history.',`<div class="form-grid">${field('New expiry date','expiry','date',null,action==='renew'?shiftDate(365):member.expiry,true)}${action==='upgrade'?field('New membership type','type',null,['Silver','Gold','Premium'],member.type):''}${action==='renew'&&member.type==='Package'?field('Sessions to add','sessions','number',null,String(member.totalSessions||1),true):''}${action==='renew'?field('Payment collected (₹)','paid','number',null,'0')+field('Payment mode','paymentMode',null,['Cash','UPI','Debit Card','Bank Transfer'],member.paymentMode||'Cash'):''}${field('Note','note','text')}</div>`,'Save changes',(data)=>{
    member.expiry=data.expiry;
    if(action==='upgrade') member.type=data.type;
    if(action==='renew') {
      if(member.type==='Package') { const add=Number(data.sessions||0); if(add<1) return showFormError('Add at least one package session.'); member.totalSessions=Number(member.totalSessions||0)+add;member.remainingSessions=Number(member.remainingSessions||0)+add;member.status='Active'; }
      const paid=Number(data.paid||0);
      if(!Number.isFinite(paid)||paid<0)return showFormError('Enter a non-negative renewal payment.');
      member.amountPaid=Number(member.amountPaid||0)+paid;member.pendingAmount=Math.max(0,Number(member.pendingAmount||0)-paid);
      if(paid){state.paymentHistory||=[];state.paymentHistory.push({id:`PAY-${Date.now()}`,memberId:member.id,customer:member.customer,mode:data.paymentMode||member.paymentMode||'Cash',amount:paid,date:dateISO()});}
    }
    logActivity(`${action}d ${member.name} for ${member.customer}`);
    if(persist('Membership updated')) { closeModal(); render(); }
  });
}
function openSupplierForm() {
  modalForm('Add a supplier', 'Keep your trusted product partners close.', `<div class="form-grid">${field('Supplier name','name','text',null,'',true)}${field('Contact person','contactPerson','text')}${field('Mobile','phone','tel',null,'',true)}${field('WhatsApp','whatsapp','tel')}${field('Email','email','email')}${field('GST number','gstNumber','text')}${field('Address','address','textarea')}${field('Products supplied','products','text')}${field('Opening balance (₹)','balance','number',null,'0')}${field('Notes','notes','textarea')}</div>`, 'Save supplier', (data) => { const balance=Number(data.balance||0);if(balance<0)return showFormError('Opening balance cannot be negative.');state.suppliers.unshift({ ...data, balance }); logActivity(`Added supplier ${data.name}`); if(persist('Supplier added to your register')) { closeModal(); render(); } });
}
function openPurchaseForm() {
  if(!state.suppliers.length||!state.products.length) return toast(`Add a ${!state.suppliers.length?'supplier':''}${!state.suppliers.length&&!state.products.length?' and ':''}${!state.products.length?'product':''} first, then record the purchase.`);
  modalForm('Record a product purchase','Stock is increased and any unpaid amount is added to supplier outstanding.',`<div class="form-grid">${field('Supplier','supplier',null,state.suppliers.map((s)=>s.name),'',true)}${field('Purchase date','date','date',null,dateISO(),true)}${field('Product','product',null,state.products.map((p)=>p.name),'',true)}${field('Quantity','quantity','number',null,'1',true)}${field('Unit purchase price (₹)','rate','number',null,'0',true)}${field('Tax (%)','taxPercent','number',null,'0')}${field('Amount paid (₹)','paid','number',null,'0')}${field('Payment mode','paymentMode',null,['Cash','UPI','Debit Card','Bank Transfer'],'UPI')}${field('Supplier invoice number','invoiceNumber','text')}${field('Batch / lot','batch','text')}${field('Batch expiry','expiry','date',null,'')}${field('Payment due date','dueDate','date',null,shiftDate(14))}</div>`,'Save purchase',(data)=>{
    const quantity=Number(data.quantity),rate=Number(data.rate),taxPercent=Number(data.taxPercent||0);
    const subtotal=quantity*rate,total=Math.round(subtotal*(1+taxPercent/100)*100)/100,paid=Number(data.paid||0);
    const supplier=state.suppliers.find((item)=>item.name===data.supplier);
    const product=state.products.find((item)=>item.name===data.product);
    if(!supplier||!product||!Number.isInteger(quantity)||quantity<1||rate<0||taxPercent<0||taxPercent>100||paid<0||paid>total)return showFormError('Check supplier, product, quantity, price, tax and paid amount.');
    const purchase={id:`PUR-${Date.now()}`,date:data.date,supplier:supplier.name,supplierId:supplier.id||'',product:product.name,productId:product.id,quantity,rate,taxPercent,tax:total-subtotal,total,paid,outstanding:total-paid,dueDate:data.dueDate,invoiceNumber:data.invoiceNumber,batch:data.batch,expiry:data.expiry,paymentMode:data.paymentMode};
    state.purchases ||= [];state.purchases.unshift(purchase);
    product.openingStock??=Number(product.stock||0);
    product.batches ||= [];
    product.batches.push({id:`BATCH-${purchase.id}`,batch:data.batch||purchase.invoiceNumber||purchase.id,remaining:quantity,cost:rate,expiry:data.expiry||''});
    product.stock=Number(product.stock||0)+quantity;product.purchased=Number(product.purchased||0)+quantity;product.cost=rate;
    if(data.expiry)product.expiry=data.expiry;
    supplier.balance=Number(supplier.balance||0)+purchase.outstanding;
    state.stockMovements ||= [];state.stockMovements.unshift({id:`ST-${Date.now()}`,productId:product.id,product:product.name,quantity,movement:'Purchase',date:data.date,supplier:supplier.name,batch:data.batch,expiry:data.expiry,purchaseId:purchase.id});
    if(paid){state.supplierPayments ||= [];state.supplierPayments.push({id:`SP-${Date.now()}`,supplier:supplier.name,purchaseId:purchase.id,amount:paid,allocations:[{purchaseId:purchase.id,amount:paid}],mode:data.paymentMode,date:data.date});}
    logActivity(`Recorded purchase ${purchase.invoiceNumber||purchase.id} from ${supplier.name}`);
    if(persist('Purchase recorded; stock updated')){closeModal();render();}
  });
}
function openSupplierPayment(supplier) {
  if(!supplier||Number(supplier.balance)<=0)return toast('This supplier has no outstanding balance.');
  modalForm(`Pay ${supplier.name}`,`Outstanding balance: ${currency(supplier.balance)}.`, `<div class="form-grid">${field('Amount (₹)','amount','number',null,String(supplier.balance),true)}${field('Payment mode','mode',null,['Cash','UPI','Debit Card','Bank Transfer'],'UPI')}${field('Date','date','date',null,dateISO(),true)}${field('Reference / note','note','text')}</div>`,'Record payment',(data)=>{
    const amount=Number(data.amount);
    if(amount<=0||amount>supplier.balance)return showFormError(`Enter an amount between ₹1 and ${currency(supplier.balance)}.`);
    const allocations=[];
    let remaining=amount;
    const openPurchases=(state.purchases||[]).filter((purchase)=>purchase.supplier===supplier.name&&Number(purchase.outstanding||0)>0).sort((a,b)=>String(a.dueDate||a.date).localeCompare(String(b.dueDate||b.date)));
    for(const purchase of openPurchases){
      if(!remaining)break;
      const allocated=Math.min(remaining,Number(purchase.outstanding));
      purchase.outstanding-=allocated;
      purchase.paid=Number(purchase.paid||0)+allocated;
      allocations.push({purchaseId:purchase.id,amount:allocated});
      remaining-=allocated;
    }
    if(remaining>0){
      supplier.openingBalance=Math.max(0,Number(supplier.openingBalance||0)-remaining);
      allocations.push({purchaseId:'opening-balance',amount:remaining});
    }
    supplier.balance-=amount;
    state.supplierPayments ||= [];
    state.supplierPayments.unshift({id:`SP-${Date.now()}`,supplier:supplier.name,amount,allocations,mode:data.mode,date:data.date,note:data.note||''});
    logActivity(`Paid ${currency(amount)} to ${supplier.name}`);
    if(persist('Supplier payment recorded')){closeModal();render();}
  });
}
function openClosingForm() {
  const day=dateISO();
  const totals=getDayTotals(day);
  const breakdown=`<div class="form-field full"><span class="form-hint">Today: sales ${currency(totals.sales)} · cash ${currency(totals.collections.cash)} · UPI ${currency(totals.collections.upi)} · card ${currency(totals.collections.card)} · credit due ${currency(totals.credit)} · packages ${totals.packageCount} / ${currency(totals.packageSales)} · memberships ${totals.membershipCount} / ${currency(totals.membershipSales)} · expenses ${currency(totals.expenses)} · supplier payments ${currency(totals.supplierPaymentTotal)} · refunds ${currency(totals.refundTotal)}. Expected cash: ${currency(totals.expectedCash)}.</span></div>`;
  modalForm('Close the studio day', 'Compare expected cash with the drawer count; any variance is recorded.', `<div class="form-grid">${field('Opening cash (₹)','openingCash','number',null,String(totals.openingCash),true)}${field('Actual cash counted (₹)','actualCash','number',null,String(Math.max(0,totals.expectedCash)),true)}${field('UPI collection (₹)','upi','number',null,String(totals.collections.upi),true)}${field('Card collection (₹)','card','number',null,String(totals.collections.card),true)}${field('Bank / other collection (₹)','other','number',null,String(totals.collections.other),true)}${breakdown}${field('Closing notes','notes','textarea')}</div>`, 'Save daily closing', (data) => {
    const values=['openingCash','actualCash','upi','card','other'].map((key)=>Number(data[key]));
    if(values.some((value)=>!Number.isFinite(value)||value<0))return showFormError('Enter valid non-negative closing amounts.');
    const [openingCash,actualCash,upi,card,other]=values;
    const current=getDayTotals(day,openingCash);
    const closing={date:day,openingCash,actualCash,cash:actualCash,upi,card,other,sales:current.sales,credit:current.credit,packageSales:current.packageSales,packageCount:current.packageCount,membershipSales:current.membershipSales,membershipCount:current.membershipCount,expenses:current.expenses,supplierPayments:current.supplierPaymentTotal,refunds:current.refundTotal,expectedCash:current.expectedCash,difference:actualCash-current.expectedCash,notes:data.notes||''};
    const existing=state.closings.find((item)=>item.date===day);
    if(existing)Object.assign(existing,closing);
    else state.closings.unshift(closing);
    logActivity(`Daily closing saved · expected ${currency(closing.expectedCash)}, counted ${currency(actualCash)}, difference ${currency(closing.difference)}`);
    if(persist('Daily closing saved')){closeModal();render();}
  });
}

function showProfile(id) {
  const customer = state.customers.find((item) => item.id === id);
  if (!customer) return;
  const visits = state.appointments.filter((item) => item.customerId === id);
  const bills = state.bills.filter((item) => item.customer === customer.name);
  const next = visits.filter((item) => isUpcomingAppointment(item)).sort((a,b) => `${appointmentDateKey(a.date)}${a.time}`.localeCompare(`${appointmentDateKey(b.date)}${b.time}`))[0];
  const totalSpent = Number(customer.spent||0) + bills.reduce((sum,bill) => sum + Number(bill.paid||0),0);
  const pending = bills.reduce((sum,bill) => sum + Number(bill.due || 0),0);
  const memberships = state.memberships.filter((item) => item.customer === customer.name);
  const feedback = (state.feedback || []).filter((item) => item.customerId === id);
  const complaints = (state.complaints || []).filter((item) => item.customerId === id);
  const upcoming = next ? `<div class="reminder-row"><span class="reminder-icon">◷</span><div class="reminder-copy"><strong>${esc(next.service)}</strong><span>${fmtDate(next.date, { weekday:'short', month:'short', day:'numeric' })} at ${esc(next.time)} · ${esc(next.staff)}</span></div></div>` : '<div class="empty-state">No upcoming appointment. There’s always room for another lovely visit.</div>';
  const history = [...visits.map((item) => ({ date:item.date, service:`${item.service} · Appointment ${item.time||''}`, staff:item.staff, amount:item.amount, status:item.status })), ...bills.map((item) => ({ date:item.date, service:`${item.service} · Bill ${item.id} · ${currency(item.paid||0)} paid · ${currency(item.due||0)} due · ${currency(item.discount||0)} discount · ${currency(item.refunded||0)} refunded`, staff:item.staff, amount:item.total, status:item.cancelled?'Cancelled':item.due?'Balance due':'Paid' }))].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  document.querySelector('#modalRoot').innerHTML = `<div class="modal-backdrop"><section class="modal wide profile-modal" role="dialog" aria-modal="true" aria-labelledby="client-profile-title"><div class="modal-header"><div><h2 id="client-profile-title">Client profile</h2><p>A little more about the person behind the visit.</p></div><button class="modal-close" aria-label="Close">×</button></div><div class="modal-body"><div class="profile-top">${avatar(customer.name)}<div class="profile-identity"><span class="profile-relationship">${esc(customer.status || 'Client')}</span><h3>${esc(customer.name)}</h3><div class="profile-meta"><span>Client no. <strong>${esc(customer.id)}</strong></span><span>☎ ${esc(customer.phone || 'Phone not added')}</span>${customer.whatsapp ? `<span>◉ WhatsApp ${esc(customer.whatsapp)}</span>` : ''}<span>Since ${fmtDate(customer.since,{month:'short',year:'numeric'})}</span></div></div><button class="button small profile-edit" data-edit-customer="${esc(customer.id)}">Edit details</button></div><div class="profile-stats"><div class="profile-stat"><span>Visits</span><strong>${customer.visits}</strong></div><div class="profile-stat"><span>Total spending</span><strong>${currency(totalSpent)}</strong></div><div class="profile-stat"><span>Outstanding</span><strong>${currency(pending)}</strong></div></div><div class="section-label">Client details</div><div class="form-grid profile-details">${detail('Email', customer.email || 'Not added')}${detail('Birthday', fmtDate(customer.birthday, { month:'long', day:'numeric' }))}${detail('Anniversary', fmtDate(customer.anniversary, { month:'long', day:'numeric' }))}${detail('Address', [customer.address,customer.locality,customer.city,customer.pincode].filter(Boolean).join(', ') || 'Not added')}${detail('Hair / skin', `${customer.hair || 'Not specified'} / ${customer.skinType || 'Not specified'}`)}${detail('Allergies / sensitivities', customer.allergies || 'None recorded')}${detail('Referral', [customer.referralSource,customer.referredBy].filter(Boolean).join(' · ') || 'Not recorded')}${detail('Preferred beautician',customer.preferredBeautician || 'Not specified')}</div><div class="section-label">Preferences & notes</div><div class="notice-banner profile-notes">${esc([customer.notes,customer.specialInstructions].filter(Boolean).join(' · ') || 'No special notes added yet.')}</div><div class="section-label">Next appointment</div>${upcoming}<div class="section-label">Memberships & packages</div>${memberships.map((item)=>`<div class="reminder-row"><span class="reminder-icon gold">✦</span><div class="reminder-copy"><strong>${esc(item.name)} · ${esc(item.type)}</strong><span>${esc(item.benefit)} · Valid until ${fmtDate(item.expiry)}</span></div></div>`).join('') || '<div class="empty-state">No active membership or package records.</div>'}<div class="section-label">Complete visit & financial history</div>${history.map((item)=>`<div class="reminder-row"><span class="reminder-icon gold">▤</span><div class="reminder-copy"><strong>${esc(item.service)} · ${esc(item.status)}</strong><span>${fmtDate(item.date)} · ${esc(item.staff || 'Beautician not recorded')} · ${currency(item.amount)}</span></div></div>`).join('') || '<div class="empty-state">No appointments or bills recorded yet.</div>'}<div class="section-label">Feedback (${feedback.length})</div>${feedback.map((item)=>`<div class="reminder-row"><span class="reminder-icon gold">♡</span><div class="reminder-copy"><strong>${'★'.repeat(item.rating)}${'☆'.repeat(5-item.rating)} · ${esc(item.status)}</strong><span>${fmtDate(item.date)} · ${esc(item.comment)}</span></div></div>`).join('') || '<div class="empty-state">No feedback recorded.</div>'}<div class="section-label">Complaints (${complaints.length})</div>${complaints.map((item)=>`<div class="reminder-row"><span class="reminder-icon">${esc(item.status === 'Resolved' ? '✓' : '!')}</span><div class="reminder-copy"><strong>${esc(item.service)} · ${esc(item.status)}</strong><span>${fmtDate(item.date)} · ${esc(item.complaint)}${item.action ? ` · ${esc(item.action)}` : ''}</span></div></div>`).join('') || '<div class="empty-state">No complaints recorded.</div>'}</div><div class="modal-footer"><button class="button" data-profile-feedback>＋ Feedback</button><button class="button" data-profile-complaint>＋ Complaint</button><button class="button" data-profile-appointment="${esc(customer.name)}">＋ Book visit</button><button class="button primary" data-profile-bill="${esc(customer.name)}">Create bill</button></div></section></div>`;
  document.querySelector('#modalRoot .modal-close').addEventListener('click', closeModal);
  document.querySelector('#modalRoot .modal-backdrop').addEventListener('click',(event)=>{if(event.target.classList.contains('modal-backdrop'))closeModal();});
  document.querySelector('[data-edit-customer]').addEventListener('click',()=>{closeModal();openCustomerForm(customer);});
  document.querySelector('[data-profile-feedback]').addEventListener('click',()=>openFeedbackForm(customer));
  document.querySelector('[data-profile-complaint]').addEventListener('click',()=>openComplaintForm(customer));
  document.querySelector('[data-profile-appointment]').addEventListener('click',()=>{closeModal();openAppointmentForm();setTimeout(()=>{const select=document.querySelector('#activeForm select[name=customer]');if(select){select.value=customer.name;refreshSearchableSelect(select);}},0);});
  document.querySelector('[data-profile-bill]').addEventListener('click',()=>{closeModal();openBillForm();setTimeout(()=>{const select=document.querySelector('#activeForm select[name=customer]');if(select){select.value=customer.name;refreshSearchableSelect(select);}},0);});
}
function openFeedbackForm(customer) {
  const services = state.services.map((service)=>service.name);
  const visits=state.bills.filter((bill)=>bill.customerId===customer.id||bill.customer===customer.name);
  const visitOptions=['Not linked',...visits.map((bill)=>`${bill.id} · ${bill.date} · ${bill.service||'Visit'}`)];
  modalForm('Record client feedback', 'Capture what went well and link it to a bill when possible.', `<div class="form-grid">${field('Bill / visit','bill',null,visitOptions,'Not linked')}${field('Service','service',null,services,services[0] || 'Service')}${field('Date','date','date',null,dateISO(),true)}${field('Rating','rating',null,['5','4','3','2','1'],'5',true)}${field('Beautician','staff',null,['Not specified',...state.staff.map((s)=>s.name)],'Not specified')}${field('Feedback','comment','textarea','', '',true)}${field('Follow-up required','followupRequired',null,['No','Yes'],'No')}${field('Resolution','status',null,['Resolved','Unresolved'],'Resolved')}</div>`, 'Save feedback', (data) => {
    state.feedback ||= [];
    const bill=visits.find((item)=>data.bill.startsWith(item.id));
    state.feedback.unshift({ ...data, id:`FB-${Date.now()}`, billId:bill?.id||'', customerId:customer.id, customer:customer.name, rating:Number(data.rating), date:data.date });
    if(data.followupRequired === 'Yes') { state.reminders.unshift({ id:`RM-${Date.now()}`, type:'Follow-up', customer:customer.name, detail:'Follow up on service feedback', date:shiftDate(1), status:'Upcoming' }); }
    logActivity(`Recorded feedback from ${customer.name}`);
    if(persist('Feedback saved')) { closeModal(); showProfile(customer.id); }
  });
}
function openComplaintForm(customer) {
  modalForm('Record a client concern', 'Keep the issue, response, owner remarks and resolution date together.', `<div class="form-grid">${field('Service','service',null,state.services.map((service)=>service.name),'',true)}${field('Date','date','date',null,dateISO(),true)}${field('Beautician involved','staff',null,['Not specified',...state.staff.map((s)=>s.name)],'Not specified')}${field('Complaint','complaint','textarea',null,'',true)}${field('Action taken','action','textarea')}${field('Refund / discount provided (₹)','refund','number',null,'0')}${field('Status','status',null,['Open','In progress','Resolved'],'Open')}${field('Resolution date','resolutionDate','date',null,'')}${field('Owner remarks','remarks','textarea')}</div>`, 'Save complaint', (data) => {
    const refund=Number(data.refund||0);
    if(!Number.isFinite(refund)||refund<0)return showFormError('Refund or discount cannot be negative.');
    state.complaints ||= [];
    state.complaints.unshift({ ...data, id:`CMP-${Date.now()}`, customerId:customer.id, customer:customer.name, refund, resolutionDate:data.status==='Resolved'?(data.resolutionDate||dateISO()):data.resolutionDate, date:data.date });
    logActivity(`Recorded complaint for ${customer.name}`);
    if(persist('Complaint saved')) { closeModal(); showProfile(customer.id); }
  });
}
function detail(label,value) { return `<div class="form-field profile-detail"><label>${label}</label><span>${esc(value)}</span></div>`; }

function filterCustomerTable() {
  const query = document.querySelector('#tableSearch')?.value.trim().toLowerCase() || '';
  const queryDigits=query.replace(/\D/g,'');
  const queryIsPhone=/^[\d\s()+-]+$/.test(query);
  const status = document.querySelector('#customerFilter')?.value || '';
  const segment = document.querySelector('#customerSegment')?.value || '';
  document.querySelectorAll('.data-table tbody tr[data-customer]').forEach((row) => {
    const customer = state.customers.find((item) => item.id === row.dataset.customer);
    const memberships=(state.memberships||[]).filter((item)=>item.customer===customer?.name);
    const packages=memberships.map((item)=>`${item.name} ${item.type} ${item.benefit||''}`).join(' ');
    const text=`${customer?.name||''} ${customer?.id||''} ${customer?.phone||''} ${customer?.locality||''} ${packages}`.toLowerCase();
    const phoneDigits=String(customer?.phone||'').replace(/\D/g,'');
    const phoneMatches=queryIsPhone&&queryDigits.length>0&&phoneDigits.length>0&&(phoneDigits.includes(queryDigits)||queryDigits.includes(phoneDigits));
    const queryMatches=!query||text.includes(query)||phoneMatches;
    const isPackageClient=memberships.some((item)=>item.type==='Package'&&item.status==='Active');
    const statusMatches=!status||(status==='Package customer'?(/package/i.test(customer?.status||'')||isPackageClient):customer?.status===status);
    row.hidden = !customer || !queryMatches || !statusMatches || (!!segment && !matchesSegment(customer,segment));
  });
}
function matchesSegment(customer, segment) {
  if(segment.startsWith('saved:')){
    const saved=(state.savedSegments||[]).find((item)=>item.id===segment.slice(6));
    return !!saved&&matchesSegment(customer,saved.segment);
  }
  const daysAway=customer.lastVisit?daysBetween(customer.lastVisit,dateISO()):0;
  const month=dateISO().slice(5,7);
  if(segment==='new') return customer.status==='New';
  if(segment==='regular') return customer.status==='Regular';
  if(segment==='high-spending') return Number(customer.spent||0)>=25000;
  if(segment==='privilege') return /member/i.test(customer.status||'');
  if(segment==='package') return /package/i.test(customer.status||'')||(state.memberships||[]).some((item)=>item.customer===customer.name&&item.type==='Package'&&item.status==='Active');
  if(segment==='birthday') return customer.birthday?.slice(5,7)===month;
  if(segment==='anniversary') return customer.anniversary?.slice(5,7)===month;
  if(segment==='inactive') return daysAway>=60;
  if(segment==='lost') return daysAway>=365;
  return true;
}
function filterServiceTable() {
  const category = document.querySelector('#serviceFilter')?.value;
  document.querySelectorAll('.data-table tbody tr').forEach((row) => { row.hidden = !!category && !row.innerText.includes(category); });
}
function filterReminderTable() {
  const filter=document.querySelector('#reminderFilter')?.value||'';
  const today=dateISO();
  const rows=[...document.querySelectorAll('#reminderRows tr[data-reminder-type]')];
  let visibleCount=0;
  rows.forEach((row)=>{
    const type=row.dataset.reminderType;
    const date=row.dataset.reminderDate;
    const matches=!filter
      || (filter==='due'&&date<=today)
      || (filter==='upcoming'&&date>today)
      || (filter==='birthday'&&(type==='Birthday'||type==='Anniversary'))
      || (filter==='service'&&type==='Service due')
      || (filter==='packages'&&['Package','Membership'].includes(type));
    row.hidden=!matches;
    if(matches)visibleCount++;
  });
  const emptyRow=document.querySelector('#reminderRows .filtered-reminder-empty');
  if(emptyRow)emptyRow.hidden=!filter||visibleCount>0;
  const noRemindersRow=document.querySelector('#reminderRows .no-reminders-empty');
  if(noRemindersRow)noRemindersRow.hidden=!!filter;
}
function globalSearch(event) {
  event.preventDefault();
  const input=event.currentTarget.querySelector('#globalSearch');
  const query=input.value.trim().toLowerCase();
  if (!query) return;
  const matches=[];
  const add=(type,item,label,detail)=>matches.push({type,id:item.id||item.name,label,detail});
  for(const item of state.customers)if(`${item.name} ${item.phone} ${item.email||''}`.toLowerCase().includes(query))add('customer',item,item.name,`Client · ${item.phone}`);
  for(const item of state.bills)if(`${item.id} ${item.customer} ${item.mobile||''} ${item.service||''}`.toLowerCase().includes(query))add('bill',item,item.id,`Bill · ${item.customer} · ${fmtDate(item.date)} · ${currency(item.total)}`);
  for(const item of state.appointments)if(`${item.id} ${item.customer} ${item.phone||''} ${(item.services||[item.service]).join(' ')} ${item.staff} ${item.date} ${item.time}`.toLowerCase().includes(query))add('appointment',item,item.customer,`Appointment · ${(item.services||[item.service]).join(' · ')} · ${fmtDate(item.date)} ${item.time}`);
  for(const item of state.products)if(`${item.id} ${item.name} ${item.brand||''} ${item.category}`.toLowerCase().includes(query))add('product',item,item.name,`Product · ${item.stock} ${item.unit||'units'} in stock`);
  for(const item of state.suppliers)if(`${item.name} ${item.phone||''} ${item.email||''} ${item.products||''}`.toLowerCase().includes(query))add('supplier',item,item.name,`Supplier · ${item.phone||''} · ${currency(item.balance||0)} outstanding`);
  input.value='';
  if(!matches.length)return toast('No matching clients, bills, appointments, products or suppliers.');
  if(matches.length===1)return openSearchMatch(matches[0]);
  const root=document.querySelector('#modalRoot');
  root.innerHTML=`<div class="modal-backdrop"><section class="modal"><div class="modal-header"><div><h2>Search results</h2><p>${matches.length} records match “${esc(query)}”.</p></div><button class="modal-close" aria-label="Close">×</button></div><div class="modal-body">${matches.slice(0,30).map((item,index)=>`<button class="reminder-row panel-link" data-search-result="${index}" style="width:100%;text-align:left"><span class="reminder-icon">${{customer:'♙',bill:'₹',appointment:'◷',product:'▧',supplier:'▤'}[item.type]}</span><span class="reminder-copy"><strong>${esc(item.label)}</strong><span>${esc(item.detail)}</span></span></button>`).join('')}${matches.length>30?'<p class="form-hint">Showing the first 30 matches. Refine your search to narrow the results.</p>':''}</div></section></div>`;
  root.querySelector('.modal-close').addEventListener('click',closeModal);
  root.querySelector('.modal-backdrop').addEventListener('click',(click)=>{if(click.target.classList.contains('modal-backdrop'))closeModal();});
  root.querySelectorAll('[data-search-result]').forEach((button)=>button.addEventListener('click',()=>{const match=matches[Number(button.dataset.searchResult)];closeModal();openSearchMatch(match);}));
}
function openSearchMatch(match) {
  if(match.type==='customer')return showProfile(match.id);
  if(match.type==='bill')return showBill(match.id);
  if(match.type==='appointment'){
    const item=state.appointments.find((appointment)=>(appointment.id||appointment.customer)===match.id);
    if(!item)return;
    const root=document.querySelector('#modalRoot');
    root.innerHTML=`<div class="modal-backdrop"><section class="modal"><div class="modal-header"><div><h2>${esc(item.customer)}</h2><p>${fmtDate(item.date,{weekday:'long',month:'long',day:'numeric',year:'numeric'})} · ${esc(item.time)}</p></div><button class="modal-close" aria-label="Close">×</button></div><div class="modal-body"><div class="reminder-row"><div class="reminder-copy"><strong>${esc((item.services||[item.service]).join(' · '))}</strong><span>Beautician · ${esc(item.staff)} · ${esc(item.duration||'')}</span></div><span class="status ${statusClass(item.status)}">${esc(item.status)}</span></div><p class="form-hint">${esc(item.phone||'')} · ${currency(item.amount||0)} expected</p></div><div class="modal-footer"><button class="button" data-search-appointment-edit>Edit / reschedule</button><button class="button primary" data-search-appointment-bill>Create bill</button></div></section></div>`;
    root.querySelector('.modal-close').addEventListener('click',closeModal);
    root.querySelector('[data-search-appointment-edit]').addEventListener('click',()=>openAppointmentForm(item));
    root.querySelector('[data-search-appointment-bill]').addEventListener('click',()=>openBillForm(item));
    return;
  }
  if(match.type==='product'){
    const product=state.products.find((item)=>item.id===match.id||item.name===match.id);
    if(!product)return;
    const root=document.querySelector('#modalRoot');
    root.innerHTML=`<div class="modal-backdrop"><section class="modal"><div class="modal-header"><div><h2>${esc(product.name)}</h2><p>${esc(product.brand||product.category)}</p></div><button class="modal-close" aria-label="Close">×</button></div><div class="modal-body"><div class="profile-stats"><div class="profile-stat"><span>On hand</span><strong>${product.stock} ${esc(product.unit||'units')}</strong></div><div class="profile-stat"><span>Reorder at</span><strong>${product.minimum}</strong></div><div class="profile-stat"><span>Expires</span><strong>${fmtDate(product.expiry)}</strong></div></div></div><div class="modal-footer"><button class="button primary" data-search-adjust-stock>Adjust stock</button></div></section></div>`;
    root.querySelector('.modal-close').addEventListener('click',closeModal);
    root.querySelector('[data-search-adjust-stock]').addEventListener('click',()=>openStockForm(product.id));
    return;
  }
  if(match.type==='supplier'){
    const supplier=state.suppliers.find((item)=>item.id===match.id||item.name===match.id);
    if(!supplier)return;
    const root=document.querySelector('#modalRoot');
    root.innerHTML=`<div class="modal-backdrop"><section class="modal"><div class="modal-header"><div><h2>${esc(supplier.name)}</h2><p>${esc(supplier.contactPerson||'Supplier')}</p></div><button class="modal-close" aria-label="Close">×</button></div><div class="modal-body"><p>${esc(supplier.phone||'')} · ${esc(supplier.email||'')}</p><p>${esc(supplier.products||'')}</p><strong>${currency(supplier.balance||0)} outstanding</strong></div><div class="modal-footer">${supplier.balance?'<button class="button primary" data-search-supplier-pay>Record payment</button>':''}</div></section></div>`;
    root.querySelector('.modal-close').addEventListener('click',closeModal);
    root.querySelector('[data-search-supplier-pay]')?.addEventListener('click',()=>openSupplierPayment(supplier));
  }
}
const EXPORT_MODULES = [
  { key: 'customers', label: 'Customer list', dateField: 'since', dateNote: 'Filtered by client registration date.' },
  { key: 'appointments', label: 'Appointment list', dateField: 'date', dateNote: 'Filtered by appointment date.' },
  { key: 'bills', label: 'Bill list', dateField: 'date', dateNote: 'Filtered by bill date.' },
  { key: 'inventory', label: 'Inventory / product list', dateField: '', dateNote: 'Current stock snapshot (exports all product lines).' },
  { key: 'purchases', label: 'Purchase register', dateField: 'date', dateNote: 'Filtered by purchase date.' },
  { key: 'expenses', label: 'Expense register', dateField: 'date', dateNote: 'Filtered by expense date.' },
  { key: 'memberships', label: 'Memberships & packages', dateField: 'issueDate', dateNote: 'Filtered by issue / purchase date.' },
  { key: 'services', label: 'Services & rate card', dateField: '', dateNote: 'Current rate card (exports all services).' },
  { key: 'suppliers', label: 'Supplier list', dateField: '', dateNote: 'Current supplier directory (exports all suppliers).' },
  { key: 'staff', label: 'Team / staff list', dateField: '', dateNote: 'Current team directory (exports all staff).' }
];
function inExportDateRange(value, fromDate, toDate) {
  if (!fromDate && !toDate) return true;
  const normalized = String(value || '').slice(0, 10);
  if (!normalized) return false;
  if (fromDate && normalized < fromDate) return false;
  if (toDate && normalized > toDate) return false;
  return true;
}
function buildExportCsv(type, { fromDate = '', toDate = '' } = {}) {
  let headers, rows;
  const filterByDate = (items, getDate) => (!fromDate && !toDate) ? items : items.filter((item) => inExportDateRange(getDate(item), fromDate, toDate));
  if (type === 'customers') {
    headers = ['Customer ID', 'Name', 'Phone', 'Email', 'Status', 'Locality', 'Since', 'Visits', 'Lifetime spend'];
    rows = filterByDate(state.customers || [], (c) => c.since).map((c) => [c.id, c.name, c.phone, c.email, c.status, c.locality, c.since, c.visits, c.spent]);
  } else if (type === 'customer-segment') {
    const segment = document.querySelector('#customerSegment')?.value || '';
    const selected = filterByDate((state.customers || []).filter((customer) => matchesSegment(customer, segment)), (c) => c.since);
    headers = ['Customer ID', 'Name', 'Phone', 'WhatsApp', 'Email', 'Status', 'Locality', 'Visits', 'Lifetime spend'];
    rows = selected.map((customer) => [customer.id, customer.name, customer.phone, customer.whatsapp, customer.email, customer.status, customer.locality, customer.visits, customer.spent]);
  } else if (type === 'appointments') {
    headers = ['Appointment ID', 'Date', 'Time', 'Client', 'Phone', 'Services', 'Beautician', 'Status', 'Amount'];
    rows = filterByDate(state.appointments || [], (a) => a.date).map((a) => [a.id, a.date, a.time, a.customer, a.phone || currentCustomer(a.customer)?.phone || '', (a.services || [a.service]).join(' · '), a.staff, a.status, a.amount]);
  } else if (type === 'inventory') {
    headers = ['Product ID', 'Name', 'Brand', 'Category', 'Unit', 'Opening stock', 'Purchased', 'Used / sold', 'On hand', 'Minimum', 'Unit cost', 'Retail price', 'Expiry'];
    rows = (state.products || []).map((p) => [p.id, p.name, p.brand, p.category, p.unit, p.openingStock ?? p.stock, p.purchased || 0, p.usedSold || 0, p.stock, p.minimum, p.cost, p.price || 0, p.expiry || '']);
  } else if (type === 'purchases') {
    headers = ['Purchase ID', 'Date', 'Supplier', 'Invoice', 'Product', 'Quantity', 'Rate', 'Tax', 'Total', 'Paid', 'Outstanding', 'Expiry'];
    rows = filterByDate(state.purchases || [], (p) => p.date).map((p) => [p.id, p.date, p.supplier, p.invoiceNumber || '', p.product, p.quantity, p.rate, p.tax || 0, p.total, p.paid, p.outstanding, p.expiry || '']);
  } else if (type === 'memberships') {
    headers = ['ID', 'Name', 'Client', 'Type', 'Issue / purchase date', 'Expiry', 'Sessions remaining', 'Fee', 'Paid', 'Balance', 'Status'];
    rows = filterByDate(state.memberships || [], (m) => m.issueDate || m.purchaseDate).map((m) => [m.id || '', m.name, m.customer, m.type, m.issueDate || m.purchaseDate || '', m.expiry || '', m.type === 'Package' ? `${m.remainingSessions ?? 0}/${m.totalSessions ?? 0}` : '', m.fee ?? m.price ?? 0, m.amountPaid ?? 0, m.pendingAmount ?? 0, m.status]);
  } else if (type === 'services') {
    headers = ['Service', 'Category', 'Short', 'Medium', 'Long / Extra long', 'Duration', 'Reminder days'];
    rows = (state.services || []).map((s) => [s.name, s.category, s.priceType === 'Fixed' ? (s.fixedPrice ?? s.medium) : s.short, s.medium, s.long, s.duration, s.reminder]);
  } else if (type === 'bills') {
    headers = ['Bill', 'Date', 'Client', 'Service', 'Subtotal', 'Discount', 'Tax', 'Round-off', 'Total', 'Paid', 'Due', 'Payment mode', 'Status'];
    rows = filterByDate(state.bills || [], (b) => b.date).map((b) => [b.id, b.date, b.customer, b.service, b.subtotal ?? b.total ?? b.amount ?? 0, b.discount || 0, b.tax || 0, b.roundOff || 0, b.total ?? b.amount ?? 0, b.paid || 0, b.due || 0, b.paymentMode, b.cancelled ? 'Cancelled' : 'Active']);
  } else if (type === 'expenses') {
    headers = ['Date', 'Description', 'Category', 'Payment mode', 'Amount'];
    rows = filterByDate(state.expenses || [], (item) => item.date).map((item) => [item.date, item.label, item.category, item.mode, item.amount]);
  } else if (type === 'suppliers') {
    headers = ['Supplier', 'Contact person', 'Phone', 'WhatsApp', 'Products', 'Outstanding'];
    rows = (state.suppliers || []).map((s) => [s.name, s.contactPerson || '', s.phone || '', s.whatsapp || '', s.products || '', s.balance || 0]);
  } else if (type === 'staff') {
    headers = ['Name', 'Roles / specialties', 'Phone', 'Speciality', 'Commission %', 'Status'];
    rows = (state.staff || []).map((s) => [s.name, teamMemberRoles(s).join(', '), s.phone || '', s.speciality || '', s.commission || 0, s.status || 'Active']);
  } else {
    const report = getReportData(activeReportMonth);
    headers = ['Metric', 'Value'];
    rows = [
      ['Report month', activeReportMonth], ['Bill sales', report.sales], ['Bills', report.bills.length], ['Average bill', report.averageBill],
      ['Cash collected', report.payments.cash], ['UPI collected', report.payments.upi], ['Card collected', report.payments.card],
      ['Other collected', report.payments.other], ['Credit payments', report.payments.credit], ['Net collections', report.totalCollections],
      ['Discounts', report.discounts], ['Refunds', report.refunds], ['Expenses', report.expenses], ['Approximate operating surplus', report.approxSurplus],
      ['New customers', report.newCustomers], ['Repeat customers', report.repeatCustomers],
      ['Packages sold', report.packageSales.length], ['Memberships sold', report.membershipSales.length],
      ['Customer outstanding', report.customerOutstanding], ['Supplier outstanding', report.supplierOutstanding]
    ];
    rows.push(...report.serviceRows.map((item) => [`Service · ${item.name}`, `${item.count} performed · ${item.value} revenue`]));
    rows.push(...report.staffRows.map((item) => [`Staff · ${item.name}`, `${item.customers.size} customers · ${item.services} services · ${item.revenue} value · ${item.commission} commission`]));
  }
  const rangeSuffix = fromDate || toDate ? `-${fromDate || 'start'}-to-${toDate || 'end'}` : `-${dateISO()}`;
  return { filename: `${type}${rangeSuffix}.csv`, headers, rows, count: rows.length };
}
function exportData(type, range = {}) {
  const { filename, headers, rows } = buildExportCsv(type, range);
  download(filename, [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n'), 'text/csv');
  toast('Your CSV is ready.');
}
function openDataExportModal() {
  const todayStr = dateISO();
  const monthStart = `${todayStr.slice(0, 8)}01`;
  const moduleOptions = EXPORT_MODULES.map((m) => `<option value="${esc(m.key)}">${esc(m.label)}</option>`).join('');
  const content = `<div class="form-grid">
    <div class="form-field full"><label for="exportModule">Data module</label><select class="form-control" id="exportModule" name="module" required>${moduleOptions}</select></div>
    <div class="form-field full"><label for="exportTimeframe">Time frame</label><select class="form-control" id="exportTimeframe" name="timeframe"><option value="all">All time</option><option value="today">Today</option><option value="7d">Last 7 days</option><option value="month">This month</option><option value="30d">Last 30 days</option><option value="custom">Custom range</option></select></div>
    ${field('From date', 'fromDate', 'date', null, '')}
    ${field('To date', 'toDate', 'date', null, '')}
  </div>
  <div class="bill-breakup" id="exportPreview" aria-live="polite"></div>`;
  modalForm('Export data', 'Choose a data module and time frame to download as CSV.', content, 'Download CSV', (data) => {
    if (data.fromDate && data.toDate && data.fromDate > data.toDate) return showFormError('From date cannot be after To date.');
    const result = buildExportCsv(data.module, { fromDate: data.fromDate, toDate: data.toDate });
    if (!result.count) return showFormError('No records match the selected module and time frame.');
    exportData(data.module, { fromDate: data.fromDate, toDate: data.toDate });
    closeModal();
  });
  const form = document.querySelector('#activeForm');
  const timeframeEl = form?.querySelector('#exportTimeframe');
  const fromEl = form?.querySelector('[name="fromDate"]');
  const toEl = form?.querySelector('[name="toDate"]');
  const moduleEl = form?.querySelector('#exportModule');
  const previewEl = form?.querySelector('#exportPreview');
  const applyPreset = () => {
    const preset = timeframeEl?.value;
    if (!fromEl || !toEl) return;
    if (preset === 'all') { fromEl.value = ''; toEl.value = ''; }
    else if (preset === 'today') { fromEl.value = todayStr; toEl.value = todayStr; }
    else if (preset === '7d') { fromEl.value = shiftDate(-6); toEl.value = todayStr; }
    else if (preset === 'month') { fromEl.value = monthStart; toEl.value = todayStr; }
    else if (preset === '30d') { fromEl.value = shiftDate(-29); toEl.value = todayStr; }
  };
  const updatePreview = () => {
    if (!form || !previewEl) return;
    const mod = EXPORT_MODULES.find((m) => m.key === moduleEl?.value) || EXPORT_MODULES[0];
    const fromDate = fromEl?.value || '';
    const toDate = toEl?.value || '';
    if (fromDate && toDate && fromDate > toDate) {
      previewEl.innerHTML = `<div class="bill-breakup-header"><strong>Export preview</strong><span>${esc(mod.label)}</span></div><p class="bill-breakup-note">From date cannot be after To date.</p>`;
      return;
    }
    const { count } = buildExportCsv(mod.key, { fromDate, toDate });
    const rangeLabel = !mod.dateField ? 'Current snapshot' : fromDate || toDate ? `${fromDate || 'Earliest'} to ${toDate || 'Latest'}` : 'All time';
    const dateNote = mod.dateField ? `${mod.dateNote} Records without that date are excluded when a range is selected.` : mod.dateNote;
    previewEl.innerHTML = `<div class="bill-breakup-header"><strong>Export preview</strong><span>${esc(rangeLabel)}</span></div><div class="bill-breakup-rows"><div class="bill-breakup-row"><span>${esc(mod.label)}</span><strong>${count} record${count === 1 ? '' : 's'}</strong></div></div><p class="form-hint" style="margin:6px 0 0">${esc(dateNote)}</p>`;
  };
  const updateModule = () => {
    const mod = EXPORT_MODULES.find((m) => m.key === moduleEl?.value);
    const snapshot = !mod?.dateField;
    if (timeframeEl) { timeframeEl.disabled = snapshot; refreshSearchableSelect(timeframeEl); }
    if (fromEl) fromEl.disabled = snapshot;
    if (toEl) toEl.disabled = snapshot;
    updatePreview();
  };
  timeframeEl?.addEventListener('change', () => { applyPreset(); updatePreview(); });
  [fromEl, toEl].forEach((el) => el?.addEventListener('input', () => { if (timeframeEl) { timeframeEl.value = 'custom'; refreshSearchableSelect(timeframeEl); } updatePreview(); }));
  moduleEl?.addEventListener('change', updateModule);
  updateModule();
}
function csvCell(value) { return `"${String(value ?? '').replace(/"/g,'""')}"`; }
function download(filename, content, type) { const link=document.createElement('a'); link.href=URL.createObjectURL(new Blob([content],{type})); link.download=filename; link.click(); URL.revokeObjectURL(link.href); }
function downloadBackup() { download(`beau-sense-backup-${dateISO()}.json`, JSON.stringify({format:'beau-sense-studio-backup',version:1,exportedAt:new Date().toISOString(),state},null,2), 'application/json'); toast('Your studio backup is ready.'); }
async function restoreBackup(event) {
  const file=event.target.files?.[0];
  event.target.value='';
  if(!file)return;
  try{
    const parsed=JSON.parse(await file.text());
    const backup=parsed?.state??parsed;
    if(!backup||typeof backup!=='object'||Array.isArray(backup))throw new Error('The selected file does not contain a valid studio backup.');
    const restored={...structuredClone(seed),...backup};
    for(const [collection,records] of Object.entries(restored)){
      if(collection==='settings'){
        if(!records||typeof records!=='object'||Array.isArray(records))throw new Error('Backup studio settings are invalid.');
      }else if(!Array.isArray(records))throw new Error(`Backup collection “${collection}” must be an array.`);
    }
    modalForm('Restore studio backup',`This replaces the current studio data with ${esc(file.name)}. This cannot be undone.`, `<div class="form-field full"><label><input type="checkbox" name="confirm" value="yes" required> I understand that the current workspace records will be replaced.</label></div>`, 'Restore backup', async(data)=>{
      if(data.confirm!=='yes')return showFormError('Confirm that you want to replace the current workspace.');
      const nextState=structuredClone(restored);
      nextState.activity.push({label:`Restored backup · ${file.name}`,date:dateISO(),user:activeUser?.email||'Owner'});
      try{
        await apiRequest(`/api/restore?branchId=${encodeURIComponent(activeBranchId)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:nextState})});
        state=nextState;
        activePage='settings';
        closeModal();
        render();
        toast('Studio backup restored successfully.');
      }catch(error){showFormError(`Restore failed: ${error.message}`);}
    });
  }catch(error){toast(`Could not restore backup: ${error.message}`);}
}
function mountAutomaticBackupControls() {
  const tools=document.querySelector('[data-restore]')?.parentElement;
  if(!tools||tools.querySelector('[data-automatic-restore]'))return;
  const container=document.createElement('div');
  container.className='form-field';
  container.innerHTML='<label for="automaticBackupDate">Automatic daily backups</label><select class="form-control" id="automaticBackupDate" disabled><option>Loading backups…</option></select><button class="button" type="button" data-automatic-restore disabled style="margin-top:8px">Restore selected backup</button><span class="form-hint">Snapshots are refreshed after saved changes and retained for 30 days.</span>';
  tools.append(container);
  const select=container.querySelector('#automaticBackupDate');
  const button=container.querySelector('[data-automatic-restore]');
  button.addEventListener('click',()=>restoreAutomaticBackup(select.value));
  refreshAutomaticBackups();
}
function refreshAutomaticBackups() {
  const select=document.querySelector('#automaticBackupDate');
  const button=document.querySelector('[data-automatic-restore]');
  if(!select||!button)return;
  apiRequest(`/api/backups?branchId=${encodeURIComponent(activeBranchId)}`).then(({backups})=>{
    select.innerHTML=backups.length?backups.map((item)=>`<option value="${esc(item.date)}">${esc(item.date)} · updated ${esc(item.updatedAt)}</option>`).join(''):'<option value="">No automatic backups yet</option>';
    select.disabled=!backups.length;
    button.disabled=!backups.length;
  }).catch((error)=>{
    select.innerHTML='<option value="">Could not load backups</option>';
    toast(`Could not load automatic backups: ${error.message}`);
  });
}
function restoreAutomaticBackup(backupDate) {
  if(!backupDate)return toast('Choose an automatic backup date.');
  modalForm('Restore automatic backup',`Restore the saved studio snapshot from ${esc(backupDate)}. Current studio data will be replaced.`, `<div class="form-field full"><label><input type="checkbox" name="confirm" value="yes" required> I understand that the current workspace records will be replaced.</label></div>`, 'Restore backup', async(data)=>{
    if(data.confirm!=='yes')return showFormError('Confirm that you want to replace the current workspace.');
    try{
      await apiRequest(`/api/restore-backup?branchId=${encodeURIComponent(activeBranchId)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({backupDate})});
      const {state:remoteState}=await apiRequest(`/api/state?branchId=${encodeURIComponent(activeBranchId)}`);
      const nextState={...structuredClone(seed),...remoteState};
      nextState.activity.push({label:`Restored automatic backup from ${backupDate}`,date:dateISO(),user:activeUser?.email||'Owner'});
      await apiRequest(`/api/state?branchId=${encodeURIComponent(activeBranchId)}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:nextState})});
      state=nextState;
      closeModal();
      render();
      toast('Automatic backup restored successfully.');
    }catch(error){showFormError(`Restore failed: ${error.message}`);}
  });
}
function importCustomers(event) {
  const file=event.target.files?.[0]; if(!file) return;
  if(file.size>5*1024*1024){event.target.value='';return toast('CSV files must be 5 MB or smaller.');}
  const reader=new FileReader();
  reader.onerror=()=>toast('Could not read the selected CSV file.');
  reader.onload=()=>{
    let rows;
    try{rows=parseCSV(String(reader.result||''));}
    catch(error){return toast(`Could not import CSV: ${error.message}`);}
    const headers=(rows.shift()||[]).map((item)=>item.trim().toLowerCase().replace(/^\uFEFF/,''));
    const indexes=new Map(headers.map((header,index)=>[header,index]));
    if(!indexes.has('name')||!indexes.has('phone'))return toast('CSV needs columns named name and phone.');
    const knownPhones=new Set(state.customers.map((customer)=>String(customer.phone||'').replace(/\D/g,'')));
    let added=0,skipped=0;
    for(const columns of rows){
      const read=(key)=>String(columns[indexes.get(key)]||'').trim();
      const name=read('name'),phone=read('phone'),digits=phone.replace(/\D/g,'');
      if(!name||digits.length<7||digits.length>15||knownPhones.has(digits)){skipped++;continue;}
      knownPhones.add(digits);
      const statuses=['New','Regular','Privilege Member','Package Customer','Inactive','Blocked'];
      state.customers.push({
        id:customerId(),name,phone,email:read('email'),alternateMobile:read('alternatemobile'),whatsapp:read('whatsapp'),
        status:statuses.includes(read('status'))?read('status'):'New',since:read('since')||dateISO(),
        birthday:read('birthday'),anniversary:read('anniversary'),address:read('address'),locality:read('locality'),
        city:read('city'),pincode:read('pincode'),gender:read('gender')||'Not specified',referralSource:read('referralsource'),
        referredBy:read('referredby'),hair:read('hair'),hairType:read('hairtype'),skinType:read('skintype'),
        allergies:read('allergies'),preferredProducts:read('preferredproducts'),preferredBeautician:read('preferredbeautician'),
        notes:read('notes'),specialInstructions:read('specialinstructions'),visits:0,spent:0,lastVisit:''
      });
      added++;
    }
    logActivity(`Imported ${added} clients from CSV`);
    if(persist(`${added} new client${added===1?'':'s'} imported${skipped?` · ${skipped} skipped`:''}`))render();
  };
  reader.readAsText(file); event.target.value='';
}
function parseCSV(text) {
  const rows=[];
  let row=[],value='',quoted=false;
  for(let index=0;index<text.length;index++){
    const char=text[index];
    if(quoted){
      if(char==='"'&&text[index+1]==='"'){value+='"';index++;}
      else if(char==='"')quoted=false;
      else value+=char;
    }else if(char==='"'&&value==='')quoted=true;
    else if(char===','){row.push(value);value='';}
    else if(char==='\n'||char==='\r'){
      if(char==='\r'&&text[index+1]==='\n')index++;
      row.push(value);value='';
      if(row.some((cell)=>cell.trim()))rows.push(row);
      row=[];
    }else value+=char;
  }
  if(quoted)throw new Error('A quoted cell is not closed.');
  if(value||row.length){row.push(value);if(row.some((cell)=>cell.trim()))rows.push(row);}
  return rows;
}
function billShareMessage(bill) {
  const customer=currentCustomer(bill.customer);
  const service=(bill.lineItems||[]).map((item)=>`${item.name}${Number(item.quantity||1)>1?` × ${Number(item.quantity)}`:''}`).join(', ')||bill.service||'your visit';
  return whatsappMessage('billShare',{customer:bill.customer,studio:state.settings.name||'Beau-Sense Studio',billId:bill.id,service,date:fmtDate(bill.date,{day:'numeric',month:'short',year:'numeric'}),total:currency(bill.total)});
}
function billPdfFile(bill) {
  const width=1240,height=1754,left=100,right=1140,bottom=1570;
  const settings={name:'Beau-Sense Studio',phone:'',branch:'',...state.settings};
  const canvasPages=[];
  const drawText=(context,value,x,y,font,color='#29332d',align='left')=>{
    context.font=font;context.fillStyle=color;context.textAlign=align;
    context.fillText(String(value??''),x,y);
    context.textAlign='left';
  };
  const wrapText=(context,value,maxWidth,font)=>{
    context.font=font;
    const words=String(value??'').split(/\s+/);
    const lines=[];
    let line='';
    for(const word of words){
      const next=line?`${line} ${word}`:word;
      if(line&&context.measureText(next).width>maxWidth){lines.push(line);line=word;}
      else line=next;
    }
    if(line)lines.push(line);
    return lines.length?lines:[''];
  };
  const drawRule=(context,y)=>{
    context.strokeStyle='#d9d4ca';context.lineWidth=2;context.beginPath();
    context.moveTo(left,y);context.lineTo(right,y);context.stroke();
  };
  const createPage=(continued=false)=>{
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d');
    if(!context)throw new Error('Could not create a canvas for the bill PDF.');
    context.fillStyle='#fff';context.fillRect(0,0,width,height);
    let y;
    if(continued){
      drawText(context,settings.name,left,105,'bold 40px Georgia, serif','#355a4d');
      drawText(context,`Bill ${bill.id} · continued`,left,160,'26px Arial');
      drawRule(context,190);y=250;
    }else{
      drawText(context,settings.name,left,110,'bold 48px Georgia, serif','#355a4d');
      drawText(context,[settings.branch,settings.phone].filter(Boolean).join(' · '),left,155,'22px Arial','#777');
      drawRule(context,190);
      drawText(context,'Service bill',left,265,'bold 42px Arial');
      drawText(context,`${bill.id} · ${fmtDate(bill.date,{month:'long',day:'numeric',year:'numeric'})}`,left,315,'24px Arial','#777');
      drawText(context,`Client: ${bill.customer}`,left,385,'26px Arial');
      drawRule(context,420);y=480;
    }
    return {canvas,context,y};
  };
  const drawSectionHeading=(label)=>{
    if(page.y+54>bottom){canvasPages.push(page);page=createPage(true);}
    drawText(page.context,label,left,page.y+30,'bold 25px Arial','#355a4d');
    page.y+=48;
  };
  let page=createPage();
  const items=bill.lineItems||[{type:'Service',name:bill.service,quantity:1,unitPrice:bill.subtotal??bill.total}];
  drawSectionHeading('Services & products');
  for(const item of items){
    const label=`${item.name} × ${Number(item.quantity||1)}`;
    const labelLines=wrapText(page.context,label,800,'27px Arial');
    const detail=`${item.type||'Service'} · ${currency(item.unitPrice)} each`;
    const rowHeight=labelLines.length*36+48;
    if(page.y+rowHeight>bottom){canvasPages.push(page);page=createPage(true);}
    labelLines.forEach((line,index)=>drawText(page.context,line,left,page.y+30+index*36,'27px Arial'));
    drawText(page.context,currency(Number(item.quantity||1)*Number(item.unitPrice||0)),right,page.y+30,'bold 27px Arial','#29332d','right');
    drawText(page.context,detail,left,page.y+30+labelLines.length*36,'20px Arial','#777');
    page.y+=rowHeight;
    drawRule(page.context,page.y);
    page.y+=10;
  }
  const discountRows=[
    ...(Number(bill.packageAdjustment||0)?[{label:'Package adjustment',amount:`− ${currency(bill.packageAdjustment)}`,subentry:true}]:[]),
    ...billDiscountBreakdown(bill).map((discount)=>({label:discount.label,amount:`− ${currency(discount.amount)}`,subentry:true})),
    ...(!Number(billDiscountTotal(bill))?[{label:'No discounts applied',amount:'',subentry:true}]:[]),
    {label:'Total discounts',amount:`${billDiscountTotal(bill)>0?'− ':''}${currency(billDiscountTotal(bill))}`,discountTotal:true}
  ];
  const summaryRows=[
    {label:'Subtotal',amount:currency(bill.subtotal??bill.total),subtotal:true},
    {section:'Discounts'},
    ...discountRows,
    {section:'Final calculation'},
    ...(Number(bill.tax||0)?[{label:`Tax (${Number(bill.taxPercent||0)}%)`,amount:currency(bill.tax)}]:[]),
    ...(Number(bill.roundOff||0)?[{label:'Round-off adjustment',amount:`− ${currency(bill.roundOff)}`}]:[]),
    {label:'Total',amount:currency(bill.total),total:true},
    {label:'Amount paid',amount:currency(bill.paid)},
    {label:'Balance due',amount:currency(bill.due)}
  ];
  for(const row of summaryRows){
    if(row.section){drawSectionHeading(row.section);continue;}
    const rowHeight=row.total?66:48;
    if(page.y+rowHeight>bottom){canvasPages.push(page);page=createPage(true);}
    if(row.total)drawRule(page.context,page.y+8);
    const y=page.y+(row.total?47:34);
    const x=row.subentry?left+24:left;
    drawText(page.context,row.label,x,y,row.total||row.discountTotal||row.subtotal?'bold 24px Arial':'24px Arial',row.total||row.discountTotal||row.subtotal?'#355a4d':'#29332d');
    drawText(page.context,row.amount,right,y,row.total||row.discountTotal||row.subtotal?'bold 24px Arial':'24px Arial',row.total||row.discountTotal||row.subtotal?'#355a4d':'#29332d','right');
    page.y+=rowHeight;
  }
  if(page.y+65>bottom){canvasPages.push(page);page=createPage(true);}
  drawText(page.context,'Thank you for visiting us. We look forward to welcoming you again!',left,page.y+45,'italic 23px Georgia, serif','#355a4d');
  canvasPages.push(page);
  for(const [index,entry] of canvasPages.entries()){
    drawRule(entry.context,height-105);
    drawText(entry.context,`Bill ${bill.id} · Page ${index+1} of ${canvasPages.length}`,right,height-65,'18px Arial','#777','right');
  }

  const encoder=new TextEncoder();
  const chunks=[];
  let byteLength=0;
  const append=(part)=>{
    const bytes=typeof part==='string'?encoder.encode(part):part;
    chunks.push(bytes);byteLength+=bytes.length;
  };
  const objects=[['<< /Type /Catalog /Pages 2 0 R >>']];
  const pageNumbers=canvasPages.map((_,index)=>3+index*3);
  objects.push([`<< /Type /Pages /Kids [${pageNumbers.map((number)=>`${number} 0 R`).join(' ')}] /Count ${canvasPages.length} >>`]);
  canvasPages.forEach((entry,index)=>{
    const pageNumber=3+index*3,imageNumber=pageNumber+1,contentNumber=pageNumber+2;
    objects.push([
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${imageNumber} 0 R >> >> /Contents ${contentNumber} 0 R >>`
    ]);
    const dataUrl=entry.canvas.toDataURL('image/jpeg',0.92);
    const encoded=dataUrl.split(',')[1];
    if(!encoded)throw new Error('Could not encode the bill PDF page.');
    const imageBytes=Uint8Array.from(atob(encoded),(character)=>character.charCodeAt(0));
    objects.push([`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`,imageBytes,'\nendstream']);
    const content=`q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ`;
    objects.push([`<< /Length ${encoder.encode(content).length} >>\nstream\n${content}\nendstream`]);
  });
  append('%PDF-1.4\n');
  const offsets=[];
  objects.forEach((parts,index)=>{
    offsets.push(byteLength);
    append(`${index+1} 0 obj\n`);
    parts.forEach(append);
    append('\nendobj\n');
  });
  const xrefOffset=byteLength;
  append(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`);
  offsets.forEach((offset)=>append(`${String(offset).padStart(10,'0')} 00000 n \n`));
  append(`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return new File(chunks,`${String(bill.id||'bill').replace(/[^a-zA-Z0-9_-]/g,'-')}.pdf`,{type:'application/pdf'});
}
function downloadBillPdf(file) {
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;link.download=file.name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function shareBill(bill) {
  const customer=currentCustomer(bill.customer);
  const phone=customer?.whatsapp||customer?.phone||bill.mobile;
  if(!String(phone||'').replace(/\D/g,''))return toast('Add the client’s mobile number before sharing this bill.');
  let file;
  try{
    file=billPdfFile(bill);
  }catch(error){
    console.error(`Could not create PDF for bill ${bill.id}.`,error);
    return toast('Could not create the bill PDF. Please use Print bill and save it as a PDF.');
  }
  const message=billShareMessage(bill);
  if(navigator.canShare?.({files:[file]})){
    try{
      await navigator.share({files:[file],title:`Bill ${bill.id}`,text:message});
      return;
    }catch(error){
      if(error?.name==='AbortError')return;
      console.error(`Could not share PDF for bill ${bill.id}.`,error);
    }
  }
  downloadBillPdf(file);
  const url=whatsappUrl(phone,message);
  if(url==='#')return toast('Bill PDF downloaded, but the client’s WhatsApp number is invalid.');
  window.open(url,'_blank','noopener');
  toast('Bill PDF downloaded. Attach it to the WhatsApp draft before sending.');
}
function printBill(id,format='a4',targetWindow=null) {
  const savedBill=state.bills.find((item)=>item.id===id); if(!savedBill) return;
  const bill=savedBill;
  const popup=targetWindow||window.open('','_blank','width=620,height=760'); if(!popup) return toast('Allow pop-ups to print this bill.');
  const settings={name:'Beau-Sense Studio',phone:'',branch:'',...state.settings};
  const lines=(bill.lineItems||[{type:'Service',name:bill.service,quantity:1,unitPrice:bill.subtotal??bill.total}]).map((item)=>`<div class="row"><span>${esc(item.name)} × ${Number(item.quantity||1)}<small>${esc(item.type)} · ${currency(item.unitPrice)} each${Number(item.discountAmount||0)>0?` · − ${currency(item.discountAmount)} discount`:''}</small></span><strong>${currency(Number(item.quantity||1)*Number(item.unitPrice||0))}</strong></div>`).join('');
  const discountRows=[
    ...(Number(bill.packageAdjustment||0)?[{label:'Package adjustment',amount:bill.packageAdjustment}]:[]),
    ...billDiscountBreakdown(bill).map((discount)=>({label:discount.label,amount:discount.amount}))
  ];
  const payments=(bill.paymentSplits||[]).map((item)=>`${esc(item.mode)} ${currency(item.amount)}`).join(' · ')||`${esc(bill.paymentMode||'Payment')} · ${currency(bill.paid)}`;
  const paper=format==='thermal'?'@page{size:80mm auto;margin:4mm}body{max-width:72mm;padding:4mm;font-size:12px}.brand{font-size:22px}.row{padding:5px 0}.total{font-size:16px}':'@page{size:A4;margin:18mm}body{max-width:520px;padding:24px;font-size:14px}.row{padding:9px 0}.total{font-size:20px}';
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(bill.id)} · ${esc(settings.name)}</title><style>body{font-family:Arial,sans-serif;color:#29332d;margin:auto}.brand{font:28px Georgia,serif;color:#355a4d}.muted,small{color:#777}.section-title{font-size:14px;margin:18px 0 4px;padding-bottom:5px;border-bottom:1px solid #aaa;color:#355a4d}.row{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #ddd}.row>span{display:flex;flex-direction:column}.subtotal{font-weight:bold}.subrow{padding-left:14px;border-bottom:0;color:#51665a}.discount-total{font-weight:bold;border-top:1px solid #aaa}.total{font-weight:bold;border-top:2px solid #29332d}.thanks{text-align:center;margin-top:34px;color:#355a4d}@media print{body{print-color-adjust:exact}}${paper}</style></head><body><div class="brand">${esc(settings.name)}</div><p class="muted">${esc(settings.branch||'')} · ${esc(settings.phone||'')}</p><hr><h2>Service bill${bill.cancelled?' · CANCELLED':''}</h2><p>${esc(bill.id)} · ${fmtDate(bill.date,{month:'long',day:'numeric',year:'numeric'})}</p><p><strong>Client:</strong> ${esc(bill.customer)} · ${esc(bill.mobile||currentCustomer(bill.customer)?.phone||'')}</p><h3 class="section-title">Services &amp; products</h3>${lines}<div class="row subtotal"><span>Subtotal</span><strong>${currency(bill.subtotal??bill.total)}</strong></div><h3 class="section-title">Discounts</h3>${discountRows.map((discount)=>`<div class="row subrow"><span>${esc(discount.label)}</span><strong>− ${currency(discount.amount)}</strong></div>`).join('')||'<div class="row subrow"><span>No discounts applied</span><strong>—</strong></div>'}<div class="row discount-total"><span>Total discounts</span><strong>${billDiscountTotal(bill)>0?'− ':''}${currency(billDiscountTotal(bill))}</strong></div><h3 class="section-title">Final calculation</h3>${Number(bill.tax||0)?`<div class="row"><span>Tax (${Number(bill.taxPercent||0)}%)</span><strong>${currency(bill.tax)}</strong></div>`:''}${Number(bill.roundOff||0)?`<div class="row"><span>Round-off adjustment</span><strong>− ${currency(bill.roundOff)}</strong></div>`:''}<div class="row total"><span>Total</span><strong>${currency(bill.total)}</strong></div><div class="row"><span>Payments · ${payments}</span><strong>${currency(bill.paid)}</strong></div><div class="row"><span>Balance due</span><strong>${currency(bill.due)}</strong></div>${bill.notes?`<p><strong>Note:</strong> ${esc(bill.notes)}</p>`:''}<p class="thanks">Thank you for making us part of your day.</p><script>window.print()<\/script></body></html>`);
  popup.document.close();
}
document.querySelector('#navigation').addEventListener('click',(event)=>{const item=event.target.closest('[data-page]');if(item)navigate(item.dataset.page);});
let lastWorkspaceDate=dateISO();
setInterval(()=>{
  const currentDate=dateISO();
  if(currentDate===lastWorkspaceDate)return;
  const previousDate=lastWorkspaceDate;
  lastWorkspaceDate=currentDate;
  today=new Date();
  if(activeDate===previousDate)activeDate=currentDate;
  if(!document.querySelector('#appShell').hidden) {
    if(document.querySelector('#modalRoot').children.length)renderNotifications();
    else render();
  }
},60000);
document.addEventListener('click',(event)=>{
  const row=event.target.closest('.data-table tbody tr.table-row-clickable');
  if(!row||row.hasAttribute('data-customer')||event.target.closest('button,a,input,select,textarea,[role="button"]'))return;
  openTableRowDialog(row);
});
document.addEventListener('keydown',(event)=>{
  if(event.key!=='Enter'&&event.key!==' ')return;
  const row=event.target.closest('.data-table tbody tr.table-row-clickable');
  if(!row||event.target.closest('button,a,input,select,textarea,[role="button"]'))return;
  event.preventDefault();
  if(row.hasAttribute('data-customer'))showProfile(row.dataset.customer);
  else openTableRowDialog(row);
});
document.querySelector('#mobileMenu').addEventListener('click',()=>document.querySelector('#sidebar').classList.toggle('open'));
const appShell=document.querySelector('#appShell');
const sidebarToggle=document.querySelector('#sidebarToggle');
function setSidebarCollapsed(collapsed){
  appShell.classList.toggle('sidebar-collapsed',collapsed);
  sidebarToggle.setAttribute('aria-expanded',String(!collapsed));
  sidebarToggle.setAttribute('aria-label',collapsed?'Expand navigation':'Collapse navigation');
  sidebarToggle.title=collapsed?'Expand navigation':'Collapse navigation';
  sidebarToggle.textContent=collapsed?'›':'‹';
}
try{setSidebarCollapsed(localStorage.getItem('maison-sidebar-collapsed')==='true');}
catch(error){console.error('Could not restore the sidebar preference.',error);setSidebarCollapsed(false);}
sidebarToggle.addEventListener('click',()=>{
  const collapsed=!appShell.classList.contains('sidebar-collapsed');
  setSidebarCollapsed(collapsed);
  try{localStorage.setItem('maison-sidebar-collapsed',String(collapsed));}
  catch(error){console.error('Could not save the sidebar preference.',error);}
});
const notificationButton=document.querySelector('#notificationButton');
const notificationPanel=document.querySelector('#notificationPanel');
function closeNotificationPanel({markRead=true}={}) {
  const wasOpen=!notificationPanel.hidden;
  notificationPanel.hidden=true;
  notificationButton.setAttribute('aria-expanded','false');
  if(wasOpen&&markRead)markNotificationsRead(shownNotificationIds);
}
notificationButton.addEventListener('click',()=>{
  if(!notificationPanel.hidden)return closeNotificationPanel();
  notificationPanel.hidden=false;
  notificationButton.setAttribute('aria-expanded','true');
});
document.querySelector('#notificationPanel').addEventListener('click',(event)=>{
  if(event.target.closest('#notificationViewAll')){
    closeNotificationPanel();
    navigate('reminders');
    return;
  }
  const notification=event.target.closest('[data-notification-reminder]');
  if(notification){
    const item=getReminderItems().find((reminder)=>reminder.id===notification.dataset.notificationReminder);
    if(item){
      closeNotificationPanel({markRead:false});
      markNotificationsRead([item.id]);
      showNotificationDialog(item);
    }
  }
});
document.addEventListener('click',(event)=>{
  if(!event.target.closest('.notification-area'))closeNotificationPanel();
});
document.querySelector('#userProfile').addEventListener('click',()=>roleCanAccessPage('settings')?navigate('settings'):signOut());
document.querySelector('#globalSearchForm').addEventListener('submit',globalSearch);
document.addEventListener('click',(event)=>{
  const button=event.target.closest('[data-search-button]');
  if(!button)return;
  button.closest('.search-control').querySelector('input').dispatchEvent(new Event('input',{bubbles:true}));
});
document.querySelector('#branchSelector').addEventListener('change',async(event)=>{
  const next=event.target.value;
  if(!next||next===activeBranchId)return;
  await saveQueue;
  activeBranchId=next;
  await mountWorkspace(undefined,'');
});
document.addEventListener('keydown',(event)=>{
  if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();document.querySelector('#globalSearch').focus();}
  if(event.key==='Escape'){
    closeNotificationPanel();
    document.querySelector('#modalRoot .modal-close')?.click();
  }
});
startApp();

/* Glitter ambience */
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#ffd7e6', '#ffe9b0', '#ffffff', '#f5a3c0', '#d6a24f'];
  const layer = document.createElement('div');
  layer.id = 'glitterLayer';
  document.body.appendChild(layer);
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 28; i++) {
    const g = document.createElement('i');
    g.className = 'glitter';
    g.style.cssText = `left:${rnd(0, 100)}%;top:${rnd(0, 100)}%;--s:${rnd(6, 14)}px;--c:${colors[i % colors.length]};--d:${rnd(2.5, 5)}s;--dl:${rnd(0, 5)}s`;
    layer.appendChild(g);
  }
  document.addEventListener('pointerdown', (e) => {
    for (let i = 0; i < 10; i++) {
      const g = document.createElement('i');
      g.className = 'glitter burst';
      const a = rnd(0, Math.PI * 2), r = rnd(30, 70);
      g.style.cssText = `--x:${e.clientX}px;--y:${e.clientY}px;--s:${rnd(6, 12)}px;--c:${colors[i % colors.length]};--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px`;
      layer.appendChild(g);
      setTimeout(() => g.remove(), 950);
    }
  }, { passive: true });
})();
