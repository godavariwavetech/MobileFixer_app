import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { createEnquiry, deleteEnquiry, Enquiry, ENQUIRY_SOURCES, ENQUIRY_TYPES, EnquiryStatus, getEnquiries, getEnquiry, getMobileOptions, MobileOptions, setEnquiryStatus, updateEnquiry } from '../api';
import { Button } from '../components/Button';
import { DateField, Field, Row, Select } from '../components/form';
import { Avatar, Badge, RoundBtn, RoundHeader, Segment } from '../components/ui';
import { dayDiff, fmtDate, inr, matches, time, when } from '../format';
import { colors } from '../theme';
import { digits, optionAdders } from './AddMobileScreen';
import Search from '../assets/chat/search.svg';
import Chev from '../assets/chat/chev.svg';
import PlusWhite from '../assets/tech/plus-white.svg';
import PhoneWhite from '../assets/tech/phone-white.svg';
import PhoneBlue from '../assets/tech/phone-blue.svg';
import MsgBlue from '../assets/tech/msg-blue.svg';
import Device from '../assets/tech/device.svg';
import CheckWhite from '../assets/tech/check-white.svg';

import { showError, showMissing, showSuccess } from '../notify';
const LINE = '#e3eaf8';
const TONES = {
  blue: { bg: '#e3ecfd', fg: '#2f5ddc' },
  green: { bg: '#dcfae6', fg: '#168c50' },
  amber: { bg: '#fef0c7', fg: '#b54708' },
  gray: { bg: '#f2f4f7', fg: '#6b7280' },
};
export const ENQ_STATUS: Record<EnquiryStatus, { label: string; tone: keyof typeof TONES }> = {
  new: { label: 'New', tone: 'blue' },
  follow_up: { label: 'Follow-up', tone: 'amber' },
  quoted: { label: 'Quoted', tone: 'blue' },
  converted: { label: 'Converted', tone: 'green' },
  closed: { label: 'Closed', tone: 'gray' },
};
const badge = (s: EnquiryStatus) => ({ label: ENQ_STATUS[s].label, ...TONES[ENQ_STATUS[s].tone] });

// List line 3: "Follow-up tomorrow" for open follow-ups, else when it came in ("Today, 10:30 AM" / "3 days ago").
export function enquiryWhen(e: Pick<Enquiry, 'status' | 'followUpAt' | 'createdAt'>, now = new Date()) {
  if (e.status === 'follow_up' && e.followUpAt) {
    const n = dayDiff(e.followUpAt, now);
    return n === 0 ? `Follow-up today, ${time(e.followUpAt)}` : n === 1 ? 'Follow-up tomorrow' : n > 1 ? `Follow-up on ${fmtDate(e.followUpAt)}` : 'Follow-up overdue';
  }
  const n = -dayDiff(e.createdAt, now);
  return n <= 1 ? when(e.createdAt, now) : `${n} days ago`;
}

