import { reportTable, ymd } from '../src/screens/ReportsScreen';

test('reports: local day string and PDF table', () => {
  expect(ymd(new Date(2026, 10, 6, 23, 59))).toBe('2026-11-06');
  const r = { kind: 'sell' as const, count: 1, total: 18000, profit: 6000, items: [{ id: '1', model: 'Vivo Y39', serial: 'NIN4070', date: '2026-11-06T08:40:03Z', party: 'Asha', buy: 12000, repair: 0, sell: 18000, profit: 6000, imageUrl: null, invoiceId: '9' }] };
  const t = reportTable(r, 'NINE2NINE', '2026-11-01', '2026-11-06');
  expect(t.subtitle).toContain('Total profit: ₹6,000');
  expect(t.rows[0].slice(4)).toEqual(['Asha', '12000', '', '18000', '6000']);
  // PDF runs oldest to newest, numbered in that order.
  const two = reportTable({ ...r, items: [r.items[0], { ...r.items[0], model: 'Older', date: '2026-11-02T08:40:03Z' }] }, 'S', 'a', 'b');
  expect(two.rows.map(x => x.slice(0, 2))).toEqual([['1', 'Older'], ['2', 'Vivo Y39']]);
  const p = reportTable({ ...r, kind: 'purchase', profit: null }, 'S', 'a', 'b');
  expect(p.subtitle).toContain('Total spent: ₹18,000');
  expect(p.headers).not.toContain('Profit');
  // The native table needs one width and one cell per heading, and widths that fill the page.
  for (const x of [t, p]) {
    expect([x.widths.length, x.rows[0].length]).toEqual([x.headers.length, x.headers.length]);
    expect(x.widths.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  }
});
