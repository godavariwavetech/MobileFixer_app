import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getSalesSummary, Sale, SalesPeriod, SalesSummary } from '../api';
import { Button } from '../components/Button';
import { BackHeader } from '../components/ui';
import { inr, when } from '../format';
import { colors } from '../theme';
import MobileBlue from '../assets/ic/mobile-blue.svg';
import ArrowDown from '../assets/ic/arrow-down.svg';
import SearchField from '../assets/ic/search-field.svg';
import Sliders from '../assets/ic/sliders-purple.svg';
import ArrowUpRight from '../assets/ic/arrow-up-right.svg';
import FDeviceMobile from '../assets/ic/f-device-mobile.svg';
import FTrendUp from '../assets/ic/f-trend-up.svg';
import FUsers from '../assets/ic/f-users.svg';
import FReceipt from '../assets/ic/f-receipt.svg';
import ArrowRight from '../assets/ic/arrow-right.svg';
import DeviceMobileLg from '../assets/ic/device-mobile-lg.svg';
import { src } from '../http';

// ponytail: product types are fixed here; fetch them from the backend if shops can define their own.
const PRODUCTS = ['Mobile', 'Accessories'];

const FILTERS: { key: SalesPeriod; label: string; title: string }[] = [
  { key: 'all', label: 'All', title: 'All time' },
  { key: 'today', label: 'Today', title: 'Today' },
  { key: 'week', label: 'This Week', title: 'This Week' },
  { key: 'month', label: 'This Month', title: 'This Month' },
];

function Stat({ Icon, bg, value, label }: { Icon: typeof FUsers; bg: string; value: string; label: string }) {
  return (
    <View style={s.stat}>
      <View style={[s.statIcon, { backgroundColor: bg }]}>
        <Icon width={20} height={20} />
      </View>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={s.small12}>{label}</Text>
    </View>
  );
}

