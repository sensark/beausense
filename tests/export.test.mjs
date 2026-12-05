import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadExportHelpers() {
  const source = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const start = source.indexOf('const EXPORT_MODULES = [');
  const end = source.indexOf('function csvCell(', start);
  const rolesStart = source.indexOf('function teamMemberRoles(');
  const rolesEnd = source.indexOf('function renderEngagement(', rolesStart);
  assert.ok(start !== -1 && end !== -1 && rolesStart !== -1 && rolesEnd > rolesStart, 'Expected export and team role helpers in app.js');

  const context = {
    Math,
    Number,
    String,
    Array,
    Object,
    Date,
    dateISO: () => '2026-11-28',
    activeReportMonth: '2026-11',
    currentCustomer: (name) => context.state.customers.find((c) => c.name === name),
    matchesSegment: () => true,
    getReportData: () => ({
      sales: 0, bills: [], averageBill: 0, payments: { cash: 0, upi: 0, card: 0, other: 0, credit: 0 },
      totalCollections: 0, discounts: 0, refunds: 0, expenses: 0, approxSurplus: 0,
      newCustomers: 0, repeatCustomers: 0, packageSales: [], membershipSales: [],
      customerOutstanding: 0, supplierOutstanding: 0, serviceRows: [], staffRows: []
    }),
    document: { querySelector: () => null },
    download: () => {},
    toast: () => {},
    state: {
      customers: [
        { id: 'MS-1', name: 'Riya', phone: '98300', email: 'r@test', status: 'Regular', locality: 'South', since: '2026-11-01', visits: 2, spent: 2500 },
        { id: 'MS-2', name: 'Meera', phone: '98310', email: 'm@test', status: 'New', locality: 'North', since: '2026-11-25', visits: 1, spent: 1000 }
      ],
      appointments: [
        { id: 'AP-1', date: '2026-11-10', time: '11:00', customer: 'Riya', services: ['Haircut'], staff: 'Ananya', status: 'Completed', amount: 500 },
        { id: 'AP-2', date: '2026-11-27', time: '14:00', customer: 'Meera', services: ['Facial'], staff: 'Ananya', status: 'Booked', amount: 1200 }
      ],
      bills: [
        { id: 'MSB-1001', date: '2026-11-10', customer: 'Riya', service: 'Haircut', subtotal: 500, discount: 0, tax: 0, roundOff: 0, total: 500, paid: 500, due: 0, paymentMode: 'UPI', cancelled: false },
        { id: 'MSB-1002', date: '2026-11-26', customer: 'Meera', service: 'Facial', subtotal: 1200, discount: 100, tax: 55.5, roundOff: 0.5, total: 1155, paid: 1155, due: 0, paymentMode: 'Cash', cancelled: false }
      ],
      products: [
        { id: 'PR-1', name: 'Serum', brand: 'Loreal', category: 'Retail', unit: 'bottle', openingStock: 10, purchased: 5, usedSold: 3, stock: 12, minimum: 3, cost: 200, price: 450, expiry: '2027-06-01' }
      ],
      purchases: [],
      expenses: [
        { date: '2026-11-20', label: 'Tea & coffee', category: 'Pantry', mode: 'Cash', amount: 300 }
      ],
      memberships: [],
      services: [],
      suppliers: [],
      staff: []
    }
  };

  vm.createContext(context);
  vm.runInContext(`${source.slice(rolesStart, rolesEnd)}\n${source.slice(start, end)}`, context);
  return context;
}

test('buildExportCsv filters dated modules by time frame and exports full inventory', () => {
  const context = loadExportHelpers();

  const recentBills = context.buildExportCsv('bills', { fromDate: '2026-11-20', toDate: '2026-11-28' });
  assert.equal(recentBills.count, 1);
  assert.equal(recentBills.rows[0][0], 'MSB-1002');
  assert.equal(recentBills.rows[0][7], 0.5); // roundOff column
  assert.equal(recentBills.rows[0][8], 1155); // total column
  assert.equal(recentBills.filename, 'bills-2026-11-20-to-2026-11-28.csv');

  const allAppointments = context.buildExportCsv('appointments');
  assert.equal(allAppointments.count, 2);

  const novMidAppointments = context.buildExportCsv('appointments', { fromDate: '2026-11-01', toDate: '2026-11-15' });
  assert.equal(novMidAppointments.count, 1);
  assert.equal(novMidAppointments.rows[0][0], 'AP-1');

  const recentCustomers = context.buildExportCsv('customers', { fromDate: '2026-11-20', toDate: '2026-11-28' });
  assert.equal(recentCustomers.count, 1);
  assert.equal(recentCustomers.rows[0][1], 'Meera');

  const inventory = context.buildExportCsv('inventory', { fromDate: '2026-11-20', toDate: '2026-11-28' });
  assert.equal(inventory.count, 1);
  assert.equal(inventory.rows[0][1], 'Serum');

  context.state.memberships.push({id:'M1',expiry:'2026-11-25'});
  assert.equal(context.buildExportCsv('memberships',{fromDate:'2026-11-20',toDate:'2026-11-28'}).count,0);
  assert.equal(context.buildExportCsv('memberships').count,1);
});

test('staff exports include every role from the roles array',()=>{
  const context=loadExportHelpers();
  context.state.staff=[
    {name:'Sana',roles:['Hair stylist','Makeup artist']},
    {name:'Nisha',roles:['Nail artist']}
  ];

  const staffExport=context.buildExportCsv('staff');
  assert.equal(staffExport.rows[0][1],'Hair stylist, Makeup artist');
  assert.equal(staffExport.rows[1][1],'Nail artist');
});
