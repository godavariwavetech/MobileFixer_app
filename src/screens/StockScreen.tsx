import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getStock, StockItem, StockResponse } from '../api';
import { StockCard, StockPdfButton, StockSummary } from '../components/stock';
import { AddButton, TabHeader } from '../components/ui';
import { colors } from '../theme';
import SearchIcon from '../assets/ic/search-gray.svg';

type Sort = 'serial' | 'old' | 'recent';
const SORTS: [Sort, string][] = [['serial', 'Serial No'], ['old', 'Old'], ['recent', 'Recent']];

// Old / Recent = purchase date (phones without a date go last); Serial No = A-Z, numbers in order.
const time = (d: string | null) => (d ? Date.parse(d) : NaN);
// Search box matches across all details: serial, bill no, phone, customer, model, brand, IMEI (full, imei1, imei2), color, memory, etc.
export const matchStock = (i: Partial<StockItem>, q: string) => {
  if (!q) return true;
  const target = [
    i.serial,
    i.customerPhone ?? '',
    i.buyerName ?? '',
    i.saleName ?? '',
    i.buyerPhone ?? '',
    i.salePhone ?? '',
    i.billNo ?? '',
    i.purchaseBillNo ?? '',
    i.saleBillNo ?? '',
    i.model,
    i.modelNumber ?? '',
    i.brand,
    i.imei,
    i.imei1 ?? '',
    i.imei2 ?? '',
    i.color ?? '',
    i.memory ?? '',
    i.inchargePerson ?? '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return terms.every(t => target.includes(t));
};

export function sortStock<T extends { serial: string; date: string | null }>(items: T[], by: Sort) {
  if (by === 'serial') return [...items].sort((a, b) => (!a.serial ? 1 : !b.serial ? -1 : a.serial.localeCompare(b.serial, undefined, { numeric: true, sensitivity: 'base' })));
  const dir = by === 'old' ? 1 : -1;
  return [...items].sort((a, b) => {
    const x = time(a.date), y = time(b.date);
    return isNaN(x) ? (isNaN(y) ? 0 : 1) : isNaN(y) ? -1 : (x - y) * dir;
  });
}

export function StockScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [data, setData] = useState<StockResponse>();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');

  // Reload when the tab is shown, so phones added elsewhere appear.
  useFocusEffect(
    useCallback(() => {
      getStock().then(setData);
    }, []),
  );

  // ponytail: filters/search run client-side on the loaded page; move to GET /stock?status=&q= once lists get long.
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = (data?.items ?? []).filter(
      i =>
        i.status === 'in_stock' && // sold phones are in Sales Report
        matchStock(i, q),
    );
    return sortStock(hits, sort);
  }, [data, query, sort]);

  const sum = data?.summary;

  return (
    <View style={s.screen}>
      <TabHeader title="Stock" />
      {!data ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={i => i.id}
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: 16 }}>
              <StockSummary summary={{ ...sum!, totalCount: sum!.inStock }} />
              <StockPdfButton items={items} title="Stock List" />
              <View style={s.search}>
                <SearchIcon width={19.5} height={24} />
                <TextInput
                  style={s.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Serial no., bill no., IMEI, phone, model..."
                  placeholderTextColor="#9ca3af"
                  returnKeyType="search"
                />
              </View>
              <View style={s.listHead}>
                <Text style={s.listTitle}>STOCK LIST</Text>
                {SORTS.map(([k, label]) => (
                  <Pressable key={k} onPress={() => setSort(k)} style={[s.sort, sort === k && s.sortOn]} accessibilityRole="button" accessibilityState={{ selected: sort === k }}>
                    <Text style={[s.sortText, sort === k && { color: colors.white }]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => <StockCard item={item} />}
          ListEmptyComponent={<Text style={s.empty}>No stock matches your search.</Text>}
          ListFooterComponent={<AddButton title="Add Stock" onPress={() => navigation.navigate('AddMobile')} />}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  search: { height: 46, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.refInk, padding: 0 },
  listHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  listTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.refInk },
  sort: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: colors.primary },
  sortOn: { backgroundColor: colors.primary },
  sortText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  empty: { textAlign: 'center', color: colors.gray, paddingVertical: 24 },
});
