import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import {
  assignJob,
  Attachment,
  createTechnician,
  getJob,
  getTechnician,
  getMyTechnician,
  getTechnicians,
  getUnassignedJob,
  JobDetail,
  JobSheet,
  logout,
  PROGRESS_STEPS,
  ProgressStep,
  TECH_ROLES,
  TECH_SKILLS,
  Technician,
  TechStatus,
  updateJobProgress,
} from '../api';
import { Button } from '../components/Button';
import { MediaPickerModal, pickFile, Select } from '../components/form';
import { Avatar, Badge, RoundBtn, RoundHeader, Segment, STATUS } from '../components/ui';
import { due, when } from '../format';
import { colors } from '../theme';
import { digits } from './AddMobileScreen';
import Search from '../assets/chat/search.svg';
import Chev from '../assets/chat/chev.svg';
import PlusWhite from '../assets/tech/plus-white.svg';
import PhoneWhite from '../assets/tech/phone-white.svg';
import PhoneBlue from '../assets/tech/phone-blue.svg';
import MsgBlue from '../assets/tech/msg-blue.svg';
import Device from '../assets/tech/device.svg';
import Wrench from '../assets/tech/wrench.svg';
import Clock from '../assets/tech/clock.svg';
import CheckWhite from '../assets/tech/check-white.svg';
import Camera from '../assets/tech/camera.svg';
import UserIcon from '../assets/tech/user.svg';
import PlusBlue from '../assets/chat/attach.svg';
import { src } from '../http';

import { showError, showMissing, showSuccess } from '../notify';
import { PatternView } from '../components/pattern';
import { AppLockSection } from './LockScreens';
const LINE = '#e3eaf8';
const TECH_BADGE: Record<TechStatus, { label: string; bg: string; fg: string }> = {
  available: { label: 'Available', bg: '#e7f6ec', fg: '#168c50' },
  busy: { label: 'Busy', bg: '#fdf2e1', fg: '#b54708' },
  off: { label: 'Off duty', bg: '#f1f2f5', fg: '#6b7280' },
};
const jobsLabel = (t: Technician) => (t.status === 'off' ? '—' : `${t.activeJobs} active job${t.activeJobs === 1 ? '' : 's'}`);

function Stat({ value, label, color = colors.refInk }: { value: string | number; label: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, { color }]}>{value}</Text>
      <Text style={s.small}>{label}</Text>
    </View>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return <View style={[s.footer, { paddingBottom: Math.max(bottom, 12) }]}>{children}</View>;
}

function JobRow({ job, onPress, first }: { job: JobSheet; onPress: () => void; first?: boolean }) {
  const st = STATUS[job.status];
  return (
    <Pressable style={[s.jobRow, !first && s.divider]} onPress={onPress} accessibilityRole="button">
      <View style={s.jobIcon}>
        <Device width={18} height={18} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.name14} numberOfLines={1}>{`${job.number} · ${job.device}`}</Text>
        <Text style={s.small} numberOfLines={1}>
          {job.problem}
          {job.dueAt && job.status !== 'ready' ? ` · ${due(job.dueAt)}` : ''}
        </Text>
      </View>
      <Badge {...st} />
    </Pressable>
  );
}

// ---------- 1 · List ----------

type Filter = 'all' | 'available' | 'busy';

