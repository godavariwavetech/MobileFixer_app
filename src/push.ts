// Chat push notifications. Every chat group the retailer hasn't muted = one FCM topic this phone listens to
// (native PushModule.kt); the server pushes each new message to its group's topic.
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { getChatRooms } from './api';

const push: { subscribe(t: string): Promise<void>; unsubscribe(t: string): Promise<void>; reset(): Promise<void> } | undefined = NativeModules.Push;

export const setRoomPush = (topic: string, on: boolean) => push?.[on ? 'subscribe' : 'unsubscribe'](topic).catch(() => {});

// After login / app start (shop owners only): ask once for notification permission, then match topics to the groups.
export async function syncPush() {
  if (!push) return;
  if (Platform.OS === 'android' && Platform.Version >= 33) await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => {});
  const rooms = await getChatRooms().catch(() => []);
  await Promise.all(rooms.map(r => setRoomPush(r.topic, !r.muted)));
}

export const resetPush = () => push?.reset().catch(() => {});
