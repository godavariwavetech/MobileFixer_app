import { EMPTY, invalidImeis, optionAdders, validateMobile } from '../src/screens/AddMobileScreen';
import { isJunkMemory, isJunkStaff } from '../src/api';
import { finalCost, saleToSave, validateSale } from '../src/screens/MobileDetailsScreen';

test('final cost = buying + repair', () => {
  expect(finalCost(30000, 2000)).toBe(32000);
  expect(finalCost(30000, 0)).toBe(30000);
});

const filled = {
  ...EMPTY,
  brand: 'Apple', model: 'iPhone 15', color: 'Black', memory: '128 GB', imei1: '356789012348517', batteryHealth: '92%',
  buyer: { name: 'Ravi', phone: '9876543210', address: 'Main Road', aadhaar: '123412341234' },
  inchargePerson: 'Praveen', billDate: '2026-10-01T00:00:00Z', purchaseDate: '2026-10-16T00:00:00Z',
};

test('mobile form: only brand, model, phone, name and purchase date are required', () => {
  expect(validateMobile(filled, '30000')).toEqual([]);
  expect(validateMobile({ ...EMPTY, brand: 'Vivo', model: 'Y56', buyer: { ...EMPTY.buyer, phone: '9876543210', name: 'Ravi' }, purchaseDate: '2026-10-16T00:00:00Z' }, '')).toEqual([]);
  expect(validateMobile({ ...filled, buyer: { ...filled.buyer, phone: '1234567890' } }, '30000')).toEqual(['Phone Number']);
  expect(validateMobile(EMPTY, '')).toEqual(['Brand Name', 'Model Number', 'Phone Number', 'Name', 'Purchase Date']);
  expect(validateMobile({ ...filled, buyer: { ...filled.buyer, aadhaar: '1234' } }, '')).toEqual(['Aadhaar No']);
});

test('IMEI warning (save still allowed after confirming)', () => {
  expect(invalidImeis({ imei1: '490154203237518', imei2: '' })).toEqual([]);
  expect(invalidImeis({ imei1: '12345', imei2: '356789012348518' })).toEqual(['IMEI-1', 'IMEI-2']);
  expect(invalidImeis({ imei1: '490154203237518', imei2: 'F2LZN0ABCD12' })).toEqual([]);
  expect(invalidImeis({ imei1: '', imei2: '' })).toEqual([]);
});

test('sale: paid cannot exceed price', () => {
  const sale = { name: 'Amit', phone: '9123456780', address: '', aadhaar: '', sellingDate: '2026-10-20T00:00:00Z', sellingPrice: 35000, paidAmount: 20000, remarks: '', mode: 'Cash' as const, downPayment: 0, financedAmount: 0, financeName: '', fileNo: '' };
  expect(validateSale(sale)).toEqual([]);
  expect(validateSale({ ...sale, paidAmount: 40000 })).toEqual(['Paid Amount']);
  expect(validateSale({ ...sale, sellingPrice: 0, paidAmount: 0 })).toEqual(['Selling Price']);
  expect(validateSale({ ...sale, mode: 'Finance' })).toEqual(['Finance Name']);
  expect(validateSale({ ...sale, mode: 'Finance', financeName: 'Bajaj', downPayment: 36000 })).toEqual(['Down Payment']);
  const fin = saleToSave({ ...sale, mode: 'Finance', financeName: 'Bajaj', downPayment: 5000, financedAmount: 1 });
  expect([fin.paidAmount, fin.financedAmount]).toEqual([5000, 30000]);
  expect(saleToSave({ ...sale, mode: 'Credit', downPayment: 9, financeName: 'x' })).toMatchObject({ paidAmount: 20000, downPayment: 0, financeName: '' });
});

test('optionAdders: addColor, addMemory, addStaff append new entries without duplicates (case-insensitive)', async () => {
  let opts: any = {
    brands: [],
    products: ['Mobile'],
    colors: ['Black', 'White'],
    memories: ['64 GB', '128 GB'],
    finance: [],
    staff: ['Praveen'],
  };
  const setOpts = (fn: any) => {
    opts = fn(opts);
  };
  const { addColor, addMemory, addStaff } = optionAdders(setOpts);

  expect(await addColor('Green')).toBe('Green');
  expect(opts.colors).toEqual(['Black', 'White', 'Green']);

  expect(await addColor('black')).toBe('black');
  expect(opts.colors).toEqual(['Black', 'White', 'Green']);

  expect(await addMemory('256 GB')).toBe('256 GB');
  expect(opts.memories).toEqual(['64 GB', '128 GB', '256 GB']);

  expect(await addMemory('64 gb')).toBe('64 gb');
  expect(opts.memories).toEqual(['64 GB', '128 GB', '256 GB']);

  expect(await addStaff('Rahul')).toBe('Rahul');
  expect(opts.staff).toEqual(['Praveen', 'Rahul']);

  expect(await addStaff('praveen')).toBe('praveen');
  expect(opts.staff).toEqual(['Praveen', 'Rahul']);
});

test('isJunkMemory filters composite RAM+ROM test data and battery notes while keeping valid storage sizes', () => {
  const junkList = [
    '8+128', '6+128', '4+64', '8+256', '4+128', '12+256', '2+32', '12+512', '8-128',
    '8 + 128', ' 8-128 ', '128 Gb..77 battery', '128 GB.. 77 battery', '77 battery', '128GB..',
  ];
  for (const j of junkList) {
    expect(isJunkMemory(j)).toBe(true);
  }

  const validList = ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB', '32 GB', '16 GB', '2 TB', '128GB'];
  for (const v of validList) {
    expect(isJunkMemory(v)).toBe(false);
  }

  const mixed = ['64 GB', '8+128', '128 GB', '128 Gb..77 battery', '6+128', '4+64', '256 GB', '8+256', '4+128', '12+256', '2+32', '12+512', '8-128', '512 GB'];
  expect(mixed.filter(m => !isJunkMemory(m))).toEqual(['64 GB', '128 GB', '256 GB', '512 GB']);
});

test('isJunkStaff filters test / dummy data while keeping genuine staff names', () => {
  const junkStaff = [
    'test', 'testing', 'test user', 'test staff', 'tester', 'test 1',
    'dummy', 'dummy user', 'demo', 'sample', 'temp',
    'admin', 'admin user', 'super admin', 'owner', 'staff',
    'asdf', 'asd', 'qwerty', 'xyz', 'aaa',
    'dealer', 'walk-in', 'customer', 'unknown',
    '9876543210', '12345', '1', '-', '.', '..', '',
  ];
  for (const j of junkStaff) {
    expect(isJunkStaff(j)).toBe(true);
  }

  const validStaff = ['Praveen', 'Deepak Gunaganti', 'Suresh', 'Rahul Sharma', 'Anil Kumar'];
  for (const v of validStaff) {
    expect(isJunkStaff(v)).toBe(false);
  }

  const mixed = ['Praveen', 'test user', 'admin', 'dummy', 'Deepak Gunaganti', 'asdf', 'Suresh', '9876543210', 'Dealer'];
  expect(mixed.filter(s => !isJunkStaff(s))).toEqual(['Praveen', 'Deepak Gunaganti', 'Suresh']);
});
