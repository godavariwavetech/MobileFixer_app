jest.mock('../src/api', () => ({ getMe: jest.fn() }));
import { purchaseMessage } from '../src/whatsapp';

test('purchase bill message: bill no, every phone, IMEI and serial, amount', () => {
  const text = purchaseMessage({
    customer: 'Ravi', shop: 'Sai Mobiles', date: '2026-11-01T10:00:00Z', bill: { id: '1', number: 'PUR-1004', total: 39000 },
    phones: [{ brand: 'Vivo', model: 'Y56', imei1: '861234567890123', serial: 'R58M' }, { brand: 'Oppo', model: 'A79', imei1: '', serial: '' }],
  });
  expect(text).toContain('Hello Ravi,');
  expect(text).toContain('Thank you for selling your mobile to Sai Mobiles.');
  expect(text).toContain('Bill No: PUR-1004');
  expect(text).toContain('Mobile: Vivo Y56, Oppo A79');
  expect(text).toContain('Serial / IMEI: IMEI 861234567890123 / S/N R58M, —');
  expect(text).toContain('Amount: ₹39,000');
});

test('brand is not repeated when the model already starts with it', () => {
  const text = purchaseMessage({ customer: 'A', shop: 'S', date: null, bill: { id: '1', number: 'PUR-1', total: 1 }, phones: [{ brand: 'Nokia', model: 'nokia G42 5G', imei1: '', serial: '' }] });
  expect(text).toContain('Mobile: nokia G42 5G\n');
});
