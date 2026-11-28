// My Profile (no Figma frame; built in the app's style). Opened from the Home avatar and the More profile card.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMe, getShop, logout, setLoginPassword, setShopLogo, setTxnPassword, Shop, updateMe, updateShop, User } from '../api';
import { AppLockSection } from './LockScreens';
import { Button } from '../components/Button';
import { Field, pickFile, Row, Section, Select } from '../components/form';
import { ShopLogo } from '../components/ShopLogo';
import { Avatar, Badge, RoundHeader } from '../components/ui';
import { colors } from '../theme';
import { digits } from './AddMobileScreen';
import { STATES } from './bill/InvoiceScreens';
import { showError, showSuccess } from '../notify';

type Props = NativeStackScreenProps<RootStack, 'Profile'>;
type Status = { saving?: boolean };
const NO_SHOP: Shop = { name: '', address: '', phone: '', email: '', state: '', gstin: '', bank: { name: '', account: '', ifsc: '', bank: '' }, hasTxnPassword: false, logo: null };

const SaveRow = ({ title, status, onPress }: { title: string; status: Status; onPress: () => void }) => <Button title={title} onPress={onPress} loading={status.saving} style={s.btn} />;

// Runs a save with a spinner on its button, then a pop-up either way.
const run = async (set: (s: Status) => void, ok: [string, string], f: () => Promise<unknown>) => {
  set({ saving: true });
  try {
    await f();
    showSuccess(...ok);
  } catch (e) {
    showError(e, 'Could not save');
  } finally {
    set({});
  }
};

