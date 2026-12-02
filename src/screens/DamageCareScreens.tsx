// Damage Care (Mobile Fixer's own phone protection): Home, Plans, Register, My devices, Claims, File a claim.
// Spec: backend_api/docs/superpowers/specs/2026-12-01-damage-care-design.md. Server: /api/dc/* (src/api.ts).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, NativeModules, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import {
  Attachment, buyDcPlan, checkDcImei, DcClaim, DcDamage, DcDevice, DcPlan, DcPlans, DcPurchase, DcSummary, fileDcClaim, getDcClaimable,
  getDcClaims, getDcDevices, getDcPlans, getDcSummary, getMobileOptions, getRepairOptions, getShop, getStock, registerDcDevice, StockItem,
} from '../api';
import { Button } from '../components/Button';
import { knownCustomer } from '../components/customers';
import { DateField, DocRow, Field, MediaPickerModal, Section, Select } from '../components/form';
import { parseInvoice } from '../invoiceOcr';
import { BackHeader, Badge, Chips, Sheet } from '../components/ui';
import { certificateHtml, DAMAGE_TYPES, damageLabel, eligibilityText, localYmd, NO_THEFT, topUpAmount } from '../damagecare';
import { fmtDate, inr } from '../format';
import { ApiError, SERVER, src } from '../http';
import { showError, showMissing, showSuccess } from '../notify';
import { colors } from '../theme';
import ScanWhite from '../assets/ic/scan-white.svg';
import ListBlue from '../assets/ic/list-blue.svg';

type P<K extends keyof RootStack> = NativeStackScreenProps<RootStack, K>;
const printer: { shareHtml(html: string, widthPx: number, fileName: string, pdf: boolean): Promise<string> } | undefined = NativeModules.Printer;
const scanner: { readText(uri: string): Promise<string> } | undefined = NativeModules.Scanner;
const digits = (t: string) => t.replace(/\D/g, '');

const STATE_BADGE: Record<DcDevice['state'], { label: string; bg: string; fg: string }> = {
  pending: { label: 'Pending', bg: '#fff4e0', fg: '#b54708' },
  rejected: { label: 'Rejected', bg: '#fdecec', fg: '#b42318' },
  waiting: { label: 'Approved', bg: '#e7f7ed', fg: '#168c50' },
  eligible: { label: 'Approved', bg: '#e7f7ed', fg: '#168c50' },
  claimed: { label: 'Claimed', bg: colors.blueTint, fg: colors.primary },
  expired: { label: 'Expired', bg: '#f1f2f5', fg: '#6b7280' },
};
const CLAIM_BADGE: Record<DcClaim['status'], { label: string; bg: string; fg: string }> = {
  pending: { label: 'Under review', bg: '#fff4e0', fg: '#b54708' },
  approved: { label: 'Approved', bg: '#e7f7ed', fg: '#168c50' },
  paid: { label: 'Paid', bg: colors.blueTint, fg: colors.primary },
  rejected: { label: 'Rejected', bg: '#fdecec', fg: '#b42318' },
};

const planLine = (p: DcPurchase) =>
  p.kind === 'monthly' ? `${p.creditsTotal - p.creditsUsed} of ${p.creditsTotal} phones left · valid till ${fmtDate(p.validTo!)}` : `Phones ${inr(p.minPrice)} – ${inr(p.maxPrice)}`;

function Card({ children, onPress }: { children: React.ReactNode; onPress?: () => void }) {
  return (
    <Pressable style={s.card} onPress={onPress} disabled={!onPress}>
      {children}
    </Pressable>
  );
}

function DeviceCard({ d, onPress }: { d: DcDevice; onPress?: () => void }) {
  const b = STATE_BADGE[d.state];
  return (
    <Card onPress={onPress}>
      <View style={s.rowBetween}>
        <Text style={s.reg}>{d.regNo}</Text>
        <Badge {...b} />
      </View>
      <Text style={s.title}>{d.brand} {d.model}</Text>
      <Text style={s.muted}>IMEI {d.imei1} · {d.customer.name} · +91 {d.customer.phone}</Text>
      {d.status === 'approved' && <Text style={s.muted}>Cover {fmtDate(d.coverStart)} – {fmtDate(d.coverEnd)}</Text>}
      <Text style={[s.line, d.state === 'eligible' && { color: '#168c50' }]}>{eligibilityText(d)}</Text>
    </Card>
  );
}

// ---------- Home ----------

