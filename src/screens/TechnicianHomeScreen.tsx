import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStack } from '../../App';
import { getJobSheets, JobSheet } from '../api';
import { Button } from '../components/Button';
import { Badge, Segment, STATUS, TabHeader } from '../components/ui';
import { due } from '../format';
import { showError } from '../notify';
import { colors } from '../theme';
import { TechnicianDetailsContent } from './TechnicianScreens';
import UserIcon from '../assets/tech/user.svg';

type Filter = 'active' | 'ready' | 'all';

export function TechnicianHomeScreen({ navigation }: NativeStackScreenProps<RootStack, 'Main'>) {
  const [jobs, setJobs] = useState<JobSheet[]>();
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('active');
  const { bottom } = useSafeAreaInsets();

  const load = useCallback(async () => {
    setFailed(false);
    setRefreshing(true);
    try { setJobs(await getJobSheets()); }
    catch (e) { setFailed(true); showError(e, 'Could not load your jobs'); }
    finally { setRefreshing(false); }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const shown = (jobs ?? []).filter(job => filter === 'all' || (filter === 'ready' ? job.status === 'ready' : job.status === 'pending' || job.status === 'in_progress'));

  return (
    <View style={s.screen}>
      <TabHeader title="My Repair Jobs" />
      <View style={s.actions}>
        <Pressable style={({ pressed }) => [s.actionCard, pressed && s.actionPressed]} onPress={() => navigation.navigate('Profile')} accessibilityRole="button" accessibilityLabel="My Profile">
          <View style={s.actionIcon}><UserIcon width={24} height={24} /></View>
          <View style={s.actionText}><Text style={s.actionTitle}>My Profile</Text><Text style={s.actionHint}>View your details</Text></View>
          <Text style={s.actionArrow}>›</Text>
        </Pressable>
      </View>
      <View style={s.filters}>
        <Segment<Filter> items={[{ key: 'active', label: 'Active' }, { key: 'ready', label: 'Ready' }, { key: 'all', label: 'All' }]} value={filter} onChange={setFilter} />
      </View>
      {!jobs && !failed ? <ActivityIndicator color={colors.primary} /> : failed ? (
        <View style={s.body}><Text style={s.hint}>Could not load your assigned jobs.</Text><Button title="Retry" onPress={load} /></View>
      ) : (
        <FlatList data={shown} keyExtractor={job => job.id} contentContainerStyle={[s.body, { paddingBottom: Math.max(bottom, 16) }]} refreshing={refreshing} onRefresh={load}
          ListEmptyComponent={<Text style={s.hint}>No {filter === 'all' ? '' : `${filter} `}jobs assigned to you.</Text>}
          renderItem={({ item: job }) => (
            <Pressable style={s.card} onPress={() => navigation.navigate('UpdateJobStatus', { jobId: job.id })} accessibilityRole="button">
              <View style={s.row}><Text style={s.title}>{job.number}</Text><Badge {...STATUS[job.status]} /></View>
              <Text style={s.title}>{job.device}</Text>
              <Text style={s.hint}>{job.problem}</Text>
              <Text style={s.hint}>{job.customer} · {job.customerPhone}</Text>
              <Text style={s.hint}>{job.dueAt ? due(job.dueAt) : 'No due date'}{job.priority === 'urgent' ? ' · Urgent' : ''}</Text>
              <Text style={s.link}>View job / Update status</Text>
            </Pressable>
          )} />
      )}
    </View>
  );
}

export function TechnicianProfileScreen({ navigation }: NativeStackScreenProps<RootStack, 'Profile'>) {
  return <TechnicianDetailsContent navigation={navigation} self />;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  actions: { padding: 16, gap: 12 },
  actionCard: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: '#c7d8fa', backgroundColor: colors.white },
  actionPressed: { backgroundColor: '#eef4ff' },
  actionIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, gap: 4 },
  actionTitle: { color: colors.primary, fontSize: 16, fontWeight: '700' },
  actionHint: { color: colors.gray, fontSize: 12 },
  actionArrow: { color: colors.primary, fontSize: 28 },
  filters: { paddingHorizontal: 16, paddingBottom: 16 },
  card: { padding: 16, gap: 8, borderRadius: 14, backgroundColor: colors.white },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '600', color: colors.refInk },
  hint: { fontSize: 13, lineHeight: 20, color: colors.gray },
  link: { color: colors.primary, fontSize: 14, fontWeight: '600' },
});
