// Force update: the server says the lowest app version allowed (GET /app/version); older apps get a blocking screen.
import React from 'react';
import { BackHandler, Linking, Modal, NativeModules, StyleSheet, Text, View } from 'react-native';
import { api } from './http';
import { Button } from './components/Button';

const info: { versionCode: number; packageName: string } | undefined = NativeModules.AppInfo;

// true when this app is older than the server's minimum. Offline / server down = let them in.
export const mustUpdate = () =>
  api<{ minVersion: number }>('GET', '/app/version')
    .then(r => !!info && r.minVersion > info.versionCode)
    .catch(() => false);

const openStore = () => {
  const id = info?.packageName ?? 'com.nine2nine.mobilefixer';
  Linking.openURL(`market://details?id=${id}`).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${id}`));
};

export function UpdateRequired({ visible }: { visible: boolean }) {
  return (
    <Modal visible={visible} animationType="none" onRequestClose={() => BackHandler.exitApp()}>
      <View style={s.wrap}>
        <Text style={s.title}>Update required</Text>
        <Text style={s.body}>A new version of Mobile Fixer is available. Please update the app from Play Store to continue.</Text>
        <Button title="Update now" onPress={openStore} />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#fff' },
  title: { fontSize: 22, fontWeight: '700', color: '#101828', textAlign: 'center' },
  body: { fontSize: 15, color: '#475467', textAlign: 'center', lineHeight: 22 },
});
