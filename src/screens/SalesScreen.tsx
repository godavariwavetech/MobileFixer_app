import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getSalesSummary, SalesPeriod, SalesSummary } from '../api';
import { AddButton, SectionHeading, Segment, TabHeader } from '../components/ui';
import { inr, when } from '../format';
import { colors } from '../theme';
import { matchSale } from './SalesDashboardScreen';
import DeviceMobile from '../assets/ic/device-mobile.svg';
import DeviceMobileLg from '../assets/ic/device-mobile-lg.svg';
import TrendUp from '../assets/ic/trend-up.svg';
import Users from '../assets/ic/users.svg';
import SearchIcon from '../assets/ic/search-gray.svg';

export const PERIODS: { key: SalesPeriod; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
];

function Stat({ Icon, value, label }: { Icon: typeof TrendUp; value: string; label: string }) {
  return (
    <View style={s.stat}>
      <View style={[s.iconBox, { width: 32, height: 32, borderRadius: 10 }]}>
        <Icon width={18} height={18} />
      </View>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={s.muted12}>{label}</Text>
    </View>
  );
}

export function SalesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [period, setPeriod] = useState<SalesPeriod>('today');
  const [data, setData] = useState<SalesSummary>();
  const [query, setQuery] = useState('');

  // Reload on every visit so a sale made from "Add Sale" shows up when you come back.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      setData(undefined);
      getSalesSummary(period)
        .then(d => live && setData(d))
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [period]),
  );

  const recent = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.recent ?? []).filter(r => matchSale(r, q));
  }, [data, query]);

  const max = Math.max(...(data?.trend ?? [1]));

  return (
    <View style={s.screen}>
      <TabHeader title="Sales" />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <Segment items={PERIODS} value={period} onChange={setPeriod} />

        <View style={s.search}>
          <SearchIcon width={19.5} height={24} />
          <TextInput
            style={s.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search bill no, serial no, customer, model..."
            placeholderTextColor="#9ca3af"
            returnKeyType="search"
          />
        </View>

        {!data ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />
        ) : (
          <>
            <View style={s.total}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={s.totalLabel}>TOTAL SALES</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={s.totalValue} numberOfLines={1} adjustsFontSizeToFit>
                    {inr(data.total)}
                  </Text>
                  <View style={[s.growth, data.growthPct < 0 && { backgroundColor: '#feecea' }]}>
                    <Text style={[s.growthText, data.growthPct < 0 && { color: colors.danger }]}>
                      {data.growthPct < 0 ? '▼' : '▲'} {Math.abs(data.growthPct)}%
                    </Text>
                  </View>
                </View>
                <Text style={s.muted12}>vs last period</Text>
              </View>
              <View style={s.bars}>
                {data.trend.map((v, i) => (
                  <View key={i} style={[s.bar, { height: (v / max) * 52 }]} />
                ))}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Stat Icon={DeviceMobile} value={String(data.mobilesSold)} label="Mobiles sold" />
              <Stat Icon={TrendUp} value={inr(data.profit)} label="Profit" />
              <Stat Icon={Users} value={String(data.customers)} label="Customers" />
            </View>

            <SectionHeading title="RECENT SALES" action="See all" onAction={() => navigation.navigate('SalesDashboard')} />
            <View style={{ gap: 8 }}>
              {recent.map(sale => (
                <Pressable key={sale.id} style={s.sale} onPress={() => navigation.navigate('MobileDetails', { id: sale.id })}>
                  <View style={[s.iconBox, { width: 40, height: 40, borderRadius: 12 }]}>
                    <DeviceMobileLg width={22} height={22} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.saleModel}>{sale.model}</Text>
                    <Text style={s.muted12} numberOfLines={1}>
                      {[sale.customer, sale.billNo, sale.serial && sale.serial !== '-' ? `SN: ${sale.serial}` : ''].filter(Boolean).join(' · ')} · {when(sale.soldAt)}
                    </Text>
                  </View>
                  <Text style={s.saleAmount}>{inr(sale.amount)}</Text>
                </Pressable>
              ))}
              {recent.length === 0 && <Text style={[s.muted12, { textAlign: 'center', paddingVertical: 16 }]}>No sales match your search.</Text>}
            </View>
          </>
        )}
        <AddButton title="Add Sale" onPress={() => navigation.navigate('SellSearch')} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  total: { backgroundColor: colors.white, borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  totalLabel: { fontSize: 11, fontWeight: '500', letterSpacing: 0.44, color: colors.gray },
  totalValue: { flexShrink: 1, fontSize: 28, fontWeight: '700', color: colors.refInk },
  growth: { backgroundColor: '#e7f7ed', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  growthText: { fontSize: 11, fontWeight: '700', color: '#168c50' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 52 },
  bar: { width: 8, borderRadius: 3, backgroundColor: colors.primary },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: 12, padding: 12, gap: 8 },
  statValue: { fontSize: 18, fontWeight: '700', color: colors.refInk },
  iconBox: { backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  muted12: { fontSize: 12, color: colors.gray },
  sale: { backgroundColor: colors.white, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  saleModel: { fontSize: 14, fontWeight: '500', color: colors.refInk },
  saleAmount: { fontSize: 14, fontWeight: '700', color: colors.refInk },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: '#e5e7eb', gap: 10, minHeight: 46 },
  searchInput: { flex: 1, fontSize: 14, color: '#000', paddingVertical: 10 },
});
