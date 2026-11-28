import { enquiryWhen, matchEnquiry, validateEnquiry } from '../src/screens/EnquiryScreens';
import type { Enquiry } from '../src/api';

const now = new Date(2026, 9, 24, 12, 0);
const iso = (d: number, h = 10, m = 30) => new Date(2026, 9, d, h, m).toISOString();

test('enquiry list time line', () => {
  expect(enquiryWhen({ status: 'new', followUpAt: null, createdAt: iso(24) }, now)).toBe('Today, 10:30 AM');
  expect(enquiryWhen({ status: 'quoted', followUpAt: null, createdAt: iso(23, 18, 15) }, now)).toBe('Yesterday, 6:15 PM');
  expect(enquiryWhen({ status: 'closed', followUpAt: null, createdAt: iso(21) }, now)).toBe('3 days ago');
  expect(enquiryWhen({ status: 'follow_up', followUpAt: iso(25), createdAt: iso(23) }, now)).toBe('Follow-up tomorrow');
  expect(enquiryWhen({ status: 'follow_up', followUpAt: iso(22), createdAt: iso(20) }, now)).toBe('Follow-up overdue');
});

test('new enquiry validation', () => {
  expect(validateEnquiry({ phone: '9876512345', quote: '' })).toEqual([]);
  expect(validateEnquiry({ phone: '12345', quote: '0' })).toEqual(['Mobile Number', 'Quote']);
});

test('matchEnquiry matches by model, brand, combined brand-model, customer name, phone, serial and issue', () => {
  const sample: Enquiry = {
    id: '1',
    name: 'Rahul Sharma',
    phone: '9876543210',
    color: '#2f5ddc',
    type: 'Repair',
    brand: 'Apple',
    model: 'iPhone 15 Pro',
    issue: 'Display cracked',
    quote: 8500,
    followUpAt: null,
    source: 'Walk-in',
    urgent: false,
    status: 'new',
    createdAt: new Date().toISOString(),
    activity: [],
  };

  // Match by model
  expect(matchEnquiry(sample, 'iPhone')).toBe(true);
  expect(matchEnquiry(sample, '15 pro')).toBe(true);
  expect(matchEnquiry(sample, 'iphone 15 pro')).toBe(true);
  expect(matchEnquiry(sample, 'iphone15pro')).toBe(true); // typed without spaces

  // Match by brand & combined brand + model
  expect(matchEnquiry(sample, 'Apple')).toBe(true);
  expect(matchEnquiry(sample, 'apple iphone')).toBe(true);

  // Match by customer name & phone
  expect(matchEnquiry(sample, 'Rahul')).toBe(true);
  expect(matchEnquiry(sample, '987654')).toBe(true);

  // Match by issue
  expect(matchEnquiry(sample, 'display')).toBe(true);

  // Non-matching query
  expect(matchEnquiry(sample, 'Samsung')).toBe(false);

  // Null-safety when brand or model are null / undefined
  const nullSample: any = {
    ...sample,
    brand: null,
    model: null,
    name: null,
  };
  expect(matchEnquiry(nullSample, 'iPhone')).toBe(false);
  expect(matchEnquiry(nullSample, '987654')).toBe(true);
  expect(matchEnquiry(nullSample, '')).toBe(true);
});
