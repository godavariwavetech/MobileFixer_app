import { withBuyer } from '../src/screens/MobileDetailsScreen';

test('mobile details: the verified mark follows the saved number', () => {
  const saved = { verifyMobile: true, verifyAadhaar: true, buyer: { name: 'Asha', phone: '9876543210', address: '', aadhaar: '123412341234' } } as any;
  const changed = withBuyer(saved, 'phone', '987654321', saved);
  expect([changed.verifyMobile, changed.verifyAadhaar]).toEqual([false, true]);
  expect(withBuyer(changed, 'phone', '9876543210', saved).verifyMobile).toBe(true);
  expect(withBuyer(saved, 'aadhaar', '', saved).verifyAadhaar).toBe(false);
  expect(withBuyer(saved, 'name', 'Ravi', saved)).toMatchObject({ verifyMobile: true, verifyAadhaar: true });
  expect(withBuyer(saved, 'phone', '9876543210', { ...saved, verifyMobile: false }).verifyMobile).toBe(false);
});
