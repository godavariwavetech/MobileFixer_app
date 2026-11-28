import { historyFrom, validateDth, validateMobileRecharge } from '../src/screens/RechargeScreens';

const ok = { number: '9876543210', operator: 'Jio', circle: 'Karnataka', amount: '299' };

test('mobile recharge validation', () => {
  expect(validateMobileRecharge(ok)).toEqual([]);
  expect(validateMobileRecharge({ ...ok, number: '5876543210' })).toEqual(['Mobile Number']);
  expect(validateMobileRecharge({ ...ok, operator: '', circle: '' })).toEqual(['Operator', 'Circle / State']);
  expect(validateMobileRecharge({ ...ok, amount: '5' })).toEqual(['Recharge Amount']);
});

test('dth validation', () => {
  expect(validateDth({ provider: 'Tata Play', subscriberId: '1023456789', amount: '350' })).toEqual([]);
  expect(validateDth({ provider: 'Tata Play', subscriberId: '123', amount: '350' })).toEqual(['Subscriber ID']);
});

test('history ranges', () => {
  const now = new Date(2026, 9, 24, 12);
  expect(new Date(historyFrom('Today', null, now)).getDate()).toBe(24);
  expect(new Date(historyFrom('7 days', null, now)).getDate()).toBe(18);
  expect(new Date(historyFrom('30 days', null, now)).getMonth()).toBe(8);
});
