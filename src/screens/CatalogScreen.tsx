// Catalog: in-stock phones whose "Show in Catalog" box was ticked (Add Mobile, Buy Multiple, Stock card).
// Looks like the old app's catalog: shop header, then one card per phone with Share. Shares the shop's public
// catalog link (GET /catalog/:key on the server), which opens the same catalog in any browser.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getShop, getStock, setStockCatalog, Shop, StockItem } from '../api';
import { Chips, RoundBtn, RoundHeader } from '../components/ui';
import { ShopLogo } from '../components/ShopLogo';
import { src } from '../http';
import { inr, matches } from '../format';
import { colors } from '../theme';
import { bs } from './bill/shared';
import { shareWithPhoto, stockShareText } from '../components/stock';
import { showError } from '../notify';
import Search from '../assets/chat/search.svg';
import Device from '../assets/tech/device.svg';
import ShareWhite from '../assets/ic/share-white.svg';
import ShareIc from '../assets/ic/share.svg';

type Props = NativeStackScreenProps<RootStack, 'Catalog'>;

export const catalogItems = (items: StockItem[]) => items.filter(i => i.inCatalog && i.status === 'in_stock');

const ddmmyyyy = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

// Like the old app: the link first (WhatsApp shows it as a link with a preview), then one short line.
// Photo caption: storage, RAM, colour, catalog price, deal id, then the link to this phone on the web catalog.
export const phoneShareText = (i: Pick<StockItem, 'id' | 'model' | 'askingPrice' | 'catalogRemarks' | 'memory' | 'ram' | 'color' | 'serial'>, url: string) =>
  `${stockShareText(i)}\n${url}#m${i.id}`;

export function CatalogScreen({ navigation }: Props) {
  const [items, setItems] = useState<StockItem[]>();
  const [shop, setShop] = useState<Shop>();
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('All');

  useFocusEffect(
    useCallback(() => {
      setError('');
      getStock()
        .then(r => setItems(catalogItems(r.items)))
        .catch(e => setError(e.message));
      getShop().then(setShop).catch(() => {});
    }, []),
  );

  // Optimistic remove; puts it back if the save fails.
  const remove = (it: StockItem) => {
    setItems(list => list?.filter(x => x.id !== it.id));
    setStockCatalog(it.id, false).catch(() => setItems(list => (list ? [it, ...list] : list)));
  };

  // No link = the server didn't send one (old server, or offline): say so instead of sharing plain text.
  const withLink = (send: (url: string) => void) => () =>
    shop?.catalogUrl ? send(shop.catalogUrl) : showError(new Error('Catalog link not available. Check the internet and try again.'), 'Could not share');
  const shareAll = withLink(url => Share.share({ message: url }));
  const shareOne = (i: StockItem) => withLink(url => shareWithPhoto(i.imageUrl, phoneShareText(i, url), i.model))();

  const brands = ['All', ...new Set((items ?? []).map(i => i.brand))];
  const needle = q.trim().toLowerCase();
  const shown = (items ?? []).filter(
    i => (brand === 'All' || i.brand === brand) && (!needle || matches(`${i.brand} ${i.model} ${i.memory} ${i.color} ${i.serial}`, needle)),
  );

  const header = (
    <View style={{ gap: 12, padding: 16, paddingBottom: 12 }}>
      <View style={[bs.card, s.shop]}>
        <View style={s.logo}>
          <ShopLogo logo={shop?.logo ?? null} size={64} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.shopName}>{shop?.name ?? ' '}</Text>
          {!!shop?.phone && <Text style={bs.small}>+91 {shop.phone}</Text>}
          {!!shop?.email && <Text style={bs.small}>{shop.email}</Text>}
          {!!shop?.address && <Text style={bs.small}>{shop.address}</Text>}
        </View>
      </View>
      {brands.length > 2 && <Chips items={brands.map(b => ({ key: b, label: b }))} value={brand} onChange={setBrand} />}
      <Text style={s.count}>{`${shown.length} phone${shown.length === 1 ? '' : 's'} in catalog`}</Text>
    </View>
  );

  return (
    <View style={bs.screen}>
      <RoundHeader
        title="Catalog"
        onBack={navigation.goBack}
        right={
          <RoundBtn label="Share catalog link" onPress={shareAll}>
            <ShareWhite width={20} height={20} />
          </RoundBtn>
        }>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search model, colour or deal id" placeholderTextColor="#9ca3af" />
        </View>
      </RoundHeader>
      {error ? (
        <Text style={[bs.error, { marginTop: 24 }]}>{error}</Text>
      ) : !items ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={i => i.id}
          contentContainerStyle={{ paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          ListEmptyComponent={
            <View style={s.empty}>
              <Device width={36} height={36} />
              <Text style={bs.name15}>{items.length ? 'No phones match' : 'No phones in the catalog yet'}</Text>
              <Text style={[bs.small, { textAlign: 'center' }]}>
                {items.length ? 'Try another search or brand.' : 'Tick "Show in Catalog" when adding a mobile, or tick Catalog on a Stock card.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[bs.card, s.card]}>
              <Pressable style={s.row} onPress={() => navigation.navigate('CatalogItem', { id: item.id })} accessibilityRole="button">
                <View style={s.photo}>{item.imageUrl ? <Image source={src(item.imageUrl)} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Device width={40} height={40} />}</View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={item.askingPrice ? s.price : s.noPrice}>{item.askingPrice ? inr(item.askingPrice) : 'Ask in shop'}</Text>
                  {!!item.catalogRemarks && <Text style={s.remarks}>{item.catalogRemarks}</Text>}
                  <Text style={s.name}>{item.model}</Text>
                  {item.serial !== '-' && <Text style={s.line}>Deal Id No : {item.serial}</Text>}
                  {!!item.color && <Text style={s.line}>Color : {item.color}</Text>}
                  {!!item.memory && <Text style={s.line}>GB : {item.memory.replace(/\s*GB$/i, '')}</Text>}
                  {!!item.date && <Text style={s.date}>{ddmmyyyy(item.date)}</Text>}
                </View>
              </Pressable>
              <View style={s.actions}>
                <Pressable onPress={() => remove(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${item.model} from catalog`}>
                  <Text style={s.remove}>Remove</Text>
                </Pressable>
                <Pressable style={s.shareBtn} onPress={() => shareOne(item)} accessibilityRole="button" accessibilityLabel={`Share ${item.model}`}>
                  <ShareIc width={16} height={16} />
                  <Text style={s.shareText}>Share</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  remarks: { fontSize: 12, color: '#b45309' },
  shop: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  logo: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden' },
  shopName: { fontSize: 17, fontWeight: '700', color: colors.refInk },
  count: { fontSize: 13, fontWeight: '600', color: colors.gray },
  card: { padding: 12, gap: 10, marginHorizontal: 16, marginBottom: 12 },
  row: { flexDirection: 'row', gap: 12 },
  photo: { width: 96, height: 120, borderRadius: 12, backgroundColor: '#eaf0fb', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  price: { fontSize: 18, fontWeight: '700', color: colors.primary },
  noPrice: { fontSize: 14, fontWeight: '600', color: colors.gray },
  name: { fontSize: 15, fontWeight: '600', color: colors.refInk },
  line: { fontSize: 13, color: colors.gray },
  date: { fontSize: 12, color: colors.gray, alignSelf: 'flex-end' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 10 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.blueTint, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  shareText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  remove: { fontSize: 13, fontWeight: '500', color: colors.danger },
  empty: { alignItems: 'center', gap: 8, padding: 32 },
});
