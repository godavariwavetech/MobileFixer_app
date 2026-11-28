import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { cancelJob, getJobSheets, getMe, JobSheet, JobStatus, receiveJobPayment } from '../api';
import { AddButton, BackHeader, Dialog, STATUS } from '../components/ui';
import { Button } from '../components/Button';
import { Field } from '../components/form';
import { dayLabel, inr, matches, when } from '../format';
import { SERVER, src } from '../http';
import { showError, showSuccess } from '../notify';
import { openWhatsApp } from '../whatsapp';
import { RepairPrintSheet } from '../components/RepairPrintSheet';
import { colors } from '../theme';
import Search from '../assets/ic/search-gray.svg';
import Calendar from '../assets/ic/calendar.svg';
import Call from '../assets/ic/o-call.svg';
import CancelIc from '../assets/ic/o-cancel.svg';
import StatusIc from '../assets/ic/o-status.svg';
import WhatsApp from '../assets/ic/o-whatsapp.svg';
import Print from '../assets/ic/o-print.svg';

export type Tab = 'pending' | 'repaired' | 'delivered' | 'cancelled';
export const TABS: [Tab, string][] = [['pending', 'Pending'], ['repaired', 'Repaired'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
export const IN_TAB: Record<Tab, JobStatus[]> = { pending: ['pending', 'in_progress'], repaired: ['ready'], delivered: ['delivered'], cancelled: ['cancelled'] };
export const tabCounts = (jobs: JobSheet[]) =>
  Object.fromEntries(TABS.map(([k]) => [k, jobs.filter(j => IN_TAB[k].includes(j.status)).length])) as Record<Tab, number>;

export const balance = (j: Pick<JobSheet, 'amount' | 'advance'> & { discount?: number }) => Math.max(0, j.amount - j.advance - (j.discount || 0));

// Jobs -> one section per day they were booked (newest day first), with that day's total and count.
export function byDay(jobs: JobSheet[], now = new Date()) {
  const days = new Map<string, JobSheet[]>();
  for (const j of [...jobs].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const d = new Date(j.createdAt);
    const k = j.createdAt ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : '';
    days.set(k, [...(days.get(k) ?? []), j]);
  }
  return [...days.values()].map(data => ({ key: data[0].createdAt, title: data[0].createdAt ? dayLabel(data[0].createdAt, now) : 'Earlier', total: data.reduce((t, j) => t + j.amount, 0), data }));
}

const shopName = async () => (await getMe().catch(() => null))?.shopName || 'our shop';

function OrderCard({
  job,
  onOpen,
  onUpdateStatus,
  onCancel,
  onPrint,
  onPay,
}: {
  job: JobSheet;
  onOpen: () => void;
  onUpdateStatus: () => void;
  onCancel?: () => void;
  onPrint: () => void;
  onPay: () => void;
}) {
  const problems = job.problems.map(p => `${p.name}=${p.price}`).join(', ') || job.problem;
  const whatsapp = async () =>
    openWhatsApp(
      job.customerPhone,
      [`Hello ${job.customer},`, `Your ${job.device} repair at ${await shopName()} (Job #${job.number})`, `Status: ${STATUS[job.status].label}`, `Total: ${inr(job.amount)} · Paid: ${inr(job.advance)} · Balance: ${inr(balance(job))}`, `Track your repair: ${SERVER}${job.trackUrl}`].join('\n'),
    );
  const actions: [string, React.ReactNode, () => void][] = [
    ['Call customer', <Call width={26} height={26} />, () => Linking.openURL(`tel:${job.customerPhone}`)],
    ...(onCancel ? [['Cancel repair', <CancelIc width={26} height={26} />, onCancel] as [string, React.ReactNode, () => void]] : []),
    ['Update status', <StatusIc width={26} height={26} />, onUpdateStatus],
    ['Send on WhatsApp', <WhatsApp width={24} height={24} />, whatsapp],
    ['Print options', <Print width={26} height={26} />, onPrint],
  ];
  return (
    <View style={s.card}>
      <Pressable style={s.cardBody} onPress={onOpen} accessibilityRole="button">
        <View style={s.cardTop}>
          <Text style={s.name} numberOfLines={1}>
            {job.customer}
          </Text>
          {!!job.createdAt && <Text style={s.when}>{when(job.createdAt)}</Text>}
          <Text style={s.number}>#{job.number}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {job.photo && <Image source={src(job.photo.uri)} style={s.photo} />}
          <View style={{ flex: 1, gap: 8 }}>
            <View style={s.chipRow}>
              <Text style={s.device}>📱 {job.device}</Text>
              {job.status === 'in_progress' && <Text style={s.progress}>In progress</Text>}
            </View>
            <Text style={s.problem}>🛠️ {problems}</Text>
            <View style={s.money}>
              {(
                [
                  ['TOTAL', job.amount, colors.refInk],
                  ['PAID', job.advance, '#168c50'],
                  ['BALANCE', balance(job), '#e8590c'],
                ] as const
              ).map(([k, v, c], i) => (
                <View key={k} style={[s.moneyCell, i > 0 && s.moneySep, { alignItems: i === 0 ? 'flex-start' : i === 1 ? 'center' : 'flex-end' }]}>
                  <Text style={s.moneyLabel}>{k}</Text>
                  <Text style={[s.moneyValue, { color: c }]}>{inr(v)}</Text>
                </View>
              ))}
            </View>
            {balance(job) > 0 && job.status !== 'cancelled' && (
              <Pressable style={s.payBtn} onPress={onPay} accessibilityRole="button" accessibilityLabel={`Receive payment of ${inr(balance(job))}`}>
                <Text style={s.payText}>+ Add Payment ({inr(balance(job))} due)</Text>
              </Pressable>
            )}
          </View>
        </View>
      </Pressable>
      <View style={s.actions}>
        {actions.map(([label, icon, onPress]) => (
          <Pressable key={label} style={s.action} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
            {icon}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function RepairsScreen() {
  const [jobs, setJobs] = useState<JobSheet[]>();
  const [tab, setTab] = useState<Tab>('pending');
  const [query, setQuery] = useState<string | null>(null); // null = search box hidden
  const [printing, setPrinting] = useState<JobSheet | null>(null);
  const [paying, setPaying] = useState<JobSheet | null>(null);
  const [amount, setAmount] = useState('');
  const [discount, setDiscount] = useState('');
  const [saving, setSaving] = useState(false);

  const openPay = (j: JobSheet) => {
    setAmount(String(balance(j)));
    setDiscount('');
    setPaying(j);
  };
  const savePay = async () => {
    if (!paying) return;
    setSaving(true);
    try {
      const updated = await receiveJobPayment(paying.id, Number(amount), Number(discount));
      setJobs(list => list?.map(j => (j.id === updated.id ? { ...j, advance: updated.advance, discount: updated.discount } : j)));
      setPaying(null);
      showSuccess('Payment received', `${inr(Number(amount))} received${Number(discount) ? ` + ${inr(Number(discount))} discount` : ''} for Job #${paying.number}.`);
    } catch (e) {
      showError(e, 'Could not save payment');
    } finally {
      setSaving(false);
    }
  };

  const navigation = useNavigation<NativeStackNavigationProp<RootStack>>();
  const { bottom } = useSafeAreaInsets();
  const load = useCallback(() => {
    // Older server (not yet updated) has no date / prices / paid: fill blanks instead of crashing.
    getJobSheets()
      .then(list => setJobs(list.map(j => ({ ...j, createdAt: j.createdAt ?? '', problems: j.problems ?? [], advance: j.advance ?? 0, photo: j.photo ?? null })))).catch(e => showError(e, 'Could not load repairs'));
  }, []);
  // Reload whenever the tab is shown, so a just-created job sheet appears.
  useFocusEffect(load);

  const sections = useMemo(() => {
    const q = (query ?? '').trim().toLowerCase();
    const hit = (j: JobSheet) => !q || [j.customer, j.customerPhone, j.number, j.device, j.problem].some(v => matches(v, q));
    return byDay((jobs ?? []).filter(j => IN_TAB[tab].includes(j.status) && hit(j)));
  }, [jobs, tab, query]);

  const cancel = (j: JobSheet) =>
    Alert.alert('Cancel repair?', `Job #${j.number} for ${j.customer} will move to Cancelled.`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel repair',
        style: 'destructive',
        onPress: () =>
          cancelJob(j.id)
            .then(load)
            .catch(e => showError(e, 'Could not cancel')),
      },
    ]);

  const counts = useMemo(() => tabCounts(jobs ?? []), [jobs]);

  return (
    <View style={s.screen}>
      <BackHeader
        title="Repair Orders"
        onBack={() => {
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.navigate('Main', { screen: 'Home' });
        }}
        right={
          <Pressable style={s.searchBtn} onPress={() => setQuery(q => (q === null ? '' : null))} accessibilityRole="button" accessibilityLabel="Search repairs">
            <Search width={20} height={20} />
          </Pressable>
        }
      />
      {query !== null && (
        <TextInput style={s.search} value={query} onChangeText={setQuery} placeholder="Name, phone, job no. or model" placeholderTextColor={colors.gray} autoFocus />
      )}
      <View style={s.tabs}>
        {TABS.map(([k, label]) => {
          const cnt = counts[k];
          const active = tab === k;
          return (
            <Pressable
              key={k}
              style={[s.tab, active && s.tabOn]}
              onPress={() => setTab(k)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}>
              <View style={s.tabContent}>
                <Text style={[s.tabText, active && s.tabTextOn]} numberOfLines={1}>
                  {label}
                </Text>
                {jobs !== undefined && (
                  <View style={[s.tabBadge, active && s.tabBadgeOn]}>
                    <Text style={[s.tabBadgeText, active && s.tabBadgeTextOn]}>{cnt}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      {!jobs ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={j => j.id}
          contentContainerStyle={s.body}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <View style={s.day}>
              <Calendar width={16} height={16} />
              <Text style={s.dayText}>{section.title}</Text>
              <Text style={[s.pill, { backgroundColor: '#16a34a' }]}>{inr(section.total)}</Text>
              <Text style={[s.pill, { backgroundColor: colors.primary }]}>
                {section.data.length} Order{section.data.length === 1 ? '' : 's'}
              </Text>
            </View>
          )}
          renderItem={({ item }) => (
            <OrderCard
              job={item}
              onOpen={() => navigation.navigate('JobSheetDetails', { jobId: item.id })}
              onUpdateStatus={() => navigation.navigate('UpdateJobStatus', { jobId: item.id })}
              onCancel={tab === 'pending' || tab === 'repaired' ? () => cancel(item) : undefined}
              onPrint={() => setPrinting(item)}
              onPay={() => openPay(item)}
            />
          )}
          ListEmptyComponent={<Text style={s.empty}>No repairs here.</Text>}
        />
      )}
      {/* Always visible at the bottom, however long the list. */}
      <View style={[s.bar, { paddingBottom: Math.max(bottom, 12) }]}>
        <AddButton title="New Job Sheet" onPress={() => navigation.navigate('NewJobSheet')} />
      </View>
      <RepairPrintSheet job={printing} onClose={() => setPrinting(null)} />
      <Dialog
        visible={!!paying}
        onClose={() => setPaying(null)}
        iconBg="#e7f7ed"
        icon={<Text style={{ fontSize: 20 }}>₹</Text>}
        title="Receive Payment"
        body={paying ? `Job #${paying.number} · ${paying.customer}\nTotal ${inr(paying.amount)} · Paid ${inr(paying.advance)} · Balance ${inr(balance(paying))}` : ''}>
        <Field label="Amount received" value={amount} onChangeText={t => setAmount(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="₹ amount" style={{ flex: 0 }} />
        <Field label="Discount" value={discount} onChangeText={t => setDiscount(t.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="₹ 0" style={{ flex: 0 }} />
        {paying && Number(amount) + Number(discount) > 0 && (
          <Text style={{ fontSize: 12, color: colors.gray }}>Balance after this: {inr(Math.max(0, balance(paying) - Number(amount) - Number(discount)))}</Text>
        )}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button kind="outline" small title="Cancel" onPress={() => setPaying(null)} style={{ flex: 1 }} />
          <Button
            small
            title="Save"
            onPress={savePay}
            loading={saving}
            disabled={!paying || !(Number(amount) + Number(discount) > 0) || Number(amount) + Number(discount) > balance(paying)}
            style={{ flex: 1 }}
          />
        </View>
      </Dialog>
    </View>
  );
}

const s = StyleSheet.create({
  payBtn: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#e7f7ed', borderWidth: 1, borderColor: '#b7e4c7', borderRadius: 10, paddingVertical: 9 },
  payText: { fontSize: 14, fontWeight: '700', color: '#168c50' },
  screen: { flex: 1, backgroundColor: colors.bg },
  searchBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  search: { margin: 12, marginBottom: 0, backgroundColor: colors.white, borderRadius: 10, paddingHorizontal: 14, height: 44, color: colors.refInk, borderWidth: 1, borderColor: colors.divider },
  tabs: { flexDirection: 'row', backgroundColor: colors.white, paddingHorizontal: 6, paddingVertical: 8, gap: 4, borderBottomWidth: 1, borderBottomColor: colors.divider },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 2, borderRadius: 10 },
  tabOn: { backgroundColor: colors.blueTint },
  tabContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabText: { fontSize: 13, fontWeight: '600', color: colors.gray },
  tabTextOn: { color: colors.primary, fontWeight: '700' },
  tabBadge: { backgroundColor: '#e9ecef', borderRadius: 10, paddingHorizontal: 5, paddingVertical: 1, minWidth: 18, alignItems: 'center', justifyContent: 'center' },
  tabBadgeOn: { backgroundColor: colors.primary },
  tabBadgeText: { fontSize: 11, fontWeight: '700', color: colors.refInk },
  tabBadgeTextOn: { color: colors.white },
  body: { padding: 12, gap: 12, paddingBottom: 24 },
  day: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.blueTint, borderWidth: 1.5, borderColor: '#9ec5fe', borderRadius: 24, paddingHorizontal: 14, paddingVertical: 6, marginTop: 8 },
  dayText: { fontSize: 14, fontWeight: '700', color: colors.refInk },
  pill: { color: colors.white, fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  card: { backgroundColor: colors.white, borderRadius: 16, borderWidth: 1.5, borderColor: '#bcd4fb', overflow: 'hidden' },
  cardBody: { padding: 12, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.refInk },
  when: { fontSize: 12, fontWeight: '600', color: '#3f4fa8' },
  number: { fontSize: 13, fontWeight: '700', color: '#3f4fa8', backgroundColor: '#eef4ff', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  photo: { width: 96, height: 112, borderRadius: 10, backgroundColor: colors.bg },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  device: { alignSelf: 'flex-start', backgroundColor: '#f1f2f5', color: colors.refInk, fontSize: 14, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, overflow: 'hidden' },
  progress: { backgroundColor: colors.blueTint, color: colors.primary, fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  problem: { alignSelf: 'flex-start', backgroundColor: '#fdecec', color: '#b42318', fontSize: 13, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, overflow: 'hidden' },
  money: { flexDirection: 'row', borderWidth: 1, borderColor: colors.divider, borderRadius: 12, backgroundColor: '#fafbfc', paddingVertical: 8 },
  moneyCell: { flex: 1, paddingHorizontal: 10, gap: 2 },
  moneySep: { borderLeftWidth: 1, borderLeftColor: colors.divider },
  moneyLabel: { fontSize: 10, fontWeight: '600', color: colors.gray, letterSpacing: 0.8 },
  moneyValue: { fontSize: 15, fontWeight: '700' },
  actions: { flexDirection: 'row', backgroundColor: '#e3edfd', paddingVertical: 12 },
  action: { flex: 1, alignItems: 'center' },
  bar: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.white, boxShadow: '0px -4px 12px 0px rgba(0,0,0,0.1)' },
  empty: { textAlign: 'center', color: colors.gray, paddingVertical: 24 },
});
