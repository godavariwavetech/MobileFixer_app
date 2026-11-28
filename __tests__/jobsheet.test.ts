import { defaultTxMessage, jobTotals, validateJob } from '../src/screens/NewJobSheetScreen';

const customer = { id: 'c1', name: 'Suresh', phone: '9876543210', type: 'Normal' };

test('totals: sum of problem prices minus advance', () => {
  expect(jobTotals([{ name: 'OCA', price: '2500' }, { name: 'Battery', price: '1800' }], '1000')).toEqual({ total: 4300, advance: 1000, pending: 3300 });
  expect(jobTotals([{ name: 'OCA', price: '' }], '')).toEqual({ total: 0, advance: 0, pending: 0 });
});

test('validation names every blocker', () => {
  const ok = { customer, model: 'iPhone 15', problems: [{ name: 'OCA', price: '2500' }], advance: '500' };
  expect(validateJob(ok)).toEqual([]);
  expect(validateJob({ ...ok, customer: null, model: ' ' })).toEqual(['Customer', 'Device Model']);
  expect(validateJob({ ...ok, problems: [] })).toEqual(['Problem']);
  expect(validateJob({ ...ok, problems: [{ name: 'OCA', price: '' }] })).toEqual(['Problem price', 'Advance (more than total)']);
  expect(validateJob({ ...ok, advance: '3000' })).toEqual(['Advance (more than total)']);
  expect(validateJob({ ...ok, aadhaar: '12345' })).toEqual(['12-digit Aadhaar No']);
  expect(validateJob({ ...ok, aadhaar: '123456789012' })).toEqual([]);
});

test('defaultTxMessage builds transaction message with customer, model, problems, and balance', () => {
  const msg = defaultTxMessage('Suresh', 'iPhone 15', [{ name: 'Display', price: '3000' }], '1000', 'Mobile Fixer Shop');
  expect(msg).toContain('Hello Suresh,');
  expect(msg).toContain('iPhone 15');
  expect(msg).toContain('Mobile Fixer Shop');
  expect(msg).toContain('Problem: Display');
  expect(msg).toContain('Total: ₹3,000 · Advance: ₹1,000 · Balance: ₹2,000');
});
