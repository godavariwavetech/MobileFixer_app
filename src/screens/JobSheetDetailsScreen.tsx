import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import {
  Attachment,
  cancelJob,
  getJob,
  getMe,
  JobDetail,
  receiveJobPayment,
  updateJobSheet,
} from '../api';
import { Badge, RoundHeader, Sheet, SheetHeader, STATUS } from '../components/ui';
import { Button } from '../components/Button';
import { DateField, Field } from '../components/form';
import { isPattern, PatternPad, PatternView } from '../components/pattern';
import { RepairPrintSheet } from '../components/RepairPrintSheet';
import { fmtDate, inr, time, when } from '../format';
import { SERVER, src } from '../http';
import { showError, showSuccess } from '../notify';
import { openWhatsApp } from '../whatsapp';
import { colors } from '../theme';
import Call from '../assets/ic/o-call.svg';
import WhatsApp from '../assets/ic/o-whatsapp.svg';
import CancelIc from '../assets/ic/o-cancel.svg';
import Wrench from '../assets/tech/wrench.svg';
import CheckWhite from '../assets/tech/check-white.svg';
import GridPink from '../assets/ic/grid-pink.svg';

type Props = NativeStackScreenProps<RootStack, 'JobSheetDetails'>;

const balance = (j: { amount: number; advance: number; discount?: number }) => Math.max(0, j.amount - j.advance - (j.discount || 0));
const shopName = async () => (await getMe().catch(() => null))?.shopName || 'our shop';

