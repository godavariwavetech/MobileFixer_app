import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { addBrandOption, createMobile, DocKind, getMobileOptions, isJunkMemory, isJunkStaff, MobileInput, MobileOptions } from '../api';
import { Button } from '../components/Button';
import { Checkbox, DateField, DocRow, Field, Row, Section, Select } from '../components/form';
import { BackHeader } from '../components/ui';
import { VerifyKind, VerifySheet } from '../components/verify';
import { daysBetween, isValidImei } from '../format';
import { colors } from '../theme';
import MobileBlue from '../assets/ic/mobile-blue.svg';
import Apple from '../assets/ic/apple.svg';
import { ScanButton } from '../scanner';
import { ContactButton } from '../contacts';
import { CustomerButton, knownCustomer } from '../components/customers';

import { showError, showMissing, showSuccess } from '../notify';
import { purchaseSaved } from '../whatsapp';
// "+ Add new" in the Brand / Model dropdowns: saved for this shop only, the list refreshed, the saved name selected.
export const optionAdders = (setOpts: React.Dispatch<React.SetStateAction<MobileOptions | undefined>>) => {
  const save = async (brand: string, model?: string) => {
    const r = await addBrandOption(brand, model);
    setOpts(o => o && { ...o, brands: r.brands });
    return r;
  };
  return {
    addBrand: async (name: string) => (await save(name)).brand,
    addModel: (brand: string) => async (name: string) => (await save(brand, name)).model,
    // Colours need no server call: the list comes from colours used on saved phones (same colour, any case, is one entry).
    addColor: async (name: string) => {
      setOpts(o => o && (o.colors.some(c => c.toLowerCase() === name.toLowerCase()) ? o : { ...o, colors: [...o.colors, name] }));
      return name;
    },
    // Memories need no server call: the list comes from memories used on saved phones (same memory, any case, is one entry).
    addMemory: async (name: string) => {
      if (isJunkMemory(name)) return name;
      setOpts(o => o && (o.memories.some(m => m.toLowerCase() === name.toLowerCase()) ? o : { ...o, memories: [...o.memories, name] }));
      return name;
    },
    // Staff / incharge persons need no server call: the list comes from staff used on saved phones (same name, any case, is one entry).
    addStaff: async (name: string) => {
      if (isJunkStaff(name)) return name;
      setOpts(o => o && (o.staff.some(s => s.toLowerCase() === name.toLowerCase()) ? o : { ...o, staff: [...o.staff, name] }));
      return name;
    },
  };
};

export const EMPTY: MobileInput = {
  product: 'Mobile', brand: '', model: '', color: '', memory: '', ram: '', imei1: '', imei2: '', serial: '',
  batteryHealth: '', finance: 'No finance', showInCatalog: false, askingPrice: null, catalogRemarks: '',
  buyer: { name: '', phone: '', address: '', aadhaar: '' }, buyingPrice: 0, inchargePerson: '',
  billDate: null, purchaseDate: null, hasBill: false, hasWarranty: false, hasCable: false, hasCharger: false, hasBox: false, remarks: '',
  verifyMobile: false, verifyAadhaar: false, docs: {},
};

const DOCS: [DocKind, string][] = [
  ['mobile', 'Mobile Image (Catalog)'],
  ['buyer', 'Buyer Image'],
  ['aadhaar', 'Aadhaar Front'],
  ['aadhaarBack', 'Aadhaar Back'],
  ['bill', 'Bill Image'],
  ['imei', 'IMEI Image'],
  ['other', 'Payment / Other'],
  ['billPdf', 'Bill PDF'],
];

export const digits = (t: string) => t.replace(/\D/g, '');

// Client rule: brand, model, the customer's phone number, name and the purchase date are required.
// Everything else is optional; an Aadhaar, if typed, must be 12 digits.
export function validateMobile(f: MobileInput, _price: string): string[] {
  const bad: string[] = [];
  if (!f.brand) bad.push('Brand Name');
  if (!f.model) bad.push('Model Number');
  if (!/^[6-9]\d{9}$/.test(f.buyer.phone)) bad.push('Phone Number');
  if (!f.buyer.name.trim()) bad.push('Name');
  if (!f.purchaseDate) bad.push('Purchase Date');
  if (f.buyer.aadhaar && !/^\d{12}$/.test(f.buyer.aadhaar)) bad.push('Aadhaar No');
  return bad;
}

