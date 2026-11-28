import { splitPayments, validateParty } from '../src/screens/bill/InvoiceScreens';
import { rangeStart, validatePayment } from '../src/screens/bill/PaymentScreens';
import { draftToInput } from '../src/screens/bill/PreviewScreen';
import { resetDraft, setDraft } from '../src/billing';
import type { Invoice } from '../src/api';

const party = { name: 'Rahul', phone: '9876543210', email: '', withGst: false, gstin: '' };

test('party validation', () => {
  expect(validateParty(party)).toEqual([]);
  expect(validateParty({ ...party, phone: '12345' })).toEqual(['Phone Number']);
  expect(validateParty({ ...party, email: 'bad' })).toEqual(['Email']);
  expect(validateParty({ ...party, withGst: true, gstin: '29ABCDE1234F1Z5' })).toEqual([]);
  expect(validateParty({ ...party, withGst: true, gstin: '29ABCDE1234' })).toEqual(['GSTIN']);
});

test('split payments', () => {
  expect(splitPayments(1000, { mode: 'Cash', amount: 600 }, { mode: 'UPI', amount: 400 })).toMatchObject({ received: 1000, remaining: 0, over: false });
  expect(splitPayments(1000, { mode: 'Cash', amount: 0 }).list).toEqual([]);
  expect(splitPayments(1000, { mode: 'Cash', amount: 1200 }).over).toBe(true);
});

test('payment validation blocks overpayment', () => {
  const inv = { number: 'INV-1', total: 1000, received: 400 } as Invoice;
  expect(validatePayment({ amount: 100, discount: 0 })).toMatch(/invoice/);
  expect(validatePayment({ invoice: inv, amount: 600, discount: 0 })).toBe('');
  expect(validatePayment({ invoice: inv, amount: 600, discount: 1 })).toMatch(/600/);
});

test('date range starts', () => {
  const wed = new Date(2026, 9, 21, 15, 0); // Wed 21 Oct 2026
  expect(new Date(rangeStart('Today', null, wed)).getDate()).toBe(21);
  expect(new Date(rangeStart('This Week', null, wed)).getDate()).toBe(19);
  expect(new Date(rangeStart('This Month', null, wed)).getDate()).toBe(1);
});

test('draft → invoice input uses the draft totals', () => {
  resetDraft('INV-9001');
  setDraft({ lines: [{ item: { id: 'i4', name: 'Tempered Glass', kind: 'accessory', code: 'ACC-1045', stock: 40, price: 199, purchasePrice: 40, description: '', model: '' }, qty: 2 }], payments: [{ mode: 'Cash', amount: 100 }] });
  let d: any;
  setDraft(x => ((d = x), {}));
  expect(draftToInput(d)).toMatchObject({ number: 'INV-9001', subtotal: 398, total: 398, lines: [{ itemId: 'i4', qty: 2, price: 199 }], payments: [{ mode: 'Cash', amount: 100 }] });
});
