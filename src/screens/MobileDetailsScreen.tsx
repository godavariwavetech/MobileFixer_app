import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { deleteMobile, restockMobile, DocKind, getMobile, getMobileOptions, isJunkMemory, isJunkStaff, MobileOptions, MobileRecord, markFinanceReceived, revealBuyingPrice, SALE_MODES, SaleMode, SellInput, sellMobile, updateMobile } from '../api';
import { Button } from '../components/Button';
import { Checkbox, DateField, DocRow, Field, Row, Section, Select } from '../components/form';
import { BackHeader, Dialog } from '../components/ui';
import { daysBetween, inr } from '../format';
import { colors } from '../theme';
import { digits, optionAdders } from './AddMobileScreen';
import MobileBlue from '../assets/ic/mobile-blue.svg';
import Apple from '../assets/ic/apple.svg';
import { ScanButton } from '../scanner';
import Eye from '../assets/ic/eye.svg';
import ShareWhite from '../assets/ic/share-white.svg';
import LockKeyhole from '../assets/ic/lock-keyhole.svg';
import TrashRed from '../assets/ic/trash-red.svg';
import { showError, showMissing, showSuccess } from '../notify';
import { saleSaved } from '../whatsapp';
import { ContactButton } from '../contacts';
import { CustomerButton, knownCustomer } from '../components/customers';

const BUYER_DOCS: [DocKind, string][] = [
  ['buyer', 'Buyer'],
  ['bill', 'Bill'],
  ['mobile', 'Mobile'],
  ['aadhaar', 'Aadhaar Front'],
  ['aadhaarBack', 'Aadhaar Back'],
  ['imei', 'IMEI'],
  ['other', 'Payment / Other'],
  ['billPdf', 'Bill PDF'],
];
const SELLER_DOCS: [DocKind, string][] = [
  ['seller', 'Seller'],
  ['sellerBill', 'Bill'],
  ['sellerAadhaar', 'Aadhaar'],
];

const NO_SALE: SellInput = { name: '', phone: '', address: '', aadhaar: '', sellingDate: null, sellingPrice: 0, paidAmount: 0, remarks: '', mode: 'Cash', downPayment: 0, financedAmount: 0, financeName: '', fileNo: '', inchargePerson: '' };

// Returns labels of invalid seller fields (empty = can sell).
// What the phone cost the shop: buying price plus any repair done after buying it.
export const finalCost = (buying: number, repair: number) => buying + (repair || 0);

export function validateSale(s: SellInput): string[] {
  const bad: string[] = [];
  if (!s.name.trim()) bad.push('Seller Name');
  if (!/^[6-9]\d{9}$/.test(s.phone)) bad.push('Seller Phone');
  if (!s.sellingDate) bad.push('Selling Date');
  if (!(s.sellingPrice > 0)) bad.push('Selling Price');
  if (s.mode === 'Finance' ? s.downPayment > s.sellingPrice : s.paidAmount > s.sellingPrice) bad.push(s.mode === 'Finance' ? 'Down Payment' : 'Paid Amount');
  if (s.mode === 'Finance' && !s.financeName.trim()) bad.push('Finance Name');
  return bad;
}

// Finance: customer pays the down payment now; the finance company owes the rest (= pending).
// Cash / Credit: paid as typed, pending = price - paid; no finance figures.
export const saleToSave = (s: SellInput): SellInput =>
  s.mode === 'Finance'
    ? { ...s, paidAmount: Math.min(s.downPayment, s.sellingPrice), financedAmount: Math.max(0, s.sellingPrice - s.downPayment) }
    : { ...s, downPayment: 0, financedAmount: 0, financeName: '', fileNo: '' };

// The verified marks belong to the saved numbers: a changed phone / Aadhaar loses its mark, typing the saved one back restores it.
export const withBuyer = (m: MobileRecord, k: keyof MobileRecord['buyer'], v: string, saved: MobileRecord): MobileRecord => ({
  ...m,
  buyer: { ...m.buyer, [k]: v },
  ...(k === 'phone' && { verifyMobile: saved.verifyMobile && v === saved.buyer.phone }),
  ...(k === 'aadhaar' && { verifyAadhaar: saved.verifyAadhaar && v === saved.buyer.aadhaar }),
});

