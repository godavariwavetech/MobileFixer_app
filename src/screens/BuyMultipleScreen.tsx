import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { BulkBuyInput, BulkItem, createMobilesBulk, DocKind, getMobileOptions, isJunkMemory, isJunkStaff, MobileOptions } from '../api';
import { Button } from '../components/Button';
import { Checkbox, DateField, DocRow, Field, Row, Section, Select } from '../components/form';
import { BackHeader } from '../components/ui';
import { colors } from '../theme';
import { digits, optionAdders } from './AddMobileScreen';
import Apple from '../assets/ic/apple.svg';
import { ScanButton } from '../scanner';
import Trash from '../assets/ic/trash.svg';
import AddMore from '../assets/ic/add-more.svg';
import { ContactButton } from '../contacts';
import { CustomerButton, knownCustomer } from '../components/customers';

import { showError, showMissing } from '../notify';
import { purchaseSaved } from '../whatsapp';

// Preview of the serial the server will give phone i of this batch ("NIN4112" -> i=1 -> "NIN4113").
export const serialAt = (first: string | undefined, i: number) => (first ? first.replace(/\d+$/, d => String(Number(d) + i)) : '');
type Item = Omit<BulkItem, 'buyingPrice'> & { key: number; price: string };
const newItem = (key: number): Item => ({ key, brand: '', model: '', imei1: '', imei2: '', color: '', memory: '', ram: '', batteryHealth: '', finance: 'No finance', price: '', billDate: null, addToCatalog: false, docs: {} });

const DOCS: [DocKind, string][] = [
  ['buyer', 'Buyer Image'],
  ['bill', 'Bill Image'],
  ['aadhaar', 'Aadhaar Front'], // one buyer -> one Aadhaar for the batch; IMEI image is per phone
  ['aadhaarBack', 'Aadhaar Back'],
  ['other', 'Payment / Other'],
  ['billPdf', 'Bill PDF'],
];

type Buyer = Omit<BulkBuyInput, 'items' | 'docs'>;

// Labels of every invalid field, item fields prefixed "Mobile N:" (empty = can submit).
export function validateBulk(b: Buyer, items: Item[]): string[] {
  const bad: string[] = [];
  if (!/^[6-9]\d{9}$/.test(b.buyer.phone)) bad.push('Buyer Mobile Number');
  if (!items.length) bad.push('At least one mobile');
  const seen = new Set<string>();
  items.forEach((it, i) => {
    const n = `Mobile ${i + 1}`;
    if (!it.brand || !it.model) bad.push(`${n}: Brand / Model`);
    for (const [k, label] of [['imei1', 'IMEI 1'], ['imei2', 'IMEI 2']] as const) {
      if (!/^\d{15}$/.test(it[k])) bad.push(`${n}: ${label}`);
      else if (seen.has(it[k])) bad.push(`${n}: ${label} repeated`);
      else seen.add(it[k]);
    }
    if (!(Number(it.price) > 0)) bad.push(`${n}: Buying Price`);
  });
  return bad;
}

