import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoginScreen } from '../src/screens/LoginScreen';
import { Button } from '../src/components/Button';
import { sendOtp } from '../src/api';

jest.mock('../src/api', () => ({ sendOtp: jest.fn() }));

test('Continue as Technician selects OTP login without navigating into the owner app', async () => {
  const navigation = { navigate: jest.fn(), replace: jest.fn() };
  let screen!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    screen = TestRenderer.create(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}>
        <LoginScreen navigation={navigation as never} route={{ key: 'login', name: 'Login' }} />
      </SafeAreaProvider>,
    );
  });
  await act(async () => {
    screen.root.findAllByType(Button).find(button => button.props.title === 'Continue as Technician')!.props.onPress();
  });
  expect(navigation.navigate).not.toHaveBeenCalled();
  expect(navigation.replace).not.toHaveBeenCalled();
  expect(screen.root.findAllByType(Button).some(button => button.props.title === 'Back to Owner Login')).toBe(true);
  await act(async () => { screen.root.findByType(TextInput).props.onChangeText('9876543210'); });
  jest.mocked(sendOtp).mockResolvedValue({ resendAfterSec: 30 });
  await act(async () => { await screen.root.findAllByType(Button).find(button => button.props.title === 'Send OTP')!.props.onPress(); });
  expect(sendOtp).toHaveBeenCalledWith({ phone: '9876543210', mode: 'technician' });
  expect(navigation.navigate).toHaveBeenCalledWith('Verify', { phone: '9876543210', resendAfterSec: 30, mode: 'technician' });
  await act(async () => { screen.unmount(); });
});
