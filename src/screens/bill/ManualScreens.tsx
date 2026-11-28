// Bill Free extras (client spec): Invoice without stock, Quick Bill, and Purchase Invoices (made when a phone is bought).
// No Figma frames; built in the Bill Free style.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../../App';
import { createManualInvoice, getPurchases, Invoice, ManualLine, PAY_MODES } from '../../api';
import { invoiceTotals, nonGstTax, pctInput, TAX_OPTIONS } from '../../billing';
import { Button } from '../../components/Button';
import { Field, Row, Select } from '../../components/form';
import { Avatar, RoundHeader } from '../../components/ui';
import { fmtDate, inr, inrShort } from '../../format';
import { showError, showMissing, showSuccess } from '../../notify';
import { colors } from '../../theme';
import { digits } from '../AddMobileScreen';
import { bs, DarkCard, Footer, Heading, PickChips, Stat } from './shared';
import Search from '../../assets/chat/search.svg';
import Chev from '../../assets/chat/chev.svg';
import PlusBlue from '../../assets/bill/plus-blue.svg';

type P<K extends keyof RootStack> = NativeStackScreenProps<RootStack, K>;
type Customer = { name: string; phone: string; address: string };
type LineForm = { key: number; name: string; hsn: string; qty: string; price: string };

const newLine = (key: number): LineForm => ({ key, name: '', hsn: '8517', qty: '1', price: '' });

// What's missing before saving (empty = ready).
export function validateManual(c: Customer, lines: Pick<LineForm, 'name' | 'hsn' | 'qty' | 'price'>[]): string[] {
  const bad: string[] = [];
  if (!c.name.trim()) bad.push('Customer Name');
  if (!/^[6-9]\d{9}$/.test(c.phone)) bad.push('Mobile Number');
  lines.forEach((l, i) => {
    const at = lines.length > 1 ? ` (item ${i + 1})` : '';
    if (!l.name.trim()) bad.push(`Item Name${at}`);
    if (!/^\d{0,8}$/.test(l.hsn)) bad.push(`HSN Code${at}`);
    if (!(Number(l.qty) > 0)) bad.push(`Qty${at}`);
    if (!(Number(l.price) > 0)) bad.push(`Rate${at}`);
  });
  return bad;
}

const toLines = (lines: LineForm[]): ManualLine[] => lines.map(l => ({ name: l.name.trim(), hsn: l.hsn.trim(), qty: Number(l.qty), price: Number(l.price) }));

function CustomerFields({ c, set }: { c: Customer; set: (c: Customer) => void }) {
  return (
    <View style={[bs.card, { padding: 14, gap: 12 }]}>
      <Heading>CUSTOMER</Heading>
      <Field label="Customer Name" required value={c.name} onChangeText={name => set({ ...c, name })} placeholder="Full name" style={{ flex: 0 }} />
      <Field label="Mobile Number" required value={c.phone} onChangeText={t => set({ ...c, phone: digits(t) })} keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile" style={{ flex: 0 }} />
      <Field label="Address" value={c.address} onChangeText={address => set({ ...c, address })} placeholder="Door no., street, city" style={{ flex: 0 }} />
    </View>
  );
}

// ---------- Invoice without stock ----------

