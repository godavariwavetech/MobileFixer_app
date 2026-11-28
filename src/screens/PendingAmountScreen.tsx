// Pending Amount (Sales Details → Pending): sold phones with money still to collect (credit / finance sales).
// Search by the buyer's mobile number. Tap a card for the phone; the invoice icon opens its bill to Record Payment.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getPendingSales, PendingSales } from '../api';
import { RoundHeader } from '../components/ui';
import { fmtDate, inr } from '../format';
import { src } from '../http';
import { showError } from '../notify';
import { colors } from '../theme';
import { bs, Stat } from './bill/shared';
import Search from '../assets/chat/search.svg';
import ImageIc from '../assets/ic/image.svg';
import Receipt from '../assets/ic/receipt.svg';
import Call from '../assets/ic/o-call.svg';

type Props = NativeStackScreenProps<RootStack, 'PendingAmount'>;

export function PendingAmountScreen({ navigation }: Props) {
  const [data, setData] = useState<PendingSales>();
  const [phone, setPhone] = useState('');

  const load = useCallback((p = '') => {
    getPendingSales(p)
      .then(setData)
      .catch(e => showError(e, 'Could not load pending amounts'));
  }, []);
  // Reload on return (a payment recorded on the invoice clears or lowers the balance).
  useFocusEffect(useCallback(() => load(phone), [load, phone]));

  return (
    <View style={bs.screen}>
      <RoundHeader title="Pending Amount" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput
            style={bs.searchInput}
            value={phone}
            onChangeText={t => setPhone(t.replace(/\D/g, '').slice(0, 10))}
            placeholder="Search by customer mobile number"
            placeholderTextColor="#9ca3af"
            keyboardType="number-pad"
            returnKeyType="search"
          />
        </View>
      </RoundHeader>
      {!data ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={data.items}
          keyExtractor={i => i.id}
          contentContainerStyle={{ paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={[bs.stats, { padding: 16, paddingBottom: 12 }]}>
              <Stat value={data.count} label="Customers pending" />
              <Stat value={inr(data.due)} label="Total balance" color="#e8590c" />
            </View>
          }
          ListEmptyComponent={<Text style={bs.empty}>{phone ? 'No pending amount for this number.' : 'No pending amounts. Everything is collected.'}</Text>}
          renderItem={({ item }) => (
            <Pressable style={[bs.card, s.card]} onPress={() => navigation.navigate('MobileDetails', { id: item.id })} accessibilityRole="button">
              <View style={s.photo}>
                {item.imageUrl ? (
                  <Image source={src(item.imageUrl)} style={StyleSheet.absoluteFill} resizeMode="cover" />
                ) : (
                  <>
                    <ImageIc width={32} height={32} />
                    <Text style={s.noImg}>IMAGE NOT AVAILABLE</Text>
                  </>
                )}
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.model}>{item.model}</Text>
                {!!item.serial && <Text style={s.line}>Serial No: {item.serial}</Text>}
                <Text style={s.line}>
                  {item.name ? `${item.name} · ` : ''}
                  {item.phone}
                </Text>
                {!!item.date && <Text style={s.line}>Selling Date: {fmtDate(item.date)}</Text>}
                <Text style={s.line}>Total: {inr(item.total)}</Text>
                <Text style={s.line}>Paid: {inr(item.paid)}</Text>
                <Text style={s.balance}>Balance: {inr(item.balance)}</Text>
                <View style={s.actions}>
                  {!!item.phone && (
                    <Pressable style={s.iconBtn} onPress={() => Linking.openURL(`tel:${item.phone}`)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Call ${item.name || item.phone}`}>
                      <Call width={20} height={20} />
                    </Pressable>
                  )}
                  {item.invoiceId && (
                    <Pressable style={s.iconBtn} onPress={() => navigation.navigate('InvoicePreview', { invoiceId: item.invoiceId! })} hitSlop={6} accessibilityRole="button" accessibilityLabel="Open invoice to record payment">
                      <Receipt width={20} height={20} />
                    </Pressable>
                  )}
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, padding: 10, marginHorizontal: 16, marginBottom: 12 },
  photo: { width: 96, minHeight: 130, borderRadius: 12, backgroundColor: '#eaf0fb', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 6 },
  noImg: { fontSize: 10, color: colors.gray, textAlign: 'center', fontWeight: '600' },
  model: { fontSize: 15, fontWeight: '700', color: colors.refInk, marginTop: 2 },
  line: { fontSize: 13, color: colors.gray },
  balance: { fontSize: 14, fontWeight: '700', color: '#e8590c' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
});
