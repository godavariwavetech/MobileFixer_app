import { getMe, logout, setOnUserChanged, verifyOtp } from '../src/api';
import { api, saveToken } from '../src/http';

jest.mock('../src/http', () => ({ api: jest.fn(), saveToken: jest.fn() }));
const request = jest.mocked(api);
const owner = { id: '1', name: 'Owner', phone: '9876543210', shopName: 'Shop', role: 'owner' as const };
const technician = { ...owner, id: '2', name: 'Tech', role: 'technician' as const };

beforeEach(() => { jest.clearAllMocks(); setOnUserChanged(() => {}); });

test('technician entry never saves an owner session, including an older server ignoring login mode', async () => {
  request.mockResolvedValue({ token: 'owner-token', user: owner });
  await expect(verifyOtp({ phone: owner.phone, otp: '123456', mode: 'technician' })).rejects.toThrow('not registered as a technician');
  expect(saveToken).not.toHaveBeenCalled();
});

test('technician verification publishes the authenticated role and persists its token', async () => {
  const changed = jest.fn(); setOnUserChanged(changed);
  request.mockResolvedValue({ token: 'tech-token', user: technician });
  await verifyOtp({ phone: technician.phone, otp: '123456', mode: 'technician' });
  expect(request).toHaveBeenCalledWith('POST', '/auth/verify-otp', { phone: technician.phone, otp: '123456', mode: 'technician' });
  expect(saveToken).toHaveBeenCalledWith('tech-token');
  expect(changed).toHaveBeenCalledWith(technician);
});

test('restoring a session gets its role from the server; logout clears it', async () => {
  const changed = jest.fn(); setOnUserChanged(changed);
  request.mockResolvedValue(technician);
  await getMe(); expect(changed).toHaveBeenLastCalledWith(technician);
  await logout(); expect(changed).toHaveBeenLastCalledWith(null);
  expect(saveToken).toHaveBeenLastCalledWith(null);
});
