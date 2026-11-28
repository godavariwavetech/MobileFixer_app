import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { sendOtp, verifyOtp } from '../api';
import { goHome } from '../home';
import { Button } from '../components/Button';
import { colors, radius } from '../theme';
import Back from '../assets/back.svg';
import Lock from '../assets/lock.svg';

import { showError } from '../notify';
const LEN = 6;
const fmt = (p: string) => `+91 ${p.slice(0, 5)} ${p.slice(5)}`;

export function VerifyScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'Verify'>) {
  const { phone, mode } = route.params;
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [otp, setOtp] = useState('');
  const [left, setLeft] = useState(route.params.resendAfterSec);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);

  const resend = async () => {
    setOtp('');
    try {
      const r = await sendOtp({ phone, mode });
      setLeft(r.resendAfterSec);
    } catch (e) {
      showError(e, 'Could not resend code');
    }
  };

  const submit = async () => {
    setLoading(true);
    setError('');
    try {
      await goHome(navigation, (await verifyOtp({ phone, otp, mode })).user);
    } catch (e: any) {
      setError(e.message ?? 'Verification failed');
      showError(e, 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={s.nav}>
          <Pressable style={s.back} onPress={navigation.goBack} accessibilityLabel="Back" hitSlop={8}>
            <Back width={20} height={20} />
          </Pressable>
          <Text style={s.navTitle}>Verify number</Text>
        </View>

        <View style={s.form}>
          <View style={s.lockBox}>
            <Lock width={28} height={28} />
          </View>

          <View style={{ gap: 12 }}>
            <Text style={s.h1}>Enter the 6-digit code</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Text style={s.muted}>Sent to {fmt(phone)}</Text>
              <Pressable onPress={navigation.goBack} hitSlop={8}>
                <Text style={[s.strong, { color: colors.blue }]}>Change</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ gap: 20 }}>
            {/* One hidden input drives the six boxes, so paste and SMS autofill work. */}
            <Pressable style={s.boxes} onPress={() => input.current?.focus()}>
              {Array.from({ length: LEN }, (_, i) => (
                <View
                  key={i}
                  style={[s.box, i === Math.min(otp.length, LEN - 1) && s.boxActive, !!error && { borderColor: '#d92d20' }]}>
                  <Text style={s.digit}>{otp[i] ?? ''}</Text>
                </View>
              ))}
              <TextInput
                ref={input}
                value={otp}
                onChangeText={t => {
                  setOtp(t.replace(/\D/g, '').slice(0, LEN));
                }}
                keyboardType="number-pad"
                maxLength={LEN}
                autoFocus
                autoComplete="sms-otp"
                textContentType="oneTimeCode"
                style={s.hidden}
                accessibilityLabel="Verification code"
              />
            </Pressable>

            {error ? <Text style={[s.muted, { color: '#d92d20' }]}>{error}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Text style={s.muted}>Didn’t get it?</Text>
              {left > 0 ? (
                <Text style={[s.strong, { color: colors.muted }]}>Resend in 0:{String(left).padStart(2, '0')}</Text>
              ) : (
                <Pressable onPress={resend} hitSlop={8}>
                  <Text style={[s.strong, { color: colors.blue }]}>Resend code</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>

        <View style={s.footer}>
          <Button title="Verify & continue" onPress={submit} disabled={otp.length < LEN} loading={loading} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  nav: { height: 56, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center' },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  navTitle: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 17, fontWeight: '600', color: colors.ink },
  form: { flex: 1, paddingTop: 40, paddingHorizontal: 24, gap: 32 },
  lockBox: { width: 56, height: 56, borderRadius: radius[16], backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: colors.ink },
  muted: { fontSize: 15, lineHeight: 24, color: colors.muted },
  strong: { fontSize: 15, lineHeight: 24, fontWeight: '600' },
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    height: 60,
    borderRadius: radius[12],
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderWidth: 1.5, borderColor: colors.primary },
  digit: { fontSize: 24, lineHeight: 30, fontWeight: '600', color: colors.ink },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  footer: { paddingHorizontal: 24, paddingBottom: 16 },
});
