import { reportHtml, ymd } from '../src/screens/ReportsScreen';

test('reports: local day string and PDF table', () => {
  expect(ymd(new Date(2026, 10, 6, 23, 59))).toBe('2026-11-06');
  const r = { kind: 'sell' as const, count: 1, total: 18000, profit: 6000, items: [{ id: '1', model: 'Vivo <Y39>', serial: 'NIN4070', date: '2026-11-06T08:40:03Z', party: 'Asha', buy: 12000, repair: 0, sell: 18000, profit: 6000, imageUrl: null, invoiceId: '9' }] };
  const html = reportHtml(r, 'NINE2NINE', '2026-11-01', '2026-11-06');
  expect(html).toContain('Vivo &lt;Y39&gt;');
  expect(html).toContain('Total profit: <b>6000</b>');
  expect(html).toContain('<td class="n">12000</td><td class="n"></td><td class="n">18000</td><td class="n">6000</td>');
  const p = reportHtml({ ...r, kind: 'purchase', profit: null }, 'S', 'a', 'b');
  expect(p).toContain('Total spent: <b>18000</b>');
  expect(p).not.toContain('Profit</th>');
});
