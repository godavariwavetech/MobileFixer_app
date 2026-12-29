// Invoice photo text (on-device text reader, ScannerModule.readText) -> Damage Care form fields.
// Best guess only: the shop checks the form before submitting. Returns just the fields it found.
// ponytail: line-based heuristics for typical Indian mobile-shop invoices; add per-format rules if shops report misses.
export type InvoiceFields = Partial<{ name: string; phone: string; brand: string; model: string; imei1: string; imei2: string; ramStorage: string; price: number }>;

const NAME = /(?:customer\s*name|customer|buyer\s*name|buyer|bill\s*to|name)\s*[:.\-]?\s*([A-Za-z][A-Za-z .]{1,40}?)(?=\s{2,}|\s+(?:contact|mobile|mob|ph|phone|cell)\b|\s*\+91|\s*$)/i;
// A label alone on its line ("BILL TO"): the name is on the next line (column layouts).
const NAME_LABEL = /^(?:customer\s*name|customer|buyer\s*name|buyer|bill\s*to|name)\s*[:.\-]?$/i;
const TOTALS = [/grand\s*total/i, /total\s*amount/i, /net\s*(?:amount|payable)/i, /\btotal\b/i];
const MONEY = /(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function parseInvoice(text: string, brandList: { name: string; models?: string[] }[]): InvoiceFields {
  const brands = brandList.map(b => b.name);
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const out: InvoiceFields = {};

  // Customer name, and the line it's on (the customer's mobile is on or after it; the shop's is in the header above).
  var nameAt = lines.findIndex(l => NAME.test(l));
  if (nameAt >= 0) out.name = NAME.exec(lines[nameAt])![1].trim();
  else {
    const at = lines.findIndex((l, i) => NAME_LABEL.test(l) && /^[A-Za-z][A-Za-z .]{1,40}$/.test(lines[i + 1] || ''));
    if (at >= 0) [nameAt, out.name] = [at + 1, lines[at + 1].trim()];
  }

  // 10-digit Indian mobiles ("98765 43210", "+91-9123456780"), not inside longer numbers such as IMEIs.
  const phones = lines.flatMap((l, i) => {
    const t = l.replace(/\+?91[\s-]?(?=[6-9]\d{4}[\s-]?\d{5}(?!\d))/g, ' ').replace(/(\d{5})[\s-](\d{5})(?!\d)/g, '$1$2');
    return [...t.matchAll(/(?<!\d)([6-9]\d{9})(?!\d)/g)].map(m => ({ n: m[1], i }));
  });
  const phone = phones.find(p => nameAt >= 0 && p.i >= nameAt) ?? (nameAt < 0 ? phones[phones.length - 1] : undefined);
  if (phone) out.phone = phone.n;

  const imeis = [...new Set([...text.matchAll(/(?<!\d)(\d{15})(?!\d)/g)].map(m => m[1]))];
  if (imeis[0]) out.imei1 = imeis[0];
  if (imeis[1]) out.imei2 = imeis[1];

  // A model from the shop's brand list anywhere in the text, longest first ("Galaxy A15 5G" with no "Samsung" printed).
  const flat = text.toLowerCase().replace(/\s+/g, ' ');
  const known = brandList
    .flatMap(b => (b.models ?? []).filter(m => m.length > 2).map(m => ({ b: b.name, m })))
    .sort((x, y) => y.m.length - x.m.length)
    .find(x => new RegExp(`(?<![a-z0-9])${esc(x.m.toLowerCase().replace(/\s+/g, ' '))}(?![a-z0-9])`).test(flat));
  if (known) [out.brand, out.model] = [known.b, known.m];

  // Else brand + model: the first line with a known brand followed by a model name that has a digit (T4 Lite 5G, iPhone 15).
  if (!out.brand) for (const l of lines) {
    const b = brands.find(x => new RegExp(`\\b${esc(x)}\\b`, 'i').test(l));
    if (!b) continue;
    const model = l
      .split(new RegExp(`\\b${esc(b)}\\b`, 'i'))[1]
      .split(/\(|\s{2,}|\b\d{1,2}\s*GB\b|\b\d{2,4}\s*(?:GB|TB)\b|\b\d{1,2}\s*\+\s*\d{2,4}\b/i)[0]
      .trim();
    if (/\d/.test(model)) {
      out.brand = b;
      out.model = model;
      break;
    }
  }
  // Brand alone (model text lost in a column layout): still worth filling.
  if (!out.brand) out.brand = brands.find(x => new RegExp(`\\b${esc(x)}\\b`, 'i').test(text));

  const ramRom = /(\d{1,2})\s*GB\s*[+/]\s*(\d{2,4})\s*(GB|TB)/i.exec(text) || /\b(\d{1,2})\s*\+\s*(\d{2,4})\b/.exec(text);
  const rom = /\b(\d{2,4})\s*(GB|TB)\b/i.exec(text);
  if (ramRom) out.ramStorage = `${ramRom[1]}GB / ${ramRom[2]}${(ramRom[3] || 'GB').toUpperCase()}`;
  else if (rom) out.ramStorage = `${rom[1]}${rom[2].toUpperCase()}`;

  // Price: the amount on the best "total" line (Grand Total > Total Amount > Net Amount > Total).
  for (const re of TOTALS) {
    const l = lines.find(x => re.test(x));
    const amounts = l ? [...l.matchAll(MONEY)].map(m => Number(m[1].replace(/,/g, ''))).filter(n => n >= 500) : [];
    if (amounts.length) {
      out.price = amounts[amounts.length - 1];
      break;
    }
  }
  // No amount beside a total (column layout): the amount printed most often ("55,000" for rate, total, received).
  if (!out.price) {
    const seen = new Map<number, number>();
    for (const m of text.matchAll(/(?<![\d,])(\d{1,3}(?:,\d{2,3})+)(?:\.\d{1,2})?(?![\d,])/g)) {
      const n = Number(m[1].replace(/,/g, ''));
      if (n >= 500) seen.set(n, (seen.get(n) ?? 0) + 1);
    }
    const best = [...seen].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    if (best && best[1] > 1) out.price = best[0];
  }
  return out;
}