export function ProfileScreen({ navigation }: Props) {
  const [me, setMe] = useState<User>();
  const [shop, setShop] = useState<Shop>();
  const [name, setName] = useState('');
  const [nameSt, setNameSt] = useState<Status>({});
  const [shopSt, setShopSt] = useState<Status>({});
  const [logoSt, setLogoSt] = useState<Status>({});
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwSt, setPwSt] = useState<Status>({});
  const [login, setLogin] = useState({ next: '', confirm: '' }); // app + web dashboard login password
  const [loginSt, setLoginSt] = useState<Status>({});
  const owner = me?.role === 'owner';

  useEffect(() => {
    getMe().then(u => {
      setMe(u);
      setName(u.name);
      // Shop details are owner-only on the server; technicians only see their own name.
      if (u.role === 'owner') getShop().then(setShop);
      else setShop(NO_SHOP);
    });
  }, []);

  if (!me || !shop) {
    return (
      <View style={s.screen}>
        <RoundHeader title="My Profile" onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      </View>
    );
  }

  const setF = (k: keyof Omit<Shop, 'bank' | 'hasTxnPassword' | 'logo'>) => (v: string) => setShop({ ...shop, [k]: v });
  const setB = (k: keyof Shop['bank']) => (v: string) => setShop({ ...shop, bank: { ...shop.bank, [k]: v } });

  const saveName = () =>
    run(setNameSt, ['Name saved', 'Your name is updated.'], async () => {
      await updateMe(name.trim());
      setMe({ ...me, name: name.trim() });
    });
  const saveShop = () =>
    run(setShopSt, ['Shop details saved', 'They now print on your invoices.'], async () => {
      const { hasTxnPassword: _h, logo: _l, ...body } = shop;
      const saved = await updateShop(body);
      setShop(saved);
      setMe({ ...me, shopName: saved.name });
    });
  const chooseLogo = async () => {
    if (logoSt.saving) return;
    const file = await pickFile(true).catch(e => (showError(e, 'Could not open files'), null));
    if (file) run(setLogoSt, ['Logo saved', 'It now prints on your invoices.'], async () => setShop(await setShopLogo(file)));
  };
  const saveLogin = () => {
    if (login.next.length < 6) return showError(new Error('Use at least 6 characters.'), 'Password too short');
    if (login.next !== login.confirm) return showError(new Error('The two passwords do not match.'), 'Passwords differ');
    return run(setLoginSt, ['Login password saved', 'Use it with your mobile number on the login screen.'], async () => {
      await setLoginPassword(login.next);
      setLogin({ next: '', confirm: '' });
    });
  };
  const savePw = () => {
    if (pw.next.length < 4) return showError(new Error('Use at least 4 characters.'), 'Password too short');
    if (pw.next !== pw.confirm) return showError(new Error('The two new passwords do not match.'), 'Passwords differ');
    return run(setPwSt, ['Transaction password saved', 'You can now use it to see buying prices.'], async () => {
      await setTxnPassword(pw.next, shop.hasTxnPassword ? pw.current : undefined);
      setShop({ ...shop, hasTxnPassword: true });
      setPw({ current: '', next: '', confirm: '' });
    });
  };

  return (
    <View style={s.screen}>
      <RoundHeader title="My Profile" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.hero}>
            <Avatar name={me.name || me.shopName} color={colors.primary} size={64} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.name} numberOfLines={1}>
                {me.name || 'Add your name'}
              </Text>
              <Text style={s.small}>{`+91 ${me.phone.slice(0, 5)} ${me.phone.slice(5)}`}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Badge label={owner ? 'Owner' : 'Technician'} bg="#e3ecfd" fg={colors.primary} />
                <Text style={s.small} numberOfLines={1}>
                  {me.shopName}
                </Text>
              </View>
            </View>
          </View>

          <Section title="YOUR DETAILS">
            <Field label="Your Name" required value={name} onChangeText={setName} placeholder="Full name" style={{ flex: 0 }} />
            <Field label="Mobile Number" value={`+91 ${me.phone}`} onChangeText={() => {}} editable={false} tint style={{ flex: 0 }} />
            <Text style={s.small}>Your mobile number is your login and can't be changed here.</Text>
            <SaveRow title="Save Name" status={nameSt} onPress={saveName} />
          </Section>

          {owner && (
            <>
              <Section title="SHOP DETAILS">
                <View style={s.logoRow}>
                  <ShopLogo logo={shop.logo} size={56} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={s.small}>Shop logo or photo, printed top-left on your invoices. Without one, a phone icon is shown.</Text>
                    <View style={{ flexDirection: 'row', gap: 16 }}>
                      <Text style={s.link} onPress={chooseLogo} accessibilityRole="button">
                        {logoSt.saving ? 'Uploading…' : shop.logo ? 'Change logo' : 'Add logo'}
                      </Text>
                      {shop.logo && !logoSt.saving && (
                        <Text style={[s.link, { color: colors.danger }]} onPress={() => run(setLogoSt, ['Logo removed', 'Invoices show the phone icon.'], async () => setShop(await setShopLogo(null)))} accessibilityRole="button">
                          Remove
                        </Text>
                      )}
                    </View>
                  </View>
                </View>
                <Field label="Shop Name" required value={shop.name} onChangeText={setF('name')} placeholder="Shown on invoices" style={{ flex: 0 }} />
                <Field label="Address" value={shop.address} onChangeText={setF('address')} placeholder="Door no., street, city, PIN" multiline style={{ flex: 0 }} />
                <Row gap={16}>
                  <Field label="Shop Phone" value={shop.phone} onChangeText={t => setF('phone')(digits(t))} keyboardType="phone-pad" maxLength={10} placeholder="10 digits" />
                  <Select label="State" value={shop.state} options={STATES} onChange={setF('state')} />
                </Row>
                <Field label="Email" value={shop.email} onChangeText={setF('email')} keyboardType="email-address" placeholder="shop@example.com" style={{ flex: 0 }} />
                <Field label="GSTIN" value={shop.gstin} onChangeText={t => setF('gstin')(t.toUpperCase())} maxLength={15} placeholder="29ABCDE1234F1Z5 (optional)" style={{ flex: 0 }} />
                <Text style={s.small}>State decides CGST + SGST or IGST on invoices.</Text>
              </Section>

              <Section title="BANK DETAILS (ON INVOICES)">
                <Field label="Account Name" value={shop.bank.name} onChangeText={setB('name')} placeholder="As per bank" style={{ flex: 0 }} />
                <Field label="Account Number" value={shop.bank.account} onChangeText={t => setB('account')(digits(t))} keyboardType="number-pad" maxLength={18} style={{ flex: 0 }} />
                <Row gap={16}>
                  <Field label="IFSC" value={shop.bank.ifsc} onChangeText={t => setB('ifsc')(t.toUpperCase())} maxLength={11} placeholder="HDFC0001234" />
                  <Field label="Bank & Branch" value={shop.bank.bank} onChangeText={setB('bank')} placeholder="HDFC, Bengaluru" />
                </Row>
                <SaveRow title="Save Shop Details" status={shopSt} onPress={saveShop} />
              </Section>

              <Section title="SECURITY">
                <Text style={s.small}>
                  {shop.hasTxnPassword
                    ? 'Transaction password is set. It is needed to see buying prices.'
                    : 'No transaction password yet. Set one to let you see buying prices of stock.'}
                </Text>
                {shop.hasTxnPassword && <Field label="Current Password" value={pw.current} onChangeText={v => setPw({ ...pw, current: v })} secure style={{ flex: 0 }} />}
                <Row gap={16}>
                  <Field label="New Password" value={pw.next} onChangeText={v => setPw({ ...pw, next: v })} secure placeholder="Min 4 characters" />
                  <Field label="Confirm" value={pw.confirm} onChangeText={v => setPw({ ...pw, confirm: v })} secure />
                </Row>
                <SaveRow title={shop.hasTxnPassword ? 'Change Password' : 'Set Password'} status={pwSt} onPress={savePw} />
              </Section>
            </>
          )}

          {owner && (
            <Section title="LOGIN PASSWORD">
              <Text style={s.small}>Log in with your mobile number and this password instead of OTP. The web dashboard uses the same one. Forgot it? Log in with OTP and set a new one here.</Text>
              <Row gap={16}>
                <Field label="New Password" value={login.next} onChangeText={v => setLogin({ ...login, next: v })} secure placeholder="Min 6 characters" />
                <Field label="Confirm" value={login.confirm} onChangeText={v => setLogin({ ...login, confirm: v })} secure />
              </Row>
              <SaveRow title="Save Login Password" status={loginSt} onPress={saveLogin} />
            </Section>
          )}
          <AppLockSection navigation={navigation} />

          <Button kind="dangerOutline" title="Log out" onPress={() => logout().finally(() => navigation.reset({ index: 0, routes: [{ name: 'Login' }] }))} style={s.btn} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16, paddingBottom: 32 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  link: { fontSize: 13, fontWeight: '700', color: colors.primary },
  hero: { backgroundColor: colors.white, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  name: { fontSize: 18, fontWeight: '700', color: colors.refInk },
  small: { fontSize: 12, color: colors.gray, flexShrink: 1 },
  btn: { height: 48, borderRadius: 14 },
});