export function JobSheetDetailsScreen({ navigation, route }: Props) {
  const { jobId } = route.params;
  const { bottom } = useSafeAreaInsets();
  const [job, setJob] = useState<JobDetail>();
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState<JobDetail | null>(null);
  const [paying, setPaying] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payDiscount, setPayDiscount] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Edit job sheet state
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editModel, setEditModel] = useState('');
  const [editImei, setEditImei] = useState('');
  const [editProblems, setEditProblems] = useState<{ name: string; price: string }[]>([]);
  const [editAdvance, setEditAdvance] = useState('');
  const [editDeliveryDate, setEditDeliveryDate] = useState<string | null>(null);
  const [editPriority, setEditPriority] = useState<'normal' | 'urgent'>('normal');
  const [editLockType, setEditLockType] = useState<'none' | 'pin' | 'pattern'>('none');
  const [editLock, setEditLock] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [newProbName, setNewProbName] = useState('');
  const [newProbPrice, setNewProbPrice] = useState('');
  const [drawing, setDrawing] = useState(false);

  const load = useCallback(() => {
    getJob(jobId)
      .then(j => {
        setJob({
          ...j,
          createdAt: j.createdAt ?? '',
          problems: j.problems ?? [],
          advance: j.advance ?? 0,
          photo: j.photo ?? null,
          photos: j.photos ?? [],
          notes: j.notes ?? '',
          imeiSerial: j.imeiSerial ?? '',
        });
      })
      .catch(e => showError(e, 'Could not load job sheet details'))
      .finally(() => setLoading(false));
  }, [jobId]);

  useFocusEffect(load);

  const whatsapp = async () => {
    if (!job) return;
    openWhatsApp(
      job.customerPhone,
      [
        `Hello ${job.customer},`,
        `Your ${job.device} repair at ${await shopName()} (Job #${job.number})`,
        `Status: ${STATUS[job.status].label}`,
        `Total: ${inr(job.amount)} · Paid: ${inr(job.advance)} · Balance: ${inr(balance(job))}`,
        `Track your repair: ${SERVER}${job.trackUrl}`,
      ].join('\n'),
    );
  };

  const cancel = () => {
    if (!job) return;
    Alert.alert('Cancel repair?', `Job #${job.number} for ${job.customer} will move to Cancelled.`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel repair',
        style: 'destructive',
        onPress: () =>
          cancelJob(job.id)
            .then(() => {
              showSuccess('Repair cancelled', `Job #${job.number} has been cancelled.`);
              load();
            })
            .catch(e => showError(e, 'Could not cancel')),
      },
    ]);
  };

  const savePayment = async () => {
    if (!job) return;
    setSavingPay(true);
    try {
      const updated = await receiveJobPayment(job.id, Number(payAmount), Number(payDiscount));
      setJob(j => (j ? { ...j, advance: updated.advance, discount: updated.discount } : j));
      setPaying(false);
      showSuccess('Payment received', `${inr(Number(payAmount))} received${Number(payDiscount) ? ` + ${inr(Number(payDiscount))} discount` : ''} for Job #${job.number}.`);
    } catch (e) {
      showError(e, 'Could not save payment');
    } finally {
      setSavingPay(false);
    }
  };

  const openEdit = () => {
    if (!job) return;
    setEditModel(job.device || '');
    setEditImei(job.imeiSerial || '');
    setEditProblems(
      job.problems && job.problems.length > 0
        ? job.problems.map(p => ({ name: p.name, price: String(p.price) }))
        : job.problem
        ? [{ name: job.problem, price: String(job.amount) }]
        : [],
    );
    setEditAdvance(String(job.advance || 0));
    setEditDeliveryDate(job.dueAt || null);
    setEditPriority(job.priority === 'urgent' ? 'urgent' : 'normal');
    setEditLockType((job.lockType as 'none' | 'pin' | 'pattern') || 'none');
    setEditLock(job.screenLock || '');
    setEditNotes(job.notes || '');
    setNewProbName('');
    setNewProbPrice('');
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!job) return;
    const trimmedModel = editModel.trim();
    if (!trimmedModel) {
      showError(new Error('Device model is required'), 'Validation error');
      return;
    }
    if (!editProblems.length) {
      showError(new Error('Please add at least one problem'), 'Validation error');
      return;
    }
    if (editProblems.some(p => !p.name.trim())) {
      showError(new Error('Problem name cannot be empty'), 'Validation error');
      return;
    }
    const totalAmount = editProblems.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
    const advanceNum = Number(editAdvance) || 0;
    if (advanceNum > totalAmount) {
      showError(new Error('Advance cannot be greater than total repair cost'), 'Validation error');
      return;
    }
    if (editLockType === 'pin' && !editLock.trim()) {
      showError(new Error('Please enter customer PIN / password'), 'Validation error');
      return;
    }
    if (editLockType === 'pattern' && !isPattern(editLock)) {
      showError(new Error('Pattern must connect at least 4 dots'), 'Validation error');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateJobSheet(job.id, {
        model: trimmedModel,
        problems: editProblems.map(p => ({ name: p.name.trim(), price: Number(p.price) || 0 })),
        advance: advanceNum,
        deliveryDate: editDeliveryDate || null,
        imeiOrSerial: editImei.trim(),
        lockType: editLockType,
        screenLock: editLockType === 'none' ? '' : editLock,
        priority: editPriority,
        notes: editNotes.trim(),
      });
      setJob(prev => ({
        ...updated,
        createdAt: updated.createdAt ?? (prev?.createdAt || ''),
        problems: updated.problems ?? [],
        advance: updated.advance ?? 0,
        photo: updated.photo ?? null,
        photos: updated.photos ?? (prev?.photos || []),
        notes: updated.notes ?? '',
        imeiSerial: updated.imeiSerial ?? '',
      }));
      setEditing(false);
      showSuccess('Job Sheet Updated', `Job #${job.number} details have been updated.`);
    } catch (e: any) {
      showError(e, 'Could not update job sheet');
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading || !job) {
    return (
      <View style={s.screen}>
        <RoundHeader title="Job Sheet Details" onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      </View>
    );
  }

  const bal = balance(job);
  const allPhotos: Attachment[] = [
    ...(job.photo ? [{ name: 'Intake Photo', uri: job.photo.uri, type: 'image/jpeg' }] : []),
    ...(job.photos ?? []),
  ];

  const editTotal = editProblems.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
  const editBal = Math.max(0, editTotal - (Number(editAdvance) || 0));

  return (
    <View style={s.screen}>
      <RoundHeader
        title={`Job #${job.number}`}
        onBack={navigation.goBack}
        right={
          <Pressable
            style={s.headerEditBtn}
            onPress={openEdit}
            accessibilityRole="button"
            accessibilityLabel="Edit job sheet">
            <Text style={s.headerEditBtnText}>Edit</Text>
          </Pressable>
        }
      />

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: Math.max(bottom, 24) + 80 }]} keyboardShouldPersistTaps="handled">
        {/* Top Overview Card */}
        <View style={s.card}>
          <View style={s.headerRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.deviceTitle}>📱 {job.device}</Text>
              <Text style={s.subText}>
                {job.createdAt ? `Booked on ${fmtDate(job.createdAt)} · ${time(job.createdAt)}` : ''}
              </Text>
            </View>
            <Badge {...STATUS[job.status]} />
          </View>
          <View style={s.divider} />
          <View style={s.metaGrid}>
            <View style={s.metaCell}>
              <Text style={s.metaLabel}>JOB NO.</Text>
              <Text style={s.metaVal}>#{job.number}</Text>
            </View>
            <View style={s.metaCell}>
              <Text style={s.metaLabel}>PRIORITY</Text>
              <Text style={[s.metaVal, job.priority === 'urgent' && { color: colors.danger }]}>
                {job.priority === 'urgent' ? '🚨 Urgent' : 'Normal'}
              </Text>
            </View>
            <View style={s.metaCell}>
              <Text style={s.metaLabel}>EXPECTED DELIVERY</Text>
              <Text style={s.metaVal}>{job.dueAt ? fmtDate(job.dueAt) : 'Not specified'}</Text>
            </View>
            {!!job.imeiSerial && (
              <View style={s.metaCell}>
                <Text style={s.metaLabel}>IMEI / SERIAL</Text>
                <Text style={s.metaVal}>{job.imeiSerial}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Customer Card */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>CUSTOMER DETAILS</Text>
          <View style={s.customerRow}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.customerName}>{job.customer}</Text>
              <Text style={s.customerPhone}>+91 {job.customerPhone}</Text>
            </View>
            <View style={s.contactBtns}>
              <Pressable
                style={[s.iconBtn, { backgroundColor: '#eaf2ff' }]}
                onPress={() => Linking.openURL(`tel:${job.customerPhone}`)}
                accessibilityRole="button"
                accessibilityLabel="Call customer">
                <Call width={20} height={20} />
              </Pressable>
              <Pressable
                style={[s.iconBtn, { backgroundColor: '#e7f7ed' }]}
                onPress={whatsapp}
                accessibilityRole="button"
                accessibilityLabel="Send message on WhatsApp">
                <WhatsApp width={20} height={20} />
              </Pressable>
            </View>
          </View>
        </View>

        {/* Problems & Billing Card */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>PROBLEMS & CHARGES</Text>
          <View style={{ gap: 8 }}>
            {(job.problems.length ? job.problems : [{ name: job.problem, price: job.amount }]).map((p, idx) => (
              <View key={idx} style={s.problemRow}>
                <Text style={s.problemName}>• {p.name}</Text>
                <Text style={s.problemPrice}>{inr(p.price)}</Text>
              </View>
            ))}
          </View>
          <View style={s.divider} />
          <View style={s.financeSummary}>
            <View style={s.financeRow}>
              <Text style={s.financeLabel}>Total Amount</Text>
              <Text style={s.financeVal}>{inr(job.amount)}</Text>
            </View>
            <View style={s.financeRow}>
              <Text style={s.financeLabel}>Paid / Advance</Text>
              <Text style={[s.financeVal, { color: '#168c50' }]}>{inr(job.advance)}</Text>
            </View>
            <View style={[s.financeRow, { marginTop: 4 }]}>
              <Text style={[s.financeLabel, { fontWeight: '700', color: colors.refInk }]}>Balance Due</Text>
              <Text style={[s.financeVal, { fontWeight: '800', color: bal > 0 ? '#e8590c' : '#168c50' }]}>
                {inr(bal)}
              </Text>
            </View>
          </View>
          {bal > 0 && job.status !== 'cancelled' && (
            <Pressable
              style={s.addPayBtn}
              onPress={() => {
                setPayAmount(String(bal));
                setPayDiscount('');
                setPaying(true);
              }}
              accessibilityRole="button">
              <Text style={s.addPayText}>+ Record Payment ({inr(bal)} due)</Text>
            </Pressable>
          )}
        </View>

        {/* Device Lock Card (if PIN or Pattern) */}
        {job.lockType && job.lockType !== 'none' && (
          <View style={s.card}>
            <Text style={s.sectionTitle}>DEVICE SCREEN LOCK</Text>
            {job.lockType === 'pattern' ? (
              <View style={s.patternBox}>
                <PatternView value={job.screenLock} size={110} />
                <Text style={s.patternHint}>Follow numbers 1 to 9 in order</Text>
              </View>
            ) : (
              <View style={s.pinBox}>
                <Text style={s.pinLabel}>PIN Code:</Text>
                <Text style={s.pinVal}>{job.screenLock}</Text>
              </View>
            )}
          </View>
        )}

        {/* Assigned Technician Card */}
        <View style={s.card}>
          <Text style={s.sectionTitle}>ASSIGNED TECHNICIAN</Text>
          <View style={s.techRow}>
            <View style={s.wrenchBox}>
              <Wrench width={22} height={22} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.techName}>{job.technicianName || 'Not Assigned'}</Text>
              <Text style={s.subText}>
                {job.technicianName ? 'Responsible for this repair' : 'Assign to an active technician'}
              </Text>
            </View>
            <Button
              kind="outline"
              small
              title={job.technicianName ? 'Reassign' : 'Assign'}
              onPress={() => navigation.navigate('AssignJob', { jobId: job.id, technicianId: job.technicianId ?? undefined })}
            />
          </View>
        </View>

        {/* Photos / Attachments */}
        {allPhotos.length > 0 && (
          <View style={s.card}>
            <Text style={s.sectionTitle}>DEVICE & REPAIR PHOTOS ({allPhotos.length})</Text>
            <View style={s.photoGrid}>
              {allPhotos.map((p, idx) => (
                <Pressable key={idx} style={s.photoThumb} onPress={() => setPreviewPhoto(p.uri)}>
                  <Image source={src(p.uri)} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  <View style={s.photoTag}>
                    <Text style={s.photoTagText}>{p.name}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Additional Notes Card */}
        {!!job.notes && (
          <View style={s.card}>
            <Text style={s.sectionTitle}>ADDITIONAL NOTES</Text>
            <Text style={s.notesText}>{job.notes}</Text>
          </View>
        )}

        {/* Progress History */}
        {job.progress && job.progress.length > 0 && (
          <View style={s.card}>
            <Text style={s.sectionTitle}>REPAIR TIMELINE</Text>
            <View style={{ gap: 12, marginTop: 4 }}>
              {job.progress.map((pr, idx) => (
                <View key={idx} style={s.timelineRow}>
                  <View style={s.timelineDot}>
                    <CheckWhite width={12} height={12} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={s.timelineHeader}>
                      <Text style={s.timelineStep}>{pr.step.toUpperCase().replace('_', ' ')}</Text>
                      <Text style={s.timelineTime}>{when(pr.at)}</Text>
                    </View>
                    {!!pr.note && <Text style={s.timelineNote}>{pr.note}</Text>}
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Floating Bottom Action Bar */}
      <View style={[s.bottomBar, { paddingBottom: Math.max(bottom, 12) }]}>
        <View style={{ flexDirection: 'row', gap: 8, flex: 1 }}>
          <Button
            kind="outline"
            title="Edit"
            onPress={openEdit}
            style={{ flex: 1 }}
          />
          <Button
            kind="outline"
            title="Print / Slip"
            onPress={() => setPrinting(job)}
            style={{ flex: 1.1 }}
          />
          <Button
            title="Update Status"
            onPress={() => navigation.navigate('UpdateJobStatus', { jobId: job.id })}
            style={{ flex: 1.3 }}
          />
        </View>
        {(job.status === 'pending' || job.status === 'ready') && (
          <Pressable onPress={cancel} style={s.cancelLink} hitSlop={8}>
            <CancelIc width={16} height={16} />
            <Text style={s.cancelLinkText}>Cancel repair</Text>
          </Pressable>
        )}
      </View>

      <RepairPrintSheet job={printing} onClose={() => setPrinting(null)} />

      {/* Receive Payment Modal */}
      <Modal visible={paying} transparent animationType="fade" onRequestClose={() => setPaying(false)}>
        <Pressable style={s.modalScrim} onPress={() => setPaying(false)}>
          <Pressable style={s.modalBox} onPress={e => e.stopPropagation()}>
            <Text style={s.modalTitle}>Receive Payment</Text>
            <Text style={s.modalSub}>
              Job #{job.number} · {job.customer}
            </Text>
            <Text style={s.modalDue}>Balance due: {inr(bal)}</Text>
            <Field
              label="Amount received"
              value={payAmount}
              onChangeText={t => setPayAmount(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              placeholder="₹ amount"
            />
            <Field label="Discount" value={payDiscount} onChangeText={t => setPayDiscount(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="₹ 0" />
            {Number(payAmount) + Number(payDiscount) > 0 && (
              <Text style={s.modalSub}>Balance after this: {inr(Math.max(0, bal - Number(payAmount) - Number(payDiscount)))}</Text>
            )}
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
              <Button kind="outline" small title="Cancel" onPress={() => setPaying(false)} style={{ flex: 1 }} />
              <Button
                small
                title="Save Payment"
                onPress={savePayment}
                loading={savingPay}
                disabled={!(Number(payAmount) + Number(payDiscount) > 0) || Number(payAmount) + Number(payDiscount) > bal}
                style={{ flex: 1 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Photo Preview Modal */}
      <Modal visible={!!previewPhoto} transparent animationType="fade" onRequestClose={() => setPreviewPhoto(null)}>
        <Pressable style={s.modalScrim} onPress={() => setPreviewPhoto(null)}>
          {previewPhoto && (
            <Image source={src(previewPhoto)} style={s.fullImg} resizeMode="contain" />
          )}
        </Pressable>
      </Modal>

      {/* Edit Job Sheet Modal */}
      <Modal visible={editing} animationType="slide" onRequestClose={() => setEditing(false)}>
        <View style={s.screen}>
          <RoundHeader
            title={`Edit Job #${job.number}`}
            onBack={() => setEditing(false)}
            right={
              <Pressable
                style={[s.headerEditBtn, savingEdit && { opacity: 0.6 }]}
                onPress={saveEdit}
                disabled={savingEdit}
                accessibilityRole="button"
                accessibilityLabel="Save job sheet changes">
                <Text style={s.headerEditBtnText}>{savingEdit ? 'Saving...' : 'Save'}</Text>
              </Pressable>
            }
          />
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView
              contentContainerStyle={[s.body, { paddingBottom: Math.max(bottom, 24) + 80 }]}
              keyboardShouldPersistTaps="handled">
              {/* Device Information Card */}
              <View style={s.card}>
                <Text style={s.sectionTitle}>DEVICE DETAILS</Text>
                <Field
                  label="Device Model"
                  required
                  value={editModel}
                  onChangeText={setEditModel}
                  placeholder="e.g. iPhone 15, Samsung Galaxy S23"
                />
                <Field
                  label="IMEI / Serial Number (Optional)"
                  value={editImei}
                  onChangeText={setEditImei}
                  placeholder="IMEI or serial number"
                />
              </View>

              {/* Problems & Pricing Card */}
              <View style={s.card}>
                <Text style={s.sectionTitle}>PROBLEMS & CHARGES</Text>
                {editProblems.map((p, idx) => (
                  <View key={idx} style={s.editProbRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.editProbName} numberOfLines={2}>
                        • {p.name}
                      </Text>
                    </View>
                    <View style={s.priceBox}>
                      <Text style={s.rupee}>₹</Text>
                      <TextInput
                        style={s.priceInput}
                        value={p.price}
                        onChangeText={t => {
                          const clean = t.replace(/\D/g, '');
                          setEditProblems(prev =>
                            prev.map((item, i) => (i === idx ? { ...item, price: clean } : item)),
                          );
                        }}
                        keyboardType="number-pad"
                        placeholder="0"
                        placeholderTextColor="#9b97a3"
                        accessibilityLabel={`${p.name} price`}
                      />
                    </View>
                    <Pressable
                      onPress={() => {
                        setEditProblems(prev => prev.filter((_, i) => i !== idx));
                      }}
                      hitSlop={8}
                      style={s.removeBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${p.name}`}>
                      <Text style={s.removeText}>✕</Text>
                    </Pressable>
                  </View>
                ))}

                {/* Add another problem inline */}
                <View style={s.addProbContainer}>
                  <Text style={s.subLabel}>Add Problem</Text>
                  <View style={s.addProbRow}>
                    <TextInput
                      style={[s.inputBase, { flex: 1.6 }]}
                      value={newProbName}
                      onChangeText={setNewProbName}
                      placeholder="Problem name (e.g. Display)"
                      placeholderTextColor="#9b97a3"
                    />
                    <View style={[s.priceBox, { flex: 1 }]}>
                      <Text style={s.rupee}>₹</Text>
                      <TextInput
                        style={s.priceInput}
                        value={newProbPrice}
                        onChangeText={t => setNewProbPrice(t.replace(/\D/g, ''))}
                        keyboardType="number-pad"
                        placeholder="Price"
                        placeholderTextColor="#9b97a3"
                      />
                    </View>
                    <Pressable
                      style={[
                        s.addProbBtn,
                        (!newProbName.trim() || !newProbPrice) && { opacity: 0.5 },
                      ]}
                      disabled={!newProbName.trim() || !newProbPrice}
                      onPress={() => {
                        if (!newProbName.trim()) return;
                        setEditProblems(prev => [
                          ...prev,
                          { name: newProbName.trim(), price: newProbPrice || '0' },
                        ]);
                        setNewProbName('');
                        setNewProbPrice('');
                      }}>
                      <Text style={s.addProbBtnText}>+ Add</Text>
                    </Pressable>
                  </View>
                </View>

                {/* Cost calculation summary */}
                <View style={s.divider} />
                <View style={s.financeSummary}>
                  <View style={s.financeRow}>
                    <Text style={s.financeLabel}>Total Repair Cost</Text>
                    <Text style={[s.financeVal, { fontWeight: '700' }]}>{inr(editTotal)}</Text>
                  </View>
                  <View style={s.financeRow}>
                    <Text style={s.financeLabel}>Advance Received</Text>
                    <View style={[s.priceBox, { width: 110, height: 36 }]}>
                      <Text style={s.rupee}>₹</Text>
                      <TextInput
                        style={s.priceInput}
                        value={editAdvance}
                        onChangeText={t => setEditAdvance(t.replace(/\D/g, ''))}
                        keyboardType="number-pad"
                        placeholder="0"
                        placeholderTextColor="#9b97a3"
                        accessibilityLabel="Advance received"
                      />
                    </View>
                  </View>
                  <View style={[s.financeRow, { marginTop: 4 }]}>
                    <Text style={[s.financeLabel, { fontWeight: '700', color: colors.refInk }]}>
                      Balance Due
                    </Text>
                    <Text
                      style={[
                        s.financeVal,
                        {
                          fontWeight: '800',
                          color: editBal > 0 ? '#e8590c' : '#168c50',
                        },
                      ]}>
                      {inr(editBal)}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Repair & Delivery Details Card */}
              <View style={s.card}>
                <Text style={s.sectionTitle}>DELIVERY & PRIORITY</Text>
                <DateField
                  label="Estimated Delivery Date (Optional)"
                  value={editDeliveryDate}
                  onChange={setEditDeliveryDate}
                  future
                />
                <View style={{ gap: 6, marginTop: 4 }}>
                  <Text style={s.subLabel}>Priority</Text>
                  <View style={s.segRow}>
                    <Pressable
                      style={[s.segBtn, editPriority === 'normal' && s.segBtnOn]}
                      onPress={() => setEditPriority('normal')}>
                      <Text style={[s.segBtnText, editPriority === 'normal' && s.segBtnTextOn]}>
                        Normal
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[s.segBtn, editPriority === 'urgent' && s.segBtnUrgentOn]}
                      onPress={() => setEditPriority('urgent')}>
                      <Text
                        style={[s.segBtnText, editPriority === 'urgent' && s.segBtnUrgentTextOn]}>
                        🚨 Urgent
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Screen Lock Card */}
              <View style={s.card}>
                <Text style={s.sectionTitle}>SCREEN LOCK</Text>
                <View style={s.segRow}>
                  {(
                    [
                      { key: 'none', label: 'No Lock' },
                      { key: 'pin', label: 'PIN / Password' },
                      { key: 'pattern', label: 'Pattern' },
                    ] as const
                  ).map(opt => (
                    <Pressable
                      key={opt.key}
                      style={[s.segBtn, editLockType === opt.key && s.segBtnOn]}
                      onPress={() => {
                        setEditLockType(opt.key);
                        if (opt.key === 'none') setEditLock('');
                      }}>
                      <Text style={[s.segBtnText, editLockType === opt.key && s.segBtnTextOn]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {editLockType === 'pin' && (
                  <Field
                    label="PIN / Password"
                    value={editLock}
                    onChangeText={setEditLock}
                    placeholder="Enter customer's PIN / password"
                  />
                )}

                {editLockType === 'pattern' && (
                  <Pressable
                    style={s.patternDrawBtn}
                    onPress={() => setDrawing(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Draw pattern">
                    {isPattern(editLock) ? (
                      <PatternView value={editLock} size={84} />
                    ) : (
                      <GridPink width={28} height={28} />
                    )}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.patternDrawTitle}>
                        {isPattern(editLock) ? 'Pattern saved ✓' : 'Tap to draw pattern'}
                      </Text>
                      <Text style={s.patternDrawHint}>
                        {isPattern(editLock)
                          ? 'Tap to redraw pattern'
                          : 'Draw at least 4 connecting dots'}
                      </Text>
                    </View>
                  </Pressable>
                )}
              </View>

              {/* Additional Notes Card */}
              <View style={s.card}>
                <Text style={s.sectionTitle}>ADDITIONAL NOTES / FAULT HISTORY</Text>
                <TextInput
                  style={s.textarea}
                  value={editNotes}
                  onChangeText={setEditNotes}
                  placeholder="Fault history, condition notes, or customer instructions..."
                  placeholderTextColor="#9b97a3"
                  multiline
                  textAlignVertical="top"
                />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>

          {/* Edit Modal Bottom Action Bar */}
          <View style={[s.bottomBar, { paddingBottom: Math.max(bottom, 12) }]}>
            <View style={{ flexDirection: 'row', gap: 10, flex: 1 }}>
              <Button
                kind="outline"
                title="Cancel"
                onPress={() => setEditing(false)}
                style={{ flex: 1 }}
              />
              <Button
                title={savingEdit ? 'Saving...' : 'Save Changes'}
                loading={savingEdit}
                onPress={saveEdit}
                style={{ flex: 1.5 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Pattern Pad Drawing Sheet */}
      <Sheet visible={drawing} onClose={() => setDrawing(false)} style={{ gap: 14 }}>
        <SheetHeader icon={<GridPink width={20} height={20} />} title="Draw Screen Pattern" />
        <Text style={s.patternHint}>Drag across dots in order. At least 4 dots.</Text>
        <PatternPad value={editLock} onChange={setEditLock} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="outline" small title="Clear" onPress={() => setEditLock('')} style={{ flex: 1 }} />
          <Button
            small
            title="Save Pattern"
            disabled={!isPattern(editLock)}
            onPress={() => setDrawing(false)}
            style={{ flex: 1 }}
          />
        </View>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 14 },
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.line },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  deviceTitle: { fontSize: 18, fontWeight: '800', color: colors.refInk },
  subText: { fontSize: 12, color: colors.gray },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: 4 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  metaCell: { minWidth: 90, gap: 2 },
  metaLabel: { fontSize: 10, fontWeight: '700', color: colors.gray, letterSpacing: 0.5 },
  metaVal: { fontSize: 13, fontWeight: '700', color: colors.refInk },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: colors.gray, letterSpacing: 0.6 },
  customerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  customerName: { fontSize: 16, fontWeight: '700', color: colors.refInk },
  customerPhone: { fontSize: 14, fontWeight: '500', color: colors.gray },
  contactBtns: { flexDirection: 'row', gap: 10 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  problemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  problemName: { fontSize: 14, color: colors.refInk, fontWeight: '500' },
  problemPrice: { fontSize: 14, color: colors.refInk, fontWeight: '600' },
  financeSummary: { gap: 6, backgroundColor: '#f8fafc', padding: 12, borderRadius: 10 },
  financeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  financeLabel: { fontSize: 13, color: colors.gray },
  financeVal: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  addPayBtn: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#e7f7ed', borderWidth: 1, borderColor: '#b7e4c7', borderRadius: 10, paddingVertical: 10 },
  addPayText: { fontSize: 14, fontWeight: '700', color: '#168c50' },
  patternBox: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  patternHint: { fontSize: 12, color: colors.gray, fontStyle: 'italic' },
  pinBox: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#f4f7ff', padding: 12, borderRadius: 8 },
  pinLabel: { fontSize: 14, fontWeight: '600', color: colors.gray },
  pinVal: { fontSize: 18, fontWeight: '800', color: colors.primary, letterSpacing: 2 },
  techRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrenchBox: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  techName: { fontSize: 15, fontWeight: '700', color: colors.refInk },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoThumb: { width: 80, height: 80, borderRadius: 10, overflow: 'hidden', backgroundColor: '#f0f2f5' },
  photoTag: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.6)', paddingVertical: 2, paddingHorizontal: 4 },
  photoTagText: { fontSize: 9, color: colors.white, textAlign: 'center', fontWeight: '600' },
  timelineRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  timelineDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  timelineHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timelineStep: { fontSize: 13, fontWeight: '700', color: colors.refInk },
  timelineTime: { fontSize: 11, color: colors.gray },
  timelineNote: { fontSize: 12, color: colors.gray, marginTop: 2 },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: colors.white, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line, gap: 8 },
  cancelLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 2 },
  cancelLinkText: { fontSize: 12, fontWeight: '600', color: colors.danger },
  modalScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalBox: { width: '100%', maxWidth: 360, backgroundColor: colors.white, borderRadius: 16, padding: 20, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.refInk },
  modalSub: { fontSize: 13, color: colors.gray },
  modalDue: { fontSize: 14, fontWeight: '700', color: '#e8590c', marginBottom: 4 },
  fullImg: { width: '90%', height: '80%' },

  // Edit-specific styles
  headerEditBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEditBtnText: { fontSize: 13, fontWeight: '700', color: colors.white },
  notesText: { fontSize: 14, color: colors.refInk, lineHeight: 20 },
  editProbRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  editProbName: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    backgroundColor: colors.white,
    paddingHorizontal: 8,
    height: 40,
  },
  rupee: { fontSize: 14, fontWeight: '700', color: colors.gray, marginRight: 2 },
  priceInput: { fontSize: 14, fontWeight: '700', color: colors.refInk, paddingVertical: 0, minWidth: 50 },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { fontSize: 13, fontWeight: '700', color: '#dc2626' },
  addProbContainer: {
    marginTop: 6,
    gap: 8,
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  subLabel: { fontSize: 12, fontWeight: '700', color: colors.gray },
  addProbRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputBase: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 14,
    color: colors.refInk,
  },
  addProbBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addProbBtnText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  segBtnText: { fontSize: 13, fontWeight: '600', color: colors.gray },
  segBtnTextOn: { color: colors.white, fontWeight: '700' },
  segBtnUrgentOn: { backgroundColor: colors.danger, borderColor: colors.danger },
  segBtnUrgentTextOn: { color: colors.white, fontWeight: '700' },
  patternDrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: '#faf5ff',
  },
  patternDrawTitle: { fontSize: 14, fontWeight: '700', color: colors.refInk },
  patternDrawHint: { fontSize: 12, color: colors.gray },
  textarea: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: colors.refInk,
    minHeight: 80,
    backgroundColor: colors.white,
  },
});