function Stat({ value, label, color = colors.refInk }: { value: string | number; label: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={s.small}>{label}</Text>
    </View>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return <View style={[s.footer, { paddingBottom: Math.max(bottom, 12) }]}>{children}</View>;
}

// ---------- 1 · List ----------

type Filter = 'all' | 'closed';

export function matchEnquiry(e: Enquiry, needle: string): boolean {
  if (!needle) return true;
  const n = needle.trim().toLowerCase();
  const brand = e.brand ? String(e.brand) : '';
  const model = e.model ? String(e.model) : '';
  const brandModel = `${brand} ${model}`.trim();
  const fields = [
    e.name,
    e.phone,
    model,
    brand,
    brandModel,
    (e as any).serialNo,
    e.issue,
    e.type,
    e.source,
  ];
  return fields.some(f => f && matches(String(f), n));
}

export function EnquiriesScreen({ navigation }: NativeStackScreenProps<RootStack, 'Enquiries'>) {
  const [data, setData] = useState<Awaited<ReturnType<typeof getEnquiries>>>();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');

  useFocusEffect(
    useCallback(() => {
      getEnquiries().then(setData);
    }, []),
  );

  const needle = q.trim().toLowerCase();
  const shown = (data?.enquiries ?? []).filter(
    e => (filter === 'all' || e.status === filter) && matchEnquiry(e, needle),
  );

  return (
    <View style={s.screen}>
      <RoundHeader title="Enquiries" onBack={navigation.goBack}>
        <View style={s.search}>
          <Search width={20} height={20} />
          <TextInput
            style={s.searchInput}
            value={q}
            onChangeText={setQ}
            placeholder="Search by model, name or mobile"
            placeholderTextColor="#9ca3af"
            returnKeyType="search"
          />
        </View>
      </RoundHeader>
      {!data ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <View style={s.stats}>
            <Stat value={data.summary.total} label="Total" />
            <Stat value={data.summary.new} label="New" color="#168c50" />
            <Stat value={data.summary.followUp} label="Follow-up" color={colors.primary} />
          </View>
          <Segment<Filter> items={[{ key: 'all', label: 'All' }, { key: 'closed', label: 'Closed' }]} value={filter} onChange={setFilter} />
          <View style={s.card}>
            {shown.length === 0 && <Text style={s.empty}>No enquiries found.</Text>}
            {shown.map((e, i) => (
              <Pressable key={e.id} style={[s.row, i > 0 && s.divider]} onPress={() => navigation.navigate('EnquiryDetails', { id: e.id })}>
                <Avatar name={e.name || e.phone} color={e.color} size={46} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.name15} numberOfLines={1}>
                    {e.name || `+91 ${e.phone}`}
                  </Text>
                  <Text style={s.small} numberOfLines={1}>{`${[e.brand, e.model].filter(Boolean).join(' ') || e.type} · ${e.issue || e.type}`}</Text>
                  <Text style={[s.small, { fontWeight: '500' }]}>{enquiryWhen(e)}</Text>
                </View>
                <Badge {...badge(e.status)} />
                <Chev width={18} height={18} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
      <Footer>
        <Pressable style={s.primary} onPress={() => navigation.navigate('NewEnquiry')} accessibilityRole="button">
          <PlusWhite width={20} height={20} />
          <Text style={s.primaryText}>New Enquiry</Text>
        </Pressable>
      </Footer>
    </View>
  );
}

// ---------- 2 · Details ----------

export function EnquiryDetailsScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'EnquiryDetails'>) {
  const { id } = route.params;
  const [e, setE] = useState<Enquiry>();

  useFocusEffect(
    useCallback(() => {
      getEnquiry(id).then(x => setE({ ...x, activity: [...x.activity] }));
    }, [id]),
  );

  const call = () => e && Linking.openURL(`tel:${e.phone}`);
  const done = e?.status === 'converted' || e?.status === 'closed';
  const [busy, setBusy] = useState(false);

  const close = async () => {
    setBusy(true);
    try {
      await setEnquiryStatus(id, 'closed', '');
      setE(await getEnquiry(id));
      showSuccess('Enquiry closed', 'It is now in the Closed tab.');
    } catch (x) {
      showError(x, 'Could not close');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete enquiry?', 'This enquiry and its activity will be removed. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteEnquiry(id);
            navigation.goBack();
            showSuccess('Enquiry deleted', '');
          } catch (x) {
            showError(x, 'Could not delete');
          }
        },
      },
    ]);

  // Repair enquiries become a job sheet; the enquiry is marked converted only when the job sheet is actually created.
  const convert = () =>
    e && navigation.navigate('NewJobSheet', { phone: e.phone, model: [e.brand, e.model].filter(Boolean).join(' '), problem: e.issue, price: e.quote ?? undefined, enquiryId: e.id });

  const tags = e ? [[e.brand, e.model].filter(Boolean).join(' '), e.issue, e.type !== 'Repair' ? e.type : '', e.urgent ? 'Urgent' : ''].filter(Boolean) : [];

  return (
    <View style={s.screen}>
      <RoundHeader
        title="Enquiry"
        onBack={navigation.goBack}
        right={
          <RoundBtn label="Call" onPress={call}>
            <PhoneWhite width={22} height={22} />
          </RoundBtn>
        }
      />
      {!e ? (
        <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={[s.body, { gap: 12 }]}>
          <View style={[s.card, s.profile]}>
            <Avatar name={e.name || e.phone} color={e.color} size={76} />
            <Text style={s.bigName}>{e.name || 'Unnamed customer'}</Text>
            <Text style={[s.small, { fontSize: 13 }]}>{`+91 ${e.phone.slice(0, 5)} ${e.phone.slice(5)} · ${e.source}`}</Text>
            <View style={{ flexDirection: 'row', gap: 10, paddingTop: 6 }}>
              <Pressable style={s.chipBtn} onPress={call} accessibilityRole="button">
                <PhoneBlue width={16} height={16} />
                <Text style={s.chipBtnText}>Call</Text>
              </Pressable>
              <Pressable style={s.chipBtn} onPress={() => Linking.openURL(`https://wa.me/91${e.phone}`)} accessibilityRole="button">
                <MsgBlue width={16} height={16} />
                <Text style={s.chipBtnText}>WhatsApp</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable style={s.chipBtn} onPress={() => navigation.navigate('NewEnquiry', { id })} accessibilityRole="button">
                <Text style={s.chipBtnText}>Edit</Text>
              </Pressable>
              <Pressable style={[s.chipBtn, { backgroundColor: '#fee4e2' }]} onPress={remove} accessibilityRole="button">
                <Text style={[s.chipBtnText, { color: '#d92d20' }]}>Delete</Text>
              </Pressable>
            </View>
          </View>
          <View style={s.stats}>
            <Stat value={e.quote ? inr(e.quote) : '—'} label="Quote" color={colors.primary} />
            <Stat value={e.followUpAt ? fmtDate(e.followUpAt).slice(0, 6) : '—'} label="Follow-up" color="#168c50" />
            <Stat value={ENQ_STATUS[e.status].label} label="Status" />
          </View>

          <Text style={s.section}>REQUIREMENT</Text>
          <View style={s.tags}>
            {tags.map(t => (
              <View key={t} style={s.tag}>
                <Text style={s.tagText}>{t}</Text>
              </View>
            ))}
          </View>

          <Text style={s.section}>ACTIVITY</Text>
          <View style={s.card}>
            {e.activity.map((a, i) => (
              <View key={`${a.title}${a.at}`} style={[s.activity, i > 0 && s.divider]}>
                <View style={s.actIcon}>
                  <Device width={18} height={18} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.name14} numberOfLines={1}>
                    {a.title}
                  </Text>
                  <Text style={s.small} numberOfLines={1}>{`${when(a.at)} · ${a.sub}`}</Text>
                </View>
                <Badge label={a.badge.label} {...TONES[a.badge.tone]} />
              </View>
            ))}
          </View>
        </ScrollView>
      )}
      {e && !done && (
        <Footer>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button kind="outline" title="Mark as Closed" onPress={close} loading={busy} style={{ ...s.btn, flex: 1 }} />
            {e.type === 'Repair' && <Button title="Convert to Job Sheet" onPress={convert} style={{ ...s.btn, flex: 1 }} />}
          </View>
        </Footer>
      )}
    </View>
  );
}

