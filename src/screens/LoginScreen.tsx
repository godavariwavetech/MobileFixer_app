import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { LoginMode, passwordLogin, sendOtp } from '../api';
import { Button } from '../components/Button';
import { Segment } from '../components/ui';
import { goHome } from '../home';
import { colors, radius } from '../theme';
import Info from '../assets/info.svg';

import { showError } from '../notify';

type Tab = 'otp' | 'password';

// Owner: OTP or mobile + password (same as the web dashboard). Technician and new-shop signup: OTP only.
export function LoginScreen({ navigation }: NativeStackScreenProps<RootStack, 'Login'>) {
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<LoginMode>('owner');
  const [signup, setSignup] = useState(false); // new shop: verify the number by OTP, then the signup form
  const [tab, setTab] = useState<Tab>('otp');
  const [password, setPassword] = useState('');
  const usePassword = tab === 'password' && mode === 'owner' && !signup;
  const valid = /^[6-9]\d{9}$/.test(phone) && (!usePassword || password.length > 0);

  const submit = async () => {
    setLoading(true);
    setError('');
    const what = usePassword ? 'Could not log in' : 'Could not send OTP';
    try {
      if (usePassword) return await goHome(navigation, (await passwordLogin(phone, password)).user);
      const { resendAfterSec } = await sendOtp({ phone, mode });
      navigation.navigate('Verify', { phone, resendAfterSec, mode });
    } catch (e: any) {
      setError(e.message ?? what);
      showError(e, what);
    } finally {
      setLoading(false);
    }
  };
  const switchTo = (next: { mode?: LoginMode; signup?: boolean; tab?: Tab }) => {
    if (next.mode) setMode(next.mode);
    if (next.signup !== undefined) setSignup(next.signup);
    if (next.tab) setTab(next.tab);
    setError('');
  };

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <View style={s.brand}>
            <Image source={require('../assets/logo.png')} style={{ width: 176, height: 160 }} resizeMode="contain" />
          </View>

          <View style={s.form}>
            <View style={{ gap: 8 }}>
              <Text style={s.h1}>{mode === 'technician' ? 'Technician Login' : signup ? 'Create your\nshop account' : 'Welcome to\nMobile Fixer'}</Text>
              <Text style={s.sub}>
                {mode === 'technician'
                  ? 'Use the number your shop owner enabled for App Login.'
                  : signup
                    ? 'Verify your mobile number with OTP, then fill in your shop details. Mobile Fixer approves new shops.'
                    : 'Log in to book and manage your repairs.'}
              </Text>
            </View>

            {mode === 'owner' && !signup && (
              <Segment items={[{ key: 'otp', label: 'OTP' }, { key: 'password', label: 'Password' }]} value={tab} onChange={k => switchTo({ tab: k })} />
            )}

            <View style={{ gap: 12 }}>
              <View style={[s.field, error ? { borderColor: '#d92d20' } : null]}>
                <Text style={s.prefix}>+91</Text>
                <View style={s.divider} />
                <TextInput
                  style={s.input}
                  value={phone}
                  onChangeText={t => setPhone(t.replace(/\D/g, ''))}
                  placeholder="98765 43210"
                  placeholderTextColor={colors.muted}
                  keyboardType="phone-pad"
                  maxLength={10}
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  accessibilityLabel="Mobile number"
                />
                <View style={s.floatLabel}>
                  <Text style={s.floatLabelText}>Mobile number</Text>
                </View>
              </View>
              {usePassword && (
                <View style={[s.field, { borderColor: error ? '#d92d20' : colors.border }]}>
                  <TextInput
                    style={s.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Password"
                    placeholderTextColor={colors.muted}
                    secureTextEntry
                    autoComplete="password"
                    onSubmitEditing={() => valid && submit()}
                    accessibilityLabel="Password"
                  />
                </View>
              )}
              <View style={s.help}>
                <Info width={16} height={16} />
                <Text style={[s.helpText, { flex: 1 }, error ? { color: '#d92d20' } : null]}>
                  {error || (usePassword ? 'Same password as the web dashboard' : 'We will send a 6-digit OTP to verify your number')}
                </Text>
              </View>
              {usePassword && (
                <Text style={[s.link, { fontSize: 14 }]} onPress={() => switchTo({ tab: 'otp' })} accessibilityRole="button">
                  Forgot password? Log in with OTP, then set a new one in Profile.
                </Text>
              )}
            </View>

            <View style={{ gap: 20 }}>
              <Button title={usePassword ? 'Log in' : 'Send OTP'} onPress={submit} disabled={!valid} loading={loading} />
              <View style={s.or}>
                <View style={s.line} />
                <Text style={s.helpText}>or</Text>
                <View style={s.line} />
              </View>
              <Button
                kind="secondary"
                title={mode === 'technician' ? 'Back to Owner Login' : 'Continue as Technician'}
                disabled={loading}
                onPress={() => switchTo({ mode: mode === 'technician' ? 'owner' : 'technician', signup: false })}
              />
              {mode === 'owner' && (
                <Text style={s.signup} onPress={() => switchTo({ signup: !signup })} accessibilityRole="button">
                  {signup ? 'Already have an account? ' : 'New shop? '}
                  <Text style={s.link}>{signup ? 'Log in' : 'Sign up'}</Text>
                </Text>
              )}
            </View>
          </View>

          <Text style={s.legal}>
            By continuing you agree to our{'\n'}
            <Text style={s.link}>Terms of Service</Text> and <Text style={s.link}>Privacy Policy</Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'space-between', paddingBottom: 16 },
  brand: { height: 244, alignItems: 'center', justifyContent: 'center', paddingTop: 36, paddingBottom: 32 },
  form: { paddingHorizontal: 24, gap: 32 },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: colors.ink },
  sub: { fontSize: 16, lineHeight: 24, color: colors.muted },
  field: {
    height: 60,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.blue,
    borderRadius: radius[12],
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  prefix: { fontSize: 16, color: colors.ink },
  divider: { width: 1, height: 24, backgroundColor: colors.border },
  input: { flex: 1, fontSize: 16, color: colors.ink, padding: 0 },
  floatLabel: { position: 'absolute', left: 7.5, top: -9.5, backgroundColor: colors.white, paddingHorizontal: 4 },
  floatLabelText: { fontSize: 12, lineHeight: 16, color: colors.muted },
  help: { flexDirection: 'row', gap: 8 },
  helpText: { flex: 0, fontSize: 13, lineHeight: 18, color: colors.muted },
  or: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  legal: { marginTop: 32, fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'center' },
  link: { color: colors.blue, fontWeight: '600' },
  signup: { fontSize: 15, color: colors.muted, textAlign: 'center' },
});
