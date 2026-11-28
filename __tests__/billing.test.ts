import { amountInWords, invoiceStatus, invoiceTotals } from '../src/billing';
import { inrShort } from '../src/format';

test('GST inclusive: total unchanged, tax carved out (Figma: 24,500 → GST 3,737)', () => {
  const t = invoiceTotals([{ qty: 1, price: 24000 }, { qty: 1, price: 500 }], 0, 0, 'GST 18% (incl.)', true);
  expect(t).toMatchObject({ subtotal: 24500, total: 24500, taxable: 20762.71, tax: 3737.29 });
});

test('GST exclusive adds tax; discount and charges apply before tax', () => {
  const t = invoiceTotals([{ qty: 2, price: 500 }], 100, 50, 'GST 18% (excl.)', true);
  expect(t).toMatchObject({ subtotal: 1000, taxable: 950, total: 1121 });
});

test('non-GST invoice ignores the tax option', () => {
  expect(invoiceTotals([{ qty: 1, price: 1000 }], 0, 0, 'GST 18% (excl.)', false)).toMatchObject({ total: 1000, tax: 0 });
});

test('status from received amount', () => {
  expect(invoiceStatus(24500, 24500)).toBe('paid');
  expect(invoiceStatus(24500, 10000)).toBe('partial');
  expect(invoiceStatus(24500, 0)).toBe('unpaid');
});

test('amount in words (Indian system)', () => {
  expect(amountInWords(24500)).toBe('Twenty Four Thousand Five Hundred Rupees');
  expect(amountInWords(105)).toBe('One Hundred Five Rupees');
  expect(amountInWords(1234567)).toBe('Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees');
  expect(amountInWords(0)).toBe('Zero Rupees');
});

test('short rupees for stat tiles', () => {
  expect(inrShort(360000)).toBe('₹3.6L');
  expect(inrShort(120000)).toBe('₹1.2L');
  expect(inrShort(45000)).toBe('₹45,000');
});

test('non-GST invoice: typed Tax % is added on top', () => {
  const { nonGstTax, pctInput, taxOf } = require('../src/billing');
  expect(nonGstTax('')).toBe('No tax');
  expect(nonGstTax('2.5')).toBe('Tax 2.5%');
  expect(invoiceTotals([{ qty: 1, price: 1000 }], 0, 0, 'Tax 2.5%', false)).toMatchObject({ taxable: 1000, tax: 25, total: 1025 });
  expect(taxOf('GST 18% (incl.)', false)).toBeNull(); // GST options aren't valid on a non-GST bill
  expect(taxOf('Tax 5%', true)).toBeNull();
  expect([pctInput('12.55'), pctInput('123'), pctInput('5%')]).toEqual(['12.55', null, '5']);
});
