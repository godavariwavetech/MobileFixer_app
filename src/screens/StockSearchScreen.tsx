import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMobileOptions, getStock, searchStock, StockItem, StockResponse } from '../api';
import { Button } from '../components/Button';
import { Field, Select } from '../components/form';
import { StockCard, StockPdfButton, StockSummary } from '../components/stock';
import { BackHeader, Chips } from '../components/ui';
import { colors } from '../theme';
import MobileBlue from '../assets/ic/mobile-blue.svg';
import SearchX from '../assets/ic/search-x.svg';

type SearchMode = 'all' | 'model' | 'phone';
const SEARCH_MODES = [
  { key: 'all' as const, label: 'All' },
  { key: 'model' as const, label: 'Model' },
  { key: 'phone' as const, label: 'Mobile No' },
];

// Stock Search: search by model name, model number, or 10-digit mobile number.
export function StockSearchScreen({ navigation }: NativeStackScreenProps<RootStack, 'StockSearch'>) {
  const [data, setData] = useState<StockResponse>();
  const [products, setProducts] = useState<string[]>([]);
  const [product, setProduct] = useState('Mobile');
  const [query, setQuery] = useState('');
  const [searchField, setSearchField] = useState<SearchMode>('all');
  const [results, setResults] = useState<StockItem[]>(); // undefined = not searched yet
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState<'in_stock' | 'sold'>('in_stock');
  const [sold, setSold] = useState<StockItem[]>(); // every sold phone, loaded the first time the Sold tab opens

  useEffect(() => {
    if (show === 'sold' && !sold) getStock('sold').then(r => setSold(r.items)).catch(() => setSold([]));
  }, [show, sold]);

  useEffect(() => {
    getStock().then(setData);
    getMobileOptions().then(o => setProducts(o.products));
  }, []);

  const runSearch = async (text: string, f: SearchMode) => {
    const q = text.trim();
    if (!q) {
      setResults(undefined);
      return;
    }
    setLoading(true);
    try {
      const hits = await searchStock(q, f);
      setResults(hits.map(h => h.item));
    } catch {
      // Local fallback in case of network issue
      const needle = q.toLowerCase();
      const local = (data?.items ?? []).filter(item => {
        if (f === 'model') {
          return (
            item.model.toLowerCase().includes(needle) ||
            (item.modelNumber && item.modelNumber.toLowerCase().includes(needle))
          );
        }
        if (f === 'phone') {
          return (
            (item.customerPhone && item.customerPhone.includes(needle)) ||
            (item.buyerPhone && item.buyerPhone.includes(needle)) ||
            (item.salePhone && item.salePhone.includes(needle))
          );
        }
        return (
          item.model.toLowerCase().includes(needle) ||
          (item.modelNumber && item.modelNumber.toLowerCase().includes(needle)) ||
          item.brand.toLowerCase().includes(needle) ||
          (item.customerPhone && item.customerPhone.includes(needle)) ||
          (item.buyerPhone && item.buyerPhone.includes(needle)) ||
          (item.salePhone && item.salePhone.includes(needle)) ||
          (item.serial && item.serial.toLowerCase().includes(needle)) ||
          (item.imei1 && item.imei1.includes(needle)) ||
          (item.imei && item.imei.includes(needle))
        );
      });
      setResults(local);
    } finally {
      setLoading(false);
    }
  };

  const search = () => runSearch(query, searchField);

  // In Stock / Sold tabs keep the two apart (Total above counts in-stock phones only).
  const rawList = (results ?? (show === 'sold' ? sold : data?.items) ?? []).filter(i => (show === 'sold' ? i.status === 'sold' : i.status === 'in_stock'));
  const list = product && product !== 'All'
    ? rawList.filter(i => ((i as any).product ? (i as any).product === product : true))
    : rawList;

  return (
    <View style={s.screen}>
      <BackHeader title="Stock" onBack={navigation.goBack} onClose={() => navigation.popTo('Main')} />
      {!data ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={i => i.id}
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: 16 }}>
              <View style={s.card}>
                <StockSummary summary={data.summary} bare />
                <Chips
                  items={[
                    { key: 'in_stock' as const, label: `In Stock (${data.summary.inStock})` },
                    { key: 'sold' as const, label: `Sold (${data.summary.sold})` },
                  ]}
                  value={show}
                  onChange={setShow}
                />
                {show === 'sold' && !sold && !results ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <StockPdfButton items={list} title={show === 'sold' ? 'Sold Mobiles' : 'Stock List'} />
                )}
                <Select label="Select Product" required value={product} options={products} onChange={setProduct} icon={<MobileBlue width={19.5} height={24} />} />
                <View style={{ gap: 8 }}>
                  <Text style={s.searchByLabel}>Search By</Text>
                  <Chips
                    items={SEARCH_MODES}
                    value={searchField}
                    onChange={f => {
                      setSearchField(f);
                      if (query.trim()) {
                        runSearch(query.trim(), f);
                      }
                    }}
                  />
                  <Field
                    label={
                      searchField === 'model'
                        ? 'Search by Model'
                        : searchField === 'phone'
                        ? 'Search by Mobile Number'
                        : 'Search Mobile / Model'
                    }
                    value={query}
                    onChangeText={t => {
                      setQuery(t);
                      if (!t.trim()) setResults(undefined);
                    }}
                    keyboardType={searchField === 'phone' ? 'phone-pad' : 'default'}
                    returnKeyType="search"
                    onSubmitEditing={search}
                    placeholder={
                      searchField === 'model'
                        ? 'Enter model (e.g. iPhone 13, Note 10)'
                        : searchField === 'phone'
                        ? 'Enter 10-digit mobile number'
                        : 'Enter model name, model no. or mobile no.'
                    }
                  />
                  <Text style={s.hint}>
                    {searchField === 'model'
                      ? 'Search stock by phone model name or model number'
                      : searchField === 'phone'
                      ? 'Search stock by customer 10-digit mobile number'
                      : 'Search stock by model name, model no., or mobile number'}
                  </Text>
                </View>
                <Button
                  title="Search"
                  onPress={search}
                  loading={loading}
                  disabled={!query.trim()}
                  style={{ height: 46 }}
                />
              </View>
              <View style={s.countRow}>
                <Text style={s.count}>
                  {results !== undefined ? `${results.length} result${results.length === 1 ? '' : 's'}` : 'Stock list'}
                </Text>
                {results !== undefined && (
                  <Pressable
                    onPress={() => {
                      setQuery('');
                      setResults(undefined);
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Show all stock">
                    <Text style={s.clearText}>Show all stock</Text>
                  </Pressable>
                )}
              </View>
            </View>
          }
          renderItem={({ item }) => <StockCard item={item} />}
          ListEmptyComponent={
            <View style={s.empty}>
              <View style={s.emptyIcon}>
                <SearchX width={24} height={24} />
              </View>
              <Text style={s.emptyTitle}>No stock found</Text>
              <Text style={s.emptyBody}>
                {results !== undefined
                  ? `No stock matches "${query}". Try searching with a different model or mobile number.`
                  : 'No stock available.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  card: { backgroundColor: colors.white, borderRadius: 12, borderWidth: 0.5, borderColor: colors.line, padding: 12, gap: 12 },
  searchByLabel: { fontSize: 13, fontWeight: '600', color: colors.ink },
  hint: { fontSize: 12, color: colors.gray },
  countRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  count: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: '#000' },
  clearText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  empty: { backgroundColor: colors.white, borderRadius: 12, borderWidth: 0.5, borderColor: colors.line, paddingHorizontal: 24, paddingVertical: 36, alignItems: 'center', gap: 16 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#f4f7ff', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#000', textAlign: 'center' },
  emptyBody: { fontSize: 14, lineHeight: 21, color: colors.gray, textAlign: 'center', marginTop: -8 },
});
