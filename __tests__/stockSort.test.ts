import { sortStock } from '../src/screens/StockScreen';
import { stockAge } from '../src/components/stock';

const items = [
  { serial: 'SN10', date: '2026-10-05T00:00:00Z' },
  { serial: '', date: null },
  { serial: 'sn2', date: '2026-10-20T00:00:00Z' },
  { serial: 'SN1', date: '2026-09-01T00:00:00Z' },
];

test('stock sort: serial / old / recent', () => {
  expect(sortStock(items, 'serial').map(i => i.serial)).toEqual(['SN1', 'sn2', 'SN10', '']);
  expect(sortStock(items, 'old').map(i => i.serial)).toEqual(['SN1', 'SN10', 'sn2', '']);
  expect(sortStock(items, 'recent').map(i => i.serial)).toEqual(['sn2', 'SN10', 'SN1', '']);
});

test('stock age', () => {
  const now = new Date('2026-11-01T10:00:00');
  expect(stockAge(new Date('2026-11-01T08:00:00').toISOString(), now)).toBe('Today');
  expect(stockAge(new Date('2026-10-31T08:00:00').toISOString(), now)).toBe('1 day');
  expect(stockAge(new Date('2026-09-17T08:00:00').toISOString(), now)).toBe('45 days');
});

import { matchStock } from '../src/screens/StockScreen';
import { matchSale } from '../src/screens/SalesDashboardScreen';

test('stock search: serial, bill no, phone no., model, company, imei, names', () => {
  const i = {
    brand: 'Vivo',
    model: 'Vivo Y56',
    serial: 'NIN4112',
    imei: '86XXXXXXXXX1234',
    imei1: '861234567891234',
    imei2: '861234567895678',
    customerPhone: '9876543210',
    billNo: 'PUR-1005',
    buyerName: 'Ravi Kumar',
    saleName: 'Asha Patel',
    color: 'Midnight Blue',
    memory: '128 GB',
  };
  for (const q of ['nin4112', 'pur-1005', '1005', '98765', 'y56', 'vivo', '1234', '861234567891234', 'ravi', 'asha', 'midnight', '128 gb', 'vivo 128', '']) {
    expect(matchStock(i, q)).toBe(true);
  }
  expect(matchStock(i, 'samsung')).toBe(false);
  expect(matchStock({ ...i, customerPhone: null }, '98765')).toBe(false);
});

test('sales search: bill no, serial no, customer, phone, model, brand, imei', () => {
  const sale = {
    id: '1',
    billNo: 'INV-1001',
    serial: 'MF-0001',
    brand: 'Apple',
    model: 'Apple iPhone 15',
    imei1: '356789012348517',
    imei2: '356789012348518',
    color: 'Black',
    memory: '256 GB',
    inchargePerson: 'Praveen',
    customer: 'Amit Sharma',
    customerPhone: '9123456780',
    soldAt: '2026-11-10T10:00:00Z',
    amount: 75000,
    imageUrl: null,
  };
  for (const q of ['inv-1001', '1001', 'mf-0001', 'apple', 'iphone 15', '356789012348517', 'black', '256 gb', 'praveen', 'amit', '9123456780', 'apple 256', '']) {
    expect(matchSale(sale, q)).toBe(true);
  }
  expect(matchSale(sale, 'samsung')).toBe(false);
  expect(matchSale(sale, '9999999999')).toBe(false);
});

import { stockShareText } from '../src/components/stock';
test('stock share: specs and catalog price, never the buying price', () => {
  const t = stockShareText({ model: 'Vivo Y39', memory: '128 GB', ram: '8 GB', color: 'Ocean blue', askingPrice: 17000, serial: 'NIN4017' });
  expect(t.split('\n')).toEqual(['Vivo Y39', 'Storage: 128 GB', 'RAM: 8 GB', 'Colour: Ocean blue', 'Price: ₹17,000', 'Deal Id: NIN4017']);
  expect(stockShareText({ model: 'X', memory: '', ram: '', color: '', askingPrice: null, serial: '-' })).toBe('X');
});
