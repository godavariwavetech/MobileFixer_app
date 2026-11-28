import { validateManual } from '../src/screens/bill/ManualScreens';
import { isStockPhone, linePrice } from '../src/billing';

const c = { name: 'Suresh', phone: '9876543210', address: '' };
const line = { name: 'Vivo Y56', hsn: '8517', qty: '1', price: '9999' };

test('invoice without stock / quick bill: what is required', () => {
  expect(validateManual(c, [line])).toEqual([]);
  expect(validateManual({ ...c, name: ' ', phone: '123' }, [line])).toEqual(['Customer Name', 'Mobile Number']);
  expect(validateManual(c, [line, { ...line, name: '', price: '' }])).toEqual(['Item Name (item 2)', 'Rate (item 2)']);
  expect(validateManual(c, [{ ...line, hsn: '12a' }])).toEqual(['HSN Code']);
  expect(validateManual(c, [{ ...line, hsn: '' }])).toEqual([]); // HSN is optional
});

test('phones from stock take the price typed on the bill', () => {
  const phone = { id: 'm12', name: 'Vivo Y56', kind: 'mobile' as const, code: '', stock: 1, price: 0, purchasePrice: null, description: '', model: '' };
  expect(isStockPhone(phone)).toBe(true);
  expect(isStockPhone({ id: '7' })).toBe(false);
  expect(linePrice({ item: phone, qty: 1 })).toBe(0);
  expect(linePrice({ item: phone, qty: 1, price: 15000 })).toBe(15000);
  expect(linePrice({ item: { ...phone, id: '7', price: 499 }, qty: 2 })).toBe(499);
});
