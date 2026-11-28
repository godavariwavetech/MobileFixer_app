import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { JobSheetDetailsScreen } from '../src/screens/JobSheetDetailsScreen';
import { Button } from '../src/components/Button';
import { getJob, getMe, JobDetail, updateJobSheet } from '../src/api';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (callback: () => void) => {
    require('react').useEffect(callback, [callback]);
  },
}));

jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getJob: jest.fn(),
  getMe: jest.fn(),
  cancelJob: jest.fn(),
  receiveJobPayment: jest.fn(),
  updateJobSheet: jest.fn(),
}));

const mockJob: JobDetail = {
  id: 'js-101',
  number: 'JS-101',
  trackUrl: '/r/101-abc',
  customer: 'Vikram Singh',
  customerPhone: '9876543210',
  device: 'iPhone 14 Pro',
  problem: 'Broken Screen',
  problems: [
    { name: 'OLED Display Replacement', price: 6000 },
    { name: 'Tempered Glass', price: 500 },
  ],
  amount: 6500,
  advance: 2000,
  dueAt: '2026-11-20T18:00:00Z',
  priority: 'urgent',
  status: 'pending',
  technicianId: 'tech-1',
  technicianName: 'Rajesh Sharma',
  lockType: 'pattern',
  screenLock: '1-2-3-5-9',
  photo: { name: 'intake.jpg', uri: 'file://intake.jpg', type: 'image/jpeg' },
  photos: [{ name: 'board.jpg', uri: 'file://board.jpg', type: 'image/jpeg' }],
  progress: [
    { step: 'received', at: '2026-11-17T10:00:00Z', note: 'Phone received with cracked front' },
  ],
  createdAt: '2026-11-17T10:00:00Z',
};

const navigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
};

const wrap = (child: React.ReactNode) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 400, height: 800 },
      insets: { top: 0, bottom: 0, left: 0, right: 0 },
    }}>
    {child}
  </SafeAreaProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getMe).mockResolvedValue({ shopName: 'MobileFix Care' } as never);
  jest.mocked(getJob).mockResolvedValue(mockJob);
});

test('JobSheetDetailsScreen displays full details and allows navigation to UpdateJobStatus', async () => {
  let screen!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    screen = TestRenderer.create(
      wrap(
        <JobSheetDetailsScreen
          navigation={navigation as never}
          route={{ key: 'JobSheetDetails-1', name: 'JobSheetDetails', params: { jobId: 'js-101' } }}
        />,
      ),
    );
  });

  expect(getJob).toHaveBeenCalledWith('js-101');

  const text = JSON.stringify(screen.toJSON());
  expect(text).toContain('iPhone 14 Pro');
  expect(text).toContain('Vikram Singh');
  expect(text).toContain('9876543210');
  expect(text).toContain('OLED Display Replacement');
  expect(text).toContain('Tempered Glass');
  expect(text).toContain('Rajesh Sharma');
  expect(text).toContain('Follow numbers 1 to 9 in order');

  // Verify "Update Status" button navigates to UpdateJobStatus
  const updateBtn = screen.root.findAllByType(Button).find(b => b.props.title === 'Update Status');
  expect(updateBtn).toBeDefined();

  await act(async () => {
    updateBtn!.props.onPress();
  });

  expect(navigation.navigate).toHaveBeenCalledWith('UpdateJobStatus', { jobId: 'js-101' });

  // Verify "Print / Slip" button is present
  const printBtn = screen.root.findAllByType(Button).find(b => b.props.title === 'Print / Slip');
  expect(printBtn).toBeDefined();

  await act(async () => {
    screen.unmount();
  });
});

test('JobSheetDetailsScreen provides Edit button and allows editing job sheet details', async () => {
  jest.mocked(updateJobSheet).mockResolvedValue({
    ...mockJob,
    device: 'iPhone 14 Pro Max',
    amount: 7000,
  });

  let screen!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    screen = TestRenderer.create(
      wrap(
        <JobSheetDetailsScreen
          navigation={navigation as never}
          route={{ key: 'JobSheetDetails-1', name: 'JobSheetDetails', params: { jobId: 'js-101' } }}
        />,
      ),
    );
  });

  // Find Edit button in bottom bar
  const editBtn = screen.root.findAllByType(Button).find(b => b.props.title === 'Edit');
  expect(editBtn).toBeDefined();

  // Open edit modal
  await act(async () => {
    editBtn!.props.onPress();
  });

  // Check that edit modal is open
  const textBeforeSave = JSON.stringify(screen.toJSON());
  expect(textBeforeSave).toContain('Edit Job #JS-101');

  // Trigger Save Changes
  const saveBtn = screen.root.findAllByType(Button).find(b => b.props.title === 'Save Changes');
  expect(saveBtn).toBeDefined();

  await act(async () => {
    await saveBtn!.props.onPress();
  });

  expect(updateJobSheet).toHaveBeenCalledWith(
    'js-101',
    expect.objectContaining({
      model: 'iPhone 14 Pro',
      advance: 2000,
      priority: 'urgent',
    }),
  );

  await act(async () => {
    screen.unmount();
  });
});
