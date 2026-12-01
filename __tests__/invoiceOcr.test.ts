import { parseInvoice } from '../src/invoiceOcr';

const BRANDS = ['Apple', 'Samsung', 'Vivo', 'Oppo', 'Xiaomi', 'Redmi', 'Realme', 'OnePlus', 'Motorola'];

// What the text reader gives back for a typical Indian mobile-shop GST invoice (line breaks as on paper).
const SHOP_INVOICE = `SRI SAI MOBILES
Main Road, Kakinada - 533001  Ph: 9848012345
GSTIN: 37ABCDE1234F1Z5
TAX INVOICE   Inv No: SSM/2026/1043   Date: 14/11/2026
Customer Name: Ravi Kumar
Mobile: 98765 43210
Sl  Description                     Qty  Rate      Amount
1   VIVO T4 Lite 5G (8GB+128GB) Titan Gold   1   16,940.68  16,940.68
IMEI 1: 865432109876543
IMEI 2: 865432109876550
CGST 9%  1,524.66   SGST 9%  1,524.66
Grand Total   Rs. 19,990.00
Nineteen Thousand Nine Hundred Ninety Only`;

test('reads customer, phone, IMEIs, RAM / storage and the total from a shop invoice', () => {
  const r = parseInvoice(SHOP_INVOICE, BRANDS);
  expect(r.name).toBe('Ravi Kumar');
  expect(r.phone).toBe('9876543210');
  expect(r.brand).toBe('Vivo');
  expect(r.model).toBe('T4 Lite 5G');
  expect(r.imei1).toBe('865432109876543');
  expect(r.imei2).toBe('865432109876550');
  expect(r.ramStorage).toBe('8GB / 128GB');
  expect(r.price).toBe(19990);
});

test('the shop phone on the header is not taken as the customer mobile', () => {
  expect(parseInvoice(SHOP_INVOICE, BRANDS).phone).not.toBe('9848012345');
});

test('Apple invoice: iPhone model, storage only, "Total Amount" line', () => {
  const r = parseInvoice(
    `APPLE AUTHORISED RESELLER\nBill To: Sita Devi  Contact No.+91-9123456780\nApple iPhone 15 128GB Black\nSerial/IMEI 356789012345678\nTotal Amount: 69,900`,
    BRANDS,
  );
  expect([r.name, r.phone, r.brand, r.model, r.imei1, r.ramStorage, r.price]).toEqual(['Sita Devi', '9123456780', 'Apple', 'iPhone 15', '356789012345678', '128GB', 69900]);
});

test('nothing recognisable: no fields', () => {
  expect(parseInvoice('blurry photo text', BRANDS)).toEqual({});
});
