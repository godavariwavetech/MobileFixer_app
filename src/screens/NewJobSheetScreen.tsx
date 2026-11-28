import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { Attachment, createCustomer, createJobSheet, sendJobWhatsapp, updateCustomer, Customer, findCustomer, getRepairOptions, JobSheetInput, RepairOptions, getMe } from '../api';
import { Button } from '../components/Button';
import { Checkbox, DateField, Field, pickPhoto, Row, Select } from '../components/form';
import { BackHeader, Sheet, SheetHeader } from '../components/ui';
import { inr } from '../format';
import { isPattern, PatternPad, PatternView } from '../components/pattern';
import { colors } from '../theme';
import { digits } from './AddMobileScreen';
import { VerifyKind, VerifySheet } from '../components/verify';
import { openWhatsApp } from '../whatsapp';
import MobileBlue from '../assets/ic/mobile-blue.svg';
import PhoneGray from '../assets/ic/phone-gray.svg';
import UsersWhite from '../assets/ic/users-white.svg';
import DeviceMobile from '../assets/ic/device-mobile.svg';
import DeviceMobileLg from '../assets/ic/device-mobile-lg.svg';
import ListBlue from '../assets/ic/list-blue.svg';
import ListBlueLg from '../assets/ic/list-blue-lg.svg';
import QrGray from '../assets/ic/qr-gray.svg';
import CameraBlue from '../assets/ic/camera-blue.svg';
import LockGray from '../assets/ic/lock-gray.svg';
import GridPink from '../assets/ic/grid-pink.svg';
import KycPhone from '../assets/ic/kyc-phone.svg';
import KycUser from '../assets/ic/kyc-user.svg';
import KycCard from '../assets/ic/kyc-card.svg';
import AddPhoto from '../assets/ic/add-photo.svg';
import ChatBlue from '../assets/ic/chat-blue.svg';
import UserPlusBlue from '../assets/ic/user-plus-blue.svg';
import UserPlusWhite from '../assets/ic/user-plus-white.svg';
import PersonDark from '../assets/ic/person-dark.svg';
import PhoneDark from '../assets/ic/phone-dark.svg';
import ArrowRightWhite from '../assets/ic/arrow-right-white.svg';
import PlusBlue from '../assets/ic/plus-blue.svg';
import CheckWhite from '../assets/ic/check-white.svg';
import InfoAmber from '../assets/ic/info-amber.svg';
import CloseDark from '../assets/ic/close-dark.svg';
import ShieldBlue from '../assets/ic/shield-blue.svg';
import { SERVER, src } from '../http';

import { showError, showMissing, showSuccess } from '../notify';
type PhotoKey = keyof JobSheetInput['photos'];
const PHOTOS: { key: PhotoKey; label: string; Icon: typeof KycPhone }[] = [
  { key: 'phoneFront', label: 'PHONE FRONT', Icon: KycPhone },
  { key: 'phoneBack', label: 'PHONE BACK', Icon: KycPhone },
  { key: 'idFront', label: 'ID FRONT', Icon: KycUser },
  { key: 'idBack', label: 'ID BACK', Icon: KycCard },
];
// Letter-avatar tints for the brand grid, cycled in order (from Figma).
const TINTS = [
  ['#eaf2ff', '#2f5ddc'],
  ['#f0e9fc', '#7541b3'],
  ['#fff2db', '#975f00'],
  ['#e9f6ef', '#18733e'],
  ['#fdeaf0', '#c2185b'],
];

export type PickedProblem = { name: string; price: string };

export function jobTotals(problems: PickedProblem[], advance: string) {
  const total = problems.reduce((t, p) => t + (Number(p.price) || 0), 0);
  const adv = Number(advance) || 0;
  return { total, advance: adv, pending: total - adv };
}

export function defaultTxMessage(custName: string, devModel: string, probList: PickedProblem[], adv: string, shop: string) {
  const tots = jobTotals(probList, adv);
  const probNames = probList.map(p => p.name).join(', ') || 'General Repair';
  return [
    `Hello ${custName.trim() || 'Customer'},`,
    `Your ${devModel.trim() || 'device'} repair order has been booked at ${shop}.`,
    `Problem: ${probNames}`,
    `Total: ${inr(tots.total)} · Advance: ${inr(tots.advance)} · Balance: ${inr(Math.max(0, tots.pending))}`,
    'Thank you for trusting us with your repair!',
  ].join('\n');
}

// Screen lock choices. "No PIN": many customers hand over the phone without a lock.
export const LOCK_TYPES: { key: JobSheetInput['lockType']; label: string }[] = [
  { key: 'none', label: 'No PIN' },
  { key: 'pin', label: 'Screen Lock (PIN / Password)' },
  { key: 'pattern', label: 'Pattern' },
];