// Matches sales by bill no, serial no, customer name, phone, model, brand, IMEI, etc.
export const matchSale = (r: Sale, q: string) => {
  if (!q) return true;
  const target = [
    r.billNo,
    r.serial,
    r.brand,
    r.model,
    r.modelNumber,
    r.imei1,
    r.imei2,
    r.color,
    r.memory,
    r.inchargePerson,
    r.customer,
    r.customerPhone,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return terms.every(t => target.includes(t));
};

export function SalesDashboardScreen({ navigation }: NativeStackScreenProps<RootStack, 'SalesDashboard'>) {
  const { bottom } = useSafeAreaInsets();
  const [product, setProduct] = useState(PRODUCTS[0]);
  const [picking, setPicking] = useState(false);
  const [filter, setFilter] = useState<SalesPeriod>('month');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<SalesSummary>();

  // ponytail: product isn't sent yet; add ?product= to GET /sales/summary when Accessories sales exist.
  useEffect(() => {
    let live = true;
    setData(undefined);
    getSalesSummary(filter).then(d => live && setData(d));
    return () => {
      live = false;
    };
  }, [filter, product]);

  const recent = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.recent ?? []).filter(r => matchSale(r, q));
  }, [data, query]);

  const max = Math.max(...(data?.trend ?? [1]));
  const g = data?.growthPct ?? 0;

  return (
    <View style={s.screen}>
      <BackHeader title="Sales" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <Text style={s.label}>
            Select Product <Text style={{ color: 'red', fontSize: 14 }}>*</Text>
          </Text>
          <Pressable style={s.select} onPress={() => setPicking(!picking)} accessibilityRole="combobox" accessibilityState={{ expanded: picking }}>
            <MobileBlue width={19.5} height={24} />
            <Text style={s.selectText}>{product}</Text>
            <ArrowDown width={20} height={20} style={picking ? { transform: [{ rotate: '180deg' }] } : undefined} />
          </Pressable>
          {picking && (
            <View style={s.options}>
              {PRODUCTS.map(p => (
                <Pressable
                  key={p}
                  style={s.option}
                  onPress={() => {
                    setProduct(p);
                    setPicking(false);
                  }}>
                  <Text style={[s.selectText, p === product && { color: colors.primary }]}>{p}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={s.search}>
            <SearchField width={20} height={20} />
            <TextInput
              style={s.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search bill no, serial no, customer, model..."
              placeholderTextColor={colors.muted}
              returnKeyType="search"
            />
          </View>
          <Pressable style={s.filterBtn} accessibilityRole="button" accessibilityLabel="Filters">
            <Sliders width={19} height={19} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {FILTERS.map(f => {
            const on = f.key === filter;
            return (
              <Pressable
                key={f.key}
                onPress={() => setFilter(f.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[s.pill, on && { backgroundColor: colors.primary }]}>
                <Text style={[s.pillText, on && { color: colors.white }]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {!data ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />
        ) : (
          <>
            <View style={s.total}>
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={[s.small12, { color: colors.refInk }]}>
                  Total Sales ({FILTERS.find(f => f.key === filter)!.title})
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={s.totalValue} numberOfLines={1} adjustsFontSizeToFit>
                    {inr(data.total).replace('₹', '₹ ')}
                  </Text>
                  <View style={[s.growth, g < 0 && { backgroundColor: '#feecea' }]}>
                    <ArrowUpRight width={12} height={12} style={g < 0 ? { transform: [{ rotate: '90deg' }] } : undefined} />
                    <Text style={[s.growthText, g < 0 && { color: colors.danger }]}>
                      {g < 0 ? '' : '+'}
                      {g}%
                    </Text>
                  </View>
                </View>
              </View>
              <View style={s.bars}>
                {data.trend.map((v, i) => (
                  <View key={i} style={[s.bar, { height: (v / max) * 52 }]} />
                ))}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Stat Icon={FDeviceMobile} bg="#e4f2ff" value={String(data.mobilesSold)} label="Mobiles Sold" />
              <Stat Icon={FTrendUp} bg="#e3f7ed" value={inr(data.profit).replace('₹', '₹ ')} label="Profit" />
              <Stat Icon={FUsers} bg="#f0e7ff" value={String(data.customers)} label="Customers" />
            </View>

            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={s.sectionTitle}>Recent Sales</Text>
                <Pressable hitSlop={12}>
                  <Text style={{ fontSize: 12, color: colors.primary }}>See All</Text>
                </Pressable>
              </View>
              {recent.map(r => (
                <Pressable key={r.id} style={s.sale} onPress={() => navigation.navigate('MobileDetails', { id: r.id })}>
                  {r.imageUrl ? (
                    <Image source={src(r.imageUrl)} style={s.photo} resizeMode="contain" />
                  ) : (
                    <View style={[s.photo, { alignItems: 'center', justifyContent: 'center' }]}>
                      <DeviceMobileLg width={22} height={22} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.saleModel}>{r.model}</Text>
                    <Text style={s.small12}>
                      {[r.customer, r.billNo, r.serial && r.serial !== '-' ? `SN: ${r.serial}` : ''].filter(Boolean).join(' · ')}
                    </Text>
                    <Text style={s.small10}>{when(r.soldAt)}</Text>
                  </View>
                  <Text style={s.saleModel}>{inr(r.amount).replace('₹', '₹ ')}</Text>
                </Pressable>
              ))}
              {recent.length === 0 && <Text style={[s.small12, { textAlign: 'center', paddingVertical: 16 }]}>No sales match your search.</Text>}
            </View>

            <Pressable style={s.banner} onPress={() => navigation.navigate('QuickBill')}>
              <View style={s.bannerIcon}>
                <FReceipt width={28} height={28} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.saleModel}>Create Bill Quickly</Text>
                <Text style={s.small12}>Generate professional bills in seconds.</Text>
              </View>
              <View style={s.bannerArrow}>
                <ArrowRight width={18} height={18} />
              </View>
            </Pressable>
          </>
        )}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: Math.max(bottom, 16) }]}>
        <Button title="+ Add Sale" onPress={() => navigation.navigate('SellSearch')} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 18, paddingVertical: 16, gap: 16 },
  label: { fontSize: 12, color: colors.muted },
  select: { height: 46, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  selectText: { flex: 1, fontSize: 14, fontWeight: '500', color: '#000' },
  options: { backgroundColor: colors.white, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  option: { paddingHorizontal: 12, paddingVertical: 12 },
  search: { flex: 1, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 14, color: colors.ink, padding: 0 },
  filterBtn: { width: 44, height: 44, borderRadius: 16, backgroundColor: '#f0e7ff', alignItems: 'center', justifyContent: 'center' },
  pill: { height: 36, paddingHorizontal: 18, borderRadius: 16, backgroundColor: '#f5f1f4', alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 12, lineHeight: 16, color: colors.refMuted },
  total: { height: 92, borderRadius: 16, padding: 18, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center' },
  totalValue: { flexShrink: 1, fontSize: 22, lineHeight: 28, fontWeight: '700', color: colors.refInk },
  growth: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 5, borderRadius: 16, backgroundColor: '#e9f6ef' },
  growthText: { fontSize: 10, lineHeight: 14, color: '#187446' },
  bars: { width: 80, height: 52, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'flex-end', gap: 5 },
  bar: { width: 8, borderRadius: 3, backgroundColor: colors.blue },
  stat: { flex: 1, height: 104, borderRadius: 16, padding: 14, gap: 8, backgroundColor: colors.white },
  statIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 20, lineHeight: 26, fontWeight: '600', color: colors.refInk },
  small12: { fontSize: 12, lineHeight: 16, color: colors.refMuted },
  small10: { fontSize: 10, lineHeight: 14, color: colors.refMuted },
  sectionTitle: { flex: 1, fontSize: 20, lineHeight: 26, fontWeight: '600', color: colors.refInk },
  sale: { height: 76, borderRadius: 16, padding: 14, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 12, boxShadow: '0px 4px 8px 0px rgba(51,20,38,0.05)' },
  photo: { width: 40, height: 48, borderRadius: 4 },
  saleModel: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: colors.refInk },
  banner: { height: 94, borderRadius: 16, padding: 16, backgroundColor: '#f3f6ff', flexDirection: 'row', alignItems: 'center', gap: 16 },
  bannerIcon: { width: 58, height: 58, borderRadius: 16, backgroundColor: '#fff2d6', alignItems: 'center', justifyContent: 'center' },
  bannerArrow: { width: 40, height: 40, borderRadius: 16, backgroundColor: '#e6f2fc', alignItems: 'center', justifyContent: 'center' },
  footer: { backgroundColor: colors.white, paddingHorizontal: 24, paddingTop: 8 },
});
