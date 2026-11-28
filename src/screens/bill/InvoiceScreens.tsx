import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../../App';
import { BillItem, BillItemKind, createBillItem, createParty, FINANCE_COMPANIES, getBillDashboard, getBillItems, getCustomers, getPurchases, getParties, Invoice, nextInvoiceNumber, PAY_MODES, Party, ShopCustomer } from '../../api';
import { draftTotals, isStockPhone, linePrice, pctInput, resetDraft, setDraft, TAX_OPTIONS, useDraft } from '../../billing';
import { Button } from '../../components/Button';
import { DateField, Field, Row, Select } from '../../components/form';
import { Avatar, Badge, Chips, RoundHeader, Segment, Sheet } from '../../components/ui';
import { fmtDate, inr, inrShort } from '../../format';
import { colors } from '../../theme';
import { digits } from '../AddMobileScreen';
import { bs, DarkCard, Footer, Heading, INVOICE_BADGE, KV, PickChips, Stat } from './shared';
import Search from '../../assets/chat/search.svg';
import Chev from '../../assets/chat/chev.svg';
import PlusWhite from '../../assets/tech/plus-white.svg';
import Device from '../../assets/tech/device.svg';
import Receipt from '../../assets/ic/receipt.svg';
import Wallet from '../../assets/ic/wallet.svg';
import Card from '../../assets/ic/credit-card.svg';
import RadioOn from '../../assets/bill/radio-on.svg';
import AddAvatar from '../../assets/bill/add-avatar.svg';
import PlusBlue from '../../assets/bill/plus-blue.svg';

import { showError, showMissing, showSuccess } from '../../notify';
type P<K extends keyof RootStack> = NativeStackScreenProps<RootStack, K>;

const lineSub = (it: Pick<BillItem, 'kind' | 'code'>) => (it.kind === 'mobile' ? `IMEI …${it.code.slice(-4)}` : `SKU ${it.code}`);

// Start a fresh invoice draft with the next number, then open the form.
export async function startInvoice(navigate: (r: 'CreateInvoice') => void) {
  resetDraft(await nextInvoiceNumber());
  navigate('CreateInvoice');
}

// ---------- BF 01 · Dashboard ----------

// Tabs by invoice type: sales (from stock / without stock), purchase (PUR-, made when a phone is bought), quick bill.
type Tab = 'all' | 'sales' | 'purchase' | 'quick';
export const inTab = (inv: Pick<Invoice, 'kind' | 'mode'>, tab: Tab) =>
  tab === 'all' || (tab === 'purchase' ? inv.kind === 'purchase' : inv.kind !== 'purchase' && (inv.mode === 'quick') === (tab === 'quick'));

