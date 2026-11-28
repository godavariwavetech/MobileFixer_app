import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../../App';
import { getBillDashboard, getParties, getPayment, getPayments, Invoice, nextPaymentNumber, Party, PAY_MODES, PaymentIn, recordPayment } from '../../api';
import { Button } from '../../components/Button';
import { DateField, Field, Row, Select } from '../../components/form';
import { Avatar, RoundHeader } from '../../components/ui';
import { fmtDate, inr, inrShort, time } from '../../format';
import { colors } from '../../theme';
import { digits } from '../AddMobileScreen';
import { bs, DarkCard, Footer, Heading, KV, PickChips, Stat } from './shared';
import Search from '../../assets/chat/search.svg';
import Chev from '../../assets/chat/chev.svg';
import PlusWhite from '../../assets/tech/plus-white.svg';
import CheckWhite from '../../assets/tech/check-white.svg';

import { showError } from '../../notify';
type P<K extends keyof RootStack> = NativeStackScreenProps<RootStack, K>;

// ---------- BF 10 · Payment In list ----------

const RANGES = ['Today', 'This Week', 'This Month', 'Custom Date'];

// Start of the chosen range (week starts Monday).
export function rangeStart(range: string, custom: string | null, now = new Date()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (range === 'This Week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (range === 'This Month') d.setDate(1);
  if (range === 'Custom Date' && custom) {
    const c = new Date(custom);
    c.setHours(0, 0, 0, 0);
    return c.toISOString();
  }
  return d.toISOString();
}

export function PaymentInListScreen({ navigation }: P<'PaymentInList'>) {
  const [range, setRange] = useState('This Month');
  const [custom, setCustom] = useState<string | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof getPayments>>>();
  const [q, setQ] = useState('');

  useFocusEffect(
    useCallback(() => {
      setData(undefined);
      getPayments(rangeStart(range, custom)).then(setData);
    }, [range, custom]),
  );

  const needle = q.trim().toLowerCase();
  const shown = (data?.payments ?? []).filter(p => !needle || [p.partyName, p.number, p.invoiceNo, p.mode].some(x => x.toLowerCase().includes(needle)));

  return (
    <View style={bs.screen}>
      <RoundHeader title="Payment In" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search customer, receipt or invoice" placeholderTextColor="#9ca3af" />
        </View>
      </RoundHeader>
      <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
        <PickChips items={RANGES} value={range} onChange={setRange} />
        {range === 'Custom Date' && <DateField label="From date" value={custom} onChange={setCustom} style={{ flex: 0 }} />}
        {!data ? (
          <ActivityIndicator style={{ marginTop: 30 }} color={colors.primary} />
        ) : (
          <>
            <View style={bs.stats}>
              <Stat value={inrShort(data.summary.received)} label="Received" color="#168c50" />
              <Stat value={data.summary.count} label="Payments" />
              <Stat value={inrShort(data.summary.pending)} label="Pending" color={colors.primary} />
            </View>
            <Heading>PAYMENT HISTORY</Heading>
            <View style={bs.card}>
              {shown.length === 0 && <Text style={bs.empty}>No payments in this period.</Text>}
              {shown.map((p, i) => (
                <Pressable key={p.id} style={[bs.row, i > 0 && bs.divider]} onPress={() => navigation.navigate('PaymentSuccess', { paymentId: p.id })}>
                  <Avatar name={p.partyName} color={colors.primary} size={46} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={bs.name15} numberOfLines={1}>
                      {p.partyName}
                    </Text>
                    <Text style={bs.small} numberOfLines={1}>{`${p.number} · ${p.invoiceNo} · ${p.mode}`}</Text>
                    <Text style={bs.small}>{`${fmtDate(p.date)}, ${time(p.date)}`}</Text>
                  </View>
                  <View style={s.amtPill}>
                    <Text style={s.amtText}>{`+${inr(p.amount)}`}</Text>
                  </View>
                  <Chev width={18} height={18} />
                </Pressable>
              ))}
            </View>
          </>
        )}
      </ScrollView>
      <Footer>
        <Pressable style={s.primary} onPress={() => navigation.navigate('RecordPayment', {})} accessibilityRole="button">
          <PlusWhite width={20} height={20} />
          <Text style={s.primaryText}>Create Payment In</Text>
        </Pressable>
      </Footer>
    </View>
  );
}

// ---------- BF 11 · Record payment ----------

const invLabel = (i: Invoice) => `${i.number} · Due ${inr(i.total - i.received)}`;

export function validatePayment(v: { invoice?: Invoice; amount: number; discount: number }) {
  if (!v.invoice) return 'Choose a pending invoice.';
  if (v.amount <= 0) return 'Enter the amount received.';
  const due = v.invoice.total - v.invoice.received;
  if (v.amount + v.discount > due) return `Only ${inr(due)} is due on ${v.invoice.number}.`;
  return '';
}

export function RecordPaymentScreen({ navigation, route }: P<'RecordPayment'>) {
  const [parties, setParties] = useState<Party[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [partyId, setPartyId] = useState('');
  const [invoiceId, setInvoiceId] = useState(route.params?.invoiceId ?? '');
  const [amount, setAmount] = useState('');
  const [discount, setDiscount] = useState('');
  const [date, setDate] = useState(new Date().toISOString());
  const [number, setNumber] = useState('');
  const [mode, setMode] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getParties(), getBillDashboard(), nextPaymentNumber()]).then(([ps, dash, n]) => {
      const open = dash.invoices.filter(i => i.total > i.received);
      setParties(ps.filter(p => p.balance > 0));
      setInvoices(open);
      setNumber(n);
      const pre = open.find(i => i.id === route.params?.invoiceId);
      if (pre) setPartyId(pre.party.id);
    });
  }, [route.params?.invoiceId]);

  const party = parties.find(p => p.id === partyId);
  const partyInvoices = invoices.filter(i => i.party.id === partyId);
  const invoice = partyInvoices.find(i => i.id === invoiceId);
  const pending = invoice ? invoice.total - invoice.received : 0;
  const amt = Number(amount) || 0;
  const disc = Number(discount) || 0;
  const partyLabel = (p: Party) => `${p.name} · Due ${inr(p.balance)}`;

  const save = async () => {
    const msg = validatePayment({ invoice, amount: amt, discount: disc });
    if (msg || !invoice) return showError(new Error(msg), 'Please check the payment');
    setSaving(true);
    try {
      const r = await recordPayment({ number, partyId, invoiceId: invoice.id, amount: amt, discount: disc, mode, date, notes });
      navigation.replace('PaymentSuccess', { paymentId: r.payment.id });
    } catch (e: any) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Record Payment In" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Select
            label="Select Party"
            required
            value={party ? partyLabel(party) : ''}
            options={parties.map(partyLabel)}
            emptyHint="No customer has a pending balance"
            onChange={v => {
              const p = parties.find(x => partyLabel(x) === v)!;
              setPartyId(p.id);
              const own = invoices.filter(i => i.party.id === p.id);
              setInvoiceId(own.length === 1 ? own[0].id : '');
            }}
            style={{ flex: 0 }}
          />
          <Select
            label="Pending Invoice"
            required
            value={invoice ? invLabel(invoice) : ''}
            options={partyInvoices.map(invLabel)}
            emptyHint="Choose a party first"
            onChange={v => setInvoiceId(partyInvoices.find(i => invLabel(i) === v)!.id)}
            style={{ flex: 0 }}
          />
          <Row gap={16}>
            <Field label="Amount Received" required value={amount} onChangeText={v => setAmount(digits(v))} keyboardType="number-pad" placeholder="₹0" />
            <Field label="Payment In Discount" value={discount} onChangeText={v => setDiscount(digits(v))} keyboardType="number-pad" placeholder="₹0" />
          </Row>
          {invoice && (
            <Pressable onPress={() => setAmount(String(Math.max(0, pending - disc)))} hitSlop={6}>
              <Text style={{ fontSize: 13, fontWeight: '500', color: colors.primary }}>{`Receive full due (${inr(Math.max(0, pending - disc))})`}</Text>
            </Pressable>
          )}
          <Row gap={16}>
            <DateField label="Payment Date" required value={date} onChange={setDate} />
            <Field label="Payment In No." value={number} onChangeText={setNumber} />
          </Row>
          <Heading>PAYMENT MODE</Heading>
          <PickChips items={PAY_MODES} value={mode} onChange={setMode} />
          <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional" multiline style={{ flex: 0 }} />
          <DarkCard
            left={{ label: 'PENDING', value: inr(pending), live: pending > 0 }}
            right={{ label: 'RECEIVING', value: inr(amt), live: amt > 0 }}
            bottom={{ label: 'Balance after payment', value: inr(pending - amt - disc), danger: pending - amt - disc < 0 }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title="Save Payment" onPress={save} loading={saving} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- BF 12 · Payment success ----------

export function PaymentSuccessScreen({ navigation, route }: P<'PaymentSuccess'>) {
  const [data, setData] = useState<{ payment: PaymentIn; invoice: Invoice }>();

  useEffect(() => {
    getPayment(route.params.paymentId).then(setData);
  }, [route.params.paymentId]);

  if (!data) {
    return (
      <View style={bs.screen}>
        <RoundHeader title="Payment Received" onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      </View>
    );
  }
  const { payment: p, invoice: inv } = data;
  const balance = inv.total - inv.received;

  // ponytail: Figma confetti skipped (needs an animation lib); plain check circle instead
  return (
    <View style={bs.screen}>
      <RoundHeader title="Payment Received" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[bs.body, { alignItems: 'stretch' }]}>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 12 }}>
          <View style={s.check}>
            <CheckWhite width={40} height={40} />
          </View>
          <Text style={s.title}>Payment succeeded!</Text>
          <Text style={s.amount}>{`${inr(p.amount)} received`}</Text>
          <Text style={[bs.small, { textAlign: 'center', fontSize: 13 }]}>
            {`${p.partyName} paid ${inr(p.amount)} by ${p.mode} against ${p.invoiceNo}.${balance > 0 ? ` ${inr(balance)} is still due.` : ' The invoice is fully paid.'}`}
          </Text>
        </View>
        <View style={[bs.card, { padding: 14, gap: 2 }]}>
          <Heading style={{ marginBottom: 6 }}>PAYMENT DETAILS</Heading>
          <KV k="Receipt No." v={p.number} />
          <KV k="Invoice" v={p.invoiceNo} />
          <KV k="Customer" v={p.partyName} />
          <KV k="Date" v={`${fmtDate(p.date)}, ${time(p.date)}`} />
          <KV k="Mode" v={p.mode} />
          {p.discount > 0 && <KV k="Discount" v={inr(p.discount)} />}
          <KV k="Invoice total" v={inr(inv.total)} />
          <KV k="Balance due" v={inr(balance)} color={balance > 0 ? '#bc2740' : '#168c50'} strong />
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button kind="outline" small title="View Invoice" onPress={() => navigation.navigate('InvoicePreview', { invoiceId: inv.id })} />
          <Button
            kind="outline"
            small
            title="Share Receipt"
            onPress={() => Share.share({ message: `Receipt ${p.number}\n${p.partyName} paid ${inr(p.amount)} (${p.mode}) on ${fmtDate(p.date)} against ${p.invoiceNo}.\nBalance due: ${inr(balance)}` })}
          />
        </View>
      </ScrollView>
      <Footer>
        <Button title="Go to Bill Free Dashboard" onPress={() => navigation.popTo('BillDashboard')} style={bs.btn} />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  primary: { height: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.white },
  amtPill: { backgroundColor: '#dcfae6', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  amtText: { fontSize: 12, fontWeight: '600', color: '#168c50' },
  check: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#17b26a', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { fontSize: 20, fontWeight: '700', color: colors.refInk },
  amount: { fontSize: 26, fontWeight: '800', color: '#168c50' },
});
