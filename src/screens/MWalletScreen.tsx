// m wallet: prepaid balance for paid services (Verify Mobile / Verify Aadhaar). No Figma frame; built in the app's style.
// Opened with { wallet: 'rc' } it is the RC Wallet (recharges are paid from it): same screen, its own balance and ledger.
// Top-up opens the payment gateway's page (see topup.ts).
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMWallet, getWallet, MWallet } from '../api';
import { useTopup } from '../topup';
import { Button } from '../components/Button';
import { Field } from '../components/form';
import { RoundHeader } from '../components/ui';
import { fmtDate, inr, time } from '../format';
import { showError } from '../notify';
import { colors } from '../theme';
import { bs, Heading } from './bill/shared';

type Props = NativeStackScreenProps<RootStack, 'MWallet'>;

const AMOUNTS = [1000, 2000, 5000];

export function MWalletScreen({ navigation, route }: Props) {
  const rc = route.params?.wallet === 'rc';
  const name = rc ? 'RC Wallet' : 'm wallet';
  const [w, setW] = useState<Omit<MWallet, 'prices'> & { prices: MWallet['prices'] | null }>();
  const [amount, setAmount] = useState(String(route.params?.amount ?? 1000));

  const load = useCallback(() => {
    (rc ? getWallet().then(r => ({ ...r, prices: null })) : getMWallet()).then(setW).catch(e => showError(e, `Could not load ${name}`));
  }, [rc, name]);
  useFocusEffect(load);
  const { start, busy } = useTopup(rc ? 'rc' : 'm', load);

  const min = w?.minTopup ?? 1000;
  const n = Number(amount) || 0;

  const topUp = () => {
    if (n < min) return showError(new Error(`Minimum top-up is ${inr(min)}.`), 'Amount too low');
    start(n);
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title={name} onBack={navigation.goBack} />
      {!w ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <View style={s.balanceCard}>
            <Text style={s.balanceLabel}>AVAILABLE BALANCE</Text>
            <Text style={s.balance}>{inr(w.balance)}</Text>
            <Text style={s.balanceSub}>{w.prices ? `Verify Mobile ${inr(w.prices.verifyMobile)} · Verify Aadhaar ${inr(w.prices.verifyAadhaar)} (only when verified)` : 'Used for mobile and DTH recharges. Failed recharges come back here.'}</Text>
          </View>

          <Heading>TOP UP</Heading>
          <View style={[bs.card, { padding: 14, gap: 12 }]}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {AMOUNTS.map(a => (
                <Pressable key={a} style={[s.chip, n === a && s.chipOn]} onPress={() => setAmount(String(a))} accessibilityRole="radio" accessibilityState={{ checked: n === a }}>
                  <Text style={[s.chipText, n === a && { color: colors.white }]}>{inr(a)}</Text>
                </Pressable>
              ))}
            </View>
            <Field label="Amount" value={amount} onChangeText={t => setAmount(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder={`Min ${inr(min)}`} style={{ flex: 0 }} />
            <Button title={`Pay ${inr(n)}`} onPress={topUp} loading={busy} disabled={n < min} style={bs.btn} />
            <Text style={bs.small}>{`Minimum ${inr(min)}. You pay Mobile Fixer online (UPI and other options on the payment page). The balance is added once the payment is confirmed.`}</Text>
          </View>

          <Heading>HISTORY</Heading>
          <View style={bs.card}>
            {w.history.length === 0 && <Text style={bs.empty}>No top-ups or charges yet.</Text>}
            {w.history.map((t, i) => (
              <View key={t.id} style={[bs.row, i > 0 && bs.divider]}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={bs.name15}>{t.title}</Text>
                  <Text style={bs.small} numberOfLines={1}>{`${t.note} · ${fmtDate(t.at)}, ${time(t.at)}`}</Text>
                </View>
                <Text style={[s.amount, { color: t.amount > 0 ? '#168c50' : colors.refInk }]}>{`${t.amount > 0 ? '+' : '−'}${inr(Math.abs(t.amount))}`}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  balanceCard: { backgroundColor: '#101124', borderRadius: 20, padding: 20, gap: 6 },
  balanceLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: '#a9aabd' },
  balance: { fontSize: 32, fontWeight: '800', color: colors.white },
  balanceSub: { fontSize: 12, color: '#c9cad8' },
  chip: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: '#d6e2fb', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  amount: { fontSize: 15, fontWeight: '700' },
});
