import { stepStatus } from '../src/api';
import { validateTechnician } from '../src/screens/TechnicianScreens';

test('progress step drives the job-sheet status', () => {
  expect(stepStatus('received')).toBe('pending');
  expect(stepStatus('diagnosing')).toBe('pending');
  expect(stepStatus('in_progress')).toBe('in_progress');
  expect(stepStatus('ready')).toBe('ready');
  expect(stepStatus('delivered')).toBe('delivered');
});

test('add technician validation', () => {
  expect(validateTechnician({ name: 'Deepak', phone: '9876512345' })).toEqual([]);
  expect(validateTechnician({ name: ' ', phone: '12345' })).toEqual(['Full name', 'Mobile number']);
});
