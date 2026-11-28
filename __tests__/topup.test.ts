import { topupMessage } from '../src/topup';
import { addMoneyAmount } from '../src/screens/RechargeScreens';

test('top-up messages: only "paid" says money was added', () => {
  expect(topupMessage('paid', 1500)).toEqual({ ok: true, title: 'Wallet topped up', body: 'New balance ₹1,500.' });
  expect(topupMessage('verifying', 0).title).toBe('Payment being verified');
  expect(topupMessage('created', 0).ok).toBe(true);
  expect(topupMessage('rejected', 0).ok).toBe(false);
  expect(topupMessage('expired', 0).ok).toBe(false);
});

test('RC wallet short: add what is missing, at least the minimum', () => {
  expect(addMoneyAmount(299, 100, 100)).toBe(199);
  expect(addMoneyAmount(299, 250, 100)).toBe(100);
});
