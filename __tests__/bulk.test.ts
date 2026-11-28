import { validateBulk } from '../src/screens/BuyMultipleScreen';

const buyer = {
  buyer: { name: 'Ravi', phone: '9876543210', address: '', aadhaar: '' },
  inchargePerson: '', purchaseDate: null, remarks: '', hasBill: true, hasWarranty: true, hasCable: false, hasCharger: false, hasBox: false,
};
const item = (key: number, imei1: string, imei2: string) => ({
  key, brand: 'Apple', model: 'iPhone 15', imei1, imei2, color: '', memory: '', ram: '', batteryHealth: '', finance: 'No finance', price: '30000', billDate: null, addToCatalog: false, docs: {},
});

test('bulk buy: valid batch passes', () => {
  expect(validateBulk(buyer, [item(1, '111111111111111', '222222222222222'), item(2, '333333333333333', '444444444444444')])).toEqual([]);
});

test('bulk buy: names the bad mobile and catches repeated IMEIs across items', () => {
  const bad = validateBulk({ ...buyer, buyer: { ...buyer.buyer, phone: '123' } }, [
    item(1, '111111111111111', '222222222222222'),
    { ...item(2, '111111111111111', '12345'), price: '' },
  ]);
  expect(bad).toEqual(['Buyer Mobile Number', 'Mobile 2: IMEI 1 repeated', 'Mobile 2: IMEI 2', 'Mobile 2: Buying Price']);
});

import { serialAt } from '../src/screens/BuyMultipleScreen';
test('batch serial preview continues the shop series', () => {
  expect([0, 1, 2].map(i => serialAt('NIN4112', i))).toEqual(['NIN4112', 'NIN4113', 'NIN4114']);
  expect(serialAt('RS 3760', 1)).toBe('RS 3761');
  expect(serialAt(undefined, 1)).toBe('');
});