export function BillDashboardScreen({ navigation, route }: P<'BillDashboard'>) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getBillDashboard>>>();
  const [purchases, setPurchases] = useState<Invoice[]>([]);
  const [tab, setTab] = useState<Tab>(route.params?.tab ?? 'all');
  const [q, setQ] = useState('');
  const [starting, setStarting] = useState(false);
  const [choosing, setChoosing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getBillDashboard().then(setData);
      getPurchases()
        .then(r => setPurchases(r.invoices.map(i => ({ ...i, kind: 'purchase' as const }))))
        .catch(() => {});
    }, []),
  );

  const needle = q.trim().toLowerCase();
  const shown = [...(data?.invoices ?? []), ...purchases]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter(
    i =>
      inTab(i, tab) &&
      (!needle || i.number.toLowerCase().includes(needle) || i.party.name.toLowerCase().includes(needle) || i.lines.some(l => l.code.toLowerCase().includes(needle))),
  );

  return (
    <View style={bs.screen}>
      <RoundHeader title="Bill Free" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search invoice no., customer or IMEI" placeholderTextColor="#9ca3af" returnKeyType="search" />
        </View>
      </RoundHeader>
      {!data ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <View style={bs.stats}>
            <Stat value={data.summary.count} label="Invoices" />
            <Stat value={inrShort(data.summary.received)} label="Received" color="#168c50" />
            <Stat value={inrShort(data.summary.pending)} label="Pending" color={colors.primary} />
          </View>
          <Segment<Tab>
            items={[
              { key: 'all', label: 'All' },
              { key: 'sales', label: 'Sales' },
              { key: 'purchase', label: 'Purchase' },
              { key: 'quick', label: 'Quick Bill' },
            ]}
            value={tab}
            onChange={setTab}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Heading style={{ flex: 1 }}>RECENT INVOICES</Heading>
            <Pressable onPress={() => navigation.navigate('Purchases')} hitSlop={8} accessibilityRole="button">
              <Text style={s.link}>Purchase Invoices ›</Text>
            </Pressable>
          </View>
          <View style={bs.card}>
            {shown.length === 0 && <Text style={bs.empty}>No invoices found.</Text>}
            {shown.map((inv: Invoice, i) => {
              const due = inv.total - inv.received;
              const n = inv.lines.reduce((t, l) => t + l.qty, 0);
              return (
                <Pressable key={inv.id} style={[bs.row, i > 0 && bs.divider]} onPress={() => navigation.navigate('InvoicePreview', { invoiceId: inv.id })}>
                  <Avatar name={inv.party.name} color={colors.primary} size={46} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={bs.name15} numberOfLines={1}>
                      {inv.party.name}
                    </Text>
                    <Text style={bs.small}>{`${inv.number} · ${n} item${n === 1 ? '' : 's'}`}</Text>
                    <Text style={[bs.small, { fontWeight: '500' }]}>{due > 0 ? `${inr(inv.total)} · Due ${inr(due)}` : `${inr(inv.total)} · ${fmtDate(inv.date)}`}</Text>
                  </View>
                  <Badge {...INVOICE_BADGE[inv.status]} />
                  <Chev width={18} height={18} />
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}
      <Footer row>
        <Button kind="outline" title="Payment In" onPress={() => navigation.navigate('PaymentInList')} style={{ ...bs.btn, flex: 1, borderColor: '#d6e2fb' }} />
        <Pressable
          style={[s.primary, { flex: 1 }, starting && { opacity: 0.7 }]}
          disabled={starting}
          onPress={() => setChoosing(true)}
          accessibilityRole="button">
          {starting ? <ActivityIndicator color={colors.white} /> : <PlusWhite width={20} height={20} />}
          <Text style={s.primaryText}>New Invoice</Text>
        </Pressable>
      </Footer>
      <NewInvoiceSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        onPick={kind => {
          setChoosing(false);
          if (kind !== 'stock') return navigation.navigate(kind === 'manual' ? 'ManualInvoice' : 'QuickBill');
          setStarting(true);
          startInvoice(r => navigation.navigate(r)).finally(() => setStarting(false));
        }}
      />
    </View>
  );
}

// The 3 ways to bill (client spec): from stock, without stock, quick bill.
function NewInvoiceSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (k: 'stock' | 'manual' | 'quick') => void }) {
  const options: { key: 'stock' | 'manual' | 'quick'; title: string; sub: string }[] = [
    { key: 'stock', title: 'Sales Invoice (from stock)', sub: 'Pick phones / items from your stock, GST, payment' },
    { key: 'manual', title: 'Invoice without stock', sub: 'Type customer and items with HSN. Stock is not touched' },
    { key: 'quick', title: 'Quick Bill', sub: 'Name, mobile, item, amount — no GST. For small sales like a charger' },
  ];
  return (
    <Sheet visible={visible} onClose={onClose} style={{ gap: 10 }}>
      <Text style={[bs.name15, { fontSize: 18, fontWeight: '700' }]}>New Invoice</Text>
      {options.map(o => (
        <Pressable key={o.key} style={s.choice} onPress={() => onPick(o.key)} accessibilityRole="button">
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={bs.name15}>{o.title}</Text>
            <Text style={bs.small}>{o.sub}</Text>
          </View>
          <Chev width={18} height={18} />
        </Pressable>
      ))}
    </Sheet>
  );
}

// ---------- BF 02 · Create invoice ----------

export function CreateInvoiceScreen({ navigation }: P<'CreateInvoice'>) {
  const d = useDraft();
  const [showErrors, setShowErrors] = useState(false);
  const [narrating, setNarrating] = useState(false);
  const t = draftTotals(d);
  const bad = [!d.number.trim() && 'Invoice Number', !d.party && 'Customer', !d.lines.length && 'Items'].filter(Boolean) as string[];

  const next = () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    navigation.navigate('InvoiceSummary');
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Create Sales Invoice" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
        <Row gap={16}>
          <Field label="Invoice Number" required error={showErrors && bad.includes('Invoice Number')} value={d.number} onChangeText={number => setDraft({ number: number.toUpperCase() })} />
          <DateField label="Invoice Date" required value={d.date} onChange={date => setDraft({ date })} />
        </Row>

        <Heading>INVOICE TYPE</Heading>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[
            { gst: true, label: 'GST Invoice' },
            { gst: false, label: 'Non-GST Invoice' },
          ].map(o => {
            const on = d.gst === o.gst;
            return (
              <Pressable key={o.label} style={[s.radio, on && s.radioOn]} onPress={() => setDraft({ gst: o.gst })} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                {on ? <RadioOn width={20} height={20} /> : <View style={s.radioOff} />}
                <Text style={[s.radioText, on && { fontWeight: '600' }]}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Heading>BILL TO</Heading>
        <Pressable style={[bs.card, bs.row, showErrors && !d.party && { borderWidth: 1, borderColor: '#dc2626' }]} onPress={() => navigation.navigate('SelectParty')} accessibilityRole="button">
          {d.party ? <Avatar name={d.party.name} color={colors.primary} size={46} /> : <AddAvatar width={46} height={46} />}
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={bs.name15}>{d.party?.name ?? 'Select Customer'}</Text>
            <Text style={bs.small}>{d.party ? `+91 ${d.party.phone}` : 'Choose a customer or create a new party'}</Text>
            {d.party ? (
              d.party.balance > 0 && <Text style={[bs.small, { color: '#bc2740', fontWeight: '500' }]}>{`Previous due ${inr(d.party.balance)}`}</Text>
            ) : (
              <Text style={[bs.small, { color: '#bc2740', fontWeight: '500' }]}>Required</Text>
            )}
          </View>
          <Chev width={18} height={18} />
        </Pressable>

        <Heading>ITEMS</Heading>
        {d.lines.length > 0 && (
          <View style={bs.card}>
            {d.lines.map((l, i) => (
              <View key={l.item.id} style={[s.line, i > 0 && bs.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={[bs.name15, { fontSize: 14 }]} numberOfLines={1}>
                    {l.item.name}
                  </Text>
                  <Text style={bs.small}>{`${l.qty} × ${inr(linePrice(l))}`}</Text>
                </View>
                <Text style={[bs.name15, { fontSize: 14 }]}>{inr(l.qty * linePrice(l))}</Text>
              </View>
            ))}
            <View style={[s.line, bs.divider]}>
              <Text style={[bs.small, { flex: 1 }]}>Total</Text>
              <Text style={[bs.name15, { color: colors.primary }]}>{inr(t.total)}</Text>
            </View>
          </View>
        )}
        <Pressable style={[s.outline, showErrors && !d.lines.length && { borderColor: '#dc2626' }]} onPress={() => navigation.navigate('AddItems')} accessibilityRole="button">
          <PlusBlue width={20} height={20} />
          <Text style={s.outlineText}>{d.lines.length ? 'Add / Change Items' : 'Add Items'}</Text>
        </Pressable>
        {narrating || d.narration ? (
          <Field label="Narration" value={d.narration} onChangeText={narration => setDraft({ narration })} placeholder="e.g. Sold with charger and box, exchange of old Redmi 9" multiline maxLength={500} style={{ flex: 0 }} />
        ) : (
          <Pressable style={s.outline} onPress={() => setNarrating(true)} accessibilityRole="button">
            <PlusBlue width={20} height={20} />
            <Text style={s.outlineText}>Add Narration</Text>
          </Pressable>
        )}

        <DateField label="Due Date" value={d.dueDate} onChange={dueDate => setDraft({ dueDate })} future style={{ flex: 0 }} />
        {showErrors && bad.length > 0 && <Text style={bs.error}>{`Please add: ${bad.join(', ')}`}</Text>}
      </ScrollView>
      <Footer>
        <Button title="Continue" onPress={next} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- BF 03 · Select customer ----------

export function SelectPartyScreen({ navigation }: P<'SelectParty'>) {
  const d = useDraft();
  const [parties, setParties] = useState<Party[]>();
  const [people, setPeople] = useState<ShopCustomer[]>([]);
  const [adding, setAdding] = useState('');
  const [q, setQ] = useState('');

  useFocusEffect(
    useCallback(() => {
      getParties().then(setParties);
    }, []),
  );

  const needle = q.trim().toLowerCase();
  // The shop's other customers (repairs, bought from, sold to), searched on the server as you type.
  useEffect(() => {
    const t = setTimeout(() => getCustomers(needle).then(setPeople).catch(() => setPeople([])), needle ? 300 : 0);
    return () => clearTimeout(t);
  }, [needle]);

  const shown = (parties ?? []).filter(p => !needle || p.name.toLowerCase().includes(needle) || p.phone.includes(needle));
  const partyPhones = new Set((parties ?? []).map(p => p.phone));
  const others = people.filter(p => p.name.trim() && !partyPhones.has(p.phone));

  // Picking a shop customer makes them a party (the invoice needs one), then selects them.
  const pickCustomer = async (c: ShopCustomer) => {
    setAdding(c.phone);
    try {
      const p = await createParty({ name: c.name.trim(), phone: c.phone, email: '', address: c.address, gstin: '', state: '' });
      setDraft({ party: p });
      navigation.goBack();
    } catch (e: any) {
      showError(e, 'Could not add customer');
    } finally {
      setAdding('');
    }
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Select Customer" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search by name or mobile number" placeholderTextColor="#9ca3af" />
        </View>
      </RoundHeader>
      {!parties ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Heading>RECENT CUSTOMERS</Heading>
          <View style={bs.card}>
            {shown.length === 0 && <Text style={bs.empty}>{others.length ? 'No parties match — pick a shop customer below.' : 'No customers found — create a new party.'}</Text>}
            {shown.map((p, i) => {
              const selected = d.party?.id === p.id;
              return (
                <Pressable
                  key={p.id}
                  style={[bs.row, i > 0 && bs.divider]}
                  onPress={() => {
                    setDraft({ party: p });
                    navigation.goBack();
                  }}>
                  <Avatar name={p.name} color={colors.primary} size={46} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={bs.name15}>{p.name}</Text>
                    <Text style={bs.small}>{`+91 ${p.phone.slice(0, 5)} ${p.phone.slice(5)}`}</Text>
                    <Text style={bs.small}>{p.balance > 0 ? `Due ${inr(p.balance)}` : 'Balance ₹0'}</Text>
                  </View>
                  {selected ? (
                    <Badge label="Selected" bg="#e3ecfd" fg={colors.primary} />
                  ) : p.balance > 0 ? (
                    <Badge label="Due" bg="#fff0f2" fg="#bc2740" />
                  ) : null}
                  <Chev width={18} height={18} />
                </Pressable>
              );
            })}
          </View>
          {others.length > 0 && (
            <>
              <Heading>SHOP CUSTOMERS</Heading>
              <View style={bs.card}>
                {others.map((c, i) => (
                  <Pressable key={c.phone} style={[bs.row, i > 0 && bs.divider]} onPress={() => pickCustomer(c)} disabled={!!adding} accessibilityRole="button">
                    <Avatar name={c.name} color={colors.primary} size={46} />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text style={bs.name15}>{c.name}</Text>
                      <Text style={bs.small}>{`+91 ${c.phone.slice(0, 5)} ${c.phone.slice(5)}`}</Text>
                      <Text style={[bs.small, { color: colors.primary }]} numberOfLines={1}>{c.kinds.join(' · ')}</Text>
                    </View>
                    {adding === c.phone ? <ActivityIndicator color={colors.primary} /> : <Chev width={18} height={18} />}
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      )}
      <Footer>
        <Pressable style={s.primary} onPress={() => navigation.navigate('NewParty')} accessibilityRole="button">
          <PlusWhite width={20} height={20} />
          <Text style={s.primaryText}>Create New Party</Text>
        </Pressable>
      </Footer>
    </View>
  );
}

// ---------- BF 04 · New party ----------

export const STATES = ['Andhra Pradesh', 'Karnataka', 'Kerala', 'Maharashtra', 'Tamil Nadu', 'Telangana', 'Delhi', 'Gujarat', 'Goa', 'Odisha', 'Punjab', 'Rajasthan', 'Uttar Pradesh', 'West Bengal', 'Other'];
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function validateParty(v: { name: string; phone: string; email: string; withGst: boolean; gstin: string }) {
  const bad: string[] = [];
  if (!v.name.trim()) bad.push('Customer Name');
  if (!/^[6-9]\d{9}$/.test(v.phone)) bad.push('Phone Number');
  if (v.email && !/^\S+@\S+\.\S+$/.test(v.email)) bad.push('Email');
  if (v.withGst && !GSTIN.test(v.gstin)) bad.push('GSTIN');
  return bad;
}

export function NewPartyScreen({ navigation }: P<'NewParty'>) {
  const [f, setF] = useState({ name: '', phone: '', email: '', address: '', gstin: '', state: 'Karnataka' });
  const [withGst, setWithGst] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }));
  const bad = validateParty({ ...f, withGst });
  const err = (l: string) => showErrors && bad.includes(l);

  const save = async () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    setSaving(true);
    try {
      const p = await createParty({ ...f, name: f.name.trim(), gstin: withGst ? f.gstin : '', state: withGst ? f.state : '' });
      setDraft({ party: p });
      navigation.popTo('CreateInvoice');
      showSuccess('Customer added', `${p.name} is added to this invoice.`);
    } catch (e: any) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Create New Party" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Field label="Customer Name" required error={err('Customer Name')} value={f.name} onChangeText={set('name')} placeholder="Full name" style={{ flex: 0 }} />
          <Field label="Phone Number" required error={err('Phone Number')} value={f.phone} onChangeText={t => set('phone')(digits(t))} keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile" left={<Text style={{ fontSize: 14, fontWeight: '500' }}>+91</Text>} style={{ flex: 0 }} />
          <Field label="Email" error={err('Email')} value={f.email} onChangeText={set('email')} keyboardType="email-address" placeholder="name@example.com" style={{ flex: 0 }} />
          <Field label="Address" value={f.address} onChangeText={set('address')} placeholder="Door no., street, city, PIN" style={{ flex: 0 }} />
          <View style={bs.toggleCard}>
            <View style={bs.toggleIcon}>
              <Receipt width={22} height={22} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[bs.name15, { fontSize: 14 }]}>Add GST Details</Text>
              <Text style={bs.small}>Optional · for GST invoices</Text>
            </View>
            <Switch value={withGst} onValueChange={setWithGst} trackColor={{ true: colors.primary }} accessibilityLabel="Add GST details" />
          </View>
          {withGst && (
            <Row gap={16}>
              <Field label="GSTIN" error={err('GSTIN')} value={f.gstin} onChangeText={t => set('gstin')(t.toUpperCase())} maxLength={15} placeholder="29ABCDE1234F1Z5" />
              <Select label="State" value={f.state} options={STATES} onChange={set('state')} />
            </Row>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title="Save Customer" onPress={save} loading={saving} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- BF 05 · Add items ----------

type Kind = 'all' | BillItemKind;

export function AddItemsScreen({ navigation }: P<'AddItems'>) {
  const d = useDraft();
  const [items, setItems] = useState<BillItem[]>();
  const [kind, setKind] = useState<Kind>('all');
  const [q, setQ] = useState('');

  useFocusEffect(
    useCallback(() => {
      getBillItems().then(setItems);
    }, []),
  );

  const qtyOf = (id: string) => d.lines.find(l => l.item.id === id)?.qty ?? 0;
  const setQty = (item: BillItem, qty: number) =>
    setDraft(x => ({ lines: qty <= 0 ? x.lines.filter(l => l.item.id !== item.id) : x.lines.some(l => l.item.id === item.id) ? x.lines.map(l => (l.item.id === item.id ? { ...l, qty } : l)) : [...x.lines, { item, qty }] }));
  const needle = q.trim().toLowerCase();
  const shown = (items ?? []).filter(i => (kind === 'all' || i.kind === kind) && (!needle || i.name.toLowerCase().includes(needle) || i.code.toLowerCase().includes(needle)));
  const t = draftTotals(d);
  const count = d.lines.reduce((n, l) => n + l.qty, 0);

  return (
    <View style={bs.screen}>
      <RoundHeader title="Add Items" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search item, IMEI, barcode or SKU" placeholderTextColor="#9ca3af" />
        </View>
      </RoundHeader>
      {!items ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Chips<Kind>
            items={[
              { key: 'all', label: 'All' },
              { key: 'mobile', label: 'Mobiles' },
              { key: 'accessory', label: 'Accessories' },
              { key: 'spare', label: 'Spare Parts' },
            ]}
            value={kind}
            onChange={setKind}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Heading style={{ flex: 1 }}>ITEMS IN STOCK</Heading>
            <Pressable onPress={() => navigation.navigate('NewItem')} hitSlop={8}>
              <Text style={{ fontSize: 13, fontWeight: '500', color: colors.primary }}>+ New Item</Text>
            </Pressable>
          </View>
          <View style={bs.card}>
            {shown.length === 0 && <Text style={bs.empty}>No items match.</Text>}
            {shown.map((it, i) => {
              const qty = qtyOf(it.id);
              const out = it.stock === 0 && !qty;
              return (
                <Pressable key={it.id} style={[bs.row, i > 0 && bs.divider, out && { opacity: 0.5 }]} disabled={out} onPress={() => setQty(it, qty ? 0 : 1)}>
                  <Avatar name={it.name} color={colors.primary} size={46} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={bs.name15} numberOfLines={1}>
                      {it.name}
                    </Text>
                    <Text style={bs.small}>{`${lineSub(it)} · ${out ? 'Out of stock' : `Stock ${it.stock}`}`}</Text>
                    <Text style={[bs.small, { fontWeight: '500' }]}>{isStockPhone(it) ? (qty ? 'Added · set the selling price on the next screen' : 'Phone in stock · price set on the bill') : qty ? `${inr(it.price)} · Qty ${qty}` : inr(it.price)}</Text>
                  </View>
                  {qty > 0 && it.kind !== 'mobile' && it.stock > 1 ? (
                    <View style={s.stepper}>
                      <Pressable onPress={() => setQty(it, qty - 1)} hitSlop={6} accessibilityLabel="Less">
                        <Text style={s.stepBtn}>−</Text>
                      </Pressable>
                      <Text style={s.stepQty}>{qty}</Text>
                      <Pressable onPress={() => setQty(it, Math.min(it.stock, qty + 1))} hitSlop={6} accessibilityLabel="More">
                        <Text style={s.stepBtn}>+</Text>
                      </Pressable>
                    </View>
                  ) : qty > 0 ? (
                    <Badge label="Added" bg="#dcfae6" fg="#168c50" />
                  ) : (
                    <Badge label="+ Add" bg="#e3ecfd" fg={colors.primary} />
                  )}
                  <Chev width={18} height={18} />
                </Pressable>
              );
            })}
          </View>
          <Pressable style={s.notInStock} onPress={() => navigation.navigate('NewItem')} accessibilityRole="button">
            <View style={s.plusBox}>
              <PlusBlue width={20} height={20} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[bs.name15, { fontSize: 14 }]}>Item not in stock?</Text>
              <Text style={bs.small}>Create a new item and add it to this bill</Text>
            </View>
            <Chev width={18} height={18} />
          </Pressable>
        </ScrollView>
      )}
      <Footer>
        <Pressable style={[s.primary, !count && { opacity: 0.5 }]} disabled={!count} onPress={navigation.goBack} accessibilityRole="button">
          <PlusWhite width={20} height={20} />
          <Text style={s.primaryText}>{count ? `Add to Bill · ${count} item${count === 1 ? '' : 's'} · ${inr(t.subtotal)}` : 'Add to Bill'}</Text>
        </Pressable>
      </Footer>
    </View>
  );
}

// ---------- BF 06 · New item ----------

export function NewItemScreen({ navigation }: P<'NewItem'>) {
  const [f, setF] = useState({ name: '', description: '', model: '', code: '', qty: '1', purchase: '', price: '' });
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF(p => ({ ...p, [k]: v }));
  const bad = [!f.name.trim() && 'Product Name', !(Number(f.qty) > 0) && 'Quantity', !(Number(f.price) > 0) && 'Selling Price'].filter(Boolean) as string[];
  const err = (l: string) => showErrors && bad.includes(l);

  const save = async () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    setSaving(true);
    try {
      // A 15-digit code is an IMEI → it's a phone; anything else is billed as an accessory.
      const item = await createBillItem({
        name: f.name.trim(),
        kind: /^\d{15}$/.test(f.code) ? 'mobile' : 'accessory',
        code: f.code || `SKU-${Date.now() % 100000}`,
        stock: Number(f.qty),
        price: Number(f.price),
        purchasePrice: f.purchase ? Number(f.purchase) : null,
        description: f.description,
        model: f.model,
      });
      setDraft(x => ({ lines: [...x.lines, { item, qty: 1 }] }));
      navigation.goBack();
      showSuccess('Item added', `${item.name} is added to this bill.`);
    } catch (e: any) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Create New Item" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Field label="Product Name" required error={err('Product Name')} value={f.name} onChangeText={set('name')} placeholder="Samsung Galaxy A55 5G" style={{ flex: 0 }} />
          <Field label="Description" value={f.description} onChangeText={set('description')} placeholder="Mobile / Accessory / Spare" style={{ flex: 0 }} />
          <Field label="Model" value={f.model} onChangeText={set('model')} placeholder="Galaxy A55 5G (8GB / 128GB)" style={{ flex: 0 }} />
          <Field label="IMEI / Serial Number" value={f.code} onChangeText={set('code')} placeholder="IMEI for phones, SKU for others" style={{ flex: 0 }} />
          <Field label="Quantity" required error={err('Quantity')} value={f.qty} onChangeText={t => set('qty')(digits(t))} keyboardType="number-pad" style={{ flex: 0 }} />
          <Row gap={16}>
            <Field label="Purchase Price" value={f.purchase} onChangeText={t => set('purchase')(digits(t))} keyboardType="number-pad" placeholder="₹" />
            <Field label="Selling Price" required error={err('Selling Price')} value={f.price} onChangeText={t => set('price')(digits(t))} keyboardType="number-pad" placeholder="₹" />
          </Row>
          {Number(f.purchase) > 0 && Number(f.price) > 0 && Number(f.price) < Number(f.purchase) && (
            <Text style={[bs.small, { color: '#b54708' }]}>Selling below purchase price.</Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title="Save Item" onPress={save} loading={saving} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- BF 07 · Summary ----------

export function InvoiceSummaryScreen({ navigation }: P<'InvoiceSummary'>) {
  const d = useDraft();
  const t = draftTotals(d);
  const setFin = (k: keyof typeof d.finance) => (v: string) => setDraft(x => ({ finance: { ...x.finance, [k]: v } }));

  return (
    <View style={bs.screen}>
      <RoundHeader title="Invoice Summary" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <View style={[bs.card, { padding: 14, gap: 4 }]}>
            <Heading style={{ marginBottom: 6 }}>CUSTOMER</Heading>
            <KV k="Name" v={d.party?.name ?? '—'} />
            <KV k="Mobile" v={d.party ? `+91 ${d.party.phone.slice(0, 5)} ${d.party.phone.slice(5)}` : '—'} />
            <KV k="Invoice" v={`${d.number} · ${fmtDate(d.date)}`} />
            <KV k="Due date" v={d.dueDate ? fmtDate(d.dueDate) : '—'} />
          </View>

          <Heading>ITEMS</Heading>
          <View style={bs.card}>
            {d.lines.map((l, i) => (
              <View key={l.item.id} style={[bs.row, i > 0 && bs.divider]}>
                <View style={s.devIcon}>
                  <Device width={18} height={18} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[bs.name15, { fontSize: 14 }]} numberOfLines={1}>
                    {l.item.name}
                  </Text>
                  <Text style={bs.small} numberOfLines={1}>{isStockPhone(l.item) ? `${lineSub(l.item)} · HSN 8517` : `${lineSub(l.item)} · ${l.qty} × ${inr(linePrice(l))}`}</Text>
                </View>
                {isStockPhone(l.item) ? (
                  <View style={s.phonePrice}>
                    <Text style={s.rupee}>₹</Text>
                    <TextInput
                      style={s.phonePriceInput}
                      value={l.price ? String(l.price) : ''}
                      onChangeText={v => setDraft(x => ({ lines: x.lines.map(y => (y.item.id === l.item.id ? { ...y, price: Number(digits(v)) || 0 } : y)) }))}
                      keyboardType="number-pad"
                      placeholder="Selling price"
                      placeholderTextColor="#9ca3af"
                      accessibilityLabel={`Selling price for ${l.item.name}`}
                    />
                  </View>
                ) : (
                  <View style={s.pricePill}>
                    <Text style={s.pricePillText}>{inr(l.qty * linePrice(l))}</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
          <Pressable style={[s.outline, { borderColor: colors.primary }]} onPress={() => navigation.navigate('AddItems')} accessibilityRole="button">
            <PlusBlue width={20} height={20} />
            <Text style={s.outlineText}>Add More Item</Text>
          </Pressable>

          <Row gap={16}>
            <Field label="Discount" value={d.discount} onChangeText={v => setDraft({ discount: digits(v) })} keyboardType="number-pad" placeholder="₹0" />
            {d.gst ? <Select label="Tax" value={d.tax} options={TAX_OPTIONS.map(o => o.label)} onChange={tax => setDraft({ tax })} /> : <Field label="Tax %" value={d.taxPct} onChangeText={v => { const p = pctInput(v); if (p !== null) setDraft({ taxPct: p }); }} keyboardType="decimal-pad" placeholder="0%" right={<Text style={bs.small}>%</Text>} />}
          </Row>
          <Field label="Additional Charges" value={d.charges} onChangeText={v => setDraft({ charges: digits(v) })} keyboardType="number-pad" placeholder="₹0" style={{ flex: 0 }} />

          <Heading>FINANCE (OPTIONAL)</Heading>
          <Select label="Finance Name" value={d.finance.company} options={['', ...FINANCE_COMPANIES].map(x => x || 'None')} onChange={v => setFin('company')(v === 'None' ? '' : v)} style={{ flex: 0 }} />
          {!!d.finance.company && (
            <Row gap={16}>
              <Field label="File Number" value={d.finance.fileNo} onChangeText={setFin('fileNo')} placeholder="Enter file no." />
              <Field label="Down Payment" value={d.finance.downPayment} onChangeText={v => setFin('downPayment')(digits(v))} keyboardType="number-pad" placeholder="₹0" />
            </Row>
          )}
          <Field label="Notes & Terms" value={d.notes} onChangeText={notes => setDraft({ notes })} placeholder="6 months brand warranty. No returns." multiline style={{ flex: 0 }} />

          <DarkCard
            left={{ label: 'SUBTOTAL', value: inr(t.subtotal), live: t.subtotal > 0 }}
            right={{ label: d.gst ? `GST (${TAX_OPTIONS.find(o => o.label === d.tax)?.incl ? 'INCL.' : 'EXCL.'})` : Number(d.taxPct) > 0 ? `TAX (${Number(d.taxPct)}%)` : 'TAX', value: inr(t.tax), live: t.tax > 0 }}
            bottom={{ label: 'Total Amount', value: inr(t.total) }}
          />
          {Number(d.discount) > t.subtotal && <Text style={bs.error}>Discount is more than the subtotal.</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button
          title="Continue to Payment"
          onPress={() => {
            const noPrice = d.lines.filter(l => isStockPhone(l.item) && !linePrice(l)).map(l => `Selling price (${l.item.name})`);
            if (noPrice.length) return showMissing(noPrice);
            navigation.navigate('InvoicePayment');
          }}
          disabled={!d.lines.length || Number(d.discount) > t.subtotal}
          style={bs.btn}
        />
      </Footer>
    </View>
  );
}

// ---------- BF 08 · Initial payment ----------

export function splitPayments(total: number, first: { mode: string; amount: number }, second?: { mode: string; amount: number }) {
  const list = [first, ...(second ? [second] : [])].filter(p => p.amount > 0);
  const received = list.reduce((t, p) => t + p.amount, 0);
  return { list, received, remaining: total - received, over: received > total };
}

export function InvoicePaymentScreen({ navigation }: P<'InvoicePayment'>) {
  const d = useDraft();
  const t = draftTotals(d);
  const [amount, setAmount] = useState(d.payments[0] ? String(d.payments[0].amount) : '');
  const [mode, setMode] = useState(d.payments[0]?.mode ?? 'Cash');
  const [full, setFull] = useState(false);
  const [split, setSplit] = useState(d.payments.length > 1);
  const [amount2, setAmount2] = useState(d.payments[1] ? String(d.payments[1].amount) : '');
  const [mode2, setMode2] = useState(d.payments[1]?.mode ?? 'UPI');

  // "Mark as fully paid" fills the first amount with whatever the second one doesn't cover.
  useEffect(() => {
    if (full) setAmount(String(Math.max(0, t.total - (split ? Number(amount2) || 0 : 0))));
  }, [full, split, amount2, t.total]);

  const p = splitPayments(t.total, { mode, amount: Number(amount) || 0 }, split ? { mode: mode2, amount: Number(amount2) || 0 } : undefined);

  return (
    <View style={bs.screen}>
      <RoundHeader title="Payment" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <DarkCard
            left={{ label: 'INVOICE TOTAL', value: inr(t.total), live: true }}
            right={{ label: 'AMOUNT RECEIVED', value: inr(p.received), live: p.received > 0 }}
            bottom={{ label: 'Remaining Balance', value: inr(Math.max(0, p.remaining)), danger: p.over }}
          />
          <Field label="Amount Received" required value={amount} onChangeText={v => setAmount(digits(v))} keyboardType="number-pad" placeholder="₹0" editable={!full} style={{ flex: 0 }} />
          <Heading>PAYMENT MODE</Heading>
          <PickChips items={PAY_MODES} value={mode} onChange={setMode} />

          <View style={bs.toggleCard}>
            <View style={bs.toggleIcon}>
              <Wallet width={22} height={22} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[bs.name15, { fontSize: 14 }]}>Mark as Fully Paid</Text>
              <Text style={bs.small}>{`Receive full ${inr(t.total)} now`}</Text>
            </View>
            <Switch value={full} onValueChange={setFull} trackColor={{ true: colors.primary }} accessibilityLabel="Mark as fully paid" />
          </View>
          <View style={bs.toggleCard}>
            <View style={bs.toggleIcon}>
              <Card width={22} height={22} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[bs.name15, { fontSize: 14 }]}>Split Payment</Text>
              <Text style={bs.small}>Use two payment modes</Text>
            </View>
            <Switch value={split} onValueChange={setSplit} trackColor={{ true: colors.primary }} accessibilityLabel="Split payment" />
          </View>
          {split && (
            <>
              <Field label="Second Amount" value={amount2} onChangeText={v => setAmount2(digits(v))} keyboardType="number-pad" placeholder="₹0" style={{ flex: 0 }} />
              <PickChips items={PAY_MODES.filter(m => m !== mode)} value={mode2} onChange={setMode2} />
            </>
          )}

          <View style={[bs.card, { padding: 14, gap: 4 }]}>
            <KV k="Remaining balance" v={inr(Math.max(0, p.remaining))} color="#bc2740" />
            <KV k="Balance due on" v={d.dueDate ? fmtDate(d.dueDate) : '—'} />
          </View>
          {p.over && <Text style={bs.error}>Received amount is more than the invoice total.</Text>}
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button
          title="Continue"
          disabled={p.over}
          onPress={() => {
            setDraft({ payments: p.list });
            navigation.navigate('InvoicePreview', {});
          }}
          style={bs.btn}
        />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  primary: { height: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.white },
  radio: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white },
  radioOn: { backgroundColor: '#e6edff', borderColor: colors.primary, borderWidth: 1.5 },
  radioOff: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#98a2b3' },
  radioText: { fontSize: 14, fontWeight: '500', color: '#101828' },
  outline: { height: 52, borderRadius: 14, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  outlineText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#e3ecfd', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  stepBtn: { fontSize: 18, fontWeight: '700', color: colors.primary, paddingHorizontal: 2 },
  stepQty: { fontSize: 13, fontWeight: '700', color: colors.refInk },
  notInStock: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: '#9cc0f2', backgroundColor: colors.white },
  plusBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  devIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  link: { fontSize: 13, fontWeight: '600', color: colors.primary },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white },
  pricePill: { backgroundColor: '#f2f4f7', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  phonePrice: { flexDirection: 'row', alignItems: 'center', width: 118, height: 38, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, paddingHorizontal: 8, backgroundColor: '#f4f7ff' },
  rupee: { fontSize: 14, fontWeight: '600', color: colors.refInk, marginRight: 2 },
  phonePriceInput: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.refInk, padding: 0 },
  pricePillText: { fontSize: 12, fontWeight: '500', color: colors.gray },
});