export function TechniciansScreen({ navigation }: NativeStackScreenProps<RootStack, 'Technicians'>) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getTechnicians>>>();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');

  useFocusEffect(
    useCallback(() => {
      getTechnicians().then(setData);
    }, []),
  );

  const needle = q.trim().toLowerCase();
  const shown = (data?.technicians ?? []).filter(
    t => (filter === 'all' || t.status === filter) && (!needle || t.name.toLowerCase().includes(needle) || t.skills.some(k => k.toLowerCase().includes(needle))),
  );

  return (
    <View style={s.screen}>
      <RoundHeader title="Technicians" onBack={navigation.goBack}>
        <View style={s.search}>
          <Search width={20} height={20} />
          <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Search technicians" placeholderTextColor="#9ca3af" returnKeyType="search" />
        </View>
      </RoundHeader>
      {!data ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.stats}>
            <Stat value={data.summary.total} label="Technicians" />
            <Stat value={data.summary.available} label="Available" color="#168c50" />
            <Stat value={data.summary.activeJobs} label="Active jobs" color={colors.primary} />
          </View>
          <Segment<Filter>
            items={[{ key: 'all', label: 'All' }, { key: 'available', label: 'Available' }, { key: 'busy', label: 'Busy' }]}
            value={filter}
            onChange={setFilter}
          />
          <View style={s.card}>
            {shown.length === 0 && <Text style={s.empty}>No technicians found.</Text>}
            {shown.map((t, i) => (
              <Pressable key={t.id} style={[s.techRow, i > 0 && s.divider]} onPress={() => navigation.navigate('TechnicianDetails', { id: t.id })}>
                {t.photo ? <Image source={src(t.photo.uri)} style={s.photo46} /> : <Avatar name={t.name} color={t.color} size={46} />}
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.name15}>{t.name}</Text>
                  <Text style={s.small} numberOfLines={1}>
                    {t.skills.slice(0, 2).join(' · ')}
                  </Text>
                  <Text style={s.jobs}>{jobsLabel(t)}</Text>
                </View>
                <Badge {...TECH_BADGE[t.status]} />
                <Chev width={18} height={18} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
      <Footer>
        <Pressable style={s.primary} onPress={() => navigation.navigate('AddTechnician')} accessibilityRole="button">
          <PlusWhite width={20} height={20} />
          <Text style={s.primaryText}>Add Technician</Text>
        </Pressable>
      </Footer>
    </View>
  );
}

// ---------- 2 · Details ----------

export function TechnicianDetailsScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'TechnicianDetails'>) {
  return <TechnicianDetailsContent navigation={navigation} id={route.params.id} />;
}

export function TechnicianDetailsContent({ navigation, id, self = false }: { navigation: Pick<NativeStackNavigationProp<RootStack>, 'navigate' | 'goBack' | 'reset'>; id?: string; self?: boolean }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getTechnician>>>();
  const [finding, setFinding] = useState(false);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    (self ? getMyTechnician() : getTechnician(id!)).then(setData).catch(e => { setFailed(true); showError(e, 'Could not load technician'); });
  }, [id, self]);
  useFocusEffect(load);

  const t = data?.technician;
  const call = () => t && Linking.openURL(`tel:${t.phone}`);

  // "Assign New Job" picks the oldest unassigned open job and opens the assign screen with this technician preselected.
  const assignNew = async () => {
    if (self || !id) return;
    setFinding(true);
    setNote('');
    try {
      const job = await getUnassignedJob();
      if (job) navigation.navigate('AssignJob', { jobId: job.id, technicianId: id });
      else setNote('No unassigned jobs right now — create one from Repairs → New Job Sheet.');
    } finally {
      setFinding(false);
    }
  };

  const signOut = async () => {
    setLeaving(true);
    try { await logout(); navigation.reset({ index: 0, routes: [{ name: 'Login' }] }); }
    catch (e) { showError(e, 'Could not log out'); }
    finally { setLeaving(false); }
  };

  return (
    <View style={s.screen}>
      <RoundHeader
        title={self ? 'My Profile' : 'Technician'}
        onBack={navigation.goBack}
        right={
          !self && <RoundBtn label="Call" onPress={call}>
            <PhoneWhite width={22} height={22} />
          </RoundBtn>
        }
      />
      {failed ? (
        <View style={s.body}><Button title="Retry" onPress={load} /></View>
      ) : !t || !data ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={[s.body, { gap: 12 }]}>
          <View style={[s.card, s.profile]}>
            {t.photo ? <Image source={src(t.photo.uri)} style={s.photo76} /> : <Avatar name={t.name} color={t.color} size={76} />}
            <Text style={s.bigName}>{t.name}</Text>
            <Text style={[s.small, { fontSize: 13 }]}>{`${t.role} · Since ${t.since}`}</Text>
            {self ? <Text style={s.small}>+91 {t.phone}</Text> : <View style={{ flexDirection: 'row', gap: 10, paddingTop: 6 }}>
              <Pressable style={s.chipBtn} onPress={call} accessibilityRole="button">
                <PhoneBlue width={16} height={16} />
                <Text style={s.chipBtnText}>Call</Text>
              </Pressable>
              <Pressable style={s.chipBtn} onPress={() => Linking.openURL(`sms:${t.phone}`)} accessibilityRole="button">
                <MsgBlue width={16} height={16} />
                <Text style={s.chipBtnText}>Message</Text>
              </Pressable>
            </View>}
          </View>
          <View style={s.stats}>
            <Stat value={t.activeJobs} label="Active" color={colors.primary} />
            <Stat value={t.doneThisMonth} label="Done this month" color="#168c50" />
            <Stat value={t.rating ?? '—'} label="Rating" />
          </View>
          <Text style={s.section}>SKILLS</Text>
          <View style={s.skills}>
            {t.skills.map(k => (
              <View key={k} style={s.skill}>
                <Text style={s.skillText}>{k}</Text>
              </View>
            ))}
          </View>
          <Text style={s.section}>CURRENT JOBS</Text>
          <View style={s.card}>
            {data.jobs.length === 0 && <Text style={s.empty}>No jobs assigned.</Text>}
            {data.jobs.map((j, i) => (
              <JobRow key={j.id} job={j} first={i === 0} onPress={() => navigation.navigate('UpdateJobStatus', { jobId: j.id })} />
            ))}
          </View>
          {note ? <Text style={[s.small, { textAlign: 'center' }]}>{note}</Text> : null}
        </ScrollView>
      )}
      <Footer>
        {self && <View style={{ paddingHorizontal: 16 }}><AppLockSection navigation={navigation} /></View>}
        {self ? <Button title="Log Out" kind="outline" onPress={signOut} loading={leaving} style={s.btn} /> : <Button title="Assign New Job" onPress={assignNew} loading={finding} disabled={t?.status === 'off'} style={s.btn} />}
      </Footer>
    </View>
  );
}