// Figma "Buy Multiple Mobiles": one seller selling the shop several phones at once.
export function BuyMultipleScreen({ navigation }: NativeStackScreenProps<RootStack, 'BuyMultiple'>) {
  const { bottom } = useSafeAreaInsets();
  const [opts, setOpts] = useState<MobileOptions>();
  const { addBrand, addModel, addColor, addMemory, addStaff } = optionAdders(setOpts);
  const [b, setB] = useState<Buyer>({
    buyer: { name: '', phone: '', address: '', aadhaar: '' },
    inchargePerson: '',
    purchaseDate: new Date().toISOString(),
    remarks: '',
    hasBill: false,
    hasWarranty: false,
    hasCable: false,
    hasCharger: false,
    hasBox: false,
  });
  const [docs, setDocs] = useState<BulkBuyInput['docs']>({});
  const [items, setItems] = useState<Item[]>([newItem(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendWa, setSendWa] = useState(true); // send the purchase bill from the Mobile Fixer number on save

  useEffect(() => {
    getMobileOptions().then(setOpts);
  }, []);

  const setBuyer = (k: keyof Buyer['buyer']) => (v: string) => setB(p => ({ ...p, buyer: { ...p.buyer, [k]: v } }));
  const set = <K extends keyof Buyer>(k: K) => (v: Buyer[K]) => setB(p => ({ ...p, [k]: v }));
  const setItem = (key: number, patch: Partial<Item>) => setItems(xs => xs.map(x => (x.key === key ? { ...x, ...patch } : x)));
  const bad = validateBulk(b, items);
  const err = (label: string) => showErrors && bad.includes(label);

  const addItem = () => {
    setItems(xs => [...xs, newItem(nextKey)]);
    setNextKey(k => k + 1);
  };

  const submit = async () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    setSaving(true);
    try {
      const { bill, serials } = await createMobilesBulk({ ...b, docs, items: items.map(({ key: _k, price, ...it }) => ({ ...it, buyingPrice: Number(price) })) });
      navigation.navigate('Main', { screen: 'Stock' });
      purchaseSaved('Mobiles added', `${items.length} mobile${items.length === 1 ? ' is' : 's are'} added to stock.`, {
        phone: b.buyer.phone, customer: b.buyer.name, bill, phones: items.map((it, i) => ({ ...it, serial: serials?.[i] ?? '' })), date: b.purchaseDate,
      }, sendWa);
    } catch (e: any) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.screen}>
      <BackHeader title="Buy Multiple Mobiles" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Section title="Buyer Details">
            <Field label="Buyer Mobile Number" required error={err('Buyer Mobile Number')} value={b.buyer.phone} onChangeText={t => {
              setBuyer('phone')(digits(t));
              knownCustomer(digits(t)).then(c => c && setB(x => (x.buyer.phone !== c.phone ? x : { ...x, buyer: { ...x.buyer, name: x.buyer.name.trim() ? x.buyer.name : c.name, address: x.buyer.address.trim() ? x.buyer.address : c.address } })));
            }} keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile" right={
                <View style={s.pickers}>
                  <CustomerButton onPick={p => setB(x => ({ ...x, buyer: { ...x.buyer, phone: p.phone, name: p.name || x.buyer.name, address: p.address || x.buyer.address } }))} />
                  <ContactButton onPick={c => { setBuyer('phone')(c.phone); if (!b.buyer.name.trim()) setBuyer('name')(c.name); }} />
                </View>
              } />
            <Field label="Buyer Name" value={b.buyer.name} onChangeText={setBuyer('name')} placeholder="Full name" />
            <Field label="Address" value={b.buyer.address} onChangeText={setBuyer('address')} placeholder="Door no., street, city" />
            <Field label="Aadhar Number" value={b.buyer.aadhaar} onChangeText={t => setBuyer('aadhaar')(digits(t))} keyboardType="number-pad" maxLength={12} placeholder="XXXX XXXX XXXX" />
            <Select label="Incharge Person" value={b.inchargePerson} options={(opts?.staff ?? []).filter(s => !isJunkStaff(s))} onChange={set('inchargePerson')} onAdd={addStaff} />
            <DateField label="Purchase Date" value={b.purchaseDate} onChange={set('purchaseDate')} style={{ flex: 0 }} />
            <Field label="Remarks" value={b.remarks} onChangeText={set('remarks')} placeholder="Condition, accessories, notes" />
            <Row gap={16} wrap>
              <Checkbox label="Bill" value={b.hasBill} onChange={set('hasBill')} size={16} />
              <Checkbox label="Cable" value={b.hasCable} onChange={set('hasCable')} size={16} />
              <Checkbox label="Charger" value={b.hasCharger} onChange={set('hasCharger')} size={16} />
              <Checkbox label="Box" value={b.hasBox} onChange={set('hasBox')} size={16} />
            </Row>
            <Checkbox label="Send bill on WhatsApp (₹1)" value={sendWa} onChange={setSendWa} size={16} />
          </Section>

          {items.map((it, i) => {
            const n = `Mobile ${i + 1}`;
            return (
              <Section
                key={it.key}
                title={n}
                right={
                  items.length > 1 ? (
                    <Pressable onPress={() => setItems(xs => xs.filter(x => x.key !== it.key))} hitSlop={10} accessibilityLabel={`Remove ${n}`}>
                      <Trash width={20} height={20} />
                    </Pressable>
                  ) : undefined
                }>
                <Row gap={16}>
                  <Select
                    label="Brand Name"
                    error={err(`${n}: Brand / Model`)}
                    value={it.brand}
                    options={opts?.brands.map(x => x.name) ?? []}
                    onChange={brand => setItem(it.key, { brand, model: '' })}
                    onAdd={addBrand}
                    icon={it.brand === 'Apple' ? <Apple width={19.5} height={24} /> : undefined}
                  />
                  <Select
                    label="Model Number"
                    emptyHint="Choose a brand first"
                    error={err(`${n}: Brand / Model`)}
                    value={it.model}
                    options={opts?.brands.find(x => x.name === it.brand)?.models ?? []}
                    onChange={model => setItem(it.key, { model })}
                    onAdd={it.brand ? addModel(it.brand) : undefined}
                  />
                </Row>
                {(['imei1', 'imei2'] as const).map(k => {
                  const label = k === 'imei1' ? 'IMEI 1' : 'IMEI 2';
                  return (
                    <Field
                      key={k}
                      label={label}
                      required
                      tint
                      error={err(`${n}: ${label}`) || err(`${n}: ${label} repeated`)}
                      value={it[k]}
                      onChangeText={t => setItem(it.key, { [k]: digits(t) })}
                      keyboardType="number-pad"
                      maxLength={15}
                      placeholder="15-digit IMEI"
                      right={<ScanButton onScan={imei => setItem(it.key, { [k]: imei })} />}
                    />
                  );
                })}
                <Field label="Serial No. (Auto)" value={serialAt(opts?.nextSerial, i)} onChangeText={() => {}} editable={false} placeholder="Auto" />
                <Row gap={16}>
                  <Select label="Color" value={it.color} options={opts?.colors ?? []} onChange={color => setItem(it.key, { color })} onAdd={addColor} />
                  <Select label="Memory" value={it.memory} options={(opts?.memories ?? []).filter(m => !isJunkMemory(m))} onChange={memory => setItem(it.key, { memory })} onAdd={addMemory} />
                </Row>
                <Row gap={16}>
                  <Field label="Buying Price" error={err(`${n}: Buying Price`)} value={it.price} onChangeText={t => setItem(it.key, { price: digits(t) })} keyboardType="number-pad" placeholder="₹" />
                  <DateField label="Bill Date" value={it.billDate} onChange={billDate => setItem(it.key, { billDate })} />
                </Row>
                <Checkbox label="Add to Catalog" value={it.addToCatalog} onChange={addToCatalog => setItem(it.key, { addToCatalog })} size={16} />
                {it.addToCatalog && (
                  <Field label="Catalog Price (shown to customers)" value={it.askingPrice ? String(it.askingPrice) : ''} onChangeText={t => setItem(it.key, { askingPrice: Number(digits(t)) || null })} keyboardType="number-pad" placeholder="₹ asking price" />
                )}
                {it.addToCatalog && (
                  <Field label="Price Remarks (shown with the price)" value={it.catalogRemarks ?? ''} onChangeText={catalogRemarks => setItem(it.key, { catalogRemarks })} maxLength={255} placeholder="e.g. Negotiable, with box" />
                )}
                <Row gap={16}>
                  <Field label="RAM" value={it.ram} onChangeText={ram => setItem(it.key, { ram })} placeholder="8 GB" />
                  <Field label="Battery Health" value={it.batteryHealth} onChangeText={batteryHealth => setItem(it.key, { batteryHealth })} placeholder="92%" />
                </Row>
                <Select label="Finance" value={it.finance} options={opts?.finance ?? []} onChange={finance => setItem(it.key, { finance })} />
                <View style={s.drop}>
                  <DocRow label="Mobile Image" file={it.docs.mobile} onChange={f => setItem(it.key, { docs: { ...it.docs, mobile: f } })} />
                  <DocRow label="IMEI Image" file={it.docs.imei} onChange={f => setItem(it.key, { docs: { ...it.docs, imei: f } })} />
                </View>
              </Section>
            );
          })}

          <Pressable style={s.addMore} onPress={addItem} accessibilityRole="button">
            <AddMore width={24} height={24} />
            <Text style={s.addMoreText}>Add More Item</Text>
          </Pressable>

          <Section title="Documents">
            <Text style={s.hint}>*  Only .jpg, .png, .svg, .pdf and .zip files</Text>
            <View style={s.drop}>
              {DOCS.map(([k, label]) => (
                <DocRow key={k} label={label} file={docs[k]} onChange={f => setDocs(d => ({ ...d, [k]: f }))} />
              ))}
            </View>
          </Section>

        </ScrollView>
      </KeyboardAvoidingView>
      <View style={[s.footer, { paddingBottom: Math.max(bottom, 12) }]}>
        <Button title="Submit" onPress={submit} loading={saving} style={{ height: 46, borderRadius: 14 }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pickers: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 24 },
  drop: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#1849d6', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 6 },
  addMore: { borderWidth: 1.2, borderColor: colors.primary, borderRadius: 12, backgroundColor: colors.white, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  addMoreText: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: '#1849d6' },
  hint: { fontSize: 12, color: 'red' },
  error: { color: '#dc2626', fontSize: 13, textAlign: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: colors.bg },
});
