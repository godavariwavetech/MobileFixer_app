// Indian grouping: 485000 -> ₹4,85,000 (integers only).
export const inr = (n: number) => '₹' + Math.round(n).toString().replace(/(\d)(?=(\d\d)+\d$)/g, '$1,');

// Stat tiles: ₹3.6L / ₹1.2Cr; below a lakh the full amount.
export const inrShort = (n: number) => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : inr(n));

const MONTHS =['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Calendar days from today (0 = today, -1 = yesterday, 1 = tomorrow).
export function dayDiff(iso: string, now = new Date()) {
  const a = new Date(iso);
  a.setHours(0, 0, 0, 0);
  const b = new Date(now);
  b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / 864e5);
}

export function time(iso: string) {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// "Today, 10:30 AM" / "Yesterday, 8:45 PM" / "12 Oct, 4:20 PM"
export function when(iso: string, now = new Date()) {
  const n = dayDiff(iso, now);
  const d = new Date(iso);
  const day = n === 0 ? 'Today' : n === -1 ? 'Yesterday' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return `${day}, ${time(iso)}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Chat list: "10:42 AM" today, "Yesterday", weekday within a week, else "12 Oct".
export function chatTime(iso: string, now = new Date()) {
  const n = dayDiff(iso, now);
  const d = new Date(iso);
  if (n === 0) return time(iso);
  if (n === -1) return 'Yesterday';
  if (n > -7) return DAYS[d.getDay()];
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

// Chat date chip: "Today" / "Yesterday" / "12 Oct 2026".
export function dayLabel(iso: string, now = new Date()) {
  const n = dayDiff(iso, now);
  return n === 0 ? 'Today' : n === -1 ? 'Yesterday' : fmtDate(iso);
}

// IMEI = 15 digits whose last digit is a Luhn check digit (catches most typos).
export function isValidImei(imei: string) {
  if (!/^\d{15}$/.test(imei)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let d = Number(imei[i]);
    if (i % 2 === 1) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return (10 - (sum % 10)) % 10 === Number(imei[14]);
}

// "01 Oct 2026"
export function fmtDate(iso: string) {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

// Whole days from `from` to `to` (never negative): bill date -> purchase date = "Used Days".
export const daysBetween = (from: string, to: string) => Math.max(0, dayDiff(to, new Date(from)));

// "Due today, 6:00 PM" / "Due tomorrow, 11:00 AM" / "Due in 2 days" / "Overdue by 1 day"
export function due(iso: string, now = new Date()) {
  const n = dayDiff(iso, now);
  if (n === 0) return `Due today, ${time(iso)}`;
  if (n === 1) return `Due tomorrow, ${time(iso)}`;
  if (n > 1) return `Due in ${n} days`;
  return `Overdue by ${-n} day${n === -1 ? '' : 's'}`;
}

// Search the way people type: case and spaces ignored, so "iphone13" finds "iPhone 13".
const squash = (s: string) => s.toLowerCase().replace(/\s+/g, '');
export const matches = (text: string | null | undefined, q: string) => !!text && squash(text).includes(squash(q));