// ---------- 3 · Assign ----------

export function AssignJobScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'AssignJob'>) {
  const { jobId, technicianId } = route.params;
  const [job, setJob] = useState<JobDetail>();
  const [techs, setTechs] = useState<Technician[]>();
  const [picked, setPicked] = useState<string | undefined>(technicianId);
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getJob(jobId).then(j => {
      setJob(j);
      setPriority(j.priority);
      setPicked(p => p ?? j.technicianId ?? undefined);
    });
    // Available first, then busy; off-duty technicians can't take jobs.
    const rank = { available: 0, busy: 1, off: 2 };
    getTechnicians().then(d => setTechs(d.technicians.filter(t => t.status !== 'off').sort((a, b) => rank[a.status] - rank[b.status])));
  }, [jobId]);

  const save = async () => {
    if (!picked) return;
    setSaving(true);
    try {
      await assignJob(jobId, { technicianId: picked, priority, note: note.trim() });
      navigation.goBack();
      showSuccess('Job assigned', `${job?.number ?? 'The job'} is assigned to ${techs?.find(t => t.id === picked)?.name ?? 'the technician'}.`);
    } catch (e) {
      showError(e, 'Could not assign');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.screen}>
      <RoundHeader title="Assign Technician" onBack={navigation.goBack} />
      {!job || !techs ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={[s.body, { gap: 12 }]} keyboardShouldPersistTaps="handled">
          <View style={[s.card, { padding: 14, gap: 10 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={s.wrench}>
                <Wrench width={20} height={20} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.name15} numberOfLines={1}>{`${job.number} · ${job.device}`}</Text>
                <Text style={s.small}>{job.problem}</Text>
              </View>
              <Badge {...STATUS[job.status]} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Clock width={14} height={14} />
              <Text style={s.small}>{`Customer: ${job.customer}${job.dueAt ? ` · ${due(job.dueAt)}` : ''}`}</Text>
            </View>
          </View>

          <Text style={s.section}>CHOOSE TECHNICIAN</Text>
          <View style={s.card}>
            {techs.map((t, i) => {
              const on = t.id === picked;
              return (
                <Pressable
                  key={t.id}
                  style={[s.option, i > 0 && s.divider, on && { backgroundColor: '#e3ecfd' }]}
                  onPress={() => setPicked(t.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}>
                  <Avatar name={t.name} color={t.color} size={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.name15}>{t.name}</Text>
                    <Text style={s.small}>{`${jobsLabel(t)} · ${TECH_BADGE[t.status].label}`}</Text>
                  </View>
                  <View style={[s.radio, on && s.radioOn]} />
                </Pressable>
              );
            })}
          </View>

          <Text style={s.section}>PRIORITY</Text>
          <Segment items={[{ key: 'normal', label: 'Normal' }, { key: 'urgent', label: 'Urgent' }]} value={priority} onChange={setPriority} />

          <Text style={s.section}>NOTE FOR TECHNICIAN</Text>
          <TextInput
            style={s.note}
            value={note}
            onChangeText={setNote}
            placeholder="Customer needs it before Saturday"
            placeholderTextColor="#9ca3af"
            multiline
            textAlignVertical="top"
            accessibilityLabel="Note for technician"
          />
        </ScrollView>
      )}
      <Footer>
        <Button title="Assign Job" onPress={save} loading={saving} disabled={!picked} style={s.btn} />
      </Footer>
    </View>
  );
}

// ---------- 4 · Update status ----------

export function UpdateJobStatusScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'UpdateJobStatus'>) {
  const { jobId } = route.params;
  const [job, setJob] = useState<JobDetail>();
  const [step, setStep] = useState<ProgressStep>('received');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(() => {
    setLoadFailed(false);
    getJob(jobId).then(j => {
      setJob(j);
      const last = j.progress[j.progress.length - 1];
      setStep(last?.step ?? 'received');
      setNote(last?.note ?? '');
      setPhotos(j.photos);
    }).catch(e => { setLoadFailed(true); showError(e, 'Could not load job'); });
  }, [jobId]);
  useEffect(load, [load]);

  const order = PROGRESS_STEPS.map(p => p.key);
  const current = order.indexOf(step);
  const entry = (k: ProgressStep) => job?.progress.find(e => e.step === k);

  const save = async () => {
    setSaving(true);
    try {
      await updateJobProgress(jobId, { step, note: note.trim(), photos });
      navigation.goBack();
      showSuccess('Status updated', `${job?.number ?? 'Job'} is now ${PROGRESS_STEPS.find(p => p.key === step)?.label ?? step}.`);
    } catch (e) {
      showError(e, 'Could not update status');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.screen}>
      <RoundHeader title="Update Status" onBack={navigation.goBack} />
      {loadFailed ? (
        <View style={s.body}><Button title="Retry" onPress={load} /></View>
      ) : !job ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={[s.body, { gap: 12 }]} keyboardShouldPersistTaps="handled">
          <View style={[s.card, { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <View style={s.wrench}>
              <Wrench width={20} height={20} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.name15} numberOfLines={1}>{`${job.number} · ${job.device}`}</Text>
              <Text style={s.small} numberOfLines={1}>{`${job.problem}${job.technicianName ? ` · ${job.technicianName}` : ''}`}</Text>
            </View>
            <Badge {...STATUS[job.status]} />
          </View>

          {/* Screen lock as the customer gave it: needed to open and test the phone. */}
          <View style={[s.card, { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
            {job.lockType === 'pattern' && <PatternView value={job.screenLock} size={96} />}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.small}>SCREEN LOCK</Text>
              <Text style={s.name15}>{job.lockType === 'pin' ? job.screenLock : job.lockType === 'pattern' ? 'Pattern (follow the numbers)' : 'No PIN'}</Text>
            </View>
          </View>

          <Text style={s.section}>REPAIR PROGRESS</Text>
          <View style={[s.card, { paddingTop: 14, paddingBottom: 6, paddingHorizontal: 16 }]}>
            {PROGRESS_STEPS.map((p, i) => {
              const done = i < current;
              const now = i === current;
              const e = entry(p.key);
              const sub = now ? null : done ? e?.note || (e ? when(e.at) : '') : p.hint;
              return (
                <Pressable key={p.key} style={s.step} onPress={() => setStep(p.key)} accessibilityRole="radio" accessibilityState={{ checked: now }}>
                  <View style={{ alignItems: 'center' }}>
                    {done ? (
                      <View style={[s.dot, s.dotDone]}>
                        <CheckWhite width={14} height={14} />
                      </View>
                    ) : (
                      <View style={[s.dot, now ? s.dotNow : s.dotTodo]} />
                    )}
                    {i < PROGRESS_STEPS.length - 1 && <View style={[s.rail, done && { backgroundColor: colors.primary }]} />}
                  </View>
                  <View style={{ flex: 1, gap: 2, paddingTop: 2, paddingBottom: 8 }}>
                    <Text style={[s.stepLabel, !done && !now && { color: colors.gray, fontWeight: '500' }]}>{p.label}</Text>
                    {sub ? <Text style={s.small}>{sub}</Text> : null}
                    {now && (
                      <TextInput
                        style={s.stepNote}
                        value={note}
                        onChangeText={setNote}
                        placeholder={`Note for “${p.label}” (optional)`}
                        placeholderTextColor="#9ca3af"
                        accessibilityLabel="Step note"
                      />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Text style={s.section}>REPAIR PHOTOS</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {photos.map((ph, i) => (
              <Pressable key={ph.uri} style={s.photoTile} onPress={() => setPhotos(ps => ps.filter((_, j) => j !== i))} accessibilityLabel="Remove photo">
                {ph.type?.startsWith('image/') ? <Image source={src(ph.uri)} style={StyleSheet.absoluteFill} /> : <Camera width={22} height={22} />}
                <View style={s.removeBadge}>
                  <Text style={{ fontSize: 10, color: colors.white }}>✕</Text>
                </View>
              </Pressable>
            ))}
            <Pressable style={[s.photoTile, s.addTile]} onPress={() => setPickerOpen(true)} accessibilityRole="button" accessibilityLabel="Add photo">
              <PlusBlue width={22} height={22} />
            </Pressable>
          </View>
          <MediaPickerModal
            visible={pickerOpen}
            onClose={() => setPickerOpen(false)}
            onPick={f => setPhotos(ps => [...ps, f])}
            imagesOnly
          />
        </ScrollView>
      )}
      <Footer>
        <Button title="Save Status" onPress={save} loading={saving} disabled={!job} style={s.btn} />
      </Footer>
    </View>
  );
}

// ---------- 5 · Add ----------

export function validateTechnician(v: { name: string; phone: string }) {
  const bad: string[] = [];
  if (!v.name.trim()) bad.push('Full name');
  if (!/^[6-9]\d{9}$/.test(v.phone)) bad.push('Mobile number');
  return bad;
}

export function AddTechnicianScreen({ navigation }: NativeStackScreenProps<RootStack, 'AddTechnician'>) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState(TECH_ROLES[0]);
  const [skills, setSkills] = useState<string[]>([]);
  const [appLogin, setAppLogin] = useState(true);
  const [photo, setPhoto] = useState<Attachment | null>(null);
  const [focus, setFocus] = useState<'name' | 'phone' | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  const bad = validateTechnician({ name, phone });
  const err = (l: string) => showErrors && bad.includes(l);

  const save = async () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    setSaving(true);
    try {
      await createTechnician({ name: name.trim(), phone, role, skills, appLogin, photo });
      navigation.goBack();
      showSuccess('Technician added', `${name.trim()} is added${appLogin ? ' and can log in with their mobile number' : ''}.`);
    } catch (e: any) {
      showError(e, 'Could not add technician');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.screen}>
      <RoundHeader title="Add Technician" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <Pressable style={{ alignItems: 'center', gap: 8 }} onPress={() => pickFile().then(f => f && setPhoto(f))} accessibilityRole="button" accessibilityLabel="Add photo">
          <View style={s.addPhoto}>{photo?.type?.startsWith('image/') ? <Image source={src(photo.uri)} style={s.photo80} /> : <UserIcon width={34} height={34} />}</View>
          <Text style={s.addPhotoText}>{photo ? 'Change photo' : 'Add photo'}</Text>
        </Pressable>

        <View style={{ gap: 6 }}>
          <Text style={s.label}>Full name</Text>
          <TextInput
            style={[s.input, focus === 'name' && s.inputFocus, err('Full name') && s.inputErr]}
            value={name}
            onChangeText={setName}
            onFocus={() => setFocus('name')}
            onBlur={() => setFocus(null)}
            placeholder="Full name"
            placeholderTextColor="#9ca3af"
            accessibilityLabel="Full name"
          />
        </View>
        <View style={{ gap: 6 }}>
          <Text style={s.label}>Mobile number</Text>
          <View style={[s.input, s.phoneRow, focus === 'phone' && s.inputFocus, err('Mobile number') && s.inputErr]}>
            <Text style={s.prefix}>+91</Text>
            <View style={s.prefixLine} />
            <TextInput
              style={{ flex: 1, fontSize: 15, color: colors.refInk, padding: 0 }}
              value={phone}
              onChangeText={t => setPhone(digits(t))}
              onFocus={() => setFocus('phone')}
              onBlur={() => setFocus(null)}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="10-digit mobile"
              placeholderTextColor="#9ca3af"
              accessibilityLabel="Mobile number"
            />
          </View>
        </View>
        <Select label="Role" value={role} options={TECH_ROLES} onChange={setRole} style={{ flex: 0 }} />

        <Text style={s.section}>SKILLS</Text>
        <View style={s.skills}>
          {TECH_SKILLS.map(k => {
            const on = skills.includes(k);
            return (
              <Pressable
                key={k}
                style={[s.pickSkill, on && s.pickSkillOn]}
                onPress={() => setSkills(xs => (on ? xs.filter(x => x !== k) : [...xs, k]))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}>
                {on && <CheckWhite width={14} height={14} />}
                <Text style={[s.pickSkillText, on && { color: colors.white }]}>{k}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.name15}>Allow app login</Text>
            <Text style={s.small}>Sees only assigned repair jobs</Text>
          </View>
          <Switch value={appLogin} onValueChange={setAppLogin} trackColor={{ true: colors.primary }} accessibilityLabel="Allow app login" />
        </View>
      </ScrollView>
      <Footer>
        <Button title="Add Technician" onPress={save} loading={saving} style={s.btn} />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  search: { marginTop: 12, marginHorizontal: 16, height: 46, borderRadius: 12, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontSize: 14, color: colors.refInk, padding: 0 },
  body: { padding: 16, gap: 16 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  statValue: { fontSize: 22, fontWeight: '700' },
  small: { fontSize: 12, color: colors.gray },
  card: { backgroundColor: colors.white, borderRadius: 16, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: LINE },
  empty: { textAlign: 'center', color: colors.gray, padding: 24 },
  techRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 12, paddingVertical: 12 },
  photo46: { width: 46, height: 46, borderRadius: 23 },
  photo76: { width: 76, height: 76, borderRadius: 38 },
  photo80: { width: 80, height: 80, borderRadius: 40 },
  name15: { fontSize: 15, fontWeight: '600', color: colors.refInk },
  name14: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  jobs: { fontSize: 12, fontWeight: '500', color: colors.primary },
  footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.bg },
  primary: { height: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.white },
  btn: { height: 52, borderRadius: 14 },
  profile: { alignItems: 'center', gap: 6, paddingTop: 18, paddingBottom: 16 },
  bigName: { fontSize: 20, fontWeight: '700', color: colors.refInk },
  chipBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e3ecfd', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  chipBtnText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  section: { fontSize: 14, fontWeight: '700', color: colors.refInk },
  skills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skill: { backgroundColor: colors.white, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  skillText: { fontSize: 12, fontWeight: '500', color: colors.refInk },
  jobRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  jobIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  wrench: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#d6e2fb', backgroundColor: colors.white },
  radioOn: { borderWidth: 7, borderColor: colors.primary },
  note: { minHeight: 64, borderRadius: 12, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, paddingHorizontal: 14, paddingTop: 12, fontSize: 14, color: colors.refInk },
  step: { flexDirection: 'row', gap: 12 },
  dot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.primary },
  dotNow: { backgroundColor: colors.white, borderWidth: 7, borderColor: colors.primary },
  dotTodo: { backgroundColor: colors.white, borderWidth: 2, borderColor: '#d6e2fb' },
  rail: { width: 2, flex: 1, minHeight: 22, backgroundColor: '#c9d6f2' },
  stepLabel: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  stepNote: { marginTop: 6, borderRadius: 8, borderWidth: 1, borderColor: '#d6e2fb', paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: colors.refInk },
  photoTile: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#dce6fb', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  addTile: { backgroundColor: colors.white, borderWidth: 1.2, borderStyle: 'dashed', borderColor: colors.primary },
  removeBadge: { position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  addPhoto: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#e3ecfd', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  addPhotoText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  label: { fontSize: 13, fontWeight: '600', color: colors.gray },
  input: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, paddingHorizontal: 14, fontSize: 15, color: colors.refInk },
  inputFocus: { borderWidth: 1.5, borderColor: colors.primary },
  inputErr: { borderColor: '#dc2626' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  prefix: { fontSize: 15, fontWeight: '500', color: colors.refInk },
  prefixLine: { width: 1, height: 20, backgroundColor: '#d6e2fb' },
  pickSkill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 7 },
  pickSkillOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  pickSkillText: { fontSize: 13, fontWeight: '500', color: colors.refInk },
});
