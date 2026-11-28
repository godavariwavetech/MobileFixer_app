import { useSyncExternalStore } from 'react';
import type { Attachment, BillItem, Party } from './api';

// ---------- Money maths (pure, tested) ----------

export const TAX_OPTIONS = [
  { label: 'GST 18% (incl.)', rate: 0.18, incl: true },
  { label: 'GST 18% (excl.)', rate: 0.18, incl: false },
  { label: 'GST 12% (incl.)', rate: 0.12, incl: true },
  { label: 'GST 5% (incl.)', rate: 0.05, incl: true },
  { label: 'No tax', rate: 0, incl: true },
];

const r2 = (n: number) => Math.round(n * 100) / 100;

// GST invoices use TAX_OPTIONS; non-GST ones "No tax" or a typed "Tax 2.5%" (added on top). null = not allowed.
// Same rules as backend_api/mobile_api/utils/billing.js taxOf.
export function taxOf(label: string, gstInvoice: boolean) {
  if (gstInvoice) return TAX_OPTIONS.find(o => o.label === label) ?? null;
  if (label === 'No tax') return TAX_OPTIONS[TAX_OPTIONS.length - 1];
  const m = /^Tax (\d{1,2}(?:\.\d{1,2})?)%$/.exec(label);
  return m ? { label, rate: Number(m[1]) / 100, incl: false } : null;
}
// Typed % (Non-GST invoice) -> the tax label sent to the server: "" / "0" -> "No tax", "5" -> "Tax 5%".
export const nonGstTax = (pct: string) => (Number(pct) > 0 ? `Tax ${Number(pct)}%` : 'No tax');
// Keeps a % box to 2 digits + 2 decimals ("2.5", "18").
export const pctInput = (t: string) => (/^\d{0,2}(\.\d{0,2})?$/.exec(t.replace(/[^\d.]/g, ''))?.[0] ?? null);

export type Line = { qty: number; price: number };

// subtotal → minus discount → plus charges = base. "incl." means GST is already inside the base; "excl." adds it on top.
export function invoiceTotals(lines: Line[], discount: number, charges: number, taxLabel: string, gstInvoice: boolean) {
  const subtotal = lines.reduce((t, l) => t + l.qty * l.price, 0);
  const t = taxOf(taxLabel, gstInvoice) ?? TAX_OPTIONS[TAX_OPTIONS.length - 1];
  const base = Math.max(0, subtotal - discount) + charges;
  const total = Math.round(t.incl ? base : base * (1 + t.rate));
  const taxable = r2(t.incl ? base / (1 + t.rate) : base);
  return { subtotal, taxable, tax: r2(total - taxable), total, rate: t.rate };
}

export const invoiceStatus = (total: number, received: number) => (received >= total ? 'paid' : received > 0 ? 'partial' : 'unpaid');

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const three = (n: number): string => (n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${two(n % 100)}` : ''}` : two(n));

// Indian system for "Total Amount (in words)": 24500 → "Twenty Four Thousand Five Hundred Rupees".
export function amountInWords(amount: number) {
  let n = Math.round(amount);
  if (!n) return 'Zero Rupees';
  const parts: string[] = [];
  for (const [v, name] of [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand']] as const) {
    if (n >= v) {
      parts.push(`${n >= v * 1000 ? amountInWords(Math.floor(n / v)).replace(' Rupees', '') : three(Math.floor(n / v))} ${name}`);
      n %= v;
    }
  }
  if (n) parts.push(three(n));
  return `${parts.join(' ')} Rupees`;
}

// ---------- Invoice draft shared by the create-invoice steps ----------

// price: selling price typed on the bill (phones from stock come with price 0); otherwise the item's price.
export type DraftLine = { item: BillItem; qty: number; price?: number };
export const linePrice = (l: DraftLine) => l.price ?? l.item.price;
// Phones bought through Add Mobile / Buy Multiple show up in Bill Free with ids "m<id>".
export const isStockPhone = (item: Pick<BillItem, 'id'>) => item.id.startsWith('m');
export type PaymentSplit = { mode: string; amount: number };
export type InvoiceDraft = {
  number: string;
  date: string;
  dueDate: string | null;
  gst: boolean;
  party: Party | null;
  lines: DraftLine[];
  discount: string;
  charges: string;
  tax: string; // GST invoice: one of TAX_OPTIONS
  taxPct: string; // Non-GST invoice: typed %, '' = no tax
  finance: { company: string; fileNo: string; downPayment: string };
  notes: string;
  narration: string; // free text about this sale, printed under the items
  payments: PaymentSplit[];
  attachments: Attachment[];
};

const emptyDraft = (): InvoiceDraft => ({
  number: '',
  date: new Date().toISOString(),
  dueDate: null,
  gst: true,
  party: null,
  lines: [],
  discount: '',
  charges: '',
  tax: TAX_OPTIONS[0].label,
  taxPct: '',
  finance: { company: '', fileNo: '', downPayment: '' },
  notes: '',
  narration: '',
  payments: [],
  attachments: [],
});

let draft = emptyDraft();
const subs = new Set<() => void>();

export function setDraft(patch: Partial<InvoiceDraft> | ((d: InvoiceDraft) => Partial<InvoiceDraft>)) {
  draft = { ...draft, ...(typeof patch === 'function' ? patch(draft) : patch) };
  subs.forEach(f => f());
}
export const resetDraft = (number: string) => setDraft({ ...emptyDraft(), number });
export const useDraft = () =>
  useSyncExternalStore(
    cb => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => draft,
  );

export const draftTotals = (d: InvoiceDraft) =>
  invoiceTotals(
    d.lines.map(l => ({ qty: l.qty, price: linePrice(l) })),
    Number(d.discount) || 0,
    Number(d.charges) || 0,
    d.gst ? d.tax : nonGstTax(d.taxPct),
    d.gst,
  );
