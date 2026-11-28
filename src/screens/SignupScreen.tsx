// New shop signup (after OTP): owner + shop details and a shop photo, then it waits for Mobile Fixer admin approval.
// status new / rejected = the form (rejected shows the admin's reason); pending = "waiting" with a status check.
import React, { useCallback, useState } from 'react';
import { Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMe, logout, SignupForm, submitSignup, User } from '../api';
import { Button } from '../components/Button';
import { Field, pickPhoto, Section } from '../components/form';
import { goHome } from '../home';
import { showError, showMissing } from '../notify';
import { colors } from '../theme';
import AddPhoto from '../assets/ic/add-photo.svg';
import Clock from '../assets/ic/clock.svg';

const digits = (t: string) => t.replace(/\D/g, '').slice(0, 10);

export function SignupScreen({ navigation }: NativeStackScreenProps<RootStack, 'Signup'>) {
  const [me, setMe] = useState<User>();
  const [f, setF] = useState<SignupForm & { confirm: string }>({ name: '', shopName: '', address: '', email: '', altPhone: '', photo: null, password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }));

  // Status check on open / return: approved -> into the app.
  const refresh = useCallback(async () => {
    try {
      const u = await getMe();
      if (u.status === 'approved') return goHome(navigation, u);
      setMe(u);
      setF(x => ({ ...x, name: x.name || u.name || '', shopName: x.shopName || (u.shopName === 'My Shop' ? '' : u.shopName) }));
    } catch (e) {
      showError(e, 'Could not check your account');
    }
  }, [navigation]);
  useFocusEffect(useCallback(() => void refresh(), [refresh]));

  const out = () => logout().finally(() => navigation.reset({ index: 0, routes: [{ name: 'Login' }] }));

  const submit = async () => {
    const missing = [
      !f.name.trim() && 'Your Name',
      !f.shopName.trim() && 'Shop Name',
      !f.address.trim() && 'Shop Address',
      !f.photo && 'Shop Photo',
      f.altPhone && !/^[6-9]\d{9}$/.test(f.altPhone) && 'Alternate Mobile (10 digits)',
      f.email && !/^\S+@\S+\.\S+$/.test(f.email.trim()) && 'Email',
      f.password.length < 6 && 'Password (min 6 characters)',
      f.password !== f.confirm && 'Confirm Password (does not match)',
    ].filter(Boolean) as string[];
    if (missing.length) return showMissing(missing);
    setBusy(true);
    try {
      const { confirm: _c, ...form } = f;
      setMe(await submitSignup(form));
    } catch (e) {
      showError(e, 'Could not send');
    } finally {
      setBusy(false);
    }
  };

  if (!me) return <SafeAreaView style={s.screen} />;
  if (me.status === 'pending')
    return (
      <SafeAreaView style={[s.screen, s.wait]}>
        <View style={s.waitIcon}>
          <Clock width={32} height={32} />
        </View>
        <Text style={[s.h1, { textAlign: 'center' }]}>Waiting for approval</Text>
        <Text style={[s.sub, { textAlign: 'center' }]}>
          Thanks{me.name ? `, ${me.name}` : ''}! Mobile Fixer will check {me.shopName ? `"${me.shopName}"` : 'your shop'} and approve it soon. Open the app again later, or tap Check status.
        </Text>
        <Button title="Check status" onPress={refresh} style={{ alignSelf: 'stretch' }} />
        <Button kind="secondary" title="Log out" onPress={out} style={{ alignSelf: 'stretch' }} />
      </SafeAreaView>
    );

  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 6 }}>
            <Text style={s.h1}>Create your shop account</Text>
            <Text style={s.sub}>+91 {me.phone} is verified. Fill in your shop details. Mobile Fixer approves new shops before you can use the app.</Text>
          </View>
          {me.status === 'rejected' && (
            <View style={s.rejected}>
              <Text style={s.rejTitle}>Not approved</Text>
              <Text style={s.rejText}>{me.rejectReason || 'Please check your details and send again.'}</Text>
            </View>
          )}

          <Section title="YOUR DETAILS">
            <Field label="Your Name" required value={f.name} onChangeText={set('name')} placeholder="Full name" style={{ flex: 0 }} />
            <Field label="Mobile Number" value={`+91 ${me.phone}`} onChangeText={() => {}} editable={false} tint style={{ flex: 0 }} />
            <Field label="Alternate Mobile" value={f.altPhone} onChangeText={t => set('altPhone')(digits(t))} keyboardType="phone-pad" maxLength={10} placeholder="Optional" style={{ flex: 0 }} />
            <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" placeholder="Optional" style={{ flex: 0 }} />
          </Section>

          <Section title="SHOP DETAILS">
            <Field label="Shop Name" required value={f.shopName} onChangeText={set('shopName')} placeholder="Shown on your invoices" style={{ flex: 0 }} />
            <Field label="Shop Address" required value={f.address} onChangeText={set('address')} placeholder="Door no., street, city, PIN" multiline style={{ flex: 0 }} />
            <Text style={s.label}>
              Shop Photo <Text style={{ color: 'red' }}>*</Text>
            </Text>
            <Pressable
              style={s.photo}
              onPress={() => pickPhoto('Shop photo').then(p => p && setF(x => ({ ...x, photo: p })), e => showError(e, 'Could not add the photo'))}
              accessibilityRole="button"
              accessibilityLabel={f.photo ? 'Change shop photo' : 'Add shop photo'}>
              {f.photo ? (
                <Image source={{ uri: f.photo.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <>
                  <AddPhoto width={32} height={32} />
                  <Text style={s.photoText}>Add a photo of your shop front</Text>
                </>
              )}
            </Pressable>
            {f.photo && <Text style={s.small}>Tap the photo to change it.</Text>}
          </Section>

          <Section title="LOGIN PASSWORD">
            <Text style={s.small}>Log in with your mobile number and this password, or with OTP. It also opens the web dashboard.</Text>
            <Field label="Password" required value={f.password} onChangeText={set('password')} secure placeholder="Min 6 characters" style={{ flex: 0 }} />
            <Field label="Confirm Password" required value={f.confirm} onChangeText={set('confirm')} secure style={{ flex: 0 }} />
          </Section>

          <Button title={me.status === 'rejected' ? 'Send again for approval' : 'Send for approval'} onPress={submit} loading={busy} />
          <Button kind="secondary" title="Log out" onPress={out} disabled={busy} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16, paddingBottom: 32 },
  h1: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: colors.ink, textAlign: 'left' },
  sub: { fontSize: 14, lineHeight: 20, color: colors.muted },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink },
  small: { fontSize: 12, color: colors.gray },
  photo: { height: 170, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
  photoText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  rejected: { backgroundColor: '#fef3f2', borderRadius: 12, borderWidth: 1, borderColor: '#fecdca', padding: 12, gap: 4 },
  rejTitle: { fontSize: 14, fontWeight: '700', color: colors.danger },
  rejText: { fontSize: 13, color: '#7a271a' },
  wait: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  waitIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
});
