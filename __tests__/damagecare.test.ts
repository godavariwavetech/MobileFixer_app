import { certificateHtml, eligibilityText, localYmd, topUpAmount } from '../src/damagecare';
import type { DcDevice, Shop } from '../src/api';

const now = new Date('2026-06-01T06:00:00Z');
const device = (over: Partial<DcDevice> = {}): DcDevice => ({
  id: '1', regNo: 'MFD-100001', status: 'approved', state: 'eligible',
  customer: { name: 'Ravi <b>Kumar</b>', phone: '9876543210', email: '', address: '' },
  brand: 'Vivo', model: 'T4 Lite', imei1: '351234567890123', imei2: '', ramStorage: '8GB / 128GB', price: 20000, voucherNo: '',
  planName: 'Trial', docs: { imei: null, invoice: null, voucher: null },
  registeredAt: '2026-05-01T06:00:00Z', approvedAt: '2026-05-02T06:00:00Z', coverStart: '2026-05-11T06:00:00Z', coverEnd: '2028-05-11T06:00:00Z',
  rejectReason: '', claim: null, verifyUrl: '/dc/1-abcdefabcdef',
  ...over,
});

test('eligibility line for each phone state', () => {
  expect(eligibilityText(device({ status: 'pending', state: 'pending' }), now)).toBe('Approval pending — not eligible for claim yet.');
  expect(eligibilityText(device({ status: 'rejected', state: 'rejected', rejectReason: 'Invoice not clear' }), now)).toBe('Approval rejected — Invoice not clear');
  expect(eligibilityText(device({ state: 'waiting', coverStart: '2026-06-05T06:00:00Z' }), now)).toBe('Not eligible for claim till 05 Jun 2026 (4 days left).');
  expect(eligibilityText(device(), now)).toBe('Eligible for claim — valid till 11 May 2028 (710 days left).');
  expect(eligibilityText(device({ state: 'claimed' }), now)).toBe('Claim already used — only one claim per phone.');
  expect(eligibilityText(device({ state: 'expired', coverEnd: '2026-05-01T06:00:00Z' }), now)).toBe('Cover expired on 01 May 2026.');
});

test('certificate has the registration, IMEI, cover dates and the no-theft line, and escapes text', () => {
  const html = certificateHtml(device(), { name: 'Nine 2 Nine', phone: '8008929929' } as Shop, 'https://api.mobilefixer.in/dc/1-abcdefabcdef');
  expect(html).toContain('MFD-100001');
  expect(html).toContain('351234567890123');
  expect(html).toContain('11 May 2026');
  expect(html).toContain('11 May 2028');
  expect(html).toContain('Covers accidental physical damage only. No theft.');
  expect(html).toContain('https://api.mobilefixer.in/dc/1-abcdefabcdef');
  expect(html).toContain('Ravi &lt;b&gt;Kumar&lt;/b&gt;');
  expect(html).not.toContain('<b>Kumar</b>');
});

test('claim date is the calendar day the user picked on the phone, not the UTC day', () => {
  const picked = new Date(2026, 10, 21, 1, 30); // 21 Nov, 01:30 phone time
  expect(localYmd(picked.toISOString())).toBe('2026-11-21');
});

test('top-up amount is the shortfall, but never below the minimum top-up', () => {
  expect(topUpAmount(500, 1000)).toBe(1000);
  expect(topUpAmount(2600, 1000)).toBe(2600);
});