const Verified = ({ what, on }: { what: string; on: boolean }) => (
  <Text style={[s.verified, on && s.verifiedOn]}>{on ? `✓ ${what} verified` : `✕ ${what} not verified`}</Text>
);

export function MobileDetailsScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'MobileDetails'>) {
  const { id } = route.params;
  const { bottom } = useSafeAreaInsets();
  const [opts, setOpts] = useState<MobileOptions>();
  const { addColor, addMemory, addStaff } = optionAdders(setOpts);
  const [m, setM] = useState<MobileRecord>();
  const saved = useRef<MobileRecord>(undefined); // as on the server
  const [sale, setSale] = useState<SellInput>(NO_SALE);
  const [price, setPrice] = useState<number>(); // revealed buying price (editable once revealed)
  const [dialog, setDialog] = useState<'password' | 'delete' | 'restock' | null>(null);
  const [pwFor, setPwFor] = useState<'reveal' | 'update' | 'delete' | 'restock'>('reveal'); // what the password dialog unlocks
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState<'update' | 'sell' | 'delete' | 'reveal' | 'restock' | null>(null);
  const [saleErrors, setSaleErrors] = useState<string[]>([]);
  const [finRecv, setFinRecv] = useState(false); // finance company paid its share -> invoice due 0
  const [sendWa, setSendWa] = useState(true); // send the sales bill from the Mobile Fixer number on Sell
  const finPaid = !!m?.sale && m.sale.mode === 'Finance' && m.sale.paidAmount >= m.sale.sellingPrice; // already recorded (can't untick)

  useEffect(() => {
    getMobileOptions().then(setOpts);
    getMobile(id).then(r => {
      setM(r);
      saved.current = r;
      if (r.sale) setSale({ ...NO_SALE, ...r.sale });
      setFinRecv(!r.sale || (r.sale.mode === 'Finance' && r.sale.paidAmount >= r.sale.sellingPrice)); // ticked by default when selling
    });
  }, [id]);

  if (!m) {
    return (
      <View style={s.screen}>
        <BackHeader title="Mobile Details" onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      </View>
    );
  }

  const set = <K extends keyof MobileRecord>(k: K) => (v: MobileRecord[K]) => setM(p => p && { ...p, [k]: v });
  const setBuyer = (k: keyof MobileRecord['buyer']) => (v: string) => setM(p => p && withBuyer(p, k, v, saved.current!));
  const setS = <K extends keyof SellInput>(k: K) => (v: SellInput[K]) => setSale(p => ({ ...p, [k]: v }));
  // Same as Buyer Details: phone contact fills name only when empty; an existing customer fills name and address too.
  const fillSeller = (c: { name: string; phone: string; address?: string }, known = false) =>
    setSale(p => ({ ...p, phone: c.phone, ...(c.name && (known || !p.name.trim()) && { name: c.name }), ...(known && c.address && { address: c.address }) }));
  const setDoc = (k: DocKind) => (file?: MobileRecord['docs'][DocKind]) => setM(p => p && { ...p, docs: { ...p.docs, [k]: file } });
  const models = opts?.brands.find(b => b.name === m.brand)?.models ?? [];
  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      showError(e, kind === 'reveal' ? 'Could not show price' : kind === 'sell' ? 'Could not sell' : kind === 'delete' ? 'Could not delete' : kind === 'restock' ? 'Could not restock' : 'Could not save');
    } finally {
      setBusy(null);
    }
  };

  // Reveal, Update and Delete all need the transaction password first.
  const askPw = (what: typeof pwFor) => {
    setPwFor(what);
    setPassword('');
    setDialog('password');
  };
  const confirmPw = () =>
    run(pwFor, async () => {
      const pw = password;
      const p = await revealBuyingPrice(id, pw); // checks the password on the server (403 when wrong)
      setDialog(null);
      setPassword('');
      if (pwFor === 'reveal') {
        setPrice(p);
      } else if (pwFor === 'update') {
        const { id: _id, sale: _sale, ...patch } = m;
        await updateMobile(id, price === undefined ? patch : { ...patch, buyingPrice: price, password: pw });
        saved.current = m;
        if (m.sale && m.sale.mode === 'Finance' && finRecv && !finPaid) await receiveFinance(m.sale);
        showSuccess('Saved', `${m.brand} ${m.model} details are updated.`);
      } else if (pwFor === 'restock') {
        await restockMobile(id);
        // Back in stock: sale form and its photos cleared, ready to sell again.
        const docs = { ...m.docs };
        SELLER_DOCS.forEach(([k]) => delete docs[k]);
        setM(p => p && { ...p, sale: null, docs });
        setSale(NO_SALE);
        setFinRecv(false);
        showSuccess('Back in stock', `${m.brand} ${m.model} is in stock again and ready to sell.`);
      } else {
        await deleteMobile(id);
        navigation.goBack();
        showSuccess('Mobile deleted', `${m.brand} ${m.model} is removed.`);
      }
    });

  // Records the finance company's payment on the sale invoice (due -> 0, off the Pending list).
  const receiveFinance = async (sold: SellInput) => {
    await markFinanceReceived(id);
    setM(p => p && { ...p, sale: { ...sold, paidAmount: sold.sellingPrice } });
  };

  const sell = () => {
    const bad = validateSale(sale);
    setSaleErrors(bad);
    if (bad.length) return showMissing(bad);
    run('sell', async () => {
      const done = saleToSave(sale);
      const sellerDocs = Object.fromEntries(SELLER_DOCS.map(([k]) => [k, m.docs[k]]).filter(([, f]) => f));
      const { docs, bill } = await sellMobile(id, done, sellerDocs);
      setM(p => p && { ...p, sale: done, docs: { ...p.docs, ...docs } });
      if (done.mode === 'Finance' && finRecv) await receiveFinance(done);
      navigation.goBack();
      const text = `${m.brand} ${m.model} is sold to ${sale.name} for ${inr(sale.sellingPrice)}. It is now removed from stock.`;
      if (bill) saleSaved('Mobile sold', text, { phone: done.phone, customer: done.name, bill, phones: [m], date: done.sellingDate }, sendWa);
      else showSuccess('Mobile sold', text);
    });
  };

  const shown = saleToSave(sale);
  const pending = finPaid ? 0 : Math.max(0, shown.sellingPrice - shown.paidAmount); // 0 once the finance company has paid
  const pendingLabel = sale.mode === 'Finance' ? 'Financed Amount (Pending)' : sale.mode === 'Credit' ? 'Credit (Pending)' : 'Pending Amount';
  const err = (label: string) => saleErrors.includes(label);

  return (
    <View style={s.screen}>
      <BackHeader
        title="Mobile Details"
        onBack={navigation.goBack}
        right={
          <Pressable
            style={s.share}
            hitSlop={8}
            onPress={() => Share.share({ message: `${m.brand} ${m.model} · ${m.memory} · ${m.color}\nIMEI ${m.imei1}` })}>
            <ShareWhite width={20} height={20} />
            <Text style={s.shareText}>Share</Text>
          </Pressable>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Section title="Buyer Details">
            <Select label="Select Product" required value={m.product} options={opts?.products ?? []} onChange={set('product')} icon={<MobileBlue width={19.5} height={24} />} />
            <Row>
              <Select
                label="Brand Name"
                required
                value={m.brand}
                options={opts?.brands.map(b => b.name) ?? []}
                onChange={b => setM(p => p && { ...p, brand: b, model: '' })}
                icon={m.brand === 'Apple' ? <Apple width={19.5} height={24} /> : undefined}
              />
              <Select label="Model Number" required value={m.model} options={models} onChange={set('model')} emptyHint="Choose a brand first" />
            </Row>
            <Field label="IMEI-1" value={m.imei1} onChangeText={t => set('imei1')(digits(t))} keyboardType="number-pad" maxLength={15} right={<ScanButton onScan={set('imei1')} />} />
            <Row>
              <Field label="Serial No." value={m.serial} onChangeText={() => {}} editable={false} placeholder="-" />
              <Select label="Color" value={m.color} options={opts?.colors ?? []} onChange={set('color')} onAdd={addColor} />
            </Row>
            <Row>
              <Select label="Memory" value={m.memory} options={(opts?.memories ?? []).filter(m => !isJunkMemory(m))} onChange={set('memory')} onAdd={addMemory} />
              <Field label="RAM" value={m.ram} onChangeText={set('ram')} placeholder="-" />
            </Row>
            <Row>
              <Field label="Battery Health" value={m.batteryHealth} onChangeText={set('batteryHealth')} placeholder="92%" />
              <Select label="Finance" value={m.finance} options={opts?.finance ?? []} onChange={set('finance')} />
            </Row>
            <Checkbox label="Show in Catalog" value={m.showInCatalog} onChange={set('showInCatalog')} size={16} />
            {m.showInCatalog && (
              <Field label="Catalog Price (shown to customers)" value={m.askingPrice ? String(m.askingPrice) : ''} onChangeText={t => set('askingPrice')(Number(digits(t)) || null)} keyboardType="number-pad" placeholder="₹ asking price" />
            )}
            {m.showInCatalog && <Field label="Price Remarks (shown with the price)" value={m.catalogRemarks} onChangeText={set('catalogRemarks')} maxLength={255} placeholder="e.g. Negotiable, with box" />}
          </Section>

          <Section title="Bill Details">
            <Row>
              <DateField label="Bill Date" value={m.billDate} onChange={set('billDate')} />
              <DateField label="Purchase Date" value={m.purchaseDate} onChange={set('purchaseDate')} />
            </Row>
            <Field label="Used Days" editable={false} value={m.billDate && m.purchaseDate ? `${daysBetween(m.billDate, m.purchaseDate)} days` : '—'} onChangeText={() => {}} />
            <Row gap={20} wrap>
              <Checkbox label="Bill" value={m.hasBill} onChange={set('hasBill')} />
              <Checkbox label="Cable" value={m.hasCable} onChange={set('hasCable')} />
              <Checkbox label="Charger" value={m.hasCharger} onChange={set('hasCharger')} />
              <Checkbox label="Box" value={m.hasBox} onChange={set('hasBox')} />
            </Row>
          </Section>

          <Section title="Buyer Info">
            <View style={s.verifiedRow}>
              <Verified what="Mobile" on={m.verifyMobile} />
              <Verified what="Aadhaar" on={m.verifyAadhaar} />
            </View>
            <Row>
              <Field label="Buyer Name" value={m.buyer.name} onChangeText={setBuyer('name')} />
              <Field label="Buyer Phone" value={m.buyer.phone} onChangeText={t => setBuyer('phone')(digits(t))} keyboardType="phone-pad" maxLength={10} />
            </Row>
            <Field label="Buyer Address" value={m.buyer.address} onChangeText={setBuyer('address')} />
            <View style={{ gap: 6 }}>
              <Field
                label="Buying Price"
                tint
                editable={price !== undefined}
                value={price === undefined ? '••••••' : String(price)}
                onChangeText={t => setPrice(Number(digits(t)))}
                keyboardType="number-pad"
                placeholder="₹ buying price"
                right={
                  <Pressable onPress={() => (price === undefined ? askPw('reveal') : setPrice(undefined))} hitSlop={8} accessibilityLabel="Reveal buying price">
                    <Eye width={20} height={20} />
                  </Pressable>
                }
              />
              {price === undefined && (
                <View style={s.revealRow}>
                  <Text style={s.hint}>Transaction password required</Text>
                  <Pressable onPress={() => askPw('reveal')} hitSlop={8}>
                    <Text style={s.revealLink}>Reveal price</Text>
                  </Pressable>
                </View>
              )}
            </View>
            {/* Repair after buying sits right under the buying price; Total Cost below adds them up. */}
            <Text style={s.subTitle}>Repair After Buying</Text>
            <Field label="Repair details" value={m.repairNote} onChangeText={set('repairNote')} placeholder="e.g. Glass replaced, battery changed" />
            <Field
              label="Repair cost"
              value={m.repairCost ? String(m.repairCost) : ''}
              onChangeText={t => set('repairCost')(Number(digits(t)) || 0)}
              keyboardType="number-pad"
              placeholder="₹ spent on this phone"
            />
            {/* Total cost = buying + repair; hidden like the buying price until revealed. */}
            <Field
              label={m.repairCost ? `Total Cost (buying + repair ${inr(m.repairCost)})` : 'Total Cost'}
              tint
              editable={false}
              value={price === undefined ? '••••••' : inr(finalCost(price, m.repairCost))}
              onChangeText={() => {}}
            />
            <Field label="Buyer Aadhaar" value={m.buyer.aadhaar} onChangeText={t => setBuyer('aadhaar')(digits(t))} keyboardType="number-pad" maxLength={12} />
            <Field label="IMEI-2 / Serial No" value={m.imei2} onChangeText={t => set('imei2')(t.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 20))} maxLength={20} placeholder="Enter second IMEI or serial no." right={<ScanButton onScan={set('imei2')} />} />
            <Select label="In-Charge Person" value={m.inchargePerson} options={(opts?.staff ?? []).filter(s => !isJunkStaff(s))} onChange={set('inchargePerson')} onAdd={addStaff} />
            <Field label="Remarks" value={m.remarks} onChangeText={set('remarks')} multiline />
            <Text style={s.subTitle}>Buyer attachments</Text>
            <Text style={s.hint}>JPG, PNG or PDF · Up to 10 MB per file</Text>
            <View style={s.drop}>
              {BUYER_DOCS.map(([k, label]) => (
                <DocRow key={k} label={label} file={m.docs[k]} onChange={setDoc(k)} />
              ))}
            </View>
          </Section>

          <Section title="Seller Details">
            <Field
              label="Seller Phone"
              error={err('Seller Phone')}
              value={sale.phone}
              onChangeText={t => {
                setS('phone')(digits(t));
                // Known customer: fill the name / address still empty (same as the buyer form).
                knownCustomer(digits(t)).then(c => c && setSale(p => (p.phone !== c.phone ? p : { ...p, name: p.name.trim() ? p.name : c.name, address: p.address.trim() ? p.address : c.address })));
              }}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="10-digit mobile"
              right={
                <View style={s.pickers}>
                  <CustomerButton onPick={p => fillSeller(p, true)} />
                  <ContactButton onPick={c => fillSeller(c)} />
                </View>
              }
            />
            <Field label="Seller Name" error={err('Seller Name')} value={sale.name} onChangeText={setS('name')} placeholder="Enter seller name" />
            <Field label="Seller Address" value={sale.address} onChangeText={setS('address')} placeholder="Enter seller address" />
            <Field label="Seller Aadhaar" value={sale.aadhaar} onChangeText={t => setS('aadhaar')(digits(t))} keyboardType="number-pad" maxLength={12} placeholder="XXXX XXXX XXXX" />
            <Row>
              <DateField label="Selling Date" error={err('Selling Date')} value={sale.sellingDate} onChange={setS('sellingDate')} />
              <Field
                label="Selling Price"
                error={err('Selling Price')}
                value={sale.sellingPrice ? String(sale.sellingPrice) : ''}
                onChangeText={t => setS('sellingPrice')(Number(digits(t)))}
                keyboardType="number-pad"
                placeholder="Enter amount"
              />
            </Row>
            <Select label="Mode of Sale" value={sale.mode} options={[...SALE_MODES]} onChange={v => setS('mode')(v as SaleMode)} />
            <Row>
              {sale.mode === 'Finance' ? (
                <Field
                  label="Down Payment"
                  error={err('Down Payment')}
                  value={sale.downPayment ? String(sale.downPayment) : ''}
                  onChangeText={t => setS('downPayment')(Number(digits(t)))}
                  keyboardType="number-pad"
                  placeholder="Paid by customer"
                />
              ) : (
                <Field
                  label="Paid Amount"
                  error={err('Paid Amount')}
                  value={sale.paidAmount ? String(sale.paidAmount) : ''}
                  onChangeText={t => setS('paidAmount')(Number(digits(t)))}
                  keyboardType="number-pad"
                  placeholder="Enter amount"
                />
              )}
              <Field label={pendingLabel} editable={false} value={sale.sellingPrice ? inr(pending) : '—'} onChangeText={() => {}} />
            </Row>
            {sale.mode !== 'Cash' && !!sale.sellingPrice && (
              <Text style={s.hint}>
                {sale.mode === 'Finance'
                  ? `Customer pays ${inr(shown.paidAmount)} now · ${sale.financeName.trim() || 'Finance company'} pays ${inr(pending)} · Total ${inr(sale.sellingPrice)}`
                  : `Customer pays ${inr(shown.paidAmount)} now · ${inr(pending)} on credit · Total ${inr(sale.sellingPrice)}`}
              </Text>
            )}
            {sale.mode === 'Finance' && (
              <>
                <Row>
                  <Field label="Finance Name" error={err('Finance Name')} value={sale.financeName} onChangeText={setS('financeName')} placeholder="e.g. Bajaj Finance" />
                  <Field label="File No" value={sale.fileNo} onChangeText={setS('fileNo')} placeholder="Finance file no" />
                </Row>
                <Checkbox
                  label={finPaid ? 'Finance amount received' : `Finance amount received${pending ? ` (${inr(pending)})` : ''}`}
                  value={finRecv}
                  onChange={v => !finPaid && setFinRecv(v)}
                  size={16}
                />
                {finRecv && !finPaid && <Text style={s.hint}>{m.sale ? 'Tap Update to mark the invoice fully paid.' : 'The invoice will be saved as fully paid.'}</Text>}
              </>
            )}
            <Select label="In-Charge Person" value={sale.inchargePerson ?? ''} options={(opts?.staff ?? []).filter(s => !isJunkStaff(s))} onChange={setS('inchargePerson')} onAdd={addStaff} />
            <Field label="Remarks" value={sale.remarks} onChangeText={setS('remarks')} placeholder="Add seller remarks" multiline />
            {!m.sale && <Checkbox label="Send bill on WhatsApp (₹1)" value={sendWa} onChange={setSendWa} size={16} />}
            <Text style={s.subTitle}>Seller attachments</Text>
            <Text style={s.hint}>JPG, PNG or PDF · Up to 10 MB per file</Text>
            <View style={s.drop}>
              {SELLER_DOCS.map(([k, label]) => (
                <DocRow key={k} label={label} file={m.docs[k]} onChange={setDoc(k)} />
              ))}
            </View>
          </Section>

        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[s.footer, { paddingBottom: Math.max(bottom, 8) }]}>
        <Button kind="dangerOutline" small title="Delete" onPress={() => setDialog('delete')} />
        {m.sale ? (
          <Button kind="outline" small title="Restock" onPress={() => setDialog('restock')} loading={busy === 'restock'} />
        ) : (
          <Button kind="outline" small title="Sell" onPress={sell} loading={busy === 'sell'} />
        )}
        <Button small title="Update" onPress={() => askPw('update')} loading={busy === 'update'} />
      </View>

      <Dialog
        visible={dialog === 'password'}
        onClose={() => setDialog(null)}
        iconBg="#f4f7ff"
        icon={<LockKeyhole width={24} height={24} />}
        title="Transaction password"
        body={`Enter your transaction password to ${pwFor === 'reveal' ? 'reveal the buying price for' : pwFor === 'update' ? 'save changes to' : pwFor === 'restock' ? 'put back in stock' : 'delete'} this mobile. Not set yet? Set it in Profile > Security.`}>
        <Field
          label="Transaction password"
          value={password}
          onChangeText={setPassword}
          placeholder="Enter password"
          secure={!showPw}
          right={
            <Pressable onPress={() => setShowPw(!showPw)} hitSlop={8} accessibilityLabel={showPw ? 'Hide password' : 'Show password'}>
              <Eye width={20} height={20} />
            </Pressable>
          }
          style={{ flex: 0 }}
        />
        <View style={s.dialogActions}>
          <Button kind="outline" small title="Cancel" onPress={() => setDialog(null)} />
          <Button
            small
            kind={pwFor === 'delete' ? 'danger' : 'primary'}
            title={pwFor === 'reveal' ? 'Reveal price' : pwFor === 'update' ? 'Update' : 'Delete'}
            onPress={confirmPw}
            disabled={!password}
            loading={busy === pwFor}
          />
        </View>
      </Dialog>

      <Dialog
        visible={dialog === 'restock'}
        onClose={() => setDialog(null)}
        iconBg="#f4f7ff"
        icon={<MobileBlue width={20} height={24} />}
        title="Put back in stock?"
        body={`The customer returned this phone? It goes back to stock, ready to sell again. The sale to ${m.sale?.name || 'the customer'} (${inr(m.sale?.sellingPrice || 0)}), its sales bill and payments, and the seller photos are removed.`}>
        <View style={s.dialogActions}>
          <Button kind="outline" small title="Cancel" onPress={() => setDialog(null)} />
          <Button small title="Restock" onPress={() => askPw('restock')} />
        </View>
      </Dialog>

      <Dialog
        visible={dialog === 'delete'}
        onClose={() => setDialog(null)}
        iconBg="#fef2f2"
        icon={<TrashRed width={24} height={24} />}
        title="Delete mobile?"
        body="Permanently delete this mobile record, its buyer and seller details, and all attachments? This cannot be undone.">
        <View style={s.summary}>
          <Text style={s.summaryTitle}>
            {m.brand} {m.model} · {m.memory}
          </Text>
          <Text style={s.hint}>IMEI-1 ending in {m.imei1.slice(-4)}</Text>
        </View>
        <View style={s.dialogActions}>
          <Button kind="outline" small title="Cancel" onPress={() => setDialog(null)} />
          <Button kind="danger" small title="Delete" onPress={() => askPw('delete')} />
        </View>
      </Dialog>
    </View>
  );
}

const s = StyleSheet.create({
  verifiedRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  verified: { fontSize: 13, fontWeight: '600', color: '#dc2626', backgroundColor: '#fef2f2', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  verifiedOn: { color: '#168c50', backgroundColor: '#e7f7ed' },
  pickers: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  share: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4 },
  shareText: { fontSize: 14, color: colors.white },
  hint: { fontSize: 12, color: colors.gray },
  revealRow: { flexDirection: 'row', justifyContent: 'space-between' },
  revealLink: { fontSize: 12, fontWeight: '600', color: colors.primary },
  subTitle: { fontSize: 16, fontWeight: '600', color: '#000', marginBottom: -6 },
  drop: { backgroundColor: '#f4f7ff', borderWidth: 0.5, borderStyle: 'dashed', borderColor: colors.primary, borderRadius: 8, paddingHorizontal: 12 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.white, boxShadow: '0px -4px 12px 0px rgba(0,0,0,0.1)' },
  dialogActions: { flexDirection: 'row', gap: 12 },
  summary: { backgroundColor: '#f4f7ff', borderRadius: 8, padding: 12, gap: 4 },
  summaryTitle: { fontSize: 14, fontWeight: '600', color: '#000' },
});
