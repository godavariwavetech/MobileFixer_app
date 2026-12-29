// Reports (Sales Report): SELL / PURCHASE tabs, From–To dates, count + profit / total, one card per phone with its invoice.
// Shows buying prices, so it asks for the transaction password first (kept only while the screen is open).
import React, { useState } from 'react';
import { FlatList, Image, NativeModules, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMobileReport, getShop, MobileReport, ReportKind } from '../api';
import { Button } from '../components/Button';
import { DateField, Field } from '../components/form';
import { BackHeader, Dialog, Segment } from '../components/ui';
import { bs, Stat } from './bill/shared';
import { inr } from '../format';
import { src } from '../http';
import { showError } from '../notify';
import { colors } from '../theme';
import LockKeyhole from '../assets/ic/lock-keyhole.svg';
import Receipt from '../assets/ic/receipt.svg';
import ImageIc from '../assets/ic/image.svg';

type Props = NativeStackScreenProps<RootStack, 'Reports'>;

const printer: { shareTablePdf(title: string, subtitle: string, headers: string[], widths: number[], rows: string[][], fileName: string): Promise<string> } | undefined = NativeModules.Printer;

// Local calendar day "YYYY-MM-DD" (what the server reads as an IST day).
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${ymd(d)} ${[d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join(':')}`;
};

// What the Download PDF shows: title, totals line and the table (widths = column fractions, sum 1). Oldest date first; the screen stays newest first.
export function reportTable(r: MobileReport, shop: string, from: string, to: string) {
  const sell = r.kind === 'sell';
  return {
    title: `${shop} - ${sell ? 'Sales' : 'Purchase'} Report`,
    subtitle: [
      `${from} to ${to}`,
      `${r.count} mobiles ${sell ? 'sold' : 'bought'}`,
      `${sell ? 'Total sales' : 'Total spent'}: ${inr(r.total)}`,
      ...(sell ? [`Total profit: ${inr(r.profit ?? 0)}`] : []),
    ].join('  ·  '),
    headers: ['#', 'Model', 'Serial No', sell ? 'Selling Date' : 'Purchase Date', sell ? 'Sold To' : 'Bought From', 'Buy', 'Repair', ...(sell ? ['Sell', 'Profit'] : [])],
    widths: sell ? [0.05, 0.22, 0.1, 0.15, 0.16, 0.08, 0.08, 0.08, 0.08] : [0.05, 0.3, 0.13, 0.16, 0.2, 0.08, 0.08],
    rows: [...r.items].sort((a, b) => +new Date(a.date) - +new Date(b.date)).map((i, n) => [
      String(n + 1), i.model, i.serial || '', stamp(i.date).slice(0, 16), i.party || '', String(i.buy), i.repair ? String(i.repair) : '',
      ...(sell ? [String(i.sell ?? ''), String(i.profit ?? '')] : []),
    ]),
  };
}

export function ReportsScreen({ navigation }: Props) {
  const today = new Date();
  const [kind, setKind] = useState<ReportKind>('sell');
  const [from, setFrom] = useState(new Date(today.getFullYear(), today.getMonth(), 1).toISOString());
  const [to, setTo] = useState(today.toISOString());
  const [asking, setAsking] = useState(true); // password dialog, shown on open
  const [password, setPassword] = useState('');
  const [unlocked, setUnlocked] = useState(''); // the password that worked
  const [report, setReport] = useState<MobileReport>();
  const [busy, setBusy] = useState<'' | 'search' | 'download'>('');

  const load = async (k = kind, pw = unlocked) => {
    setBusy('search');
    try {
      setReport(await getMobileReport(k, ymd(new Date(from)), ymd(new Date(to)), pw));
      setUnlocked(pw);
    } catch (e) {
      showError(e, 'Could not load report');
    } finally {
      setBusy('');
    }
  };

  const switchTab = (k: ReportKind) => {
    setKind(k);
    setReport(undefined);
    if (unlocked) load(k);
  };

  const download = async () => {
    if (!report) return;
    setBusy('download');
    try {
      const shop = (await getShop().catch(() => null))?.name ?? 'Mobile Fixer';
      const f = ymd(new Date(from));
      const t = ymd(new Date(to));
      const p = reportTable(report, shop, f, t);
      await printer!.shareTablePdf(p.title, p.subtitle, p.headers, p.widths, p.rows, `${kind === 'sell' ? 'Sales' : 'Purchase'} Report ${f} to ${t}`);
    } catch (e) {
      showError(e, 'Could not download');
    } finally {
      setBusy('');
    }
  };

  const sell = kind === 'sell';
  return (
    <View style={s.screen}>
      <BackHeader title="Reports" onBack={navigation.goBack} />
      <FlatList
        data={report?.items ?? []}
        keyExtractor={i => i.id}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListHeaderComponent={
          <View style={s.top}>
            <Segment items={[{ key: 'sell', label: 'Sell' }, { key: 'purchase', label: 'Purchase' }]} value={kind} onChange={switchTab} />
            <View style={bs.stats}>
              <Stat value={report ? report.count : '–'} label={sell ? 'Mobiles sold' : 'Mobiles bought'} />
              <Stat value={report ? inr((sell ? report.profit : report.total) ?? 0) : '–'} label={sell ? 'Total profit' : 'Total spent'} color={sell ? '#168c50' : colors.primary} />
            </View>
            <View style={[bs.card, s.filters]}>
            <View style={s.row}>
              <DateField label="From" value={from} onChange={setFrom} />
              <DateField label="To" value={to} onChange={setTo} />
            </View>
            <View style={s.row}>
              <Button kind="outline" title="Download" onPress={download} disabled={!report?.count} loading={busy === 'download'} style={s.flex} />
              <Button title="Search" onPress={() => (unlocked ? load() : setAsking(true))} loading={busy === 'search'} style={s.flex} />
            </View>
            </View>
            {report && !report.count && <Text style={s.empty}>No mobiles {sell ? 'sold' : 'bought'} in these dates.</Text>}
            {!report && !busy && <Text style={s.empty}>Choose the dates and tap SEARCH.</Text>}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={[bs.card, s.card]} onPress={() => navigation.navigate('MobileDetails', { id: item.id })} accessibilityRole="button">
            <View style={s.photo}>
              {item.imageUrl ? (
                <Image source={src(item.imageUrl)} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <>
                  <ImageIc width={36} height={36} />
                  <Text style={s.noImg}>IMAGE NOT AVAILABLE</Text>
                </>
              )}
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.model}>{item.model}</Text>
              {!!item.serial && <Text style={s.line}>Serial No: {item.serial}</Text>}
              <Text style={s.line}>
                {sell ? 'Selling' : 'Purchase'} Date: {stamp(item.date)}
              </Text>
              {!!item.party && <Text style={s.line}>{sell ? `Sold to: ${item.party}` : `From: ${item.party}`}</Text>}
              <Text style={s.line}>Buy: {inr(item.buy)}</Text>
              {item.repair > 0 && <Text style={s.line}>Repair: {inr(item.repair)}</Text>}
              {sell && <Text style={s.line}>Sell: {inr(item.sell ?? 0)}</Text>}
              {sell && <Text style={s.profit}>Profit: {inr(item.profit ?? 0)}</Text>}
              {item.invoiceId && (
                <Pressable style={s.invoice} onPress={() => navigation.navigate('InvoicePreview', { invoiceId: item.invoiceId! })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Open invoice">
                  <Receipt width={18} height={18} />
                  <Text style={s.invoiceText}>INVOICE</Text>
                </Pressable>
              )}
            </View>
          </Pressable>
        )}
      />
      <Dialog
        visible={asking}
        onClose={() => setAsking(false)}
        iconBg="#f4f7ff"
        icon={<LockKeyhole width={24} height={24} />}
        title="Transaction password"
        body="Reports show buying prices and profit. Enter your transaction password to open them. Not set yet? Set it in Profile > Security.">
        <Field label="Transaction password" value={password} onChangeText={setPassword} placeholder="Enter password" secure style={{ flex: 0 }} />
        <View style={s.row}>
          <Button kind="outline" small title="Cancel" onPress={() => setAsking(false)} style={s.flex} />
          <Button
            small
            title="Open"
            disabled={!password.trim()}
            loading={busy === 'search'}
            style={s.flex}
            onPress={async () => {
              setAsking(false);
              await load(kind, password.trim());
              setPassword('');
            }}
          />
        </View>
      </Dialog>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { padding: 16, gap: 12 },
  filters: { padding: 14, gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  empty: { textAlign: 'center', color: colors.gray },
  card: { flexDirection: 'row', gap: 12, padding: 10, marginHorizontal: 16, marginBottom: 12 },
  photo: { width: 96, minHeight: 120, borderRadius: 12, backgroundColor: '#eaf0fb', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', gap: 6 },
  noImg: { fontSize: 10, color: colors.gray, textAlign: 'center', fontWeight: '600' },
  model: { fontSize: 15, fontWeight: '700', color: colors.refInk, marginTop: 2 },
  line: { fontSize: 13, color: colors.gray },
  profit: { fontSize: 13, fontWeight: '700', color: '#168c50' },
  invoice: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.blueTint, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, marginTop: 4 },
  invoiceText: { fontSize: 12, fontWeight: '700', color: colors.primary },
});
