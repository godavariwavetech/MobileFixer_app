import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { clearRecentSearches, FIELD_LABEL, getRecentSearches, getStock, getStockBrands, RecentSearch, SearchField, searchStock, StockHit, StockResponse } from '../api';
import { Button } from '../components/Button';
import { StockCard, StockSummary } from '../components/stock';
import { BackHeader, Badge, Chips } from '../components/ui';
import { colors } from '../theme';
import SearchIcon from '../assets/ic/search-gray.svg';
import Clock from '../assets/ic/clock-gray.svg';
import SearchX from '../assets/ic/search-x.svg';

const TINT = '#f4f7ff';
const FIELDS: { key: SearchField; label: string }[] = [{ key: 'all', label: 'All' }, ...Object.entries(FIELD_LABEL).map(([key, label]) => ({ key: key as SearchField, label }))];

function Card({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={s.cardTitle}>{title}</Text>
        {action && (
          <Pressable onPress={onAction} hitSlop={8}>
            <Text style={s.link}>{action}</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

// Figma "Stock · Universal Search": one box for IMEI / serial / mobile no. / brand / model.
export function UniversalSearchScreen({ navigation }: NativeStackScreenProps<RootStack, 'UniversalSearch'>) {
  const [stock, setStock] = useState<StockResponse>();
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [brands, setBrands] = useState<{ brand: string; count: number }[]>([]);
  const [q, setQ] = useState('');
  const [field, setField] = useState<SearchField>('all');
  const [results, setResults] = useState<{ q: string; hits: StockHit[] }>();
  const [latest, setLatest] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getStock().then(setStock);
    getRecentSearches().then(setRecent);
    getStockBrands().then(setBrands);
  }, []);

  const run = async (text: string, f: SearchField) => {
    if (!text.trim()) return;
    setQ(text);
    setField(f);
    setLoading(true);
    try {
      setResults({ q: text.trim(), hits: await searchStock(text, f) });
      setLatest(true);
      getRecentSearches().then(setRecent);
    } finally {
      setLoading(false);
    }
  };

  const clear = () => {
    setQ('');
    setResults(undefined);
  };

  const hits = results ? (latest ? results.hits : [...results.hits].reverse()) : [];

  return (
    <View style={s.screen}>
      <BackHeader title="Stock" onBack={navigation.goBack} onClose={() => navigation.popTo('Main')} />
      {!stock ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={hits}
          keyExtractor={h => h.item.id}
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={{ gap: 16 }}>
              <StockSummary summary={stock.summary} />
              <Card title="UNIVERSAL SEARCH" action={q || results ? 'Clear' : undefined} onAction={clear}>
                <View style={{ gap: 8 }}>
                  <View style={s.search}>
                    <SearchIcon width={19.5} height={24} />
                    <TextInput
                      style={s.searchInput}
                      value={q}
                      onChangeText={setQ}
                      onSubmitEditing={() => run(q, field)}
                      placeholder="IMEI, serial no., mobile no. or brand"
                      placeholderTextColor="#9ca3af"
                      returnKeyType="search"
                      autoCorrect={false}
                    />
                  </View>
                  <Text style={s.hint}>Search any number or brand name — IMEI, serial, mobile no., part no., Apple, Samsung…</Text>
                </View>
                <View style={{ gap: 8 }}>
                  <Text style={s.label}>SEARCH IN</Text>
                  <Chips<SearchField> items={FIELDS} value={field} onChange={setField} bg={TINT} />
                </View>
                <Button title="Search" onPress={() => run(q, field)} loading={loading} disabled={!q.trim()} style={{ height: 46 }} />
              </Card>

              {results ? (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={s.count}>
                    {results.hits.length} result{results.hits.length === 1 ? '' : 's'} for “{results.q}”
                  </Text>
                  {results.hits.length > 1 && (
                    <Pressable onPress={() => setLatest(!latest)} hitSlop={8}>
                      <Text style={s.link}>Sort: {latest ? 'Latest' : 'Oldest'}</Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                <>
                  {recent.length > 0 && (
                    <Card
                      title="RECENT SEARCHES"
                      action="Clear all"
                      onAction={() => clearRecentSearches().then(() => setRecent([]))}>
                      <View>
                        {recent.map((r, i) => (
                          <Pressable key={r.q} style={[s.recent, i > 0 && s.divider]} onPress={() => run(r.q, r.field)}>
                            <Clock width={20} height={20} />
                            <Text style={s.recentText} numberOfLines={1}>
                              {r.q}
                            </Text>
                            {r.field !== 'all' && <Badge label={FIELD_LABEL[r.field]} bg={colors.blueTint} fg={colors.primary} />}
                          </Pressable>
                        ))}
                      </View>
                    </Card>
                  )}
                  <Card title="BROWSE BY BRAND">
                    <Chips<string>
                      items={brands.map(b => ({ key: b.brand, label: b.brand, count: b.count }))}
                      value={null}
                      onChange={b => run(b, 'brand')}
                      bg={TINT}
                    />
                  </Card>
                </>
              )}
            </View>
          }
          renderItem={({ item: h }) => (
            <View style={{ gap: 8 }}>
              <View style={s.matched}>
                <Text style={s.hint}>Matched on</Text>
                <Badge label={`${FIELD_LABEL[h.matchedOn.field]} · ${h.matchedOn.value}`} bg={colors.blueTint} fg={colors.primary} />
              </View>
              <StockCard item={h.item} />
            </View>
          )}
          ListEmptyComponent={
            results ? (
              <View style={s.empty}>
                <View style={s.emptyIcon}>
                  <SearchX width={24} height={24} />
                </View>
                <Text style={s.emptyTitle}>No mobiles found</Text>
                <Text style={s.emptyBody}>Nothing matches “{results.q}”. Try another number or switch “Search in” to All.</Text>
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  card: { backgroundColor: colors.white, borderRadius: 12, padding: 12, gap: 16 },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.refInk },
  link: { fontSize: 13, fontWeight: '500', color: colors.primary },
  search: { height: 46, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.refInk, padding: 0 },
  hint: { fontSize: 12, color: colors.gray },
  label: { fontSize: 12, fontWeight: '500', color: colors.gray },
  count: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.refInk },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.divider },
  recentText: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.refInk },
  matched: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  empty: { backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 24, paddingVertical: 36, alignItems: 'center', gap: 16 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: TINT, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#000', textAlign: 'center' },
  emptyBody: { fontSize: 14, lineHeight: 21, color: colors.gray, textAlign: 'center', marginTop: -8 },
});
