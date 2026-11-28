import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import {
  getMobileOptions,
  MobileOptions,
  MobileSearch,
  MobileSummary,
  searchMobiles,
} from '../api';
import { Button } from '../components/Button';
import { DateField, Field, Row, Select } from '../components/form';
import { BackHeader } from '../components/ui';
import { fmtDate } from '../format';
import { colors } from '../theme';
import { digits } from './AddMobileScreen';
import MobileBlue from '../assets/ic/mobile-blue.svg';
import Apple from '../assets/ic/apple.svg';
import { ScanButton } from '../scanner';
import CaretRight from '../assets/ic/caret-right.svg';

// Figma "Sell Mobile · Search": find a bought phone to open its record and sell it.
export function SellSearchScreen({
  navigation,
}: NativeStackScreenProps<RootStack, 'SellSearch'>) {
  const [opts, setOpts] = useState<MobileOptions>();
  const [q, setQ] = useState<MobileSearch>({
    product: 'Mobile',
    brand: '',
    model: '',
    imei1: '',
    serial: '',
    phone: '',
    date: null,
  });
  const [results, setResults] = useState<MobileSummary[]>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getMobileOptions().then(setOpts);
  }, []);

  const set =
    <K extends keyof MobileSearch>(k: K) =>
    (v: MobileSearch[K]) =>
      setQ(p => ({ ...p, [k]: v }));

  const search = async () => {
    setLoading(true);
    try {
      const r = await searchMobiles(q);
      if (r.length === 1) navigation.navigate('MobileDetails', { id: r[0].id });
      setResults(r);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={s.screen}>
      <BackHeader
        title="Sell Mobile"
        onBack={navigation.goBack}
        onClose={() => navigation.popTo('Main')}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
        >
          <View style={s.card}>
            <Select
              label="Select Product"
              required
              value={q.product}
              options={opts?.products ?? []}
              onChange={set('product')}
              icon={<MobileBlue width={19.5} height={24} />}
            />
            <Row>
              <Select
                label="Brand Name"
                value={q.brand}
                options={opts?.brands.map(b => b.name) ?? []}
                onChange={b => setQ(p => ({ ...p, brand: b, model: '' }))}
                icon={
                  q.brand === 'Apple' ? (
                    <Apple width={19.5} height={24} />
                  ) : undefined
                }
              />
              <Select
                label="Model Number"
                value={q.model}
                options={
                  opts?.brands.find(b => b.name === q.brand)?.models ?? []
                }
                onChange={set('model')}
                emptyHint="Choose a brand first"
              />
            </Row>
            <Field
              label="IMEI-1"
              tint
              value={q.imei1}
              onChangeText={t => set('imei1')(digits(t))}
              keyboardType="number-pad"
              maxLength={15}
              placeholder="Full or partial IMEI"
              right={<ScanButton onScan={set('imei1')} />}
            />
            <Field
              label="Serial Number"
              value={q.serial}
              onChangeText={set('serial')}
              placeholder="Serial number"
            />
            <Field
              label="Phone Number"
              value={q.phone}
              onChangeText={t => set('phone')(digits(t))}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="Customer phone"
            />
            <DateField
              label="Search Date"
              value={q.date}
              onChange={set('date')}
            />
            <Button
              title="Search"
              onPress={search}
              loading={loading}
              style={{ height: 52 }}
            />
          </View>

          {results && results.length !== 1 && (
            <View style={{ gap: 8 }}>
              {results.length === 0 && (
                <Text style={s.empty}>No mobile found. Try fewer filters.</Text>
              )}
              {results.map(r => (
                <Pressable
                  key={r.id}
                  style={s.result}
                  onPress={() =>
                    navigation.navigate('MobileDetails', { id: r.id })
                  }
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.resultTitle}>
                      {[r.brand, r.model, r.memory].filter(Boolean).join(' · ') || 'Mobile'}
                    </Text>
                    <Text style={s.resultSub}>
                      {[r.imei1 ? `IMEI …${r.imei1.slice(-4)}` : 'No IMEI', r.buyerName].filter(Boolean).join(' · ')}
                      {r.purchaseDate ? ` · ${fmtDate(r.purchaseDate)}` : ''}
                    </Text>
                  </View>
                  <CaretRight width={16} height={16} />
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 16,
    boxShadow: '0px 4px 16px 0px rgba(51,20,38,0.05)',
  },
  empty: { textAlign: 'center', color: colors.gray, paddingVertical: 16 },
  result: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resultTitle: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  resultSub: { fontSize: 12, color: colors.gray },
});
