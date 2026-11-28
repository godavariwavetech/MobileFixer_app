import { chatTime, dayLabel, daysBetween, due, fmtDate, inr, isValidImei, when } from '../src/format';

test('chat time labels', () => {
  const now = new Date(2026, 9, 24, 12, 0); // Sat 24 Oct 2026
  const at = (d: number, h = 10, m = 42) => new Date(2026, 9, d, h, m).toISOString();
  expect(chatTime(at(24), now)).toBe('10:42 AM');
  expect(chatTime(at(23), now)).toBe('Yesterday');
  expect(chatTime(at(19), now)).toBe('Mon');
  expect(chatTime(at(10), now)).toBe('10 Oct');
  expect(dayLabel(at(24), now)).toBe('Today');
  expect(dayLabel(at(10), now)).toBe('10 Oct 2026');
});

test('IMEI Luhn check digit', () => {
  expect(isValidImei('490154203237518')).toBe(true); // reference IMEI
  expect(isValidImei('490154203237517')).toBe(false); // wrong check digit
  expect(isValidImei('490154203237581')).toBe(false); // swapped digits
  expect(isValidImei('49015420323751')).toBe(false); // 14 digits
});

test('dates for forms', () => {
  expect(fmtDate(new Date(2026, 9, 1).toISOString())).toBe('01 Oct 2026');
  expect(daysBetween(new Date(2026, 9, 1).toISOString(), new Date(2026, 9, 16).toISOString())).toBe(15);
  expect(daysBetween(new Date(2026, 9, 16).toISOString(), new Date(2026, 9, 1).toISOString())).toBe(0);
});

test('inr uses Indian grouping', () => {
  expect(inr(485000)).toBe('₹4,85,000');
  expect(inr(805400)).toBe('₹8,05,400');
  expect(inr(1000)).toBe('₹1,000');
  expect(inr(900)).toBe('₹900');
  expect(inr(12345678)).toBe('₹1,23,45,678');
});

test('relative day labels', () => {
  const now = new Date(2026, 9, 24, 12, 0);
  expect(when(new Date(2026, 9, 24, 10, 30).toISOString(), now)).toBe('Today, 10:30 AM');
  expect(when(new Date(2026, 9, 23, 20, 45).toISOString(), now)).toBe('Yesterday, 8:45 PM');
  expect(when(new Date(2026, 9, 12, 0, 5).toISOString(), now)).toBe('12 Oct, 12:05 AM');
  expect(due(new Date(2026, 9, 24, 18, 0).toISOString(), now)).toBe('Due today, 6:00 PM');
  expect(due(new Date(2026, 9, 25, 11, 0).toISOString(), now)).toBe('Due tomorrow, 11:00 AM');
  expect(due(new Date(2026, 9, 26, 9, 0).toISOString(), now)).toBe('Due in 2 days');
  expect(due(new Date(2026, 9, 23, 9, 0).toISOString(), now)).toBe('Overdue by 1 day');
});
