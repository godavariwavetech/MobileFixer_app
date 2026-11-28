import { balance, byDay, tabCounts } from '../src/screens/RepairsScreen';
import { a4InvoiceHtml, slipHtml, stickerHtml } from '../src/screens/repairPrints';
import type { JobSheet, JobStatus } from '../src/api';

const job = (id: string, createdAt: string, amount: number, advance = 0, status: JobStatus = 'pending'): JobSheet => ({ trackUrl: `/r/${id}`,
  id, number: `JS-${id}`, device: 'iqoo z9', problem: 'Folder', customer: 'Ravi <b>', customerPhone: '9876543210', dueAt: null, amount, status,
  technicianId: null, technicianName: null, priority: 'normal', problems: [{ name: 'Folder', price: amount }], advance, createdAt, photo: null,
});

test('repairs list: grouped by booking day, newest first, with day total and count', () => {
  const now = new Date(2026, 10, 6, 12);
  const g = byDay([job('1', new Date(2026, 9, 30, 10).toISOString(), 2500), job('2', new Date(2026, 10, 5, 22).toISOString(), 5000), job('3', new Date(2026, 9, 30, 16).toISOString(), 5000)], now);
  expect(g.map(d => [d.title, d.total, d.data.map(j => j.id)])).toEqual([['Yesterday', 5000, ['2']], ['30 Oct 2026', 7500, ['3', '1']]]);
  expect(balance(job('4', now.toISOString(), 7000, 2000))).toBe(5000);
  expect(balance(job('5', now.toISOString(), 1000, 3000))).toBe(0);
  const j6 = job('6', now.toISOString(), 900);
  const shop = { name: 'Shop', phone: '9000000000', address: 'Narsapur' };
  for (const html of [stickerHtml(j6), slipHtml(j6, shop), a4InvoiceHtml(j6, shop, null)]) {
    expect(html).toContain('Ravi &lt;b&gt;'); // escaped
    expect(html).toContain('#JS-6');
    expect(html).toContain('<svg'); // barcode
  }
  expect(stickerHtml(j6)).toContain('Folder = ₹900');
});

test('repairs tab counts: classifies pending/in_progress, ready, delivered, and cancelled', () => {
  const jobs: JobSheet[] = [
    job('1', '2026-11-01', 1000, 0, 'pending'),
    job('2', '2026-11-01', 1500, 500, 'in_progress'),
    job('3', '2026-11-02', 800, 800, 'ready'),
    job('4', '2026-11-03', 2000, 2000, 'delivered'),
    job('5', '2026-11-04', 300, 0, 'cancelled'),
  ];
  const counts = tabCounts(jobs);
  expect(counts).toEqual({
    pending: 2, // pending + in_progress
    repaired: 1, // ready
    delivered: 1, // delivered
    cancelled: 1, // cancelled
  });
});
