// Repairs → Print: four layouts, each with Download (saves a JPG / PDF and opens Share) and Print (Android print dialog).
import React, { useState } from 'react';
import { ActivityIndicator, NativeModules, Pressable, StyleSheet, Text, View } from 'react-native';
import { getShop, JobSheet } from '../api';
import { dataUri } from '../http';
import { showError } from '../notify';
import { a4InvoiceHtml, PRINTS, PrintShop, slipHtml, stickerHtml, thermalInvoiceHtml } from '../screens/repairPrints';
import { colors } from '../theme';
import { Sheet } from './ui';
import Qr from '../assets/ic/o-qr.svg';
import Receipt from '../assets/ic/receipt.svg';
import PrintIc from '../assets/ic/o-print.svg';
import Doc from '../assets/ic/file-text.svg';
import Download from '../assets/ic/o-download.svg';

const printer:
  | {
      printHtml(html: string, job: string): Promise<void>;
      printSized(html: string, job: string, widthMils: number, heightMils: number): Promise<void>;
      shareHtml(html: string, widthPx: number, fileName: string, pdf: boolean): Promise<string>;
    }
  | undefined = NativeModules.Printer;

type Kind = keyof typeof PRINTS;
const OPTIONS: { kind: Kind; title: string; sub: string; icon: React.ReactNode; tint: string }[] = [
  { kind: 'sticker', title: '2 Inch Barcode Sticker', sub: 'Thermal sticker (2x1 inch) - JPG', icon: <Qr width={26} height={26} />, tint: '#fdf3e3' },
  { kind: 'slip', title: 'Thermal Receiving Slip', sub: 'Drop-off ticket (58 mm)', icon: <Receipt width={24} height={24} />, tint: '#e3f4ef' },
  { kind: 'invoice', title: 'Thermal Invoice Bill', sub: 'Final billing receipt (58 mm)', icon: <PrintIc width={24} height={24} />, tint: '#e3effd' },
  { kind: 'a4', title: 'A4 Invoice', sub: 'Professional PDF bill (Share / Print)', icon: <Doc width={24} height={24} />, tint: '#ebeaf8' },
];

async function htmlFor(kind: Kind, job: JobSheet) {
  if (kind === 'sticker') return stickerHtml(job);
  const s = await getShop();
  const shop: PrintShop = { name: s.name, phone: s.phone, address: s.address };
  if (kind === 'slip') return slipHtml(job, shop);
  if (kind === 'invoice') return thermalInvoiceHtml(job, shop);
  return a4InvoiceHtml(job, shop, s.logo ? await dataUri(s.logo.uri).catch(() => null) : null);
}

const TITLE: Record<Kind, string> = { sticker: 'Barcode Sticker', slip: 'Receiving Slip', invoice: 'Repair Invoice', a4: 'Repair Invoice A4' };

export function RepairPrintSheet({ job, onClose }: { job: JobSheet | null; onClose: () => void }) {
  const [busy, setBusy] = useState('');

  const run = (key: string, fn: () => Promise<unknown>) => async () => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      showError(e, key.endsWith('print') ? 'Could not print' : 'Could not save');
    } finally {
      setBusy('');
    }
  };

  const download = (kind: Kind) =>
    run(`${kind}-download`, async () => {
      const html = await htmlFor(kind, job!);
      await printer!.shareHtml(html, PRINTS[kind].px, `${TITLE[kind]} ${job!.number}`, kind === 'a4');
    });

  const print = (kind: Kind) =>
    run(`${kind}-print`, async () => {
      const html = await htmlFor(kind, job!);
      const paper = PRINTS[kind].paper;
      const name = `${TITLE[kind]} ${job!.number}`;
      await (paper ? printer!.printSized(html, name, paper[0], paper[1]) : printer!.printHtml(html, name));
    });

  return (
    <Sheet visible={!!job} onClose={onClose}>
      <View style={s.grab} />
      <Text style={s.title}>Repairing Print Options</Text>
      {OPTIONS.map(o => (
        <View key={o.kind} style={s.row}>
          <View style={[s.icon, { backgroundColor: o.tint }]}>{o.icon}</View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.name}>{o.title}</Text>
            <Text style={s.sub}>{o.sub}</Text>
          </View>
          {(['download', 'print'] as const).map(a => (
            <Pressable
              key={a}
              style={[s.btn, { backgroundColor: o.tint }]}
              onPress={a === 'download' ? download(o.kind) : print(o.kind)}
              accessibilityRole="button"
              accessibilityLabel={`${a === 'download' ? 'Download' : 'Print'} ${o.title}`}>
              {busy === `${o.kind}-${a}` ? <ActivityIndicator color={colors.primary} /> : a === 'download' ? <Download width={22} height={22} /> : <PrintIc width={22} height={22} />}
            </Pressable>
          ))}
        </View>
      ))}
    </Sheet>
  );
}

const s = StyleSheet.create({
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#d1d5db' },
  title: { fontSize: 20, fontWeight: '700', color: colors.refInk },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#eceef2', borderRadius: 16, padding: 14 },
  icon: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '700', color: colors.refInk },
  sub: { fontSize: 12, color: colors.gray },
  btn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#e5e7eb' },
});
