import { invoiceHtml, shopTown, summaryRows, WATERMARK } from '../src/screens/bill/invoiceHtml';

const shop = { name: 'Ravi <Mobiles>', address: '', phone: '9876543210', email: '', state: 'Telangana', gstin: '', bank: { name: '', account: '', ifsc: '', bank: '' }, hasTxnPassword: true, logo: null };
const inv = {
  number: 'INV-1', date: '2026-11-01T10:00:00Z', dueDate: null, gst: true, party: { id: '1', name: 'Asha', phone: '9123456780', email: '', address: '', gstin: '', state: 'Karnataka', balance: 0 },
  lines: [{ itemId: 'a', name: 'Charger', code: '', qty: 1, price: 1180 }], discount: 0, charges: 0, tax: 'GST 18% (incl.)', finance: null, notes: '',
  subtotal: 1180, taxable: 1000, taxAmount: 180, total: 1180, payments: [], received: 0,
};

test('printed invoice: escapes text, phone icon without a logo, watermark, IGST across states', () => {
  const html = invoiceHtml(inv, shop, 'Ravi', null);
  expect(html).toContain('Ravi &lt;Mobiles&gt;');
  expect(html).toContain('📱');
  expect(html).toContain(WATERMARK);
  expect(html).not.toContain('Mobile Fixer</div><div'); // no Mobile Fixer branding in the header
  expect(summaryRows(inv, shop).map(r => r[0])).toEqual(['Taxable Amount', 'IGST @18%']);
  expect(invoiceHtml(inv, shop, 'Ravi', 'data:image/png;base64,AA')).toContain('<img class="logo" src="data:image/png;base64,AA">');
});

test('invoice HTML includes screen padding and print @media rules for PDF generation and printing', () => {
  const html = invoiceHtml(inv, shop, 'Ravi', null);
  expect(html).toContain('@media screen');
  expect(html).toContain('@media print');
  expect(html).toContain('.mark');
});

test('item Rate is before GST, Amount includes GST', () => {
  const { lineFigures } = require('../src/screens/bill/invoiceHtml');
  // incl.: ₹11,800 already holds 18% GST -> rate 10,000, amount 11,800
  expect(lineFigures({ tax: 'GST 18% (incl.)', gst: true }, { qty: 1, price: 11800 })).toEqual({ rate: 10000, amount: 11800 });
  // excl.: ₹10,000 + 18% on top -> rate 10,000, amount 11,800 (×2 qty)
  expect(lineFigures({ tax: 'GST 18% (excl.)', gst: true }, { qty: 2, price: 10000 })).toEqual({ rate: 10000, amount: 23600 });
  expect(lineFigures({ tax: 'No tax', gst: false }, { qty: 1, price: 500 })).toEqual({ rate: 500, amount: 500 });
});

test('terms: jurisdiction town is taken from the shop address (not the pincode or the state)', () => {
  const town = (address: string, state = 'Andhra Pradesh') => shopTown({ address, state } as any);
  expect(town('Main Road, Rajahmundry, Andhra Pradesh - 533101')).toBe('Rajahmundry');
  expect(town('Shop 4, Gandhi Nagar, Kakinada 533001')).toBe('Kakinada');
  expect(town('')).toBe('Andhra Pradesh');
  expect(invoiceHtml({ number: 'INV-1', date: '2026-11-27T10:00:00Z', party: { name: 'A', phone: '9876543210' }, lines: [], subtotal: 0, total: 0, received: 0 } as any,
    { name: 'S', address: 'Kakinada', phone: '', email: '', state: 'Andhra Pradesh', gstin: '', bank: { account: '' } } as any, 'S', null))
    .toContain('All disputes subject to Kakinada jurisdiction');
});
