import React, { useEffect, useState } from 'react';
import { ActivityIndicator, NativeModules, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../../App';
import { createInvoice, getInvoice, getMe, getShop, InvoiceInput, Shop } from '../../api';
import { nonGstTax, amountInWords, draftTotals, InvoiceDraft, linePrice, useDraft } from '../../billing';
import { Button } from '../../components/Button';
import { RoundHeader } from '../../components/ui';
import { ShopLogo } from '../../components/ShopLogo';
import { dataUri } from '../../http';
import { ddmmyyyy, invoiceHtml, terms, invoiceTitle, lineFigures, summaryRows, taxRate, WATERMARK } from './invoiceHtml';
import { inr, time } from '../../format';
import { colors } from '../../theme';
import { bs, Footer } from './shared';

import { showError, showSuccess } from '../../notify';
type Props = NativeStackScreenProps<RootStack, 'InvoicePreview'>;
type Shown = InvoiceInput & { received: number };

// Draft → the same shape the backend stores, so preview and saved invoices render alike.
export function draftToInput(d: InvoiceDraft): InvoiceInput {
  const t = draftTotals(d);
  return {
    number: d.number.trim(),
    date: d.date,
    dueDate: d.dueDate,
    gst: d.gst,
    party: d.party!,
    lines: d.lines.map(l => ({ itemId: l.item.id, name: l.item.name, code: l.item.code, qty: l.qty, price: linePrice(l) })),
    discount: Number(d.discount) || 0,
    charges: Number(d.charges) || 0,
    tax: d.gst ? d.tax : nonGstTax(d.taxPct),
    finance: d.finance.company ? { company: d.finance.company, fileNo: d.finance.fileNo, downPayment: Number(d.finance.downPayment) || 0 } : null,
    notes: d.notes,
    narration: d.narration.trim(),
    subtotal: t.subtotal,
    taxable: t.taxable,
    taxAmount: t.tax,
    total: t.total,
    payments: d.payments,
  };
}

// Android print dialog and PDF share (android/.../PrinterModule.kt): pick a printer, "Save as PDF", or share A4 PDF.
const printer:
  | {
      printHtml(html: string, job: string): Promise<void>;
      shareHtml(html: string, widthPx: number, fileName: string, pdf: boolean): Promise<string>;
    }
  | undefined = NativeModules.Printer;

export function InvoicePreviewScreen({ navigation, route }: Props) {
  const invoiceId = route.params?.invoiceId;
  const d = useDraft();
  const [saved, setSaved] = useState<Shown>();
  const [signer, setSigner] = useState('');
  const [shop, setShop] = useState<Shop>();
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (invoiceId) getInvoice(invoiceId).then(i => setSaved({ ...i, payments: [] }));
    getMe().then(u => setSigner(u.name));
    getShop().then(setShop);
  }, [invoiceId]);

  const inv: Shown | undefined = invoiceId ? saved : (() => {
    const x = draftToInput(d);
    return { ...x, received: x.payments.reduce((t, p) => t + p.amount, 0) };
  })();

  if (!inv || !shop) {
    return (
      <View style={bs.screen}>
        <RoundHeader title="Invoice Preview" onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      </View>
    );
  }

  const balance = inv.total - inv.received;
  const rate = taxRate(inv);

  const print = async () => {
    setPrinting(true);
    try {
      const logo = shop.logo ? await dataUri(shop.logo.uri).catch(() => null) : null;
      await printer!.printHtml(invoiceHtml(inv, shop, signer, logo), `${shop.name} ${inv.number || 'Invoice'}`);
    } catch (e) {
      showError(e, 'Could not print');
    } finally {
      setPrinting(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await createInvoice(draftToInput(d));
      navigation.popTo('BillDashboard');
      showSuccess('Invoice saved', `${saved.number} for ${saved.party.name} · ${inr(saved.total)}`);
    } catch (e: any) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const share = async () => {
    if (Platform.OS === 'android' && printer?.shareHtml) {
      setSharing(true);
      try {
        const logo = shop.logo ? await dataUri(shop.logo.uri).catch(() => null) : null;
        const html = invoiceHtml(inv, shop, signer, logo);
        const fileName = `${shop.name} ${inv.number || 'Invoice'}`.trim();
        await printer.shareHtml(html, 794, fileName, true);
      } catch (e) {
        showError(e, 'Could not share PDF');
      } finally {
        setSharing(false);
      }
      return;
    }
    Share.share({
      message: [
        `${shop.name} — ${invoiceTitle(inv)} ${inv.number}`,
        `Date: ${ddmmyyyy(inv.date)}`,
        `Bill to: ${inv.party.name}`,
        ...inv.lines.map(l => `${l.name} × ${l.qty} = ${inr(l.qty * l.price)}`),
        `Total: ${inr(inv.total)}  Received: ${inr(inv.received)}  Balance: ${inr(balance)}`,
      ].join('\n'),
    });
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Invoice Preview" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={bs.body}>
        <View style={s.paper}>
          <View style={s.top}>
            <Text style={s.title}>{invoiceTitle(inv)}</Text>
            <Text style={s.tag}>ORIGINAL FOR RECIPIENT</Text>
          </View>
          <View style={[s.row, { gap: 12 }]}>
            <ShopLogo logo={shop.logo} />
            <View style={{ flex: 1 }}>
              <Text style={s.shop}>{shop.name}</Text>
              {!!shop.address && <Text style={s.tiny}>{shop.address}</Text>}
              {!!(shop.phone || (inv.gst && shop.gstin)) && (
                <Text style={s.tiny}>{[shop.phone && `Ph: ${shop.phone}`, inv.gst && shop.gstin && `GSTIN: ${shop.gstin}`].filter(Boolean).join(' · ')}</Text>
              )}
              {!!shop.email && <Text style={s.tiny}>{shop.email}</Text>}
            </View>
          </View>
          <View style={s.hr} />
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Invoice No.</Text>
              <Text style={s.val}>{inv.number}</Text>
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={s.label}>Invoice Date</Text>
              <Text style={s.val}>{`${ddmmyyyy(inv.date)} ${time(inv.date)}`}</Text>
            </View>
          </View>
          <View style={s.box}>
            <Text style={s.label}>{inv.kind === 'purchase' ? 'BOUGHT FROM' : 'BILL TO'}</Text>
            <Text style={s.val}>{inv.party.name}</Text>
            <Text style={s.tiny}>{`Mobile: +91 ${inv.party.phone}`}</Text>
            {!!inv.party.address && <Text style={s.tiny}>{inv.party.address}</Text>}
            {!!inv.party.gstin && <Text style={s.tiny}>{`GSTIN: ${inv.party.gstin}`}</Text>}
          </View>

          <View style={[s.row, s.thead]}>
            <Text style={[s.th, { flex: 3 }]}>ITEMS</Text>
            <Text style={[s.th, s.num, { flex: 0.6 }]}>QTY</Text>
            <Text style={[s.th, s.num, { flex: 1.4 }]}>RATE</Text>
            <Text style={[s.th, s.num, { flex: 0.8 }]}>TAX</Text>
            <Text style={[s.th, s.num, { flex: 1.5 }]}>AMOUNT</Text>
          </View>
          {inv.lines.map(l => (
            <View key={l.itemId} style={[s.row, s.trow]}>
              <View style={{ flex: 3 }}>
                <Text style={s.td} numberOfLines={2}>
                  {l.name}
                </Text>
                <Text style={s.tiny}>{[l.code, l.hsn && `HSN ${l.hsn}`].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text style={[s.td, s.num, { flex: 0.6 }]}>{l.qty}</Text>
              <Text style={[s.td, s.num, { flex: 1.4 }]}>{inr(lineFigures(inv, l).rate)}</Text>
              <Text style={[s.td, s.num, { flex: 0.8 }]}>{`${rate}%`}</Text>
              <Text style={[s.td, s.num, { flex: 1.5, fontWeight: '600' }]}>{inr(lineFigures(inv, l).amount)}</Text>
            </View>
          ))}
          <View style={[s.row, s.trow]}>
            <Text style={[s.td, { flex: 1, fontWeight: '700' }]}>SUBTOTAL</Text>
            <Text style={[s.td, { fontWeight: '700' }]}>{inr(inv.subtotal)}</Text>
          </View>

          <View style={[s.row, { alignItems: 'flex-start', gap: 12, marginTop: 8 }]}>
            <View style={{ flex: 1 }}>
              {!!shop.bank.account && (
                <>
                  <Text style={s.label}>BANK DETAILS</Text>
                  <Text style={s.tiny}>{`Name: ${shop.bank.name}`}</Text>
                  <Text style={s.tiny}>{`IFSC: ${shop.bank.ifsc}`}</Text>
                  <Text style={s.tiny}>{`A/c: ${shop.bank.account}`}</Text>
                  <Text style={s.tiny}>{shop.bank.bank}</Text>
                </>
              )}
            </View>
            <View style={{ flex: 1.1, gap: 2 }}>
              {summaryRows(inv, shop).map(([k, v]) => (
                <Sum key={k} k={k} v={v} />
              ))}
              <Sum k="Total Amount" v={inr(inv.total)} strong />
              <Sum k="Received Amount" v={inr(inv.received)} />
              <Sum k="Balance Due" v={inr(balance)} color={balance > 0 ? colors.danger : undefined} strong />
            </View>
          </View>
          {inv.finance && <Text style={[s.tiny, { marginTop: 8 }]}>{`Finance: ${inv.finance.company} · File ${inv.finance.fileNo || '—'} · Down payment ${inr(inv.finance.downPayment)}`}</Text>}
          <View style={[s.box, { marginTop: 10 }]}>
            <Text style={s.label}>Total Amount (in words)</Text>
            <Text style={s.val}>{amountInWords(inv.total)}</Text>
          </View>
          {!!inv.notes && <Text style={[s.tiny, { marginTop: 8 }]}>{`Terms: ${inv.notes}`}</Text>}
          <View style={{ marginTop: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#eef0f4', gap: 2 }}>
            <Text style={s.label}>TERMS & CONDITIONS</Text>
            {terms(shop).map((t, i) => <Text key={i} style={s.tiny}>{`${i + 1}. ${t}`}</Text>)}
          </View>
          <View style={{ alignItems: 'flex-end', marginTop: 18 }}>
            <Text style={s.sign}>{signer}</Text>
            <Text style={s.label}>AUTHORISED SIGNATORY</Text>
            <Text style={s.tiny}>{`For ${shop.name}`}</Text>
          </View>
          <Text style={s.mark}>{WATERMARK}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          {Platform.OS === 'android' && printer && (
            <Button
              kind="outline"
              small
              title="Download / Print"
              disabled={sharing}
              loading={printing}
              onPress={print}
            />
          )}
          <Button
            kind="outline"
            small
            title="Share PDF"
            disabled={printing}
            loading={sharing}
            onPress={share}
          />
        </View>
      </ScrollView>
      {(!invoiceId || (balance > 0 && inv.kind !== 'purchase')) && (
        <Footer>
          {invoiceId ? (
            <Button title="Record Payment" onPress={() => navigation.navigate('RecordPayment', { invoiceId })} style={bs.btn} />
          ) : (
            <Button title="Save Invoice" onPress={save} loading={saving} style={bs.btn} />
          )}
        </Footer>
      )}
    </View>
  );
}

function Sum({ k, v, strong, color }: { k: string; v: string; strong?: boolean; color?: string }) {
  return (
    <View style={s.row}>
      <Text style={[s.tiny, { flex: 1 }, strong && { color: colors.refInk, fontWeight: '700' }]}>{k}</Text>
      <Text style={[s.td, strong && { fontWeight: '700' }, color ? { color } : null]}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  paper: { backgroundColor: colors.white, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: colors.line },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '800', color: colors.primary, letterSpacing: 0.5 },
  tag: { fontSize: 9, fontWeight: '700', color: colors.gray, borderWidth: 1, borderColor: colors.line, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center' },
  shop: { fontSize: 14, fontWeight: '800', color: colors.refInk },
  tiny: { fontSize: 10.5, color: colors.gray, lineHeight: 15 },
  hr: { height: 1, backgroundColor: colors.line, marginVertical: 10 },
  label: { fontSize: 10, fontWeight: '700', color: colors.gray, letterSpacing: 0.4 },
  val: { fontSize: 12.5, fontWeight: '600', color: colors.refInk, marginTop: 1 },
  box: { backgroundColor: '#f6f8fc', borderRadius: 8, padding: 10, marginTop: 10, gap: 1 },
  thead: { backgroundColor: '#eaf0fb', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 6, marginTop: 12 },
  th: { fontSize: 9.5, fontWeight: '700', color: colors.primary },
  trow: { paddingHorizontal: 6, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.divider },
  td: { fontSize: 11, color: colors.refInk },
  num: { textAlign: 'right' },
  mark: { textAlign: 'center', fontSize: 10, color: '#9aa1b2', letterSpacing: 0.5, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8, marginTop: 14 },
  sign: { fontSize: 18, fontStyle: 'italic', color: colors.refInk, marginBottom: 2 },
});