export function DcHomeScreen({ navigation }: P<'DcHome'>) {
  const [sum, setSum] = useState<DcSummary>();
  useFocusEffect(useCallback(() => void getDcSummary().then(setSum).catch(e => showError(e, 'Could not load Damage Care')), []));
  const tiles: [string, number, string][] = sum ? [['Phones', sum.devices, 'all'], ['Pending', sum.pending, 'pending'], ['Approved', sum.approved, 'approved'], ['Claims', sum.claims, '']] : [];
  return (
    <View style={s.screen}>
      <BackHeader title="Damage Care" onBack={navigation.goBack} />
      {!sum ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={s.body}>
          <View style={s.tiles}>
            {tiles.map(([label, n, status]) => (
              <Pressable key={label} style={s.tile} onPress={() => (status ? navigation.navigate('DcDevices', { status }) : navigation.navigate('DcClaims'))}>
                <Text style={s.tileN}>{n}</Text>
                <Text style={s.muted}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Card onPress={() => navigation.navigate('DcPlans')}>
            <Text style={s.label}>Your plan</Text>
            {sum.active ? (
              <>
                <Text style={s.title}>{sum.active.planName}</Text>
                <Text style={s.muted}>{planLine(sum.active)}</Text>
              </>
            ) : (
              <Text style={s.muted}>No active plan. Buy a monthly plan, or pay for one phone, before registering.</Text>
            )}
          </Card>
          <View style={s.actions}>
            <Button title="Register phone" small onPress={() => navigation.navigate('DcRegister')} style={{ flex: 1 }} />
            <Button title="Plans" kind="outline" small onPress={() => navigation.navigate('DcPlans')} style={{ flex: 1 }} />
          </View>
          <View style={s.actions}>
            <Button title="Claims" kind="outline" small onPress={() => navigation.navigate('DcClaims')} style={{ flex: 1 }} />
            <Button title="Wallet" kind="outline" small onPress={() => navigation.navigate('MWallet')} style={{ flex: 1 }} />
          </View>
          <Text style={s.h}>Recent registrations</Text>
          {sum.recent.length ? sum.recent.map(d => <DeviceCard key={d.id} d={d} onPress={() => navigation.navigate('DcDevices', { id: d.id })} />) : <Text style={s.muted}>No phones registered yet.</Text>}
          <Text style={s.note}>{NO_THEFT}</Text>
        </ScrollView>
      )}
    </View>
  );
}

// ---------- Plans ----------

export function DcPlansScreen({ navigation }: P<'DcPlans'>) {
  const [p, setP] = useState<DcPlans>();
  const [years, setYears] = useState<Record<string, 1 | 2>>({});
  const [busy, setBusy] = useState('');
  // Chosen while the wallet was short: after the top-up, coming back here completes it once.
  const pending = useRef<{ plan: DcPlan; years?: 1 | 2 } | null>(null);
  const priceOf = (plan: DcPlan, y?: 1 | 2) => (plan.kind === 'monthly' ? plan.price! : y === 2 ? plan.price2y! : plan.price1y!);

  const pay = async (plan: DcPlan, y?: 1 | 2) => {
    setBusy(plan.id);
    try {
      await buyDcPlan(plan.id, y);
      showSuccess('Done', plan.kind === 'monthly' ? `${plan.name} is active. You can register phones now.` : 'Paid. Register the phone now or later from this page.');
      getDcPlans().then(setP).catch(() => {});
    } catch (e) {
      if (e instanceof ApiError && e.status === 402) {
        const r = await getDcPlans().catch(() => p);
        const amount = topUpAmount(priceOf(plan, y) - (r?.balance ?? 0), r?.minTopup ?? 1000);
        Alert.alert('Not enough balance', `${e.message}\nTop up ${inr(amount)} and this purchase completes when you come back.`, [
          { text: 'Cancel', style: 'cancel' },
          { text: `Top up ${inr(amount)}`, onPress: () => { pending.current = { plan, years: y }; navigation.navigate('MWallet', { amount }); } },
        ]);
      } else showError(e, 'Could not buy');
    } finally {
      setBusy('');
    }
  };

  const load = useCallback(() => {
    getDcPlans()
      .then(r => {
        setP(r);
        const w = pending.current;
        if (w && r.balance >= priceOf(w.plan, w.years)) {
          pending.current = null; // once
          pay(w.plan, w.years);
        }
      })
      .catch(e => showError(e, 'Could not load plans'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(load);

  const buy = (plan: DcPlan, y?: 1 | 2) => {
    const price = priceOf(plan, y);
    const what = plan.kind === 'monthly' ? `${plan.name}: ${plan.phones} phones, ${plan.days} days` : `${plan.name} (${y} year${y === 2 ? 's' : ''})`;
    Alert.alert('Buy from m wallet?', `${what}\nPrice ${inr(price)} · Balance ${inr(p!.balance)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: `Pay ${inr(price)}`, onPress: () => pay(plan, y) },
    ]);
  };

  return (
    <View style={s.screen}>
      <BackHeader title="Plans" onBack={navigation.goBack} />
      {!p ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={s.body}>
          <Card>
            <Text style={s.label}>Current plan</Text>
            {p.active ? (
              <>
                <Text style={s.title}>{p.active.planName}</Text>
                <Text style={s.muted}>{planLine(p.active)}</Text>
              </>
            ) : (
              <Text style={s.muted}>No active plan · m wallet {inr(p.balance)}</Text>
            )}
          </Card>
          {p.unusedBands.length > 0 && (
            <>
              <Text style={s.h}>Paid, pending registration</Text>
              {p.unusedBands.map(b => (
                <Card key={b.id} onPress={() => navigation.navigate('DcRegister', { purchaseId: b.id })}>
                  <Text style={s.title}>{b.planName} ({b.years} year{b.years === 2 ? 's' : ''})</Text>
                  <Text style={s.muted}>{inr(b.amount)} paid on {fmtDate(b.validFrom)} · tap to register the phone</Text>
                </Card>
              ))}
            </>
          )}
          <Text style={s.h}>Monthly plans</Text>
          <Text style={s.muted}>Phones priced {inr(p.monthly[0]?.minPrice ?? 0)} – {inr(p.monthly[0]?.maxPrice ?? 0)}. One plan at a time.</Text>
          {p.monthly.map(m => (
            <Card key={m.id}>
              <View style={s.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={s.title}>{m.name}</Text>
                  <Text style={s.muted}>{m.phones} phones · {m.days} days</Text>
                </View>
                <Text style={s.price}>{inr(m.price!)}</Text>
              </View>
              <Button title={p.active ? 'Available after your current plan' : 'Buy now'} small disabled={!!p.active} loading={busy === m.id} onPress={() => buy(m)} />
            </Card>
          ))}
          <Text style={s.h}>Pay for one phone</Text>
          <Text style={s.muted}>By phone price, for 1 or 2 years. You earn a referral on each.</Text>
          {p.bands.map(b => {
            const y = years[b.id] ?? 1;
            return (
              <Card key={b.id}>
                <Text style={s.title}>{b.name}</Text>
                <Text style={s.muted}>Phones {inr(b.minPrice)} – {inr(b.maxPrice)}{b.referral.value ? ` · earn ${b.referral.type === 'percent' ? `${b.referral.value}%` : inr(b.referral.value)}` : ''}</Text>
                <Chips items={[{ key: '1', label: `1 year ${inr(b.price1y!)}` }, { key: '2', label: `2 years ${inr(b.price2y!)}` }]} value={String(y) as '1' | '2'} onChange={k => setYears(v => ({ ...v, [b.id]: Number(k) as 1 | 2 }))} />
                <Button title={`Pay ${inr(y === 2 ? b.price2y! : b.price1y!)}`} small loading={busy === b.id} onPress={() => buy(b, y)} />
              </Card>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

// ---------- Register ----------

type Cover = { purchaseId?: string; label: string; min: number; max: number };
const EMPTY = { name: '', phone: '', email: '', address: '', brand: '', model: '', imei1: '', imei2: '', ramStorage: '', price: '', voucherNo: '' };

export function DcRegisterScreen({ navigation, route }: P<'DcRegister'>) {
  const [p, setP] = useState<DcPlans>();
  const [cover, setCover] = useState<Cover | null>(null);
  const [f, setF] = useState(EMPTY);
  const [docs, setDocs] = useState<{ imei?: Attachment; invoice?: Attachment; voucher?: Attachment }>({});
  const [brands, setBrands] = useState<{ name: string; models: string[] }[]>([]);
  const [imeiOk, setImeiOk] = useState<boolean | null>(null);
  const [mobileId, setMobileId] = useState<string>();
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    getDcPlans()
      .then(r => {
        setP(r);
        const band = r.unusedBands.find(b => b.id === route.params?.purchaseId) ?? (!r.active ? r.unusedBands[0] : undefined);
        if (band) setCover({ purchaseId: band.id, label: `${band.planName} (${band.years} year${band.years === 2 ? 's' : ''})`, min: band.minPrice, max: band.maxPrice });
        else if (r.active) setCover({ label: `${r.active.planName} · ${r.active.creditsTotal - r.active.creditsUsed} phones left`, min: r.active.minPrice, max: r.active.maxPrice });
      })
      .catch(e => showError(e, 'Could not load plans'));
    // Mobile options skip brands with no models (Nokia); repair options have every brand name.
    Promise.all([getMobileOptions(), getRepairOptions().catch(() => ({ brands: [] as string[] }))])
      .then(([o, r]) => setBrands([...o.brands, ...r.brands.filter(n => !o.brands.some(b => b.name.toLowerCase() === n.toLowerCase())).map(name => ({ name, models: [] }))].sort((x, y) => x.name.localeCompare(y.name))))
      .catch(() => {});
  }, [route.params?.purchaseId]);

  const set = (k: keyof typeof EMPTY) => (v: string) => setF(x => ({ ...x, [k]: v }));
  const onImei = (t: string) => {
    const v = digits(t).slice(0, 15);
    set('imei1')(v);
    setImeiOk(null);
    clearTimeout(timer.current);
    if (v.length === 15) timer.current = setTimeout(() => checkDcImei(v).then(r => setImeiOk(r.available)).catch(() => {}), 500);
  };
  const onPhone = (t: string) => {
    const v = digits(t).slice(0, 10);
    set('phone')(v);
    knownCustomer(v).then(c => c && setF(x => (x.phone !== c.phone ? x : { ...x, name: x.name.trim() ? x.name : c.name, address: x.address.trim() ? x.address : c.address })));
  };
  const fromSale = (i: StockItem) => {
    setPick(false);
    setMobileId(i.id);
    setF(x => ({ ...x, name: i.saleName || x.name, phone: i.salePhone || x.phone, brand: i.brand, model: i.model.replace(new RegExp(`^${i.brand}\\s+`, 'i'), ''), ramStorage: [i.ram, i.memory].filter(Boolean).join(' / '), price: String(i.price || '') }));
    if (i.imei1) onImei(i.imei1);
  };

  // Scan invoice to auto-fill: the photo becomes the purchase invoice; found fields fill the empty ones.
  const [scanning, setScanning] = useState(false);
  const [scanPick, setScanPick] = useState(false);
  const scanInvoice = async (a: Attachment) => {
    setDocs(x => ({ ...x, invoice: a }));
    if (!scanner) return;
    setScanning(true);
    try {
      const text = await scanner.readText(a.uri);
      if (__DEV__) console.log('[invoice-ocr]', JSON.stringify(text)); // debug builds only: tune src/invoiceOcr.ts
      const r = parseInvoice(text, brands);
      const got = Object.keys(r).length;
      setF(x => ({
        ...x,
        name: x.name || r.name || '',
        phone: x.phone || r.phone || '',
        brand: x.brand || r.brand || '',
        model: x.model || r.model || '',
        imei2: x.imei2 || r.imei2 || '',
        ramStorage: x.ramStorage || r.ramStorage || '',
        price: x.price || (r.price ? String(r.price) : ''),
      }));
      if (r.imei1 && !f.imei1) onImei(r.imei1);
      Alert.alert(got ? `${got} of 8 details filled` : 'Could not read the invoice', got ? 'Please check every detail before submitting.' : 'Fill the form by hand. The photo is saved as the purchase invoice.');
    } catch (e) {
      showError(e, 'Could not read the invoice');
    } finally {
      setScanning(false);
    }
  };

  const price = Number(f.price) || 0;
  const submit = async () => {
    const bad = [
      !f.name.trim() && 'Customer name',
      f.phone.length !== 10 && 'Customer mobile',
      !f.brand && 'Brand',
      !f.model.trim() && 'Model',
      f.imei1.length !== 15 && 'IMEI 1 (15 digits)',
      !price && 'Phone price',
      !docs.imei && 'IMEI / box photo',
      !docs.invoice && 'Purchase invoice',
    ].filter(Boolean) as string[];
    if (bad.length) return showMissing(bad);
    if (cover && (price < cover.min || price > cover.max)) return Alert.alert('Check the price', `This cover is for phones ${inr(cover.min)} – ${inr(cover.max)}. For other prices, pay for the phone on the Plans page.`);
    setBusy(true);
    try {
      const d = await registerDcDevice({
        purchaseId: cover?.purchaseId, mobileId, customer: { name: f.name, phone: f.phone, email: f.email, address: f.address },
        brand: f.brand, model: f.model, imei1: f.imei1, imei2: f.imei2, ramStorage: f.ramStorage, price, voucherNo: f.voucherNo, docs,
      });
      showSuccess('Sent for approval', `${d.regNo} · ${d.brand} ${d.model}. Mobile Fixer will check the photos and approve it.`);
      navigation.replace('DcDevices', { id: d.id });
    } catch (e) {
      showError(e, 'Could not register');
    } finally {
      setBusy(false);
    }
  };

  if (!p) return <View style={s.screen}><BackHeader title="Register phone" onBack={navigation.goBack} /><ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} /></View>;
  return (
    <View style={s.screen}>
      <BackHeader title="Register phone" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <Card onPress={() => navigation.navigate('DcPlans')}>
          <Text style={s.label}>Covered by</Text>
          {cover ? <Text style={s.title}>{cover.label}</Text> : <Text style={[s.title, { color: '#b42318' }]}>No plan or paid phone. Tap to buy.</Text>}
          {cover && <Text style={s.muted}>Phones {inr(cover.min)} – {inr(cover.max)}{p.unusedBands.length > 0 ? ' · tap to change' : ''}</Text>}
        </Card>
        <Pressable style={[s.bigBtn, s.bigBtnOn]} onPress={() => setScanPick(true)} disabled={scanning} accessibilityRole="button">
          {scanning ? <ActivityIndicator color={colors.white} /> : <ScanWhite width={20} height={20} />}
          <Text style={[s.bigBtnText, { color: colors.white }]}>{scanning ? 'Reading invoice…' : 'Scan invoice to auto-fill'}</Text>
        </Pressable>
        <Pressable style={s.bigBtn} onPress={() => setPick(true)} accessibilityRole="button">
          <ListBlue width={20} height={20} />
          <Text style={s.bigBtnText}>Fill from my sales</Text>
        </Pressable>
        <Section title="Customer">
          <Field label="Mobile" required value={f.phone} onChangeText={onPhone} keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile" />
          <Field label="Full name" required value={f.name} onChangeText={set('name')} />
          <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" />
          <Field label="Address" value={f.address} onChangeText={set('address')} multiline />
        </Section>
        <Section title="Phone">
          <Select label="Brand" required value={f.brand} options={brands.map(b => b.name)} onChange={set('brand')} />
          <Field label="Model" required value={f.model} onChangeText={set('model')} />
          <Field label="IMEI 1" required value={f.imei1} onChangeText={onImei} keyboardType="number-pad" maxLength={15} placeholder="Dial *#06#" />
          <Text style={[s.muted, imeiOk === false && { color: '#b42318' }, imeiOk && { color: '#168c50' }]}>
            {f.imei1.length < 15 ? `${f.imei1.length}/15 digits` : imeiOk === null ? 'Checking IMEI…' : imeiOk ? '15 digits ✓ available' : 'This IMEI is already protected'}
          </Text>
          <Field label="IMEI 2" value={f.imei2} onChangeText={t => set('imei2')(digits(t).slice(0, 15))} keyboardType="number-pad" maxLength={15} />
          <Field label="RAM / Storage" value={f.ramStorage} onChangeText={set('ramStorage')} placeholder="8GB / 128GB" />
          <Field label="Phone price ₹" required value={f.price} onChangeText={t => set('price')(digits(t))} keyboardType="number-pad" />
          <Field label="Voucher number" value={f.voucherNo} onChangeText={set('voucherNo')} placeholder="Printed Damage Care voucher only" />
        </Section>
        <Section title="Photos">
          <DocRow label="IMEI / box photo *" file={docs.imei} onChange={a => setDocs(d => ({ ...d, imei: a }))} />
          <DocRow label="Purchase invoice *" file={docs.invoice} onChange={a => setDocs(d => ({ ...d, invoice: a }))} />
          <DocRow label="Voucher" file={docs.voucher} onChange={a => setDocs(d => ({ ...d, voucher: a }))} />
        </Section>
        <Button title="Submit for approval" onPress={submit} loading={busy} disabled={!cover || imeiOk === false} />
        <Text style={s.note}>{NO_THEFT}</Text>
      </ScrollView>
      <SalePicker visible={pick} onClose={() => setPick(false)} onPick={fromSale} />
      <MediaPickerModal visible={scanPick} onClose={() => setScanPick(false)} onPick={scanInvoice} imagesOnly />
    </View>
  );
}

// Sold phones from this shop's stock, to fill the form.
function SalePicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (i: StockItem) => void }) {
  const [items, setItems] = useState<StockItem[]>();
  const [q, setQ] = useState('');
  useEffect(() => {
    if (visible && !items) getStock('sold').then(r => setItems(r.items)).catch(() => setItems([]));
  }, [visible, items]);
  const t = q.trim().toLowerCase();
  const list = (items ?? []).filter(i => !t || [i.model, i.imei1, i.saleName, i.salePhone].join(' ').toLowerCase().includes(t)).slice(0, 100);
  return (
    <Sheet visible={visible} onClose={onClose} style={{ height: '80%' }}>
      <Text style={s.title}>Pick a sold phone</Text>
      <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Model, IMEI, customer" placeholderTextColor={colors.muted} />
      {!items ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={i => i.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item: i }) => (
            <Pressable style={s.pickRow} onPress={() => onPick(i)}>
              <Text style={s.title}>{i.model}</Text>
              <Text style={s.muted}>{i.imei1 || 'No IMEI'} · {i.saleName || '—'} · {inr(i.price)}</Text>
            </Pressable>
          )}
          ListEmptyComponent={<Text style={s.muted}>No sold phones found.</Text>}
        />
      )}
    </Sheet>
  );
}

// ---------- My devices ----------

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'claimed', label: 'Claimed' },
];

export function DcDevicesScreen({ navigation, route }: P<'DcDevices'>) {
  const [tab, setTab] = useState(route.params?.status ?? 'all');
  const [q, setQ] = useState('');
  const [list, setList] = useState<DcDevice[]>();
  const [open, setOpen] = useState<DcDevice>();
  const load = useCallback(() => {
    getDcDevices(tab, q.trim())
      .then(r => {
        setList(r);
        // Opened for one phone (after Register / from Home): show it once, then forget it so tabs and reloads don't reopen it.
        const id = route.params?.id;
        if (id) {
          setOpen(r.find(d => d.id === id));
          navigation.setParams({ id: undefined });
        }
      })
      .catch(e => showError(e, 'Could not load phones'));
  }, [tab, q, route.params?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(load);
  return (
    <View style={s.screen}>
      <BackHeader title="My phones" onBack={navigation.goBack} />
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
        <TextInput style={s.search} value={q} onChangeText={setQ} onSubmitEditing={load} returnKeyType="search" placeholder="Search reg no., IMEI, model or customer" placeholderTextColor={colors.muted} />
        <Chips items={TABS} value={tab} onChange={setTab} />
      </View>
      {!list ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={d => d.id}
          contentContainerStyle={s.body}
          renderItem={({ item }) => <DeviceCard d={item} onPress={() => setOpen(item)} />}
          ListEmptyComponent={<Text style={s.muted}>No phones here.</Text>}
        />
      )}
      {open && <DeviceSheet d={open} onClose={() => setOpen(undefined)} />}
    </View>
  );
}

function Photo({ label, a }: { label: string; a: Attachment | null }) {
  if (!a) return null;
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.muted}>{label}</Text>
      <Image source={src(a.uri)} style={s.photo} resizeMode="cover" />
    </View>
  );
}

function DeviceSheet({ d, onClose }: { d: DcDevice; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      const shop = await getShop();
      await printer!.shareHtml(certificateHtml(d, shop, SERVER + d.verifyUrl), 794, `Damage Care ${d.regNo}`, true);
    } catch (e) {
      showError(e, 'Could not make the certificate');
    } finally {
      setBusy(false);
    }
  };
  const row = (k: string, v: string) => (
    <View style={s.rowBetween} key={k}>
      <Text style={s.muted}>{k}</Text>
      <Text style={s.val}>{v || '—'}</Text>
    </View>
  );
  return (
    <Sheet visible onClose={onClose} style={{ height: '88%' }}>
      <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 24 }}>
        <View style={s.rowBetween}>
          <Text style={s.reg}>{d.regNo}</Text>
          <Badge {...STATE_BADGE[d.state]} />
        </View>
        <Text style={s.title}>{d.brand} {d.model}</Text>
        <Text style={s.line}>{eligibilityText(d)}</Text>
        {[
          row('IMEI 1', d.imei1), row('IMEI 2', d.imei2), row('RAM / Storage', d.ramStorage), row('Phone price', inr(d.price)), row('Plan', d.planName),
          row('Voucher', d.voucherNo), row('Registered', fmtDate(d.registeredAt)), row('Cover', `${fmtDate(d.coverStart)} – ${fmtDate(d.coverEnd)}`),
          row('Customer', d.customer.name), row('Mobile', `+91 ${d.customer.phone}`), row('Email', d.customer.email), row('Address', d.customer.address),
        ]}
        {d.claim && row('Claim', `${d.claim.claimNo} · ${CLAIM_BADGE[d.claim.status].label}`)}
        <Photo label="IMEI / box" a={d.docs.imei} />
        <Photo label="Invoice" a={d.docs.invoice} />
        <Photo label="Voucher" a={d.docs.voucher} />
        {d.status === 'approved' && d.verifyUrl && <Button title="Share certificate" onPress={share} loading={busy} />}
        <Text style={s.note}>Approved registrations can't be edited. Contact Mobile Fixer to change details.</Text>
      </ScrollView>
    </Sheet>
  );
}

// ---------- Claims ----------

export function DcClaimsScreen({ navigation }: P<'DcClaims'>) {
  const [list, setList] = useState<DcClaim[]>();
  const [open, setOpen] = useState<DcClaim>();
  useFocusEffect(useCallback(() => void getDcClaims().then(setList).catch(e => showError(e, 'Could not load claims')), []));
  return (
    <View style={s.screen}>
      <BackHeader title="Claims" onBack={navigation.goBack} />
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Button title="File a new claim" onPress={() => navigation.navigate('DcClaimNew')} />
      </View>
      {!list ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={c => c.id}
          contentContainerStyle={s.body}
          renderItem={({ item: c }) => (
            <Card onPress={() => setOpen(c)}>
              <View style={s.rowBetween}>
                <Text style={s.reg}>{c.claimNo} · {damageLabel(c.damageType, c.damageOther)}</Text>
                <Badge {...CLAIM_BADGE[c.status]} />
              </View>
              <Text style={s.title}>{c.device.brand} {c.device.model}</Text>
              <Text style={s.muted}>{c.device.customer.name} · Repair {inr(c.total)}{c.approvedAmount !== null ? ` · Payout ${inr(c.approvedAmount)}` : ''}</Text>
            </Card>
          )}
          ListEmptyComponent={<Text style={s.muted}>No claims yet.</Text>}
        />
      )}
      {open && (
        <Sheet visible onClose={() => setOpen(undefined)} style={{ height: '88%' }}>
          <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 24 }}>
            <View style={s.rowBetween}>
              <Text style={s.reg}>{open.claimNo}</Text>
              <Badge {...CLAIM_BADGE[open.status]} />
            </View>
            <Text style={s.title}>{open.device.brand} {open.device.model} · {open.device.regNo}</Text>
            <Text style={s.muted}>IMEI {open.device.imei1} · {open.device.customer.name}</Text>
            <Text style={s.val}>{damageLabel(open.damageType, open.damageOther)} on {fmtDate(open.damageDate)}</Text>
            {!!open.description && <Text style={s.muted}>{open.description}</Text>}
            <Text style={s.muted}>Parts {inr(open.parts)} · GST {inr(open.gst)} · Service {inr(open.service)} · Total {inr(open.total)}</Text>
            {open.approvedAmount !== null && <Text style={s.val}>Approved payout {inr(open.approvedAmount)}</Text>}
            {open.status === 'paid' && <Text style={s.muted}>Paid {open.paidAt ? fmtDate(open.paidAt) : ''} · Ref {open.paidRef}</Text>}
            {open.status === 'rejected' && <Text style={[s.line, { color: '#b42318' }]}>Rejected — {open.rejectReason}</Text>}
            <Photo label="Phone with IMEI" a={open.docs.photo} />
            <Photo label="Repair bill" a={open.docs.bill} />
            <Photo label="Purchase invoice" a={open.docs.invoice} />
            <Photo label="Damage receipt" a={open.docs.receipt} />
            <Text style={s.note}>Filed claims can't be edited.</Text>
          </ScrollView>
        </Sheet>
      )}
    </View>
  );
}

export function DcClaimNewScreen({ navigation }: P<'DcClaimNew'>) {
  const [phones, setPhones] = useState<DcDevice[]>();
  const [q, setQ] = useState('');
  const [d, setD] = useState<DcDevice>();
  const [type, setType] = useState<DcDamage>('screen');
  const [other, setOther] = useState('');
  const [date, setDate] = useState<string | null>(new Date().toISOString());
  const [desc, setDesc] = useState('');
  const [cost, setCost] = useState({ parts: '', gst: '', service: '' });
  const [docs, setDocs] = useState<{ photo?: Attachment; bill?: Attachment; invoice?: Attachment; receipt?: Attachment }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => void getDcClaimable().then(setPhones).catch(e => showError(e, 'Could not load phones')), []);

  const t = q.trim().toLowerCase();
  const matches = (phones ?? []).filter(x => !t || [x.customer.name, x.customer.phone, x.imei1, x.model].join(' ').toLowerCase().includes(t)).slice(0, 30);
  const submit = async () => {
    const bad = [!d && 'Phone', type === 'other' && !other.trim() && 'Damage type', !date && 'Damage date', !docs.photo && 'Phone photo with IMEI', !docs.bill && 'Repair bill'].filter(Boolean) as string[];
    if (bad.length) return showMissing(bad);
    setBusy(true);
    try {
      const c = await fileDcClaim({
        deviceId: d!.id, damageType: type, damageOther: other, damageDate: localYmd(date!), description: desc,
        parts: Number(cost.parts) || 0, gst: Number(cost.gst) || 0, service: Number(cost.service) || 0, docs,
      });
      showSuccess('Claim sent for review', `${c.claimNo}. Mobile Fixer will check it and confirm the payout.`);
      navigation.goBack();
    } catch (e) {
      showError(e, 'Could not file the claim');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.screen}>
      <BackHeader title="File a claim" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <Text style={s.muted}>Only approved phones in cover, without a claim, can claim. One claim per phone.</Text>
        <Section title="Phone">
          {d ? (
            <Card onPress={() => setD(undefined)}>
              <Text style={s.title}>{d.brand} {d.model} · {d.regNo}</Text>
              <Text style={s.muted}>{d.customer.name} · IMEI {d.imei1} · tap to change</Text>
            </Card>
          ) : !phones ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <>
              <TextInput style={s.search} value={q} onChangeText={setQ} placeholder="Search customer name or number" placeholderTextColor={colors.muted} />
              {matches.map(x => (
                <Pressable key={x.id} style={s.pickRow} onPress={() => setD(x)}>
                  <Text style={s.title}>{x.customer.name} · +91 {x.customer.phone}</Text>
                  <Text style={s.muted}>{x.brand} {x.model} · IMEI {x.imei1} · registered {fmtDate(x.registeredAt)}</Text>
                </Pressable>
              ))}
              {!matches.length && <Text style={s.muted}>No phones can claim right now.</Text>}
            </>
          )}
        </Section>
        <Section title="Damage">
          <Chips items={DAMAGE_TYPES} value={type} onChange={setType} />
          {type === 'other' && <Field label="What is damaged" required value={other} onChangeText={setOther} />}
          <DateField label="Damage date" required value={date} onChange={setDate} />
          <Field label="What happened" value={desc} onChangeText={setDesc} multiline />
        </Section>
        <Section title="Repair cost">
          <Field label="Parts ₹" value={cost.parts} onChangeText={v => setCost(c => ({ ...c, parts: digits(v) }))} keyboardType="number-pad" />
          <Field label="GST ₹" value={cost.gst} onChangeText={v => setCost(c => ({ ...c, gst: digits(v) }))} keyboardType="number-pad" />
          <Field label="Service ₹" value={cost.service} onChangeText={v => setCost(c => ({ ...c, service: digits(v) }))} keyboardType="number-pad" />
          <Text style={s.muted}>Payout is a share of the parts cost only. GST and service are not covered.</Text>
        </Section>
        <Section title="Photos">
          <DocRow label="Phone showing IMEI (*#06#) *" file={docs.photo} onChange={a => setDocs(x => ({ ...x, photo: a }))} />
          <DocRow label="Repair bill *" file={docs.bill} onChange={a => setDocs(x => ({ ...x, bill: a }))} />
          <DocRow label="Purchase invoice" file={docs.invoice} onChange={a => setDocs(x => ({ ...x, invoice: a }))} />
          <DocRow label="Damage receipt" file={docs.receipt} onChange={a => setDocs(x => ({ ...x, receipt: a }))} />
        </Section>
        <Button title="Submit claim" onPress={submit} loading={busy} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.white, borderRadius: 12, borderWidth: 0.5, borderColor: colors.line, padding: 12, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, backgroundColor: colors.white, borderRadius: 12, borderWidth: 0.5, borderColor: colors.line, paddingVertical: 12, alignItems: 'center' },
  tileN: { fontSize: 22, fontWeight: '700', color: colors.primary },
  actions: { flexDirection: 'row', gap: 10 },
  h: { fontSize: 16, fontWeight: '700', color: colors.ink, marginTop: 6 },
  label: { fontSize: 12, fontWeight: '600', color: colors.gray },
  title: { fontSize: 15, fontWeight: '600', color: colors.ink },
  reg: { fontSize: 13, fontWeight: '700', color: colors.primary },
  price: { fontSize: 18, fontWeight: '700', color: colors.ink },
  muted: { fontSize: 13, color: colors.gray, lineHeight: 18 },
  val: { fontSize: 14, fontWeight: '600', color: colors.ink, flexShrink: 1, textAlign: 'right' },
  line: { fontSize: 13, fontWeight: '600', color: colors.ink },
  note: { fontSize: 12, color: colors.gray, textAlign: 'center', marginTop: 8 },
  search: { backgroundColor: colors.white, borderRadius: 10, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, height: 44, fontSize: 15, color: colors.ink },
  pickRow: { paddingVertical: 10, borderBottomWidth: 0.5, borderColor: colors.line, gap: 2 },
  photo: { width: '100%', height: 200, borderRadius: 10, backgroundColor: '#eef0f4' },
  bigBtn: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  bigBtnOn: { backgroundColor: colors.primary },
  bigBtnText: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
