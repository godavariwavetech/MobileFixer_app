import { parseInvoice } from '../src/invoiceOcr';

const BRANDS = ['Apple', 'Samsung', 'Vivo', 'Oppo', 'Xiaomi', 'Redmi', 'Realme', 'OnePlus', 'Motorola'].map(name => ({ name }));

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

// Phone photo of a Mobile Fixer invoice preview: the reader returns the columns out of order,
// the name sits on the line after "BILL TO", amounts are away from "Total Amount", and ₹ reads as "2" or "Z".
const MF_PREVIEW = `TAX INVOICE
Invoice No.
INV-1011
BILL TO
Ramesh
Nsp
ITEMS
Apple
Narsapur
Mobile: +91 9123456780
8517
NINE2NINE CELL CORNER
Ph: 9848012345
shop@example.com
869673087755454 - H
SUBTOTAL
RATE TAX
Total Amount (in words)
Fifty Five Thousand Rupees
55,000 18%
Taxable Amount
Total Amount
Received Amount
Balance Due
Z 000
55,000
246,610
Z4,195
4,195
55,000
255,000`;

test('Mobile Fixer invoice preview: name after BILL TO, customer mobile not the shop Ph, most repeated amount as price', () => {
  const r = parseInvoice(MF_PREVIEW, BRANDS);
  expect(r.name).toBe('Ramesh');
  expect(r.phone).toBe('9123456780');
  expect(r.brand).toBe('Apple');
  expect(r.imei1).toBe('869673087755454');
  expect(r.price).toBe(55000);
});

test('a model from the shop brand list is found even when the brand is not printed', () => {
  const list = [{ name: 'Samsung', models: ['Galaxy A15', 'Galaxy A15 5G'] }, { name: 'Vivo', models: ['T4 Lite 5G'] }];
  const r = parseInvoice('Item: GALAXY  A15 5G Blue 8/128\nTotal 15,999', list);
  expect([r.brand, r.model]).toEqual(['Samsung', 'Galaxy A15 5G']);
});

test('brand printed inside a line with no model number still fills the brand', () => {
  expect(parseInvoice('Item: Motorola smartphone black', BRANDS).brand).toBe('Motorola');
});

test('feature phone line "NOKIA 105 SINGLE SIM" fills brand and model', () => {
  const r = parseInvoice('BILL TO\nRAJU KUMAR\nMobile: 9000000001\nITEMS\nNOKIA 105 SINGLE SIM\nIMEI NO: 359390264360340', [{ name: 'Nokia', models: [] }]);
  expect([r.name, r.phone, r.brand, r.model]).toEqual(['RAJU KUMAR', '9000000001', 'Nokia', '105 SINGLE SIM']);
});
