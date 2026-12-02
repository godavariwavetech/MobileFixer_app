import React, { useState } from 'react';
import { Image, NativeModules, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getShop, setStockCatalog, StockItem, StockResponse } from '../api';
import { WATERMARK } from '../screens/bill/invoiceHtml';
import { dayDiff, fmtDate, inr } from '../format';
import { colors } from '../theme';
import ImageIcon from '../assets/ic/image.svg';
import ChevronRight from '../assets/ic/chevron-right.svg';
import ShareIcon from '../assets/ic/share.svg';
import Receipt from '../assets/ic/receipt.svg';
import { dataUri, src } from '../http';
import { showError } from '../notify';
import { Dialog } from './ui';
import { Button } from './Button';
import { Field } from './form';

const printer:
  | {
      shareImage(base64: string, fileName: string, text: string): Promise<void>;
      shareTablePdf(title: string, subtitle: string, headers: string[], widths: number[], rows: string[][], fileName: string): Promise<string>;
    }
  | undefined = NativeModules.Printer;

// Stock list as an A4 PDF drawn natively (any length, saved to Downloads/Mobile Fixer + share sheet).
// No buying prices: it may be sent to anyone.
const PDF_HEAD = ['#', 'Model', 'Storage', 'Colour', 'IMEI', 'Serial No', 'Date'];
const PDF_WIDTHS = [0.05, 0.29, 0.14, 0.1, 0.18, 0.12, 0.12];
const pdfRow = (i: StockItem, n: number) => [String(n + 1), i.model, [i.memory, i.ram && `RAM ${i.ram}`].filter(Boolean).join(' · '), i.color || '', i.imei1 || i.imei || '', i.serial || '', i.date ? fmtDate(i.date) : ''];

export function StockPdfButton({ items, title }: { items: StockItem[]; title: string }) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const shop = (await getShop().catch(() => null))?.name ?? 'Mobile Fixer';
      const today = new Date().toISOString();
      await printer!.shareTablePdf(`${shop} - ${title}`, `${items.length} mobiles · ${fmtDate(today)} · ${WATERMARK}`, PDF_HEAD, PDF_WIDTHS, items.map(pdfRow), `${title} ${today.slice(0, 10)}`);
    } catch (e) {
      showError(e, 'Could not make the PDF');
    } finally {
      setBusy(false);
    }
  };
  return <Button title={`Download / Share PDF (${items.length})`} kind="outline" small onPress={download} loading={busy} disabled={!items.length || !printer} />;
}

