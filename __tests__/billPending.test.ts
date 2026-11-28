import { inTab } from '../src/screens/bill/InvoiceScreens';

test('Bill Free tabs split invoices by type', () => {
  const sale = { kind: 'sale' as const, mode: 'stock' as const };
  const manual = { kind: 'sale' as const, mode: 'manual' as const };
  const quick = { kind: 'sale' as const, mode: 'quick' as const };
  const pur = { kind: 'purchase' as const, mode: 'stock' as const };
  const all = [sale, manual, quick, pur];
  expect(all.filter(i => inTab(i, 'all'))).toEqual(all);
  expect(all.filter(i => inTab(i, 'sales'))).toEqual([sale, manual]);
  expect(all.filter(i => inTab(i, 'quick'))).toEqual([quick]);
  expect(all.filter(i => inTab(i, 'purchase'))).toEqual([pur]);
});
