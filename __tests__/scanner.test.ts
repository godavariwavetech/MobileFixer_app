import { imeiFrom } from '../src/scanner';

test('IMEI from a scanned label', () => {
  expect(imeiFrom('356789012345678')).toBe('356789012345678');
  expect(imeiFrom('IMEI1: 356789012345678 IMEI2: 356789012345679')).toBe('356789012345678');
  expect(imeiFrom('SN 12-34')).toBe('1234');
});
