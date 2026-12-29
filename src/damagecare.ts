// Damage Care helpers for the screens: the eligibility line in words, damage types, and the certificate PDF HTML.
import type { DcDamage, DcDevice, Shop } from './api';
import { fmtDate, inr } from './format';
import { esc, WATERMARK } from './screens/bill/invoiceHtml';

export const NO_THEFT = 'Covers accidental physical damage only. No theft.';

export const DAMAGE_TYPES: { key: DcDamage; label: string }[] = [
  { key: 'screen', label: 'Screen damage' },
  { key: 'display', label: 'Display flicker' },
  { key: 'touch', label: 'Touch failure' },
  { key: 'water', label: 'Water damage' },
  { key: 'motherboard', label: 'Motherboard failure' },
  { key: 'other', label: 'Other' },
];
export const damageLabel = (k: DcDamage, other = '') => (k === 'other' && other ? other : DAMAGE_TYPES.find(d => d.key === k)?.label ?? k);

// The calendar day the user picked on the phone ('YYYY-MM-DD' in phone time; toISOString would give the UTC day).
// Top-up for a short m wallet: what's missing, but at least the minimum top-up.
export const topUpAmount = (shortfall: number, min: number) => Math.max(shortfall, min);

export const localYmd = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const daysLeft = (iso: string, now: Date) => Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 864e5));

// One line under each phone: can it claim, and until when.
export function eligibilityText(d: DcDevice, now = new Date()) {
  switch (d.state) {
    case 'pending':
      return 'Approval pending — not eligible for claim yet.';
    case 'rejected':
      return `Approval rejected — ${d.rejectReason}`;
    case 'waiting':
      return `Not eligible for claim till ${fmtDate(d.coverStart)} (${daysLeft(d.coverStart, now)} days left).`;
    case 'claimed':
      return 'Claim already used — only one claim per phone.';
    case 'expired':
      return `Cover expired on ${fmtDate(d.coverEnd)}.`;
    default:
      return `Eligible for claim — valid till ${fmtDate(d.coverEnd)} (${daysLeft(d.coverEnd, now)} days left).`;
  }
}

// A4 certificate for an approved phone (PrinterModule.shareHtml -> PDF). verifyUrl = full https link to the check page.
export function certificateHtml(d: DcDevice, shop: Shop, verifyUrl: string) {
  const row = (k: string, v: string) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @page { size: A4; margin: 14mm 12mm 18mm; }
  body { font-family: sans-serif; color: #101124; font-size: 13px; margin: 0; }
  .a { width: 794px; box-sizing: border-box; padding: 28px; }
  .box { border: 2px solid #2f5ddc; border-radius: 10px; padding: 22px; }
  h1 { color: #2f5ddc; font-size: 22px; margin: 0; } .sub { color: #6b7280; margin: 2px 0 18px; }
  .reg { font-size: 16px; font-weight: 700; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; } td { padding: 7px 4px; border-bottom: 1px solid #eef0f4; vertical-align: top; }
  td:first-child { color: #6b7280; width: 38%; } td:last-child { font-weight: 600; }
  .cover { background: #eaf0ff; border-radius: 8px; padding: 12px; margin: 16px 0; font-size: 15px; font-weight: 700; color: #2f5ddc; }
  .note { font-size: 12px; color: #374151; margin-top: 12px; } .link { font-size: 12px; color: #2f5ddc; word-break: break-all; }
  .mark { text-align: center; font-size: 10px; color: #9aa1b2; margin-top: 16px; }
  </style></head><body><div class="a"><div class="box">
  <h1>Mobile Fixer Damage Care</h1><div class="sub">Protection certificate</div>
  <div class="reg">${esc(d.regNo)}</div>
  <div class="cover">Cover: ${fmtDate(d.coverStart)} – ${fmtDate(d.coverEnd)}</div>
  <table>
  ${row('Customer', d.customer.name)}${row('Mobile', `+91 ${d.customer.phone}`)}
  ${row('Phone', `${d.brand} ${d.model}`)}${d.ramStorage ? row('RAM / Storage', d.ramStorage) : ''}
  ${row('IMEI 1', d.imei1)}${d.imei2 ? row('IMEI 2', d.imei2) : ''}${row('Phone price', inr(d.price))}
  ${row('Plan', d.planName)}${d.voucherNo ? row('Voucher no.', d.voucherNo) : ''}
  ${row('Registered', fmtDate(d.registeredAt))}${d.approvedAt ? row('Approved', fmtDate(d.approvedAt)) : ''}
  ${row('Shop', `${shop.name}${shop.phone ? ` · ${shop.phone}` : ''}`)}
  </table>
  <div class="note">${NO_THEFT} One claim per phone. Claims are filed through the shop.</div>
  <div class="note">Check this certificate: <span class="link">${esc(verifyUrl)}</span></div>
  </div><div class="mark">${WATERMARK}</div></div></body></html>`;
}