// IMEIs that were typed but fail the check (wrong length or check digit). Saving is still allowed after a warning.
// If IMEI-2 contains letters, it is treated as a serial number and skipped from IMEI validation.
export const invalidImeis = (f: Pick<MobileInput, 'imei1' | 'imei2'>) =>
  ([['IMEI-1', f.imei1], ['IMEI-2', f.imei2]] as const).filter(([, v]) => v && /^\d+$/.test(v) && !isValidImei(v)).map(([label]) => label);

// Figma "Buyer Details · Full form": the shop buys a phone from a customer.
export function AddMobileScreen({ navigation }: NativeStackScreenProps<RootStack, 'AddMobile'>) {
  const { bottom } = useSafeAreaInsets();
  const [opts, setOpts] = useState<MobileOptions>();
  const [f, setF] = useState<MobileInput>(EMPTY);
  const [price, setPrice] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendWa, setSendWa] = useState(true); // send the purchase bill from the Mobile Fixer number on save
  const [verifying, setVerifying] = useState<VerifyKind | null>(null);

  useEffect(() => {
    getMobileOptions().then(setOpts);
  }, []);

  const set = <K extends keyof MobileInput>(k: K) => (v: MobileInput[K]) => setF(p => ({ ...p, [k]: v }));
  // Changing the phone / Aadhaar after verifying clears that tick: it must be verified again.
  const setBuyer = (k: keyof MobileInput['buyer']) => (v: string) =>
    setF(p => ({ ...p, buyer: { ...p.buyer, [k]: v }, ...(k === 'phone' && v !== p.buyer.phone && { verifyMobile: false }), ...(k === 'aadhaar' && v !== p.buyer.aadhaar && { verifyAadhaar: false }) }));

  // Contact picker: phone, plus name only when still empty.
  // From the customer list (`known`): their saved name / address replace what's typed.
  const fillBuyer = (c: { name: string; phone: string; address?: string }, known = false) => {
    setBuyer('phone')(c.phone);
    if (c.name && (known || !f.buyer.name.trim())) setBuyer('name')(c.name);
    if (known && c.address) setBuyer('address')(c.address);
  };

  // Ticking a verify box opens the paid OTP sheet; the tick turns on only after the OTP is verified.
  const toggleVerify = (kind: VerifyKind) => (on: boolean) => {
    const key = kind === 'mobile' ? 'verifyMobile' : 'verifyAadhaar';
    if (!on) return setF(p => ({ ...p, [key]: false }));
    if (kind === 'mobile' && !/^[6-9]\d{9}$/.test(f.buyer.phone)) return showMissing(['Phone Number']);
    if (kind === 'aadhaar') {
      const miss = [!f.buyer.name.trim() && 'Name', !/^[6-9]\d{9}$/.test(f.buyer.phone) && 'Phone Number', !/^\d{12}$/.test(f.buyer.aadhaar) && 'Aadhaar No'].filter(Boolean) as string[];
      if (miss.length) return showMissing(miss);
    }
    setVerifying(kind);
  };
  const onVerified = (prefill: { name: string; address: string }) => {
    const kind = verifying!;
    setVerifying(null);
    setF(p => ({
      ...p,
      [kind === 'mobile' ? 'verifyMobile' : 'verifyAadhaar']: true,
      buyer: { ...p.buyer, name: p.buyer.name || prefill.name, address: p.buyer.address || prefill.address },
    }));
    showSuccess(kind === 'mobile' ? 'Mobile verified' : 'Aadhaar verified', kind === 'mobile' ? `+91 ${f.buyer.phone} is verified.` : `Aadhaar ending ${f.buyer.aadhaar.slice(-4)} is verified.`);
  };
  const bad = validateMobile(f, price);
  const err = (label: string) => showErrors && bad.includes(label);
  const models = opts?.brands.find(b => b.name === f.brand)?.models ?? [];
  const { addBrand, addModel, addColor, addMemory, addStaff } = optionAdders(setOpts);

  const save = async () => {
    setSaving(true);
    try {
      const { serial, bill } = await createMobile({ ...f, buyingPrice: Number(price) || 0 });
      navigation.goBack(); // back to where Add Mobile was opened from (the pop-up stays on top)
      purchaseSaved('Mobile added', `${[f.brand, f.model].filter(Boolean).join(' ') || 'The mobile'} is added to stock.`, {
        phone: f.buyer.phone, customer: f.buyer.name, bill, phones: [{ ...f, serial }], date: f.purchaseDate,
      }, sendWa);
    } catch (e: any) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    // A wrong IMEI is allowed (old phones, typos on the box) but the retailer must confirm.
    const wrong = invalidImeis(f);
    if (!wrong.length) return save();
    Alert.alert('Invalid IMEI number', `${wrong.join(' and ')} is not a valid IMEI number. Do you want to proceed and save it anyway?`, [
      { text: 'Check again', style: 'cancel' },
      { text: 'Proceed', onPress: save },
    ]);
  };

  return (
    <View style={s.screen}>
      <BackHeader title="Buyer Details" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Section title="Mobile Details">
            <Select label="Select Product" value={f.product} options={opts?.products ?? []} onChange={set('product')} icon={<MobileBlue width={19.5} height={24} />} />
            <Row>
              <Select
                label="Brand Name"
                required
                error={err('Brand Name')}
                value={f.brand}
                options={opts?.brands.map(b => b.name) ?? []}
                onChange={b => setF(p => ({ ...p, brand: b, model: '' }))}
                onAdd={addBrand}
                icon={f.brand === 'Apple' ? <Apple width={19.5} height={24} /> : undefined}
              />
              <Select label="Model Number" required error={err('Model Number')} value={f.model} options={models} onChange={set('model')} onAdd={f.brand ? addModel(f.brand) : undefined} emptyHint="Choose a brand first" />
            </Row>
            <Row>
              <Select label="Color" error={err('Color')} value={f.color} options={opts?.colors ?? []} onChange={set('color')} onAdd={addColor} />
              <Select label="Memory" error={err('Memory')} value={f.memory} options={(opts?.memories ?? []).filter(m => !isJunkMemory(m))} onChange={set('memory')} onAdd={addMemory} />
              <Field label="RAM (Optional)" value={f.ram} onChangeText={set('ram')} placeholder="-" />
            </Row>
            <Field label="IMEI-1" tint value={f.imei1} onChangeText={t => set('imei1')(digits(t))} keyboardType="number-pad" maxLength={15} placeholder="15-digit IMEI" right={<ScanButton onScan={set('imei1')} />} />
            <Row gap={16}>
              <Field label="IMEI-2 / Serial No" value={f.imei2} onChangeText={t => set('imei2')(t.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 20))} maxLength={20} placeholder="Dual SIM or Serial No" right={<ScanButton onScan={set('imei2')} />} />
              <Field label="Serial No. (Auto)" value={opts?.nextSerial ?? ''} onChangeText={() => {}} editable={false} placeholder="Auto" />
            </Row>
            <Row gap={16}>
              <Field label="Battery Health" error={err('Battery Health')} value={f.batteryHealth} onChangeText={set('batteryHealth')} placeholder="92%" />
              <Select label="Finance" value={f.finance} options={opts?.finance ?? []} onChange={set('finance')} />
            </Row>
            <Checkbox label="Show in Catalog?" value={f.showInCatalog} onChange={set('showInCatalog')} size={16} />
            {f.showInCatalog && (
              <Field label="Catalog Price (shown to customers)" value={f.askingPrice ? String(f.askingPrice) : ''} onChangeText={t => set('askingPrice')(Number(digits(t)) || null)} keyboardType="number-pad" placeholder="₹ asking price" />
            )}
            {f.showInCatalog && <Field label="Price Remarks (shown with the price)" value={f.catalogRemarks} onChangeText={set('catalogRemarks')} maxLength={255} placeholder="e.g. Negotiable, with box" />}
          </Section>

          <Section title="Buyer Details">
            <Field
              label="Phone Number"
              required
              error={err('Phone Number')}
              value={f.buyer.phone}
              onChangeText={t => {
                setBuyer('phone')(digits(t));
                // Known customer: fill the name / address still empty.
                knownCustomer(digits(t)).then(c => c && setF(p => (p.buyer.phone !== c.phone ? p : { ...p, buyer: { ...p.buyer, name: p.buyer.name.trim() ? p.buyer.name : c.name, address: p.buyer.address.trim() ? p.buyer.address : c.address } })));
              }}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="10-digit mobile"
              right={
                <View style={s.pickers}>
                  <CustomerButton onPick={p => fillBuyer(p, true)} />
                  <ContactButton onPick={c => fillBuyer(c)} />
                </View>
              }
            />
            <Field label="Name" required error={err('Name')} value={f.buyer.name} onChangeText={setBuyer('name')} placeholder="Full name" />
            <Field label="Address" error={err('Address')} value={f.buyer.address} onChangeText={setBuyer('address')} placeholder="Door no., street, city" />
            <Field label="Aadhaar No" error={err('Aadhaar No')} value={f.buyer.aadhaar} onChangeText={t => setBuyer('aadhaar')(digits(t))} keyboardType="number-pad" maxLength={12} placeholder="12-digit Aadhaar" />
            <Row>
              <Field label="Buying Price" error={err('Buying Price')} value={price} onChangeText={t => setPrice(digits(t))} keyboardType="number-pad" placeholder="₹" />
              <Select label="Incharge Person" error={err('Incharge Person')} value={f.inchargePerson} options={(opts?.staff ?? []).filter(s => !isJunkStaff(s))} onChange={set('inchargePerson')} onAdd={addStaff} />
            </Row>
            <Checkbox label="Send bill on WhatsApp (₹1)" value={sendWa} onChange={setSendWa} />
          </Section>

          <Section title="Bill Details">
            <Row>
              <DateField label="Bill Date" error={err('Bill Date')} value={f.billDate} onChange={set('billDate')} />
              <DateField label="Purchase Date" required error={err('Purchase Date')} value={f.purchaseDate} onChange={set('purchaseDate')} />
            </Row>
            {f.billDate && f.purchaseDate && (
              <Text style={s.hint}>Used Days - {daysBetween(f.billDate, f.purchaseDate)} days — calculated from the dates above</Text>
            )}
            <Row gap={20} wrap>
              <Checkbox label="Bill" value={f.hasBill} onChange={set('hasBill')} />
              <Checkbox label="Cable" value={f.hasCable} onChange={set('hasCable')} />
              <Checkbox label="Charger" value={f.hasCharger} onChange={set('hasCharger')} />
              <Checkbox label="Box" value={f.hasBox} onChange={set('hasBox')} />
            </Row>
          </Section>

          <Section title="Documents">
            <Text style={s.hint}>
              <Text style={{ color: 'red' }}>* </Text>Only .jpg, .png, .svg, .pdf and .zip files
            </Text>
            <View style={s.drop}>
              {DOCS.map(([k, label]) => (
                <DocRow key={k} label={label} file={f.docs[k]} onChange={file => setF(p => ({ ...p, docs: { ...p.docs, [k]: file } }))} />
              ))}
            </View>
          </Section>

          <Section title="Remarks">
            <Field label="Remarks" value={f.remarks} onChangeText={set('remarks')} multiline placeholder="Condition, accessories, notes" />
            <Row gap={16}>
              <Checkbox label={f.verifyMobile ? 'Mobile Verified' : 'Verify Mobile'} value={f.verifyMobile} onChange={toggleVerify('mobile')} />
              <Checkbox label={f.verifyAadhaar ? 'Aadhaar Verified' : 'Verify Aadhaar'} value={f.verifyAadhaar} onChange={toggleVerify('aadhaar')} />
            </Row>
          </Section>

        </ScrollView>
      </KeyboardAvoidingView>
      <VerifySheet
        kind={verifying ?? 'mobile'}
        value={verifying === 'aadhaar' ? f.buyer.aadhaar : f.buyer.phone}
        customer={{ name: f.buyer.name, phone: f.buyer.phone }}
        visible={!!verifying}
        purpose="your mobile transaction"
        onClose={() => setVerifying(null)}
        onVerified={onVerified}
        onTopUp={() => {
          setVerifying(null);
          navigation.navigate('MWallet');
        }}
      />
      <View style={[s.footer, { paddingBottom: Math.max(bottom, 12) }]}>
        <Button title="Verify & continue" onPress={submit} loading={saving} style={{ height: 46, borderRadius: 14 }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pickers: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  hint: { fontSize: 12, color: colors.gray },
  drop: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#1849d6', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 6 },
  error: { color: '#dc2626', fontSize: 13, textAlign: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: colors.bg },
});