export function ManualInvoiceScreen({ navigation }: P<'ManualInvoice'>) {
  const [c, setC] = useState<Customer>({ name: '', phone: '', address: '' });
  const [lines, setLines] = useState<LineForm[]>([newLine(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [gst, setGst] = useState(false);
  const [tax, setTax] = useState(TAX_OPTIONS[0].label);
  const [taxPct, setTaxPct] = useState(''); // Non-GST: typed %
  const taxLabel = gst ? tax : nonGstTax(taxPct);
  const [discount, setDiscount] = useState('');
  const [received, setReceived] = useState('');
  const [mode, setMode] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const setLine = (key: number, patch: Partial<LineForm>) => setLines(ls => ls.map(l => (l.key === key ? { ...l, ...patch } : l)));
  const t = invoiceTotals(toLines(lines).map(l => ({ qty: l.qty || 0, price: l.price || 0 })), Number(discount) || 0, 0, taxLabel, gst);
  const paid = Number(received) || 0;

  const save = async () => {
    const bad = validateManual(c, lines);
    if (bad.length) return showMissing(bad);
    if (paid > t.total) return showError(new Error('Received amount is more than the total.'), 'Please check the payment');
    setSaving(true);
    try {
      const inv = await createManualInvoice({
        mode: 'manual',
        customer: { ...c, name: c.name.trim() },
        gst,
        tax: taxLabel,
        lines: toLines(lines),
        discount: Number(discount) || 0,
        payments: paid ? [{ mode, amount: paid }] : [],
        date: new Date().toISOString(),
        notes,
      });
      navigation.replace('InvoicePreview', { invoiceId: inv.id });
      showSuccess('Invoice saved', `${inv.number} for ${inv.party.name} · ${inr(inv.total)}`);
    } catch (e) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Invoice without Stock" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Text style={bs.small}>Nothing is taken from your stock. Type the customer and what you are billing.</Text>
          <CustomerFields c={c} set={setC} />

          <Heading>ITEMS</Heading>
          {lines.map((l, i) => (
            <View key={l.key} style={[bs.card, { padding: 14, gap: 12 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[bs.name15, { flex: 1, fontSize: 14 }]}>{`Item ${i + 1}`}</Text>
                {lines.length > 1 && (
                  <Pressable onPress={() => setLines(ls => ls.filter(x => x.key !== l.key))} hitSlop={8} accessibilityRole="button">
                    <Text style={s.remove}>Remove</Text>
                  </Pressable>
                )}
              </View>
              <Field label="Item Name" required value={l.name} onChangeText={name => setLine(l.key, { name })} placeholder="e.g. Vivo Y56 · IMEI 8612…" style={{ flex: 0 }} />
              <Row gap={12}>
                <Field label="HSN Code" value={l.hsn} onChangeText={t2 => setLine(l.key, { hsn: digits(t2) })} keyboardType="number-pad" maxLength={8} placeholder="8517" />
                <Field label="Qty" required value={l.qty} onChangeText={t2 => setLine(l.key, { qty: digits(t2) })} keyboardType="number-pad" placeholder="1" />
                <Field label="Rate" required value={l.price} onChangeText={t2 => setLine(l.key, { price: digits(t2) })} keyboardType="number-pad" placeholder="₹" />
              </Row>
            </View>
          ))}
          <Pressable
            style={s.outline}
            onPress={() => {
              setLines(ls => [...ls, newLine(nextKey)]);
              setNextKey(k => k + 1);
            }}
            accessibilityRole="button">
            <PlusBlue width={20} height={20} />
            <Text style={s.outlineText}>Add another item</Text>
          </Pressable>

          <View style={bs.toggleCard}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[bs.name15, { fontSize: 14 }]}>GST Invoice</Text>
              <Text style={bs.small}>{gst ? 'Tax is calculated on these items' : 'Off — a plain invoice without GST'}</Text>
            </View>
            <Switch value={gst} onValueChange={setGst} trackColor={{ true: colors.primary }} accessibilityLabel="GST invoice" />
          </View>
          <Row gap={16}>
            <Field label="Discount" value={discount} onChangeText={v => setDiscount(digits(v))} keyboardType="number-pad" placeholder="₹0" />
            {gst ? <Select label="Tax" value={tax} options={TAX_OPTIONS.filter(o => o.rate > 0).map(o => o.label)} onChange={setTax} /> : <Field label="Tax %" value={taxPct} onChangeText={v => { const p = pctInput(v); if (p !== null) setTaxPct(p); }} keyboardType="decimal-pad" placeholder="0%" right={<Text style={s.pct}>%</Text>} />}
          </Row>

          <Heading>PAYMENT</Heading>
          <Field label="Amount Received" value={received} onChangeText={v => setReceived(digits(v))} keyboardType="number-pad" placeholder="₹0 (leave empty if not paid yet)" style={{ flex: 0 }} />
          <Pressable onPress={() => setReceived(String(t.total))} hitSlop={6}>
            <Text style={s.link}>{`Received full amount (${inr(t.total)})`}</Text>
          </Pressable>
          {paid > 0 && <PickChips items={PAY_MODES} value={mode} onChange={setMode} />}
          <Field label="Notes & Terms" value={notes} onChangeText={setNotes} placeholder="Optional" multiline style={{ flex: 0 }} />

          <DarkCard
            left={{ label: 'SUBTOTAL', value: inr(t.subtotal), live: t.subtotal > 0 }}
            right={{ label: gst ? 'GST' : 'TAX', value: inr(t.tax), live: t.tax > 0 }}
            bottom={{ label: 'Total Amount', value: inr(t.total) }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title="Save Invoice" onPress={save} loading={saving} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- Quick Bill ----------

export function QuickBillScreen({ navigation }: P<'QuickBill'>) {
  const [c, setC] = useState<Customer>({ name: '', phone: '', address: '' });
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [paidNow, setPaidNow] = useState(true);
  const [mode, setMode] = useState('Cash');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const bad = validateManual(c, [{ name: item, hsn: '', qty: '1', price: amount }]).map(b => (b === 'Item Name' ? 'Item' : b === 'Rate' ? 'Amount' : b));
    if (bad.length) return showMissing(bad);
    setSaving(true);
    try {
      const inv = await createManualInvoice({
        mode: 'quick',
        customer: { ...c, name: c.name.trim() },
        gst: false,
        tax: 'No tax',
        lines: [{ name: item.trim(), hsn: '', qty: 1, price: Number(amount) }],
        discount: 0,
        payments: paidNow ? [{ mode, amount: Number(amount) }] : [],
        date: new Date().toISOString(),
        notes: '',
      });
      navigation.replace('InvoicePreview', { invoiceId: inv.id });
      showSuccess('Bill ready', `${inv.number} · ${item.trim()} · ${inr(inv.total)}`);
    } catch (e) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Quick Bill" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Text style={bs.small}>For small sales like a charger or cover. No GST details needed.</Text>
          <CustomerFields c={c} set={setC} />
          <View style={[bs.card, { padding: 14, gap: 12 }]}>
            <Heading>ITEM</Heading>
            <Field label="Item" required value={item} onChangeText={setItem} placeholder="e.g. Type-C Charger" style={{ flex: 0 }} />
            <Field label="Amount" required value={amount} onChangeText={v => setAmount(digits(v))} keyboardType="number-pad" placeholder="₹" style={{ flex: 0 }} />
          </View>
          <View style={bs.toggleCard}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[bs.name15, { fontSize: 14 }]}>Paid now</Text>
              <Text style={bs.small}>{paidNow ? 'Customer paid the full amount' : 'Bill saved as unpaid (record payment later)'}</Text>
            </View>
            <Switch value={paidNow} onValueChange={setPaidNow} trackColor={{ true: colors.primary }} accessibilityLabel="Paid now" />
          </View>
          {paidNow && <PickChips items={PAY_MODES} value={mode} onChange={setMode} />}
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title={amount ? `Create Bill · ${inr(Number(amount))}` : 'Create Bill'} onPress={save} loading={saving} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- Purchase invoices ----------

export function PurchasesScreen({ navigation }: P<'Purchases'>) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getPurchases>>>();
  const [q, setQ] = useState('');

  useFocusEffect(
    useCallback(() => {
      getPurchases().then(setData).catch(e => showError(e, 'Could not load purchases'));
    }, []),
  );

  const needle = q.trim().toLowerCase();
  const shown = (data?.invoices ?? []).filter(
    (i: Invoice) => !needle || i.number.toLowerCase().includes(needle) || i.party.name.toLowerCase().includes(needle) || i.lines.some(l => `${l.name} ${l.code}`.toLowerCase().includes(needle)),
  );

  return (
    <View style={bs.screen}>
      <RoundHeader title="Purchase Invoices" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search seller, model, IMEI or PUR no." placeholderTextColor="#9ca3af" />
        </View>
      </RoundHeader>
      {!data ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <View style={bs.stats}>
            <Stat value={data.summary.count} label="Purchases" />
            <Stat value={inrShort(data.summary.total)} label="Total bought" color={colors.primary} />
          </View>
          <Text style={bs.small}>Made automatically every time you buy a phone (Buyer Details / Buy Multiple).</Text>
          <View style={bs.card}>
            {shown.length === 0 && <Text style={bs.empty}>No purchase invoices yet.</Text>}
            {shown.map((inv, i) => (
              <Pressable key={inv.id} style={[bs.row, i > 0 && bs.divider]} onPress={() => navigation.navigate('InvoicePreview', { invoiceId: inv.id })}>
                <Avatar name={inv.party.name} color="#7a5af8" size={46} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={bs.name15} numberOfLines={1}>
                    {inv.party.name}
                  </Text>
                  <Text style={bs.small} numberOfLines={1}>{`${inv.number} · ${inv.lines.map(l => l.name).join(', ')}`}</Text>
                  <Text style={[bs.small, { fontWeight: '500' }]}>{`${inr(inv.total)} · ${fmtDate(inv.date)}`}</Text>
                </View>
                <Chev width={18} height={18} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  pct: { fontSize: 14, fontWeight: '600', color: '#6b7280' },
  outline: { height: 52, borderRadius: 14, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  outlineText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  remove: { fontSize: 13, fontWeight: '500', color: colors.danger },
  link: { fontSize: 13, fontWeight: '600', color: colors.primary },
});
