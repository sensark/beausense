import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { File } from 'node:buffer';

function loadBillingHelpers() {
  const source = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const start = source.indexOf('function roundCurrencyAmount(');
  const end = source.indexOf('function openBillForm(');
  const shareStart = source.indexOf('function billShareMessage(');
  const printStart = source.indexOf('function printBill(');
  const printEnd = source.indexOf("document.querySelector('#navigation')", printStart);
  const showStart = source.indexOf('function showBill(');
  const showEnd = source.indexOf('function openExpenseForm(', showStart);
  const consumeStart = source.indexOf('function consumeProductBatches(');
  const consumeEnd = source.indexOf('function openStockForm(', consumeStart);
  assert.ok(start !== -1 && end !== -1, 'Expected billing calculation helpers in app.js');
  assert.ok(shareStart !== -1 && printStart !== -1 && printEnd !== -1, 'Expected bill sharing and printing in app.js');
  assert.ok(showStart !== -1 && showEnd !== -1, 'Expected showBill in app.js');
  assert.ok(consumeStart !== -1 && consumeEnd !== -1, 'Expected product batch helpers in app.js');

  let lastWrittenHtml = '';
  const openedUrls = [];
  const modalActions = [];
  const forms = [];
  const downloadedFiles = [];
  const downloadLinks = [];
  const canvasContext = {
    fillRect: () => {},
    fillText: () => {},
    measureText: (text) => ({ width: String(text).length * 12 }),
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {}
  };
  const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/AKf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AKf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AKf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Al//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IX//2Q==';
  const createElement = (tag) => {
    if(tag==='canvas')return {width:0,height:0,getContext:()=>canvasContext,toDataURL:()=>tinyJpeg};
    if(tag==='a'){
      const link={href:'',download:'',click(){downloadLinks.push({href:this.href,download:this.download});}};
      return link;
    }
    return {className:'',type:'',textContent:'',addEventListener:()=>{}};
  };
  const modalRoot = {
    innerHTML: '',
    querySelector: (selector) => selector === '.modal-footer'
      ? { prepend: (button) => modalActions.unshift(button), append: (button) => modalActions.push(button) }
      : { addEventListener: () => {}, prepend: () => {}, append: () => {} },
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
    dateISO: () => '2026-11-28',
    esc: (value) => String(value ?? ''),
    currency: (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`,
    fmtDate: (value) => String(value ?? ''),
    currentCustomer: (name) => ({ name, phone: '9876543210' }),
    whatsappUrl: (phone, message) => phone ? `https://wa.me/${String(phone).replace(/\D/g, '')}?text=${encodeURIComponent(message)}` : '#',
    whatsappMessage: (key, values) => `${key}: Hello ${values.customer}, thank you for visiting ${values.studio}! Your bill ${values.billId} for ${values.service} on ${values.date} comes to ${values.total}. I’ve attached the bill PDF for your reference. We hope you enjoyed your visit and look forward to welcoming you again!`,
    matchesSegment: () => true,
    servicesNeedHairLength: (services) => services.some((name) => context.state.services.find((s) => s.name === name)?.priceType !== 'Fixed'),
    statusClass: (status) => String(status).toLowerCase(),
    document: {
      querySelector: (selector) => (selector === '#modalRoot' ? modalRoot : null),
      createElement
    },
    navigator: { canShare: () => false, share: async () => {} },
    File,
    TextEncoder,
    Uint8Array,
    atob,
    URL: {
      createObjectURL: (file) => { downloadedFiles.push(file); return 'blob:bill'; },
      revokeObjectURL: () => {}
    },
    setTimeout: (callback) => callback(),
    window: {
      open: (url) => {
        if (String(url).startsWith('https://wa.me/')) openedUrls.push(url);
        return ({
        document: {
          write: (html) => { lastWrittenHtml = html; },
          close: () => {}
        }
        });
      }
    },
    toast: () => {},
    closeModal: () => {},
    render: () => {},
    persist: () => true,
    logActivity: () => {},
    showFormError: () => {},
    field: (label, name) => `<input name="${name}" aria-label="${label}">`,
    modalForm: (...args) => forms.push(args),
    activeUser: { email: 'owner@example.test' },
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
      customers: [],
      memberships: [],
      packageRedemptions: [],
      stockMovements: [],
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
    source.slice(shareStart, printStart),
    source.slice(printStart, printEnd),
    source.slice(consumeStart, consumeEnd)
  ].join('\n');
  vm.runInContext(snippet, context);
  return { context, modalRoot, modalActions, forms, openedUrls, downloadedFiles, downloadLinks, getLastPrintedHtml: () => lastWrittenHtml };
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

test('product-only bills include the retail price and apply discounts to the product subtotal', () => {
  const { context, modalRoot, getLastPrintedHtml } = loadBillingHelpers();
  const calc = context.calculateBillBreakup(
    {
      customer: 'Asha',
      product: 'Serum (5 in stock)',
      quantity: '2',
      membership: 'No membership or package',
      redeemPackage: 'No',
      membershipDiscount: '0',
      offer: 'No offer',
      discount: '50',
      discountType: 'Flat (₹)',
      taxPercent: '0',
      paymentMode: 'Cash',
      paid: '650',
      date: '2026-11-28'
    },
    [],
    []
  );

  assert.equal(calc.error, '');
  assert.equal(calc.lineItems[0].unitPrice, 350);
  assert.equal(calc.subtotal, 700);
  assert.equal(calc.otherDiscount, 50);
  assert.equal(calc.total, 650);

  context.state.bills.push({
    id: 'B-PRODUCT', date: '2026-11-28', customer: 'Asha', service: 'Serum',
    lineItems: calc.lineItems, subtotal: calc.subtotal, discount: calc.discount,
    otherDiscount: calc.otherDiscount, tax: 0, total: calc.total, paid: 650, due: 0,
    paymentMode: 'Cash', refunds: []
  });
  context.showBill('B-PRODUCT');
  assert.match(modalRoot.innerHTML, /Serum · 2/);
  assert.match(modalRoot.innerHTML, /₹350 each/);
  assert.match(modalRoot.innerHTML, /Total discounts<\/strong><\/div><strong>− ₹50/);
  context.printBill('B-PRODUCT');
  assert.match(getLastPrintedHtml(), /Serum × 2/);
  assert.match(getLastPrintedHtml(), /Total discounts<\/span><strong>− ₹50/);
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

test('bill details and receipts show the manual discount as its own breakup row', () => {
  const { context, modalRoot, getLastPrintedHtml } = loadBillingHelpers();
  context.state.bills.push({
    id: 'B-DISCOUNT', date: '2026-11-28', customer: 'Asha', service: 'Haircut',
    lineItems: [{ type: 'Service', name: 'Haircut', quantity: 1, unitPrice: 499 }],
    subtotal: 499, packageAdjustment: 0, membershipDiscount: 0, offerDiscount: 0,
    otherDiscount: 50, discount: 50, tax: 0, total: 449, paid: 0, due: 449,
    paymentMode: 'Credit', refunds: []
  });

  context.printBill('B-DISCOUNT');
  assert.match(getLastPrintedHtml(), /Other discount<\/span><strong>− ₹50/);
  context.showBill('B-DISCOUNT');
  assert.match(modalRoot.innerHTML, /Other discount<\/strong><\/div><strong>− ₹50/);
  assert.match(modalRoot.innerHTML, /Total discounts<\/strong><\/div><strong>− ₹50/);
});

test('legacy bills still show discount remainder when otherDiscount is zero', () => {
  const { context, modalRoot, getLastPrintedHtml } = loadBillingHelpers();
  context.state.bills.push({
    id: 'B-LEGACY-DISCOUNT', date: '2026-11-28', customer: 'Asha', service: 'Haircut',
    lineItems: [{ type: 'Service', name: 'Haircut', quantity: 1, unitPrice: 499 }],
    subtotal: 499, discount: 50, otherDiscount: 0, tax: 0, total: 449, paid: 0, due: 449,
    paymentMode: 'Credit', refunds: []
  });

  context.showBill('B-LEGACY-DISCOUNT');
  assert.match(modalRoot.innerHTML, /<strong>Discounts<\/strong><\/div><strong>− ₹50/);
  assert.match(modalRoot.innerHTML, /Total discounts<\/strong><\/div><strong>− ₹50/);
  context.printBill('B-LEGACY-DISCOUNT');
  assert.match(getLastPrintedHtml(), /<span>Total discounts<\/span><strong>− ₹50/);
});

test('bill details expose edit and cancel actions but no refund action for a due bill', () => {
  const { context, modalRoot, forms } = loadBillingHelpers();
  context.state.bills.push({
    id: 'B-DUE', date: '2026-11-28', customer: 'Asha', service: 'Haircut',
    subtotal: 499, total: 499, paid: 100, due: 399, paymentMode: 'Cash', refunds: []
  });

  context.showBill('B-DUE');
  assert.match(modalRoot.innerHTML, /data-bill-modal-edit="B-DUE"/);
  assert.match(modalRoot.innerHTML, /data-bill-modal-cancel="B-DUE"/);
  assert.doesNotMatch(modalRoot.innerHTML, /data-bill-modal-refund="B-DUE"/);
  context.openRefundForm(context.state.bills[0]);
  assert.equal(forms.length, 0);
});

test('bill editing updates client details and recalculates the original bill', () => {
  const { context, forms } = loadBillingHelpers();
  const payment = { id: 'PAY-1', amount: 200, date: '2026-11-28', mode: 'UPI' };
  const bill = {
    id: 'B-EDIT', date: '2026-11-28', dueDate: '', customer: 'Asha', mobile: '9876543210',
    staff: 'Sana', notes: '', total: 499, subtotal: 499, paid: 200, due: 299,
    lineItems: [{ type: 'Service', name: 'Haircut', quantity: 1, unitPrice: 499 }],
    paymentHistory: [payment], refunds: []
  };

  context.openBillEditForm(bill);
  const onSubmit = forms[0][4];
  onSubmit({
    customer: 'Bela', mobile: '9999999999', date: '2026-11-29',
    dueDate: '2026-12-10', staff: 'Nisha', notes: 'Updated service note',
    lineKeys: '0', lineType_0: 'Service', lineName_0: 'Haircut', lineQuantity_0: '1', linePrice_0: '599',
    packageAdjustment: '0', membershipDiscount: '0', offerDiscount: '0', offerName: '',
    discountInput: '0', discountType: 'Flat (₹)', taxPercent: '0',
    packageMember: 'No package session', packageService: '',
    paymentKeys: '0', paymentId_0: 'PAY-1', paymentAmount_0: '200', paymentMode_0: 'UPI',
    paymentDate_0: '2026-11-28', paymentNote_0: '', refundKeys: ''
  });

  assert.equal(bill.customer, 'Bela');
  assert.equal(bill.mobile, '9999999999');
  assert.equal(bill.date, '2026-11-29');
  assert.equal(bill.dueDate, '2026-12-10');
  assert.equal(bill.staff, 'Nisha');
  assert.equal(bill.notes, 'Updated service note');
  assert.equal(bill.lineItems[0].unitPrice, 599);
  assert.equal(bill.total, 599);
  assert.equal(bill.paymentHistory[0].id, payment.id);
  assert.equal(bill.due, 399);
});

test('bill editing updates payment and refund history and recalculates the remaining due', () => {
  const { context, forms } = loadBillingHelpers();
  const bill = {
    id: 'B-HISTORY', date: '2026-11-28', customer: 'Asha', total: 499, subtotal: 499,
    paid: 200, due: 299, lineItems: [{ type: 'Service', name: 'Haircut', quantity: 1, unitPrice: 499 }],
    paymentHistory: [{ id: 'PAY-HISTORY', mode: 'UPI', amount: 200, date: '2026-11-28' }], refunds: []
  };
  context.openBillEditForm(bill);
  forms[0][4]({
    customer: 'Asha', mobile: '', date: '2026-11-28', dueDate: '', staff: '', notes: '',
    lineKeys: '0', lineType_0: 'Service', lineName_0: 'Haircut', lineQuantity_0: '1', linePrice_0: '600',
    packageAdjustment: '0', membershipDiscount: '0', offerDiscount: '0', offerName: '',
    discountInput: '0', discountType: 'Flat (₹)', taxPercent: '0',
    packageMember: 'No package session', packageService: '',
    paymentKeys: '0', paymentId_0: 'PAY-HISTORY', paymentAmount_0: '250', paymentMode_0: 'Cash',
    paymentDate_0: '2026-11-29', paymentNote_0: 'Corrected payment',
    refundKeys: '0', refundId_0: 'RF-HISTORY', refundType_0: 'Partial refund',
    refundAmount_0: '25', refundReason_0: 'Adjustment', refundApprovedBy_0: 'Owner',
    refundMode_0: 'UPI', refundDate_0: '2026-11-30'
  });

  assert.equal(bill.total, 600);
  assert.equal(bill.paid, 250);
  assert.equal(bill.refunded, 25);
  assert.equal(bill.due, 325);
  assert.equal(bill.paymentHistory[0].mode, 'Cash');
  assert.equal(bill.paymentHistory[0].note, 'Corrected payment');
  assert.equal(bill.refunds[0].reason, 'Adjustment');
  assert.equal(context.state.paymentHistory[0].id, 'PAY-HISTORY');
});

test('bill edits reconcile product stock and package session balances', () => {
  const { context, forms } = loadBillingHelpers();
  const product = context.state.products[0];
  product.stock = 3;
  product.usedSold = 2;
  product.batches = [{ id: 'BATCH-1', batch: 'Lot 1', remaining: 3, expiry: '' }];
  const member = {
    id: 'MEM-1', name: 'Glam', customer: 'Asha', type: 'Package', packageId: 'PK-1',
    status: 'Active', remainingSessions: 2, usedSessions: 1
  };
  context.state.memberships.push(member);
  context.state.packageMasters.push({ id: 'PK-1', services: ['Haircut'] });
  const bill = {
    id: 'B-STOCK', date: '2026-11-28', customer: 'Asha', total: 700, subtotal: 700, paid: 0,
    due: 700, service: 'Serum', lineItems: [{ type: 'Retail product', name: 'Serum', quantity: 2, unitPrice: 350 }],
    products: [{ id: product.id, name: product.name, quantity: 2, unitPrice: 350 }],
    paymentHistory: [], refunds: []
  };
  context.state.stockMovements.push({
    billId: bill.id, productId: product.id, movement: 'Retail sale',
    batchAllocations: [{ batchId: 'BATCH-1', batch: 'Lot 1', quantity: 2, expiry: '' }]
  });
  context.state.packageRedemptions.push({ id: 'RED-1', billId: bill.id, memberId: member.id, service: 'Haircut' });
  context.state.bills.push(bill);

  context.openBillEditForm(bill);
  forms[0][4]({
    customer: 'Asha', mobile: '', date: '2026-11-28', dueDate: '', staff: '', notes: '',
    lineKeys: '0', lineType_0: 'Retail product', lineName_0: 'Serum', lineQuantity_0: '3', linePrice_0: '400',
    packageAdjustment: '0', membershipDiscount: '0', offerDiscount: '0', offerName: '',
    discountInput: '0', discountType: 'Flat (₹)', taxPercent: '0',
    packageMember: 'No package session', packageService: '', paymentKeys: '', refundKeys: ''
  });

  assert.equal(product.stock, 2);
  assert.equal(product.batches[0].remaining, 2);
  assert.equal(product.usedSold, 3);
  assert.equal(context.state.packageRedemptions.length, 0);
  assert.equal(member.remainingSessions, 3);
  assert.equal(member.usedSessions, 0);
  assert.equal(bill.total, 1200);
  assert.equal(context.state.stockMovements.at(-1).quantity, -1);
});

test('cancelling a bill records an audit adjustment and clears its due balance', () => {
  const { context, forms } = loadBillingHelpers();
  const bill = { id: 'B-CANCEL', due: 150, paid: 0, refunds: [], cancelled: false };

  context.openCancelBillForm(bill);
  const onSubmit = forms[0][4];
  onSubmit({ reason: 'Entered in error', approvedBy: 'Owner', date: '2026-11-28' });

  assert.equal(bill.cancelled, true);
  assert.equal(bill.due, 0);
  assert.equal(bill.refunds[0].type, 'Cancel bill');
  assert.equal(bill.refunds[0].reason, 'Entered in error');
});

test('bill sharing includes the PDF and thank-you message, with a WhatsApp fallback', async () => {
  const { context, modalRoot, modalActions, openedUrls, downloadedFiles, downloadLinks } = loadBillingHelpers();
  const bill = {
    id: 'B-SHARE', date: '2026-11-28', customer: 'Asha', mobile: '9876543210',
    service: 'Haircut', lineItems: [{ type: 'Service', name: 'Haircut', quantity: 1, unitPrice: 499 }],
    subtotal: 499, total: 499, paid: 499, due: 0, paymentMode: 'UPI', refunds: []
  };
  context.state.bills.push(bill);

  context.showBill('B-SHARE');
  assert.ok(modalActions.some((button) => button.textContent === 'Share on WhatsApp'));

  await context.shareBill(bill);
  assert.match(openedUrls[0], /^https:\/\/wa\.me\/9876543210\?/);
  const message = decodeURIComponent(openedUrls[0].split('text=')[1]);
  assert.match(message, /billShare/);
  assert.match(message, /Haircut/);
  assert.match(message, /₹499/);
  assert.match(message, /look forward to welcoming you again/);
  assert.equal(downloadLinks[0].download,'B-SHARE.pdf');
  assert.equal(downloadedFiles[0].type,'application/pdf');
  const pdfText=Buffer.from(await downloadedFiles[0].arrayBuffer()).toString('latin1');
  assert.match(pdfText,/^%PDF-1\.4/);
  assert.match(pdfText,/%%EOF\s*$/);

  const nativeShares=[];
  context.navigator.canShare=({files})=>files[0].type==='application/pdf';
  context.navigator.share=async(payload)=>nativeShares.push(payload);
  await context.shareBill(bill);
  assert.equal(nativeShares[0].files[0].type,'application/pdf');
  assert.match(nativeShares[0].text,/look forward to welcoming you again/);
});
