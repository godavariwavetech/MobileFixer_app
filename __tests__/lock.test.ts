import { checkPin, clearLock, hasPin, MAX_TRIES, setPin, shouldOfferLock } from '../src/lock';

test('app PIN: right PIN opens and resets the count; wrong ones count down to logout', async () => {
  expect(await shouldOfferLock()).toBe(true);
  await setPin('1234');
  expect([await hasPin(), await shouldOfferLock()]).toEqual([true, false]);
  expect(await checkPin('0000')).toEqual({ left: MAX_TRIES - 1 });
  expect(await checkPin('1234')).toBe(true);
  for (let i = 1; i < MAX_TRIES; i++) await checkPin('9999');
  expect(await checkPin('9999')).toEqual({ left: 0 });
  await clearLock();
  expect([await hasPin(), await shouldOfferLock()]).toEqual([false, true]);
});
