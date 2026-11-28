import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TechnicianHomeScreen, TechnicianProfileScreen } from '../src/screens/TechnicianHomeScreen';
import { Button } from '../src/components/Button';
import { getJobSheets, getMyTechnician, getTechnician } from '../src/api';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void) => { require('react').useEffect(callback, [callback]); },
}));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'), getJobSheets: jest.fn(), getMyTechnician: jest.fn(), getTechnician: jest.fn(),
}));
const navigation = { navigate: jest.fn(), goBack: jest.fn(), reset: jest.fn() };
const wrap = (child: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}>{child}</SafeAreaProvider>
);
beforeEach(() => jest.clearAllMocks());

test('technician home opens the personal profile and has no chat (chat is for retailers only)', async () => {
  jest.mocked(getJobSheets).mockResolvedValue([]);
  let screen!: TestRenderer.ReactTestRenderer;
  await act(async () => { screen = TestRenderer.create(wrap(<TechnicianHomeScreen navigation={navigation as never} route={{ key: 'main', name: 'Main' }} />)); });
  expect(screen.root.findAll(node => node.props.accessibilityLabel === 'Chat Rooms')).toHaveLength(0);
  for (const [label, route] of [['My Profile', 'Profile']]) {
    const card = screen.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
    expect(card).toBeDefined();
    await act(async () => { card.props.onPress(); });
    expect(navigation.navigate).toHaveBeenLastCalledWith(route);
  }
  await act(async () => { screen.unmount(); });
});

test('My Profile shows technician details without the owner assignment action', async () => {
  jest.mocked(getMyTechnician).mockResolvedValue({ technician: {
    id: '10', name: 'Anil', phone: '9876543210', role: 'Senior Technician', since: 2024, color: '#2f5ddc',
    skills: ['Display'], status: 'available', activeJobs: 0, doneThisMonth: 3, rating: null, appLogin: true, photo: null,
  }, jobs: [] });
  let screen!: TestRenderer.ReactTestRenderer;
  await act(async () => { screen = TestRenderer.create(wrap(<TechnicianProfileScreen navigation={navigation as never} route={{ key: 'profile', name: 'Profile' }} />)); });
  expect(getMyTechnician).toHaveBeenCalledTimes(1);
  expect(getTechnician).not.toHaveBeenCalled();
  const buttons = screen.root.findAllByType(Button).map(button => button.props.title);
  expect(buttons).not.toContain('Assign New Job');
  expect(buttons).toContain('Log Out');
  const rendered = JSON.stringify(screen.toJSON());
  expect(rendered).toContain('Anil');
  expect(rendered).toContain('Display');
  expect(rendered).toContain('CURRENT JOBS');
  await act(async () => { screen.unmount(); });
});