// What goes to the customer: name, storage, RAM, colour and the catalog price. Never the buying price.
export function stockShareText(i: Pick<StockItem, 'model' | 'memory' | 'ram' | 'color' | 'askingPrice' | 'catalogRemarks' | 'serial'>) {
  return [
    i.model,
    i.memory && `Storage: ${i.memory}`,
    i.ram && `RAM: ${i.ram}`,
    i.color && `Colour: ${i.color}`,
    i.askingPrice ? `Price: ${inr(i.askingPrice)}` : '',
    i.catalogRemarks ? `Remarks: ${i.catalogRemarks}` : '',
    i.serial && i.serial !== '-' ? `Deal Id: ${i.serial}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

// With a photo: picture + caption together (native share). Without one, or if the photo can't load: text only.
export async function shareWithPhoto(imageUrl: string | null | undefined, text: string, name = 'mobile') {
  try {
    if (imageUrl && printer) {
      const uri = await dataUri(imageUrl);
      return await printer.shareImage(uri.slice(uri.indexOf(',') + 1), `${name}.jpg`, text);
    }
  } catch (e) {
    showError(e, 'Could not attach the photo');
  }
  await Share.share({ message: text });
}
const shareStock = (i: StockItem) => shareWithPhoto(i.imageUrl, stockShareText(i), i.model);

// `bare` = no card of its own (when nested inside another card).
export function StockSummary({ summary, bare }: { summary: StockResponse['summary']; bare?: boolean }) {
  return (
    <View style={[s.summary, bare && { padding: 0, paddingVertical: 4 }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.sumLabel}>Total Stock</Text>
        <Text style={s.sumValue}>{summary.totalCount}</Text>
      </View>
      <View style={s.sumDivider} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.sumLabel}>Total Amount</Text>
        <Text style={s.sumValue}>{inr(summary.totalAmount)}</Text>
      </View>
    </View>
  );
}

function Info({ label, value, style }: { label: string; value: string | null; style?: object }) {
  return (
    <View style={[{ gap: 4 }, style]}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Text style={s.fieldValue}>{value ?? 'Not available'}</Text>
    </View>
  );
}

// Days since it was bought: "Today" / "1 day" / "45 days".
export const stockAge = (iso: string, now = new Date()) => {
  const n = Math.max(0, -dayDiff(iso, now));
  return n === 0 ? 'Today' : n === 1 ? '1 day' : `${n} days`;
};

// Figma "Stock card": tap opens Mobile Details; Catalog toggles optimistically and reverts if the save fails.
export function StockCard({ item }: { item: StockItem }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [inCatalog, setInCatalog] = useState(item.inCatalog);
  const [askingPrice, setAskingPrice] = useState(item.askingPrice ?? null);
  const [asking, setAsking] = useState(false); // catalog price popup
  const [priceText, setPriceText] = useState('');
  const [remarks, setRemarks] = useState(item.catalogRemarks ?? '');
  const [saving, setSaving] = useState(false);

  // Ticking asks for the catalog price first; unticking just hides the phone (its price is kept).
  const toggle = () => {
    if (!inCatalog) {
      setPriceText(askingPrice ? String(askingPrice) : '');
      return setAsking(true);
    }
    setInCatalog(false);
    setStockCatalog(item.id, false).catch(() => setInCatalog(true));
  };
  const addToCatalog = async () => {
    const price = Number(priceText) || null;
    setSaving(true);
    try {
      await setStockCatalog(item.id, true, price, remarks.trim());
      setInCatalog(true);
      setAskingPrice(price);
      setAsking(false);
    } catch (e) {
      showError(e, 'Could not add to catalog');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.card}>
      <Pressable style={s.identity} onPress={() => navigation.navigate('MobileDetails', { id: item.id })} accessibilityRole="button">
        {item.imageUrl ? (
          <Image source={src(item.imageUrl)} style={s.thumb} />
        ) : (
          <View style={s.thumb}>
            <ImageIcon width={24} height={24} />
            <Text style={s.noImage}>No image</Text>
          </View>
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.model}>{item.model}</Text>
          <Text style={s.fieldLabel}>Serial Number</Text>
          <Text style={s.fieldValue}>{item.serial}</Text>
        </View>
        <ChevronRight width={20} height={20} />
      </Pressable>

      <View style={{ gap: 10 }}>
        <Info label="IMEI" value={item.imei} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Info label="Mobile Number" value={item.customerPhone} style={{ flex: 1 }} />
          <Info label="Date" value={item.date && fmtDate(item.date)} style={{ flex: 1 }} />
        </View>
        {item.status === 'in_stock' && item.date && <Text style={s.age}>In stock for {stockAge(item.date)}</Text>}
      </View>

      <View style={s.actions}>
        <Pressable style={s.catalog} onPress={toggle} accessibilityRole="checkbox" accessibilityState={{ checked: inCatalog }}>
          <View style={[s.checkbox, inCatalog && s.checkboxOn]}>{inCatalog && <Text style={s.tick}>✓</Text>}</View>
          <View style={{ gap: 1 }}>
            <Text style={s.catalogTitle}>Catalog</Text>
            <Text style={s.catalogSub}>Show in public catalog</Text>
          </View>
        </Pressable>
        <Pressable style={s.share} hitSlop={8} onPress={() => shareStock({ ...item, askingPrice, catalogRemarks: remarks.trim() })}>
          <ShareIcon width={20} height={20} />
          <Text style={s.shareText}>Share</Text>
        </Pressable>
        {item.invoiceId && (
          <Pressable
            style={s.invoice}
            hitSlop={8}
            onPress={() => navigation.navigate('InvoicePreview', { invoiceId: item.invoiceId! })}
            accessibilityRole="button"
            accessibilityLabel={item.status === 'sold' ? 'Open sales invoice' : 'Open purchase bill'}>
            <Receipt width={22} height={22} />
          </Pressable>
        )}
      </View>
      <Dialog
        visible={asking}
        onClose={() => setAsking(false)}
        iconBg="#eaf2ff"
        icon={<Text style={{ fontSize: 20, color: colors.primary }}>₹</Text>}
        title="Add to catalog"
        body={`${item.model}: the price customers see in your catalog. Leave it empty to show "Ask in shop".`}>
        <Field label="Catalog price" value={priceText} onChangeText={t => setPriceText(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="₹ price for customers" style={{ flex: 0 }} />
        <Field label="Price remarks" value={remarks} onChangeText={setRemarks} maxLength={255} placeholder="e.g. Negotiable, with box" style={{ flex: 0 }} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button kind="outline" small title="Cancel" onPress={() => setAsking(false)} style={{ flex: 1 }} />
          <Button small title="Add to catalog" onPress={addToCatalog} loading={saving} style={{ flex: 1 }} />
        </View>
      </Dialog>
    </View>
  );
}

const s = StyleSheet.create({
  age: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '600', color: colors.primary, backgroundColor: '#eef4ff', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  summary: { backgroundColor: colors.white, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 16 },
  sumLabel: { fontSize: 12, color: colors.gray },
  sumValue: { fontSize: 20, lineHeight: 22, fontWeight: '800', color: '#000' },
  sumDivider: { width: 1, height: 44, backgroundColor: colors.line },
  card: { backgroundColor: colors.white, borderRadius: 12, borderWidth: 0.5, borderColor: colors.line, padding: 12, gap: 12 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: 8, backgroundColor: '#f3f4f6', alignItems: 'center', justifyContent: 'center', gap: 4 },
  noImage: { fontSize: 10, color: colors.gray },
  model: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: '#000' },
  fieldLabel: { fontSize: 12, lineHeight: 16, color: colors.gray },
  fieldValue: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: '#000' },
  actions: { borderTopWidth: 0.5, borderTopColor: colors.line, paddingTop: 8, height: 40, flexDirection: 'row', alignItems: 'center', gap: 18 },
  invoice: { marginLeft: 'auto', width: 38, height: 38, borderRadius: 10, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  catalog: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox: { width: 20, height: 20, borderRadius: 3, borderWidth: 1, borderColor: colors.gray, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: colors.white, fontSize: 13, fontWeight: '700' },
  catalogTitle: { fontSize: 14, fontWeight: '500', color: '#000' },
  catalogSub: { fontSize: 10, color: colors.gray },
  share: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shareText: { fontSize: 14, fontWeight: '500', color: colors.primary },
});