// ---------- 3 · New ----------

export function validateEnquiry(v: { phone: string; quote: string }) {
  const bad: string[] = [];
  if (!/^[6-9]\d{9}$/.test(v.phone)) bad.push('Mobile Number');
  if (v.quote && !(Number(v.quote) > 0)) bad.push('Quote');
  return bad;
}

export function NewEnquiryScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'NewEnquiry'>) {
  const editId = route.params?.id; // set = edit that enquiry
  const [opts, setOpts] = useState<MobileOptions>();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [type, setType] = useState(ENQUIRY_TYPES[0]);
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [issue, setIssue] = useState('');
  const [quote, setQuote] = useState('');
  const [followUpAt, setFollowUpAt] = useState<string | null>(null);
  const [source, setSource] = useState(ENQUIRY_SOURCES[0]);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMobileOptions().then(setOpts).catch(() => {});
  }, []);

  useEffect(() => {
    if (!editId) return;
    getEnquiry(editId)
      .then(x => {
        setName(x.name);
        setPhone(x.phone);
        setType(x.type || ENQUIRY_TYPES[0]);
        setBrand(x.brand);
        setModel(x.model);
        setIssue(x.issue);
        setQuote(x.quote ? String(x.quote) : '');
        setFollowUpAt(x.followUpAt);
        setSource(x.source || ENQUIRY_SOURCES[0]);
      })
      .catch(x => showError(x, 'Could not load enquiry'));
  }, [editId]);

  const { addBrand, addModel } = optionAdders(setOpts);
  const brandModels = opts?.brands.find(b => b.name === brand)?.models ?? [];
  const allModels = Array.from(new Set(opts?.brands.flatMap(b => b.models) ?? []));

  const bad = validateEnquiry({ phone, quote });
  const save = async () => {
    setShowErrors(true);
    if (bad.length) return showMissing(bad);
    setSaving(true);
    try {
      const input = {
        name: name.trim(),
        phone,
        type,
        brand: brand.trim(),
        model: model.trim(),
        issue: issue.trim(),
        quote: quote ? Number(quote) : null,
        followUpAt,
        source,
      };
      if (editId) {
        await updateEnquiry(editId, input);
        navigation.goBack(); // details reloads on focus
        showSuccess('Enquiry updated', `Changes for ${input.name} are saved.`);
        return;
      }
      const e = await createEnquiry(input);
      navigation.replace('EnquiryDetails', { id: e.id });
      showSuccess('Enquiry saved', `Enquiry for ${e.name} is added.`);
    } catch (x: any) {
      showError(x, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={s.screen}>
      <RoundHeader title={editId ? 'Edit Enquiry' : 'New Enquiry'} onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Field label="Customer Name" value={name} onChangeText={setName} placeholder="Full name" style={{ flex: 0 }} />
          <Field
            label="Mobile Number"
            required
            error={showErrors && bad.includes('Mobile Number')}
            value={phone}
            onChangeText={t => setPhone(digits(t))}
            keyboardType="phone-pad"
            maxLength={10}
            placeholder="10-digit mobile"
            style={{ flex: 0 }}
          />
          <Select label="Enquiry Type" value={type} options={ENQUIRY_TYPES} onChange={setType} style={{ flex: 0 }} />
          <Row gap={16}>
            <Select
              label="Brand"
              value={brand}
              options={opts?.brands.map(b => b.name) ?? []}
              onChange={b => {
                setBrand(b);
                setModel('');
              }}
              onAdd={addBrand}
            />
            <Select
              label="Model"
              value={model}
              options={brand ? brandModels : allModels}
              onChange={m => {
                setModel(m);
                if (!brand) {
                  const found = opts?.brands.find(b => b.models.includes(m));
                  if (found) setBrand(found.name);
                }
              }}
              onAdd={brand ? addModel(brand) : async (name: string) => {
                setModel(name);
                return name;
              }}
              emptyHint={brand ? 'Choose or add model' : 'Choose brand or add model'}
            />
          </Row>
          <Field label="Issue / Requirement" value={issue} onChangeText={setIssue} placeholder="Screen cracked, touch not working" style={{ flex: 0 }} />
          <Row gap={16}>
            <Field label="Quote" error={showErrors && bad.includes('Quote')} value={quote} onChangeText={t => setQuote(digits(t))} keyboardType="number-pad" placeholder="₹" />
            <DateField label="Follow-up Date" value={followUpAt} onChange={setFollowUpAt} future />
          </Row>
          <Text style={s.section}>SOURCE</Text>
          <View style={[s.tags, { gap: 6 }]}>
            {ENQUIRY_SOURCES.map(src => {
              const on = src === source;
              return (
                <Pressable key={src} style={[s.source, on && s.sourceOn]} onPress={() => setSource(src)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  {on && <CheckWhite width={14} height={14} />}
                  <Text style={[s.sourceText, on && { color: colors.white }]}>{src}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title={editId ? 'Save Changes' : 'Save Enquiry'} onPress={save} loading={saving} style={s.btn} />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 12, paddingVertical: 12 },
  name15: { fontSize: 15, fontWeight: '600', color: colors.refInk },
  name14: { fontSize: 14, fontWeight: '600', color: colors.refInk },
  footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.bg },
  primary: { height: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.white },
  btn: { height: 52, borderRadius: 14 },
  profile: { alignItems: 'center', gap: 6, paddingTop: 18, paddingBottom: 16 },
  bigName: { fontSize: 20, fontWeight: '700', color: colors.refInk },
  chipBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e3ecfd', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  chipBtnText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  section: { fontSize: 14, fontWeight: '700', color: colors.refInk },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { backgroundColor: colors.white, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  tagText: { fontSize: 12, fontWeight: '500', color: colors.refInk },
  activity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 11 },
  actIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  source: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, paddingHorizontal: 10, paddingVertical: 7 },
  sourceOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  sourceText: { fontSize: 13, fontWeight: '500', color: colors.refInk },
});
