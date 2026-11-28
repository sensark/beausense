import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function loadBillingHelpers() {
  const source = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const start = source.indexOf('function roundCurrencyAmount(');
  const end = source.indexOf('function openBillForm(');
  const printStart = source.indexOf('function printBill(');
  const printEnd = source.indexOf("document.querySelector('#navigation')", printStart);
  const showStart = source.indexOf('function showBill(');
  const showEnd = source.indexOf('function openPaymentForm(', showStart);
  assert.ok(start !== -1 && end !== -1, 'Expected billing calculation helpers in app.js');
  assert.ok(printStart !== -1 && printEnd !== -1, 'Expected printBill in app.js');
  assert.ok(showStart !== -1 && showEnd !== -1, 'Expected showBill in app.js');

  let lastWrittenHtml = '';
  const modalRoot = {
    innerHTML: '',
    querySelector: () => ({ addEventListener: () => {}, prepend: () => {}, append: () => {} }),
    querySelectorAll: () => []
  };
  const context = {
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    Date,
    esc: (value) => String(value ?? ''),
    currency: (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`,
    fmtDate: (value) => String(value ?? ''),
    currentCustomer: (name) => ({ name, phone: '9876543210' }),
    matchesSegment: () => true,
    servicesNeedHairLength: (services) => services.some((name) => context.state.services.find((s) => s.name === name)?.priceType !== 'Fixed'),
    statusClass: (status) => String(status).toLowerCase(),
    document: {
      querySelector: (selector) => (selector === '#modalRoot' ? modalRoot : null),
      createElement: () => ({ className: '', type: '', textContent: '', addEventListener: () => {} })
    },
    window: {
      open: () => ({
        document: {
          write: (html) => { lastWrittenHtml = html; },
          close: () => {}
        }
      })
    },
    toast: () => {},
    closeModal: () => {},
    openPaymentForm: () => {},
    openRefundForm: () => {},
    shareBill: () => {},
    state: {
      settings: { name: 'Beau-Sense Studio', branch: 'Main', phone: '9876543210' },
      services: [
        { id: 'SV-1', name: 'Haircut', priceType: 'Fixed', fixedPrice: 499, taxPercent: 0, discountAllowed: true },
        { id: 'SV-2', name: 'Hair Spa', priceType: 'Hair length', short: 700, medium: 850, long: 1000, extraLong: 1200, taxPercent: 0, discountAllowed: true }
      ],
      products: [
        { id: 'PR-1', name: 'Serum', price: 350, stock: 5, category: 'Retail' }
      ],
      offers: [
        { id: 'OF-1', name: 'Festive 10%', status: 'Active', discountType: 'Percent (%)', discountValue: 10, applicableCustomer: 'All customers', applicableServices: [] }
      ],
      packageMasters: [],
      bills: [],
      paymentHistory: []
    }
  };

  vm.createContext(context);
  const snippet = [
    source.slice(start, end),
    source.slice(showStart, showEnd),
    source.slice(printStart, printEnd)
  ].join('\n');
  vm.runInContext(snippet, context);
  return { context, modalRoot, getLastPrintedHtml: () => lastWrittenHtml };
}

test('calculateBillBreakup floors total to earlier full number and records roundOff adjustment', () => {
  const { context } = loadBillingHelpers();
  const calc = context.calculateBillBreakup(
    {
      customer: 'Asha',
      hair: '',
      product: 'No product',
      quantity: '1',
      membership: 'No membership or package',
      redeemPackage: 'No',
      membershipDiscount: '0',
      offer: 'No offer',
      discount: '0',
      discountType: 'Flat (₹)',
      taxPercent: '18',
      paymentMode: 'UPI',
      paid: '588',
      date: '2026-11-28'
    },
    ['Haircut'],
    []
  );

  assert.equal(calc.error, '');
  assert.equal(calc.subtotal, 499);
  assert.equal(calc.tax, 89.82);
  assert.equal(calc.rawTotal, 588.82);
  assert.equal(calc.total, 588);
  assert.equal(calc.roundOff, 0.82);
  assert.equal(calc.paid, 588);
  assert.equal(calc.due, 0);
});

test('calculateBillBreakup includes discounts and floors 0.99 fractional totals down', () => {
  const { context } = loadBillingHelpers();
  const calc = context.calculateBillBreakup(
    {
      customer: 'Asha',
      hair: 'Medium',
      product: 'No product',
      quantity: '1',
      membership: 'No membership or package',
      redeemPackage: 'No',
      membershipDiscount: '15',
      offer: 'No offer',
      discount: '22.51',
      discountType: 'Flat (₹)',
      taxPercent: '0',
      paymentMode: 'Cash',
      paid: '699',
      date: '2026-11-28'
    },
    ['Hair Spa'],
    []
  );

  // 850 - 15% (127.5) - 22.51 = 699.99 -> floor 699, roundOff 0.99
  assert.equal(calc.error, '');
  assert.equal(calc.subtotal, 850);
  assert.equal(calc.membershipAmount, 127.5);
  assert.equal(calc.otherDiscount, 22.51);
  assert.equal(calc.discount, 150.01);
  assert.equal(calc.rawTotal, 699.99);
  assert.equal(calc.total, 699);
  assert.equal(calc.roundOff, 0.99);
  assert.equal(calc.due, 0);
});

test('calculateBillBreakup avoids floating-point false floor on exact integer totals', () => {
  const { context } = loadBillingHelpers();
  context.state.services.push({ id: 'SV-3', name: 'Clean Up', priceType: 'Fixed', fixedPrice: 100, discountAllowed: true });
  const calc = context.calculateBillBreakup(
    {
      customer: 'Asha',
      hair: '',
      product: 'No product',
      quantity: '1',
      membership: 'No membership or package',
      redeemPackage: 'No',
      membershipDiscount: '0',
      offer: 'No offer',
      discount: '0',
      discountType: 'Flat (₹)',
      taxPercent: '18',
      paymentMode: 'UPI',
      paid: '118',
      date: '2026-11-28'
    },
    ['Clean Up'],
    []
  );

  assert.equal(calc.rawTotal, 118);
  assert.equal(calc.total, 118);
  assert.equal(calc.roundOff, 0);
});

test('printBill and showBill include round-off adjustment when present', () => {
  const { context, modalRoot, getLastPrintedHtml } = loadBillingHelpers();
  context.state.bills.push({
    id: 'MSB-1001',
    date: '2026-11-28',
    customer: 'Asha',
    service: 'Haircut',
    lineItems: [{ type: 'Service', name: 'Haircut', quantity: 1, unitPrice: 499 }],
    subtotal: 499,
    packageAdjustment: 0,
    discount: 0,
    taxPercent: 18,
    tax: 89.82,
    roundOff: 0.82,
    total: 588,
    paid: 588,
    due: 0,
    paymentMode: 'UPI',
    paymentSplits: [{ mode: 'UPI', amount: 588 }],
    paymentHistory: [{ mode: 'UPI', amount: 588, date: '2026-11-28' }],
    refunds: [],
    cancelled: false
  });

  context.printBill('MSB-1001');
  const printed = getLastPrintedHtml();
  assert.match(printed, /Round-off adjustment/);
  assert.match(printed, /− ₹0\.82/);
  assert.match(printed, /<span>Total<\/span><strong>₹588<\/strong>/);

  context.showBill('MSB-1001');
  assert.match(modalRoot.innerHTML, /Bill breakup/);
  assert.match(modalRoot.innerHTML, /Round-off adjustment/);
  assert.match(modalRoot.innerHTML, /− ₹0\.82/);
});

test('bill details and receipts do not subtract a package adjustment twice', () => {
  const { context, modalRoot, getLastPrintedHtml } = loadBillingHelpers();
  context.state.bills.push({
    id: 'B-PACKAGE', date: '2026-11-28', customer: 'Asha', service: 'Haircut',
    lineItems: [{ type: 'Service', name: 'Haircut', quantity: 1, unitPrice: 499 }],
    subtotal: 499, packageAdjustment: 100, discount: 150, tax: 0,
    total: 349, paid: 0, due: 349, paymentMode: 'Credit', refunds: []
  });
  context.printBill('B-PACKAGE');
  assert.match(getLastPrintedHtml(), /Package adjustment<\/span><strong>− ₹100/);
  assert.match(getLastPrintedHtml(), /Discounts<\/span><strong>− ₹50/);
  context.showBill('B-PACKAGE');
  assert.match(modalRoot.innerHTML, /Discounts<\/strong><\/div><strong>− ₹50/);
  assert.equal(context.state.bills[0].discount, 150);
});