// Labels of what still blocks "Create" (empty = ready).
export function validateJob(v: {
  customer?: Customer | null;
  model: string;
  problems: PickedProblem[];
  advance: string;
  lockType?: JobSheetInput['lockType'];
  lock?: string;
  aadhaar?: string;
}): string[] {
  const bad: string[] = [];
  if (!v.customer) bad.push('Customer');
  if (!v.model.trim()) bad.push('Device Model');
  if (!v.problems.length) bad.push('Problem');
  else if (v.problems.some(p => !(Number(p.price) > 0))) bad.push('Problem price');
  if (v.problems.length && jobTotals(v.problems, v.advance).pending < 0) bad.push('Advance (more than total)');
  if (v.lockType === 'pin' && !v.lock?.trim()) bad.push('Screen Lock PIN');
  if (v.lockType === 'pattern' && !isPattern(v.lock ?? '')) bad.push('Pattern (min 4 dots)');
  if (v.aadhaar && !/^\d{12}$/.test(v.aadhaar)) bad.push('12-digit Aadhaar No');
  return bad;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={s.cardHead}>
        <Text style={s.cardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function IconBtn({ bg, onPress, label, children }: { bg: string; onPress?: () => void; label: string; children: React.ReactNode }) {
  return (
    <Pressable style={[s.iconBtn, { backgroundColor: bg }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      {children}
    </Pressable>
  );
}

export function NewJobSheetScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'NewJobSheet'>) {
  const pre = route.params; // set when converting an enquiry
  const { bottom } = useSafeAreaInsets();
  const modelRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [opts, setOpts] = useState<RepairOptions>();
  const [shopTitle, setShopTitle] = useState('our shop');

  const [phone, setPhone] = useState(pre?.phone ?? '');
  const [aadhaar, setAadhaar] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(); // undefined = not looked up, null = not found
  const [looking, setLooking] = useState(false);
  const [verifyMobile, setVerifyMobile] = useState(false);
  const [verifyAadhaar, setVerifyAadhaar] = useState(false);
  const [verifying, setVerifying] = useState<VerifyKind | null>(null);

  // `editId` set = editing the found customer, else adding a new one.
  const [newCustomer, setNewCustomer] = useState({ open: false, name: '', type: 'Normal', saving: false, editId: '' });

  const [product, setProduct] = useState('Mobile');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState(pre?.model ?? '');
  const [brandSheet, setBrandSheet] = useState(false);

  const [problems, setProblems] = useState<PickedProblem[]>(pre?.problem ? [{ name: pre.problem, price: pre.price ? String(pre.price) : '' }] : []);
  const [problemSheet, setProblemSheet] = useState(false);
  const [customProblems, setCustomProblems] = useState<string[]>([]);
  const [newProblem, setNewProblem] = useState<string | null>(null); // null = dialog closed

  const [advance, setAdvance] = useState('');
  const [deliveryDate, setDeliveryDate] = useState<string | null>(null);
  const [imei, setImei] = useState('');
  const [lockType, setLockType] = useState<JobSheetInput['lockType']>('none');
  const [lock, setLock] = useState('');
  const [drawing, setDrawing] = useState(false);
  const [warranty, setWarranty] = useState('No Warranty');
  const [assignTo, setAssignTo] = useState('');
  const [accessories, setAccessories] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<JobSheetInput['photos']>({});

  const [sendTxMessage, setSendTxMessage] = useState(true);
  const [sendWaApi, setSendWaApi] = useState(false); // job sheet from the Mobile Fixer WhatsApp number (₹1 from m wallet)
  const [txMessage, setTxMessage] = useState('');
  const [customizedMsg, setCustomizedMsg] = useState(false);

  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getRepairOptions().then(o => {
      setOpts(o);
      setAssignTo(o.assignees[0]);
    });
    getMe().then(u => u?.shopName && setShopTitle(u.shopName)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!customizedMsg) {
      setTxMessage(defaultTxMessage(customer?.name || newCustomer.name, model, problems, advance, shopTitle));
    }
  }, [customer, newCustomer.name, model, problems, advance, shopTitle, customizedMsg]);

  // Look the customer up as soon as a full number is typed.
  useEffect(() => {
    if (phone.length !== 10) return setCustomer(undefined);
    let live = true;
    setLooking(true);
    findCustomer(phone)
      .then(c => live && setCustomer(c))
      .finally(() => live && setLooking(false));
    return () => {
      live = false;
    };
  }, [phone]);

  const totals = jobTotals(problems, advance);
  const bad = validateJob({ customer, model, problems, advance, lockType, lock, aadhaar });
  const err = (label: string) => showErrors && bad.includes(label);
  const picked = (name: string) => problems.some(p => p.name === name);
  const toggleProblem = (name: string) =>
    setProblems(ps => (ps.some(p => p.name === name) ? ps.filter(p => p.name !== name) : [...ps, { name, price: '' }]));
  const allProblems = [...(opts?.problems ?? []), ...customProblems.map(name => ({ name, emoji: '🛠️' }))];

  const toggleVerify = (kind: VerifyKind) => (on: boolean) => {
    if (!on) {
      if (kind === 'mobile') setVerifyMobile(false);
      else setVerifyAadhaar(false);
      return;
    }
    if (kind === 'mobile') {
      if (!/^[6-9]\d{9}$/.test(phone)) return showMissing(['Customer 10-digit Phone Number']);
    }
    if (kind === 'aadhaar') {
      const miss = [
        !customer?.name?.trim() && !newCustomer.name?.trim() && 'Customer Name',
        !/^[6-9]\d{9}$/.test(phone) && 'Customer Phone Number',
        !/^\d{12}$/.test(aadhaar) && '12-digit Aadhaar No',
      ].filter(Boolean) as string[];
      if (miss.length) return showMissing(miss);
    }
    setVerifying(kind);
  };

  const onVerified = (prefill: { name: string; address: string }) => {
    const kind = verifying!;
    setVerifying(null);
    if (kind === 'mobile') {
      setVerifyMobile(true);
      showSuccess('Mobile verified', `+91 ${phone} is verified.`);
    } else {
      setVerifyAadhaar(true);
      if (prefill.name && customer) {
        setCustomer(c => (c ? { ...c, name: c.name || prefill.name } : c));
      }
      showSuccess('Aadhaar verified', `Aadhaar ending ${aadhaar.slice(-4)} is verified.`);
    }
  };

  const saveCustomer = async () => {
    setNewCustomer(c => ({ ...c, saving: true }));
    try {
      const input = { name: newCustomer.name.trim(), type: newCustomer.type };
      const c = newCustomer.editId ? await updateCustomer(newCustomer.editId, input) : await createCustomer({ ...input, phone });
      setCustomer(c);
      setNewCustomer({ open: false, name: '', type: 'Normal', saving: false, editId: '' });
      showSuccess(newCustomer.editId ? 'Customer updated' : 'Customer added', `${c.name} is saved.`);
    } catch (e: any) {
      showError(e, 'Could not add customer');
      setNewCustomer(c => ({ ...c, saving: false }));
    }
  };

  const create = async () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    setSaving(true);
    try {
      const fullNotes = [
        notes.trim(),
        aadhaar ? `Aadhaar: ${aadhaar} (${verifyAadhaar ? 'Verified' : 'Unverified'})` : '',
        verifyMobile ? 'Mobile: Verified' : '',
      ]
        .filter(Boolean)
        .join('\n');

      const job = await createJobSheet({
        customerId: customer!.id,
        product,
        brand,
        model: model.trim(),
        problems: problems.map(p => ({ name: p.name, price: Number(p.price) })),
        advance: totals.advance,
        deliveryDate,
        imeiOrSerial: imei,
        lockType,
        screenLock: lockType === 'none' ? '' : lock,
        warranty,
        assignTo,
        accessories,
        notes: fullNotes,
        photos,
        sendWhatsApp: sendTxMessage,
        enquiryId: pre?.enquiryId,
      });
      navigation.navigate('Main', { screen: 'Repairs' });
      showSuccess('Job sheet created', `${job.number} for ${job.customer} is saved.`);
      if (sendWaApi)
        sendJobWhatsapp(job.id)
          .then(r => showSuccess('Job sheet sent on WhatsApp', `${job.number} sent to the customer. ₹${r.price} taken from your m wallet (balance ₹${r.balance}).`))
          .catch(e => showError(e, 'WhatsApp not sent'));

      if (sendTxMessage && phone.length === 10) {
        // The link exists only once the job is saved, so it is added after the (editable) message.
        const finalMsg = `${txMessage || defaultTxMessage(customer!.name, model, problems, advance, shopTitle)}\n\nTrack your repair: ${SERVER}${job.trackUrl}`;
        openWhatsApp(phone, finalMsg);
      }
    } catch (e: any) {
      showError(e, 'Could not create job sheet');
    } finally {
      setSaving(false);
    }
  };

  if (!opts) {
    return (
      <View style={s.screen}>
        <BackHeader title="New Job Sheet" onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={s.screen}>
      <BackHeader title="New Job Sheet" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Card title="SELECT CUSTOMER">
            <Field
              label="Customer"
              required
              error={err('Customer')}
              tint={customer === null}
              value={phone}
              onChangeText={t => {
                setPhone(digits(t));
                setVerifyMobile(false);
              }}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="Search or add customer number"
              left={<PhoneGray width={19.5} height={24} />}
              right={
                looking ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  // ponytail: no contact picker yet (needs react-native-contacts); this button just re-runs the lookup.
                  <IconBtn bg="#18733e" label="Find customer" onPress={() => phone.length === 10 && findCustomer(phone).then(setCustomer)}>
                    <UsersWhite width={18} height={18} />
                  </IconBtn>
                )
              }
            />
            {phone.length > 0 && phone.length < 10 && (
              <Text style={s.hint}>Enter all 10 digits to search ({phone.length}/10)</Text>
            )}
            {customer && (
              <View style={s.found}>
                <Text style={[s.foundText, { flex: 1 }]}>✓ {customer.name}</Text>
                <Text style={s.foundType}>{customer.type}</Text>
                <Pressable onPress={() => setNewCustomer({ open: true, name: customer.name, type: customer.type, saving: false, editId: customer.id })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Edit customer">
                  <Text style={s.foundEdit}>Edit</Text>
                </Pressable>
              </View>
            )}
            {customer === null && (
              <View style={s.notFound}>
                <Text style={s.notFoundText}>No customer found in your database</Text>
                <Pressable style={s.addNew} onPress={() => setNewCustomer(c => ({ ...c, open: true, editId: '' }))} accessibilityRole="button">
                  <UserPlusWhite width={16} height={16} />
                  <Text style={s.addNewText}>Add New</Text>
                </Pressable>
              </View>
            )}
            <Field
              label="Aadhaar No (Optional)"
              error={err('12-digit Aadhaar No')}
              value={aadhaar}
              onChangeText={t => {
                setAadhaar(digits(t));
                setVerifyAadhaar(false);
              }}
              keyboardType="number-pad"
              maxLength={12}
              placeholder="12-digit Aadhaar number"
            />
            <Row gap={16} wrap>
              <Checkbox
                label={verifyMobile ? 'Mobile Verified ✓' : 'Verify Mobile'}
                value={verifyMobile}
                onChange={toggleVerify('mobile')}
              />
              <Checkbox
                label={verifyAadhaar ? 'Aadhaar Verified ✓' : 'Verify Aadhaar'}
                value={verifyAadhaar}
                onChange={toggleVerify('aadhaar')}
              />
              <Checkbox label="WhatsApp job sheet (₹1)" value={sendWaApi} onChange={setSendWaApi} />
            </Row>
          </Card>

          <Card title="DEVICE DETAILS">
            <Select label="Select Product" required value={product} options={['Mobile', 'Tablet', 'Laptop', 'Other']} onChange={setProduct} icon={<MobileBlue width={19.5} height={24} />} />
            <View style={{ gap: 8 }}>
              <Text style={s.label}>
                Device Model <Text style={{ color: 'red' }}>*</Text>
              </Text>
              <View style={[s.box, err('Device Model') && { borderColor: '#dc2626' }]}>
                <TextInput
                  ref={modelRef}
                  style={s.input}
                  value={model}
                  onChangeText={setModel}
                  placeholder="Enter model (e.g. iPhone 15)"
                  placeholderTextColor="#9b97a3"
                  accessibilityLabel="Device Model"
                />
                <IconBtn bg={colors.blueTint} label="Choose brand" onPress={() => setBrandSheet(true)}>
                  <DeviceMobile width={18} height={18} />
                </IconBtn>
              </View>
            </View>

            {problems.map(p => (
              <View key={p.name} style={s.problemRow}>
                <Text style={s.problemName} numberOfLines={1}>
                  {p.name}
                </Text>
                <View style={[s.priceBox, showErrors && !(Number(p.price) > 0) && { borderColor: '#dc2626' }]}>
                  <Text style={s.rupee}>₹</Text>
                  <TextInput
                    style={s.priceInput}
                    value={p.price}
                    onChangeText={t => setProblems(ps => ps.map(x => (x.name === p.name ? { ...x, price: digits(t) } : x)))}
                    keyboardType="number-pad"
                    placeholder="Price"
                    placeholderTextColor="#9b97a3"
                    accessibilityLabel={`${p.name} price`}
                  />
                </View>
                <Pressable onPress={() => toggleProblem(p.name)} hitSlop={8} accessibilityLabel={`Remove ${p.name}`}>
                  <Text style={s.remove}>✕</Text>
                </Pressable>
              </View>
            ))}
            <Pressable style={[s.problemBtn, err('Problem') && { borderColor: '#dc2626' }]} onPress={() => setProblemSheet(true)} accessibilityRole="button">
              <ListBlue width={18} height={18} />
              <Text style={s.problemBtnText}>{problems.length ? 'ADD / CHANGE PROBLEMS' : 'SELECT PROBLEM WITH PRICE'}</Text>
            </Pressable>
          </Card>

          <View style={s.cost}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={[s.costLabel, { color: '#a9aabd' }]}>TOTAL REPAIR COST</Text>
                <Text style={[s.costValue, totals.total > 0 && { color: colors.white }]}>{totals.total ? inr(totals.total) : '0'}</Text>
              </View>
              <View style={s.costDivider} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={[s.costLabel, { color: '#41d585' }]}>ADVANCE RECEIVED</Text>
                <TextInput
                  style={[s.costValue, s.costInput, err('Advance (more than total)') && { color: '#ff6b6b' }]}
                  value={advance}
                  onChangeText={t => setAdvance(digits(t))}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor="#5b5e78"
                  accessibilityLabel="Advance received"
                />
              </View>
            </View>
            <View style={{ height: 1, backgroundColor: '#2a2c42' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: '#c9cad8' }}>Pending Balance</Text>
              <Text style={{ fontSize: 22, fontWeight: '700', color: totals.pending < 0 ? '#ff6b6b' : '#5b8dff' }}>{inr(Math.max(0, totals.pending))}</Text>
            </View>
          </View>

          <Card title="REPAIR DETAILS">
            <DateField label="Estimated Delivery Date (Optional)" value={deliveryDate} onChange={setDeliveryDate} future />
            {/* ponytail: camera / pattern buttons are decorative until a scanner and pattern-lock pad are added. */}
            <Field
              label="IMEI / Serial (Optional)"
              value={imei}
              onChangeText={setImei}
              placeholder="IMEI / Serial (Optional)"
              left={<QrGray width={19.5} height={24} />}
              right={
                <View style={[s.iconBtn, { backgroundColor: colors.blueTint }]}>
                  <CameraBlue width={18} height={18} />
                </View>
              }
            />
            <Select
              label="Screen Lock"
              value={LOCK_TYPES.find(t => t.key === lockType)!.label}
              options={LOCK_TYPES.map(t => t.label)}
              onChange={label => {
                setLockType(LOCK_TYPES.find(t => t.label === label)!.key);
                setLock('');
              }}
              icon={<LockGray width={19.5} height={24} />}
            />
            {lockType === 'pin' && (
              <Field label="PIN / Password" required error={err('Screen Lock PIN')} value={lock} onChangeText={setLock} placeholder="Enter the customer's PIN or password" left={<LockGray width={19.5} height={24} />} />
            )}
            {lockType === 'pattern' && (
              <Pressable style={[s.patternRow, err('Pattern (min 4 dots)') && { borderColor: '#dc2626' }]} onPress={() => setDrawing(true)} accessibilityRole="button" accessibilityLabel="Draw pattern">
                {isPattern(lock) ? <PatternView value={lock} size={84} /> : <GridPink width={28} height={28} />}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.patternTitle}>{isPattern(lock) ? 'Pattern saved' : 'Draw the pattern'}</Text>
                  <Text style={s.patternHint}>{isPattern(lock) ? 'Tap to draw again' : "Ask the customer to draw it, or draw it as they show you"}</Text>
                </View>
              </Pressable>
            )}
            <Row>
              <Select label="Warranty" value={warranty} options={opts.warranty} onChange={setWarranty} />
              <Select label="Assign To" value={assignTo} options={opts.assignees} onChange={setAssignTo} />
            </Row>
          </Card>

          <Card title="ACCESSORIES RECEIVED">
            <View style={s.chips}>
              {opts.accessories.map(a => {
                const on = accessories.includes(a);
                return (
                  <Pressable
                    key={a}
                    style={[s.chip, on && s.chipOn]}
                    onPress={() => setAccessories(xs => (on ? xs.filter(x => x !== a) : [...xs, a]))}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}>
                    <Text style={[s.chipText, on && { color: colors.white }]}>{a}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <Card title="ADDITIONAL DETAILS / FAULT HISTORY">
            <TextInput
              style={s.textarea}
              value={notes}
              onChangeText={setNotes}
              placeholder="Additional Details / Fault History"
              placeholderTextColor="#9b97a3"
              multiline
              textAlignVertical="top"
              accessibilityLabel="Additional details"
            />
          </Card>

          <Card title="KYC & PHOTOS (OPTIONAL)">
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {PHOTOS.map(({ key, label, Icon }) => {
                const file: Attachment | undefined = photos[key];
                return (
                  <Pressable
                    key={key}
                    style={s.photo}
                    accessibilityRole="button"
                    accessibilityLabel={`${label} photo`}
                    onPress={() =>
                      file
                        ? setPhotos(p => ({ ...p, [key]: undefined }))
                        : pickPhoto(label.charAt(0) + label.slice(1).toLowerCase())
                            .then(f => f && setPhotos(p => ({ ...p, [key]: f })))
                            .catch(e => showError(e, 'Could not add photo'))
                    }>
                    {file?.type?.startsWith('image/') ? (
                      <Image source={src(file.uri)} style={[StyleSheet.absoluteFill, { borderRadius: 13 }]} />
                    ) : (
                      <>
                        <Icon width={26} height={26} />
                        <Text style={s.photoLabel}>{label}</Text>
                      </>
                    )}
                    <View style={s.photoBadge}>{file ? <Text style={{ fontSize: 10, color: colors.gray }}>✕</Text> : <AddPhoto width={12} height={12} />}</View>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <Card title="TRANSACTION MESSAGE">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={s.waIcon}>
                <ChatBlue width={22} height={22} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.refInk }}>Send Transaction Message</Text>
                <Text style={{ fontSize: 12, color: '#8a8794' }}>Send booking confirmation message</Text>
              </View>
              <Switch
                value={sendTxMessage}
                onValueChange={setSendTxMessage}
                trackColor={{ true: colors.primary }}
                accessibilityLabel="Send transaction message"
              />
            </View>
            {sendTxMessage && (
              <View style={{ gap: 6, marginTop: 10 }}>
                <Field
                  label="Transaction Message Box"
                  value={txMessage}
                  onChangeText={t => {
                    setTxMessage(t);
                    setCustomizedMsg(true);
                  }}
                  multiline
                  placeholder="Booking transaction message..."
                  style={{ flex: 0 }}
                />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={s.hint}>Message will be sent to +91 {phone || 'customer'}</Text>
                  {customizedMsg && (
                    <Pressable
                      onPress={() => {
                        setCustomizedMsg(false);
                        setTxMessage(defaultTxMessage(customer?.name || newCustomer.name, model, problems, advance, shopTitle));
                      }}
                      hitSlop={6}>
                      <Text style={{ fontSize: 12, color: colors.primary, fontWeight: '600' }}>Reset to Default</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}
          </Card>

        </ScrollView>
      </KeyboardAvoidingView>

      <VerifySheet
        kind={verifying ?? 'mobile'}
        value={verifying === 'aadhaar' ? aadhaar : phone}
        customer={{ name: customer?.name || newCustomer.name || 'Customer', phone }}
        visible={!!verifying}
        purpose="your repair order"
        onClose={() => setVerifying(null)}
        onVerified={onVerified}
        onTopUp={() => {
          setVerifying(null);
          navigation.navigate('MWallet');
        }}
      />

      <View style={[s.footer, { paddingBottom: Math.max(bottom, 12) }]}>
        <Pressable
          style={[
            s.shield,
            (verifyMobile || verifyAadhaar) && { backgroundColor: '#e7f7ed', borderColor: '#b7e4c7' },
          ]}
          onPress={() => {
            if (verifyMobile && verifyAadhaar) {
              showSuccess('Customer Verified', 'Both Mobile and Aadhaar are verified.');
            } else if (!verifyMobile) {
              toggleVerify('mobile')(true);
            } else {
              toggleVerify('aadhaar')(true);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Verify customer">
          <ShieldBlue width={22} height={22} />
        </Pressable>
        <Button title="CREATE NEW JOB SHEET" onPress={create} loading={saving} style={{ flex: 1, height: 46, borderRadius: 14 }} />
      </View>

      {/* Add Customer */}
      <Sheet visible={newCustomer.open} onClose={() => setNewCustomer(c => ({ ...c, open: false }))}>
        <SheetHeader icon={<UserPlusBlue width={22} height={22} />} title={newCustomer.editId ? 'Edit Customer' : 'Add Customer'} />
        <Field label="Full Name" value={newCustomer.name} onChangeText={name => setNewCustomer(c => ({ ...c, name }))} placeholder="Full Name" left={<PersonDark width={19.5} height={24} />} style={{ flex: 0 }} />
        <Field label="Phone Number" value={phone} editable={!newCustomer.editId} onChangeText={t => setPhone(digits(t))} keyboardType="phone-pad" maxLength={10} left={<PhoneDark width={19.5} height={24} />} style={{ flex: 0 }} />
        <Select label="Customer Type" value={newCustomer.type} options={opts.customerTypes} onChange={type => setNewCustomer(c => ({ ...c, type }))} style={{ flex: 0 }} />
        <Pressable
          style={[s.sheetBtn, (!newCustomer.name.trim() || phone.length !== 10) && { opacity: 0.5 }]}
          disabled={!newCustomer.name.trim() || phone.length !== 10 || newCustomer.saving}
          onPress={saveCustomer}
          accessibilityRole="button">
          {newCustomer.saving ? <ActivityIndicator color={colors.white} /> : <ArrowRightWhite width={18} height={18} />}
          <Text style={s.sheetBtnText}>SAVE & CONTINUE</Text>
        </Pressable>
      </Sheet>

      {/* Select Mobile Brand */}
      <Sheet visible={brandSheet} onClose={() => setBrandSheet(false)}>
        <SheetHeader
          icon={<DeviceMobileLg width={22} height={22} />}
          title="Select Mobile Brand"
          right={
            <Pressable onPress={() => setBrandSheet(false)} hitSlop={12} accessibilityLabel="Close">
              <CloseDark width={24} height={24} />
            </Pressable>
          }
        />
        <ScrollView contentContainerStyle={s.brandGrid}>
          {opts.brands.map((b, i) => {
            const [bg, fg] = TINTS[i % TINTS.length];
            return (
              <Pressable
                key={b}
                style={[s.brand, b === brand && { borderColor: colors.primary }]}
                onPress={() => {
                  setBrand(b);
                  if (!model.trim() || model.trim() === brand) setModel(`${b} `);
                  setBrandSheet(false);
                  setTimeout(() => modelRef.current?.focus(), 300);
                }}
                accessibilityRole="button">
                <View style={[s.brandLogo, { backgroundColor: bg }]}>
                  <Text style={[s.brandLetter, { color: fg }]}>{b[0].toUpperCase()}</Text>
                </View>
                <Text style={s.brandName} numberOfLines={1}>
                  {b}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>

      {/* Select Problems (+ Add New Problem dialog on top) */}
      <Sheet visible={problemSheet} onClose={() => setProblemSheet(false)} style={{ height: '80%' }}>
        <SheetHeader
          icon={<ListBlueLg width={22} height={22} />}
          title="Select Problems"
          right={
            <Pressable style={s.pill} onPress={() => setNewProblem('')} accessibilityRole="button">
              <PlusBlue width={18} height={18} />
              <Text style={s.pillText}>Add New</Text>
            </Pressable>
          }
        />
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 10 }}>
          {allProblems.map(p => {
            const on = picked(p.name);
            return (
              <Pressable
                key={p.name}
                style={[s.problem, on && s.problemOn]}
                onPress={() => toggleProblem(p.name)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}>
                <Text style={{ fontSize: 22 }}>{p.emoji}</Text>
                <Text style={s.problemText}>{p.name}</Text>
                {on && (
                  <View style={s.check}>
                    <CheckWhite width={14} height={14} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable style={s.sheetBtn} onPress={() => setProblemSheet(false)} accessibilityRole="button">
          <CheckWhite width={18} height={18} />
          <Text style={s.sheetBtnText}>DONE{problems.length ? ` (${problems.length})` : ''}</Text>
        </Pressable>

        <Modal visible={newProblem !== null} transparent animationType="fade" onRequestClose={() => setNewProblem(null)}>
          <View style={s.dialogScrim}>
            <View style={s.dialog}>
              <Text style={s.dialogTitle}>Add New Problem</Text>
              <TextInput
                style={[s.box, s.input, { paddingHorizontal: 12 }]}
                value={newProblem ?? ''}
                onChangeText={setNewProblem}
                placeholder="E.g. Glass Change"
                placeholderTextColor="#9b97a3"
                autoFocus
                accessibilityLabel="Problem name"
              />
              {/* ponytail: kept in memory for this screen only; persist with AsyncStorage or POST /problems if they must survive. */}
              <View style={s.warn}>
                <InfoAmber width={18} height={18} />
                <Text style={s.warnText}>This is a custom problem. It is saved locally and will be deleted if you log out or uninstall the app.</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Pressable style={[s.round, { borderWidth: 1, borderColor: '#de2424' }]} onPress={() => setNewProblem(null)} accessibilityRole="button">
                  <Text style={{ fontSize: 15, fontWeight: '500', color: '#ff0004' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[s.round, { backgroundColor: colors.primary }, !newProblem?.trim() && { opacity: 0.5 }]}
                  disabled={!newProblem?.trim()}
                  onPress={() => {
                    const name = (newProblem ?? '').trim();
                    if (!allProblems.some(p => p.name.toLowerCase() === name.toLowerCase())) setCustomProblems(c => [...c, name]);
                    if (!picked(name)) toggleProblem(name);
                    setNewProblem(null);
                  }}
                  accessibilityRole="button">
                  <Text style={{ fontSize: 15, fontWeight: '700', color: colors.white }}>Add & Select</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </Sheet>
      <Sheet visible={drawing} onClose={() => setDrawing(false)} style={{ gap: 14 }}>
        <SheetHeader icon={<GridPink width={20} height={20} />} title="Draw the screen pattern" />
        <Text style={s.patternHint}>Drag across the dots in the same order as the customer's phone. At least 4 dots.</Text>
        <PatternPad value={lock} onChange={setLock} />
        <Row>
          <Button kind="outline" small title="Clear" onPress={() => setLock('')} />
          <Button small title="Save Pattern" disabled={!isPattern(lock)} onPress={() => setDrawing(false)} />
        </Row>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  patternRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#d4d4d4', backgroundColor: colors.white },
  patternTitle: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  patternHint: { fontSize: 12, color: colors.gray },
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  card: { backgroundColor: colors.white, borderRadius: 12, padding: 12, gap: 16 },
  cardHead: { borderBottomWidth: 1, borderBottomColor: 'rgba(47,93,220,0.4)', paddingBottom: 10 },
  cardTitle: { fontSize: 14, fontWeight: '700', letterSpacing: 0.3, color: colors.refInk },
  label: { fontSize: 12, color: colors.muted },
  box: { minHeight: 46, borderRadius: 8, borderWidth: 1, borderColor: '#d4d4d4', backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 7 },
  input: { flex: 1, fontSize: 14, fontWeight: '500', color: '#000', paddingVertical: 12 },
  iconBtn: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  found: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#e9f6ef', borderRadius: 12, padding: 12 },
  foundText: { fontSize: 14, fontWeight: '600', color: '#18733e' },
  foundType: { fontSize: 12, color: '#18733e' },
  foundEdit: { fontSize: 13, fontWeight: '700', color: colors.primary, marginLeft: 12 },
  notFound: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff0f2', borderWidth: 1, borderColor: '#f0b4bd', borderRadius: 12, padding: 14 },
  notFoundText: { flex: 1, fontSize: 13, fontWeight: '500', color: '#bc2740' },
  addNew: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#bc2740', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  addNewText: { fontSize: 13, fontWeight: '700', color: colors.white },
  problemBtn: { height: 46, borderRadius: 12, borderWidth: 1, borderColor: '#9cc0f2', backgroundColor: colors.blueTint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  problemBtnText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  problemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  problemName: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.refInk },
  priceBox: { width: 120, height: 40, borderRadius: 8, borderWidth: 1, borderColor: '#d4d4d4', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 4 },
  rupee: { fontSize: 14, color: colors.gray },
  priceInput: { flex: 1, fontSize: 14, fontWeight: '600', color: '#000', padding: 0 },
  remove: { fontSize: 16, color: colors.gray, paddingHorizontal: 4 },
  cost: { backgroundColor: '#101124', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 18, gap: 16 },
  costLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  costValue: { fontSize: 28, fontWeight: '700', color: '#5b5e78' },
  costInput: { padding: 0, color: colors.white },
  costDivider: { width: 1, height: 52, backgroundColor: '#2a2c42' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#d4d4d4', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '500', color: colors.refInk },
  textarea: { height: 96, borderRadius: 8, borderWidth: 1, borderColor: '#d4d4d4', padding: 12, fontSize: 14, color: '#000' },
  photo: { flex: 1, height: 80, borderRadius: 14, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
  photoLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 0.2, color: '#8a8794' },
  photoBadge: { position: 'absolute', top: 3, right: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#eef0f5', alignItems: 'center', justifyContent: 'center' },
  waIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#eaf0fb', alignItems: 'center', justifyContent: 'center' },
  error: { color: '#dc2626', fontSize: 13, textAlign: 'center' },
  footer: { backgroundColor: colors.white, paddingHorizontal: 16, paddingTop: 12, flexDirection: 'row', gap: 12 },
  shield: { width: 46, height: 46, borderRadius: 14, borderWidth: 1, borderColor: colors.primary, backgroundColor: '#f4f7ff', alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 12, color: colors.gray, marginTop: -8 },
  sheetBtn: { height: 50, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sheetBtnText: { fontSize: 15, fontWeight: '700', color: colors.white },
  brandGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, paddingBottom: 8 },
  brand: { width: '23.5%', height: 88, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: '#f5f6fa', alignItems: 'center', justifyContent: 'center', gap: 8 },
  brandLogo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { fontSize: 16, fontWeight: '700' },
  brandName: { fontSize: 12, fontWeight: '700', color: colors.refInk },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.blueTint, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  pillText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  problem: { height: 56, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  problemOn: { borderColor: colors.primary, backgroundColor: '#f4f7ff' },
  problemText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.refInk },
  check: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  dialogScrim: { flex: 1, backgroundColor: 'rgba(16,24,40,0.5)', justifyContent: 'center', padding: 16 },
  dialog: { backgroundColor: colors.white, borderRadius: 24, padding: 16, gap: 16, boxShadow: '0px 8px 12px 0px rgba(0,0,0,0.18)' },
  dialogTitle: { fontSize: 18, fontWeight: '700', color: colors.refInk },
  warn: { flexDirection: 'row', gap: 10, backgroundColor: '#fff2db', borderWidth: 1, borderColor: '#f3cf8a', borderRadius: 12, padding: 12 },
  warnText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#975f00' },
  round: { flex: 1, height: 46, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
