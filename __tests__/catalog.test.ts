import { catalogItems } from '../src/screens/CatalogScreen';
import { catalogSpecs } from '../src/screens/CatalogItemScreen';
import type { StockItem } from '../src/api';

const item = (id: string, inCatalog: boolean, status: StockItem['status']): StockItem =>
  ({ id, brand: 'Apple', model: 'Apple iPhone 13', memory: '128 GB', ram: '', color: 'Black', serial: '-', imei: '', customerPhone: null, date: null, status, inCatalog, imageUrl: null, price: 0 });

test('catalog = ticked phones that are still in stock', () => {
  const list = [item('a', true, 'in_stock'), item('b', false, 'in_stock'), item('c', true, 'sold')];
  expect(catalogItems(list).map(i => i.id)).toEqual(['a']);
});

test('catalog page shows only customer-safe specs', () => {
  const specs = catalogSpecs({ memory: '128 GB', ram: '', color: 'Black', batteryHealth: '92%', hasBill: true, hasWarranty: false, hasCable: true, hasCharger: false, hasBox: true, imei1: '490154203237518' });
  expect(specs).toEqual([['Storage', '128 GB'], ['Colour', 'Black'], ['Battery health', '92%'], ['Bill', 'Available'], ['Charger', 'Not included'], ['Box', 'Included'], ['Cable', 'Included'], ['IMEI', 'ending 7518']]);
});

import { phoneShareText } from '../src/screens/CatalogScreen';
test('catalog share text links to the phone on the web catalog', () => {
  expect(phoneShareText({ id: '7', model: 'Vivo Y39', askingPrice: 17000, memory: '128 GB', ram: '8 GB', color: 'Blue', serial: 'NIN1' }, 'https://x/catalog/1-abc').split('\n')).toEqual([
    'Vivo Y39', 'Storage: 128 GB', 'RAM: 8 GB', 'Colour: Blue', 'Price: ₹17,000', 'Deal Id: NIN1', 'https://x/catalog/1-abc#m7',
  ]);
  expect(phoneShareText({ id: '8', model: 'X', askingPrice: null, memory: '', ram: '', color: '', serial: '-' }, 'u')).toBe('X\nu#m8');
});

test('catalog share text carries the price remarks under the price', () => {
  expect(phoneShareText({ id: '9', model: 'Vivo Y39', askingPrice: 17000, catalogRemarks: 'Negotiable', memory: '', ram: '', color: '', serial: '-' }, 'u').split('\n')).toEqual([
    'Vivo Y39', 'Price: ₹17,000', 'Remarks: Negotiable', 'u#m9',
  ]);
});
