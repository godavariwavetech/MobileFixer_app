// One phone from the Catalog, made to show a customer: photo, price, specs. No seller details, no buying price.
// No Figma frame; built in the app's style. "Open full record" goes to Mobile Details for the owner.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMobile, getShop, MobileRecord } from '../api';
import { Button } from '../components/Button';
import { RoundHeader } from '../components/ui';
import { inr } from '../format';
import { src } from '../http';
import { showError } from '../notify';
import { colors } from '../theme';
import { bs, Footer } from './bill/shared';
import { shareWithPhoto } from '../components/stock';
import Device from '../assets/tech/device.svg';

type Props = NativeStackScreenProps<RootStack, 'CatalogItem'>;

// Customer-safe facts about the phone, in display order.
export function catalogSpecs(m: Pick<MobileRecord, 'memory' | 'ram' | 'color' | 'batteryHealth' | 'hasBill' | 'hasWarranty' | 'hasCable' | 'hasCharger' | 'hasBox' | 'imei1'>): [string, string][] {
  return (
    [
      ['Storage', m.memory],
      ['RAM', m.ram],
      ['Colour', m.color],
      ['Battery health', m.batteryHealth],
      ['Bill', m.hasBill ? 'Available' : 'Not available'],
      ['Charger', m.hasCharger ? 'Included' : 'Not included'],
      ['Box', m.hasBox ? 'Included' : 'Not included'],
      ['Cable', m.hasCable ? 'Included' : 'Not included'],
      ['Warranty', m.hasWarranty ? 'Available' : ''],
      ['IMEI', m.imei1 ? `ending ${m.imei1.slice(-4)}` : ''],
    ] as [string, string][]
  ).filter(([, v]) => !!v);
}

export function CatalogItemScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const [m, setM] = useState<MobileRecord>();
  const [shopName, setShopName] = useState('');
  const [catalogUrl, setCatalogUrl] = useState('');

  useEffect(() => {
    getMobile(id).then(setM).catch(e => showError(e, 'Could not load phone'));
    getShop()
      .then(s => {
        setShopName(s.name);
        setCatalogUrl(s.catalogUrl ?? '');
      })
      .catch(() => {});
  }, [id]);

  if (!m) {
    return (
      <View style={bs.screen}>
        <RoundHeader title="Catalog" onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      </View>
    );
  }

  const name = [m.brand, m.model].filter(Boolean).join(' ') || 'Mobile';
  const specs = catalogSpecs(m);
  const photo = m.docs.mobile?.uri;
  const share = () =>
    shareWithPhoto(
      photo,
      [`${name}${m.askingPrice ? ` — ${inr(m.askingPrice)}` : ''}`, m.catalogRemarks && `Remarks: ${m.catalogRemarks}`, ...specs.map(([k, v]) => `${k}: ${v}`), shopName && `Available at ${shopName}`, catalogUrl && `${catalogUrl}#m${m.id}`].filter(Boolean).join('\n'),
      name,
    );

  return (
    <View style={bs.screen}>
      <RoundHeader title="Catalog" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={bs.body}>
        <View style={s.photo}>{photo ? <Image source={src(photo)} style={StyleSheet.absoluteFill} resizeMode="contain" /> : <Device width={64} height={64} />}</View>
        <View style={[bs.card, { padding: 16, gap: 6 }]}>
          <Text style={s.name}>{name}</Text>
          <Text style={m.askingPrice ? s.price : s.noPrice}>{m.askingPrice ? inr(m.askingPrice) : 'Price: ask in shop'}</Text>
          {!!m.catalogRemarks && <Text style={s.remarks}>{m.catalogRemarks}</Text>}
          {!!shopName && <Text style={bs.small}>{`Available at ${shopName}`}</Text>}
        </View>
        <View style={bs.card}>
          {specs.map(([k, v], i) => (
            <View key={k} style={[s.spec, i > 0 && bs.divider]}>
              <Text style={s.specKey}>{k}</Text>
              <Text style={s.specVal}>{v}</Text>
            </View>
          ))}
        </View>
        <Pressable onPress={() => navigation.navigate('MobileDetails', { id })} hitSlop={8} accessibilityRole="button">
          <Text style={s.link}>Open full record (shop only)</Text>
        </Pressable>
      </ScrollView>
      <Footer>
        <Button title="Share with customer" onPress={share} style={bs.btn} />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  remarks: { fontSize: 13, color: '#b45309' },
  photo: { height: 260, borderRadius: 16, backgroundColor: '#eaf0fb', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  name: { fontSize: 20, fontWeight: '700', color: colors.refInk },
  price: { fontSize: 24, fontWeight: '800', color: colors.primary },
  noPrice: { fontSize: 14, fontWeight: '500', color: colors.gray },
  spec: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  specKey: { fontSize: 14, color: colors.gray },
  specVal: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  link: { textAlign: 'center', fontSize: 13, fontWeight: '500', color: colors.gray, textDecorationLine: 'underline' },
});
