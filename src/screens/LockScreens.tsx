// App lock: the PIN pad shown when the app opens (LockScreen, over everything) and the "set app PIN" flow
// (SetupLockScreen: after the first login, and from Profile → App Lock).
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { bioAvailable, bioOn, bioUnlock, checkPin, hasPin, markOffered, removeLock, setBio, setPin } from '../lock';
import { Checkbox, Section } from '../components/form';
import { Button } from '../components/Button';
import { colors } from '../theme';
import Lock from '../assets/lock.svg';
import Fingerprint from '../assets/ic/fingerprint.svg';

const LEN = 4;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

// 4 dots + number pad. `onBio` adds the fingerprint key (bottom left).
function PinPad({ title, sub, error, onDone, onBio }: { title: string; sub?: string; error?: string; onDone: (pin: string) => void; onBio?: () => void }) {
  const [pin, setPinText] = useState('');
  const press = (k: string) => {
    if (k === 'bio') return onBio?.();
    if (k === 'del') return setPinText(pin.slice(0, -1));
    const next = (pin + k).slice(0, LEN);
    setPinText(next);
    if (next.length === LEN) setTimeout(() => (onDone(next), setPinText('')), 120); // let the last dot fill first
  };
  return (
    <View style={s.pad}>
      <View style={s.lockBox}>
        <Lock width={28} height={28} />
      </View>
      <Text style={s.h1}>{title}</Text>
      {!!sub && <Text style={s.sub}>{sub}</Text>}
      <View style={s.dots} accessibilityLabel={`${pin.length} of ${LEN} digits entered`}>
        {Array.from({ length: LEN }, (_, i) => (
          <View key={i} style={[s.dot, i < pin.length && s.dotOn, !!error && s.dotErr]} />
        ))}
      </View>
      <Text style={s.error}>{error || ' '}</Text>
      <View style={s.keys}>
        {KEYS.map(k =>
          k === 'bio' && !onBio ? (
            <View key={k} style={[s.key, { backgroundColor: 'transparent' }]} />
          ) : (
            <Pressable
              key={k}
              style={({ pressed }) => [s.key, pressed && { backgroundColor: colors.blueTint }]}
              onPress={() => press(k)}
              accessibilityRole="button"
              accessibilityLabel={k === 'bio' ? 'Use fingerprint or face' : k === 'del' ? 'Delete' : k}>
              {k === 'bio' ? <Fingerprint width={30} height={30} /> : <Text style={s.keyText}>{k === 'del' ? '⌫' : k}</Text>}
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

// Shown over the app until the PIN or fingerprint / face matches. Too many wrong PINs = log out (OTP again).
export function LockScreen({ name, onUnlock, onLogout }: { name: string; onUnlock: () => void; onLogout: () => void }) {
  const [error, setError] = useState('');
  const [bio, setBioOn] = useState(false);
  const tryBio = () => bioUnlock().then(ok => ok && onUnlock());
  useEffect(() => {
    bioOn().then(on => {
      setBioOn(on);
      if (on) tryBio();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const done = async (pin: string) => {
    const r = await checkPin(pin);
    if (r === true) return onUnlock();
    if (r.left === 0) {
      Alert.alert('Too many wrong PINs', 'Log in again with OTP.');
      return onLogout();
    }
    setError(`Wrong PIN. ${r.left} ${r.left === 1 ? 'try' : 'tries'} left.`);
  };
  const forgot = () =>
    Alert.alert('Forgot PIN?', 'Log out and log in again with OTP or password. Then set a new PIN.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: onLogout },
    ]);

  return (
    <SafeAreaView style={s.screen}>
      <PinPad title={name ? `Welcome back, ${name}` : 'Welcome back'} sub="Enter your app PIN" error={error} onDone={done} onBio={bio ? tryBio : undefined} />
      <Text style={s.link} onPress={forgot} accessibilityRole="button">
        Forgot PIN?
      </Text>
    </SafeAreaView>
  );
}

// Set (or change) the app PIN: enter, confirm, then offer fingerprint / face. "Later" skips it (only after login).
export function SetupLockScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'SetupLock'>) {
  const fromProfile = !!route.params?.fromProfile;
  const [first, setFirst] = useState('');
  const [error, setError] = useState('');
  const [askBio, setAskBio] = useState(false);
  const finish = () => (fromProfile ? navigation.goBack() : navigation.reset({ index: 0, routes: [{ name: 'Main' }] }));

  const done = async (pin: string) => {
    if (!first) return setFirst(pin), setError('');
    if (pin !== first) return setFirst(''), setError('The PINs did not match. Try again.');
    await setPin(pin);
    if (await bioAvailable()) return setAskBio(true);
    finish();
  };
  const enableBio = async (on: boolean) => {
    // Turning it on asks for the finger / face once, so a phone without one enrolled doesn't save a lock that can't open.
    if (on && !(await bioUnlock())) return;
    await setBio(on);
    finish();
  };

  if (askBio)
    return (
      <SafeAreaView style={[s.screen, { justifyContent: 'center', padding: 24, gap: 16 }]}>
        <View style={[s.lockBox, { alignSelf: 'center' }]}>
          <Fingerprint width={30} height={30} />
        </View>
        <Text style={s.h1}>Use fingerprint or face?</Text>
        <Text style={s.sub}>Open Mobile Fixer with your fingerprint or face instead of typing the PIN. The PIN still works.</Text>
        <Button title="Turn on" onPress={() => enableBio(true)} />
        <Button kind="secondary" title="Not now" onPress={() => enableBio(false)} />
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={s.screen}>
      <PinPad
        key={first ? 'confirm' : 'enter'}
        title={first ? 'Confirm your PIN' : fromProfile ? 'Set a new app PIN' : 'Set an app PIN'}
        sub={first ? 'Enter the same 4 digits again' : 'You will enter it each time you open the app. It stays on this phone.'}
        error={error}
        onDone={done}
      />
      <Text style={s.link} onPress={() => (fromProfile ? navigation.goBack() : markOffered().then(finish))} accessibilityRole="button">
        {fromProfile ? 'Cancel' : 'Later'}
      </Text>
    </SafeAreaView>
  );
}

// Profile → APP LOCK: set / change the PIN, fingerprint / face on or off, remove the lock.
export function AppLockSection({ navigation }: { navigation: Pick<NativeStackNavigationProp<RootStack>, 'navigate'> }) {
  const [pin, setPinOn] = useState(false);
  const [bio, setBioState] = useState(false);
  const [canBio, setCanBio] = useState(false);
  useFocusEffect(
    useCallback(() => {
      hasPin().then(setPinOn);
      bioOn().then(setBioState);
      bioAvailable().then(setCanBio);
    }, []),
  );
  const toggleBio = async (on: boolean) => {
    if (on && !(await bioUnlock())) return;
    await setBio(on);
    setBioState(on);
  };
  const remove = () =>
    Alert.alert('Remove app lock?', 'The app will open without a PIN or fingerprint.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeLock().then(() => (setPinOn(false), setBioState(false))) },
    ]);
  return (
    <Section title="APP LOCK">
      <Text style={s.small}>{pin ? 'The app asks for your PIN each time it opens.' : 'Ask for a 4-digit PIN (or fingerprint / face) each time the app opens.'}</Text>
      {pin && canBio && <Checkbox label="Unlock with fingerprint / face" value={bio} onChange={toggleBio} />}
      <Button kind="outline" title={pin ? 'Change PIN' : 'Set app PIN'} onPress={() => navigation.navigate('SetupLock', { fromProfile: true })} style={{ height: 44 }} />
      {pin && (
        <Text style={[s.small, { color: colors.danger, fontWeight: '600' }]} onPress={remove} accessibilityRole="button">
          Remove app lock
        </Text>
      )}
    </Section>
  );
}

const s = StyleSheet.create({
  small: { fontSize: 12, color: colors.gray },
  screen: { flex: 1, backgroundColor: colors.bg },
  pad: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 10 },
  lockBox: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  h1: { fontSize: 22, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 18, marginTop: 16 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: colors.primary },
  dotOn: { backgroundColor: colors.primary },
  dotErr: { borderColor: colors.danger },
  error: { fontSize: 13, color: colors.danger, minHeight: 18 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', width: 288, justifyContent: 'center', gap: 12, marginTop: 8 },
  key: { width: 80, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  keyText: { fontSize: 26, fontWeight: '600', color: colors.ink },
  link: { textAlign: 'center', fontSize: 15, fontWeight: '600', color: colors.primary, paddingVertical: 20 },
});
