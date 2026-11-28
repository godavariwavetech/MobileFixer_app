// Repairs → Print: 2-inch barcode sticker, thermal receiving slip, thermal invoice, A4 invoice (HTML for PrinterModule).
import type { JobSheet } from '../api';
import { fmtDate, inr, time } from '../format';
import { esc, WATERMARK } from './bill/invoiceHtml';

// Code 128 (set B: letters, digits, "-", "#" ...): bar/space widths per symbol; 103-105 = start A/B/C, 106 = stop.
const C128 = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112'
).split(' ');
export const C128_PATTERNS = C128;

// Symbol values for text in set B: start B, characters, checksum, stop. Non-printable characters are dropped.
export function code128Values(text: string) {
  const chars = [...text].map(c => c.charCodeAt(0) - 32).filter(v => v >= 0 && v <= 94);
  const check = chars.reduce((sum, v, i) => sum + v * (i + 1), 104) % 103;
  return [104, ...chars, check, 106];
}

// Barcode as an SVG (black bars on white, 10-module quiet zone each side), scales to its box.
export function barcodeSvg(text: string, height = 70) {
  let x = 10;
  const rects: string[] = [];
  for (const v of code128Values(text)) {
    [...C128[v]].forEach((w, i) => {
      if (i % 2 === 0) rects.push(`<rect x="${x}" y="0" width="${w}" height="${height}"/>`);
      x += Number(w);
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} ${height}" preserveAspectRatio="none" shape-rendering="crispEdges" style="width:100%;height:${height}px;display:block"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects.join('')}</g></svg>`;
}

export type PrintShop = { name: string; phone: string; address: string };
const balance = (j: JobSheet) => Math.max(0, j.amount - j.advance - (j.discount || 0));
const problemText = (j: JobSheet) => j.problems.map(p => `${p.name} = ${inr(p.price)}`).join(', ') || j.problem;

// Paper: width in image pixels for Download, and in 1/1000 inch for Print.
export const PRINTS = {
  sticker: { px: 406, paper: [2000, 1000] as const },
  slip: { px: 384, paper: [2283, 11000] as const }, // 58 mm thermal roll
  invoice: { px: 384, paper: [2283, 11000] as const },
  a4: { px: 794, paper: null },
};

const page = (body: string, css: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font-family:sans-serif}${css}</style></head><body>${body}</body></html>`;

// 2 x 1 inch sticker for the phone: problem + price, barcode of the job number, job number, customer.
export function stickerHtml(j: JobSheet) {
  return page(
    `<div class="s"><div class="p">${esc(problemText(j))}</div>${barcodeSvg(j.number, 70)}<div class="n">#${esc(j.number)}</div><div class="c">${esc(j.customer)}</div></div>`,
    `@page{size:2in 1in;margin:0}.s{width:406px;height:203px;padding:8px 12px;text-align:center;overflow:hidden}
     .p{font-size:20px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px}
     .n{font-size:22px;font-weight:700;margin-top:6px}.c{font-size:20px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  );
}

const thermalCss = `@page{size:58mm auto;margin:0}.t{width:384px;padding:14px 12px;font-size:19px;line-height:1.35}
  .c{text-align:center}.h{font-size:24px;font-weight:700}.title{margin:10px 0;padding:4px 0;border-top:2px dashed #000;border-bottom:2px dashed #000;font-weight:700;text-align:center;letter-spacing:1px}
  .r{display:flex;justify-content:space-between;gap:8px}.r span:last-child{text-align:right}.b{font-weight:700}.line{border-top:2px dashed #000;margin:8px 0}
  .small{font-size:16px}.big{font-size:22px}`;

function thermal(j: JobSheet, shop: PrintShop, title: string, footer: string, invoice: boolean) {
  const rows = j.problems.map(p => `<div class="r"><span>${esc(p.name)}</span><span>${esc(inr(p.price))}</span></div>`).join('');
  return page(
    `<div class="t">
  <div class="c h">${esc(shop.name)}</div>
  ${shop.address ? `<div class="c small">${esc(shop.address)}</div>` : ''}${shop.phone ? `<div class="c small">Ph: ${esc(shop.phone)}</div>` : ''}
  <div class="title">${title}</div>
  <div class="r"><span>Job No</span><span class="b">#${esc(j.number)}</span></div>
  <div class="r"><span>Date</span><span>${esc(j.createdAt ? `${fmtDate(j.createdAt)}, ${time(j.createdAt)}` : '')}</span></div>
  <div class="r"><span>Customer</span><span>${esc(j.customer)}</span></div>
  <div class="r"><span>Mobile</span><span>${esc(j.customerPhone)}</span></div>
  <div class="r"><span>Device</span><span>${esc(j.device)}</span></div>
  ${!invoice && j.dueAt ? `<div class="r"><span>Delivery</span><span>${esc(fmtDate(j.dueAt))}</span></div>` : ''}
  <div class="line"></div>${rows}<div class="line"></div>
  <div class="r big b"><span>Total</span><span>${esc(inr(j.amount))}</span></div>
  <div class="r"><span>${invoice ? 'Paid' : 'Advance'}</span><span>${esc(inr(j.advance))}</span></div>
  <div class="r b"><span>Balance</span><span>${esc(inr(balance(j)))}</span></div>
  <div style="margin-top:12px">${barcodeSvg(j.number, 60)}</div>
  <div class="c small" style="margin-top:8px">${footer}</div>
  <div class="c small" style="margin-top:6px;color:#555">${esc(WATERMARK)}</div>
</div>`,
    thermalCss,
  );
}

// Given at drop-off.
export const slipHtml = (j: JobSheet, shop: PrintShop) =>
  thermal(j, shop, 'RECEIVING SLIP', 'Please bring this slip to collect your phone. We are not responsible for data loss.', false);

// Given at delivery.
export const thermalInvoiceHtml = (j: JobSheet, shop: PrintShop) => thermal(j, shop, 'REPAIR INVOICE', 'Thank you! Visit again.', true);

// A4 page (Share as PDF / Print). `logo` = data: URI or null.
export function a4InvoiceHtml(j: JobSheet, shop: PrintShop, logo: string | null) {
  const rows = j.problems.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td class="n">${esc(inr(p.price))}</td></tr>`).join('');
  return page(
    `<div class="a">
  <div class="top"><div class="shop">${logo ? `<img src="${logo}">` : ''}<div><div class="h">${esc(shop.name)}</div><div class="m">${esc(shop.address)}</div><div class="m">${shop.phone ? `Ph: ${esc(shop.phone)}` : ''}</div></div></div>
    <div class="right"><div class="t">REPAIR INVOICE</div><div>Job No: <b>#${esc(j.number)}</b></div><div>Date: ${esc(j.createdAt ? fmtDate(j.createdAt) : '')}</div></div></div>
  <div class="box"><b>Bill To:</b> ${esc(j.customer)} &middot; +91 ${esc(j.customerPhone)}<br><b>Device:</b> ${esc(j.device)}</div>
  <table><tr><th>#</th><th>Repair</th><th class="n">Amount</th></tr>${rows}
    <tr class="b"><td></td><td>Total</td><td class="n">${esc(inr(j.amount))}</td></tr>
    <tr><td></td><td>Paid</td><td class="n">${esc(inr(j.advance))}</td></tr>
    <tr class="b"><td></td><td>Balance</td><td class="n">${esc(inr(balance(j)))}</td></tr></table>
  <div style="width:260px;margin-top:20px">${barcodeSvg(j.number, 50)}</div>
  <div class="sign">Authorised Signatory<br><span class="m">For ${esc(shop.name)}</span></div>
  <div class="wm">${esc(WATERMARK)}</div>
</div>`,
    `@page{size:A4;margin:12mm}.a{width:794px;padding:40px;font-size:15px}
     .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1f2370;padding-bottom:14px}
     .shop{display:flex;gap:12px;align-items:center}.shop img{width:64px;height:64px;object-fit:cover;border-radius:8px}
     .h{font-size:22px;font-weight:700;color:#1f2370}.m{color:#555;font-size:13px}.right{text-align:right}.t{font-size:20px;font-weight:700;margin-bottom:6px}
     .box{margin:18px 0;padding:12px;background:#f4f5f9;border-radius:6px;line-height:1.6}
     table{width:100%;border-collapse:collapse}th,td{padding:9px 6px;border-bottom:1px solid #ddd;text-align:left}th{background:#1f2370;color:#fff}
     .n{text-align:right}.b td{font-weight:700}.sign{margin-top:40px;text-align:right}.wm{margin-top:30px;text-align:center;color:#999;font-size:12px}`,
  );
}
