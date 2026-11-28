import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { ChatMessage, ChatRoom, getChatRoom, getChatRooms, getMessages, ME, Person, sendMessage, setRoomMuted } from '../api';
import { pickFile } from '../components/form';
import { Avatar, GradientHeader, RoundBtn, Segment } from '../components/ui';
import { chatTime, dayLabel, time } from '../format';
import { colors } from '../theme';
import Back from '../assets/chat/back.svg';
import Search from '../assets/chat/search.svg';
import Ticks from '../assets/chat/ticks.svg';
import TicksSm from '../assets/chat/ticks-sm.svg';
import More from '../assets/chat/more.svg';
import Attach from '../assets/chat/attach.svg';
import Send from '../assets/chat/send.svg';
import ImageIcon from '../assets/chat/image.svg';
import FileIcon from '../assets/chat/file.svg';
import Bell from '../assets/chat/bell.svg';
import Chev from '../assets/chat/chev.svg';

import { showError } from '../notify';
import { setRoomPush } from '../push';
const LINE = '#e3eaf8';

// Mobile Fixer-wide retailer groups: every retailer (shop owner) is in the Sales and Service groups.
// Groups are created by the admin; technicians have no chat.
const POLL_MS = 5000;

// ---------- List ----------

type Tab = 'all' | 'sales' | 'service';

export function ChatListScreen({ navigation }: NativeStackScreenProps<RootStack, 'ChatList'>) {
  const [rooms, setRooms] = useState<ChatRoom[]>();
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');

  // Refresh on return so unread counts and last messages are current.
  useFocusEffect(
    useCallback(() => {
      getChatRooms().then(setRooms).catch(e => showError(e, 'Could not load chat'));
    }, []),
  );

  const needle = q.trim().toLowerCase();
  const shown = (rooms ?? []).filter(
    r => (tab === 'all' || r.category === tab) && (!needle || r.name.toLowerCase().includes(needle) || r.last?.text.toLowerCase().includes(needle)),
  );

  return (
    <View style={s.screen}>
      <GradientHeader style={{ paddingBottom: 16 }}>
        <View style={s.bar}>
          <RoundBtn label="Back" onPress={navigation.goBack}>
            <Back width={22} height={22} />
          </RoundBtn>
          <Text style={s.title}>Retailer Chat</Text>
          <RoundBtn label="" />
        </View>
        <View style={s.search}>
          <Search width={20} height={20} />
          <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Search groups and messages" placeholderTextColor="#9ca3af" returnKeyType="search" />
        </View>
      </GradientHeader>

      {!rooms ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Segment<Tab> items={[{ key: 'all', label: 'All' }, { key: 'sales', label: 'Sales' }, { key: 'service', label: 'Service' }]} value={tab} onChange={setTab} />
          <View style={s.card}>
            {shown.length === 0 && <Text style={s.empty}>No conversations found.</Text>}
            {shown.map((r, i) => {
              const unread = r.unread > 0;
              const mine = r.last?.authorId === ME;
              return (
                <Pressable key={r.id} style={[s.row, i > 0 && s.divider]} onPress={() => navigation.navigate('ChatRoom', { id: r.id })}>
                  <Avatar name={r.name} color={r.color} size={48} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.roomName} numberOfLines={1}>
                      {r.name}
                    </Text>
                    <Text style={[s.preview, unread && s.previewUnread]} numberOfLines={1}>
                      {r.last ? `${r.last.authorName}: ${r.last.text}` : 'No messages yet'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    {r.last && <Text style={[s.time, unread && s.timeUnread]}>{chatTime(r.last.at)}</Text>}
                    {unread ? (
                      <View style={s.badge}>
                        <Text style={s.badgeText}>{r.unread}</Text>
                      </View>
                    ) : mine ? (
                      <Ticks width={16} height={16} />
                    ) : (
                      <View style={{ height: 16 }} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

// ---------- Conversation ----------

export function ChatRoomScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'ChatRoom'>) {
  const { id } = route.params;
  const { bottom } = useSafeAreaInsets();
  const list = useRef<FlatList<ChatMessage>>(null);
  const [room, setRoom] = useState<ChatRoom>();
  const [messages, setMessages] = useState<ChatMessage[]>();
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const lastId = useRef<string | undefined>(undefined);
  const add = useCallback((r: { messages: ChatMessage[]; people: Record<string, Person> }) => {
    if (!r.messages.length) return;
    lastId.current = r.messages[r.messages.length - 1].id;
    setPeople(p => ({ ...p, ...r.people }));
    setMessages(ms => {
      const have = new Set((ms ?? []).map(m => m.id));
      return [...(ms ?? []), ...r.messages.filter(m => !have.has(m.id))];
    });
  }, []);

  useEffect(() => {
    getChatRoom(id).then(r => setRoom(r.room)).catch(e => showError(e, 'Could not open group'));
    getMessages(id)
      .then(r => {
        setMessages([]);
        add(r);
      })
      .catch(e => showError(e, 'Could not load messages'));
    // Other retailers' messages arrive every few seconds while the group is open.
    const t = setInterval(() => getMessages(id, lastId.current).then(add).catch(() => {}), POLL_MS);
    return () => clearInterval(t);
  }, [id, add]);

  const send = async (attachment?: Awaited<ReturnType<typeof pickFile>>) => {
    const body = text.trim();
    if (!body && !attachment) return;
    setSending(true);
    try {
      const m = await sendMessage(id, body, attachment ?? undefined);
      add({ messages: [m], people: {} });
      if (!attachment) setText('');
    } catch (e) {
      showError(e, 'Message not sent');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={s.screen}>
      <GradientHeader style={{ paddingBottom: 16 }}>
        <View style={[s.bar, { gap: 10 }]}>
          <RoundBtn label="Back" onPress={navigation.goBack}>
            <Back width={22} height={22} />
          </RoundBtn>
          {room && <Avatar name={room.name} color="#5b86f0" size={40} border />}
          <Pressable style={{ flex: 1, gap: 2 }} onPress={() => navigation.navigate('ChatRoomInfo', { id })}>
            <Text style={s.headName} numberOfLines={1}>
              {room?.name ?? ''}
            </Text>
            {room && <Text style={s.headSub}>{`${room.memberCount} retailers · ${room.category === 'sales' ? 'Sales' : 'Service'} group`}</Text>}
          </Pressable>
          <RoundBtn label="Room info" onPress={() => navigation.navigate('ChatRoomInfo', { id })}>
            <More width={22} height={22} />
          </RoundBtn>
        </View>
      </GradientHeader>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {!messages ? (
          <ActivityIndicator style={{ marginTop: 40, flex: 1 }} color={colors.primary} />
        ) : (
          <FlatList
            ref={list}
            data={messages}
            keyExtractor={m => m.id}
            contentContainerStyle={{ padding: 16, gap: 14 }}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
            ListEmptyComponent={<Text style={s.empty}>No messages yet. Ask other retailers anything — e.g. "Is iPhone 17 available?"</Text>}
            renderItem={({ item: m, index }) => {
              const mine = m.authorId === ME;
              const p = people[m.authorId];
              const newDay = index === 0 || dayLabel(messages[index - 1].at) !== dayLabel(m.at);
              const body = m.attachment ? `📎 ${m.attachment.name}${m.text ? `\n${m.text}` : ''}` : m.text;
              return (
                <View style={{ gap: 14 }}>
                  {newDay && (
                    <View style={s.dayChip}>
                      <Text style={s.dayText}>{dayLabel(m.at)}</Text>
                    </View>
                  )}
                  <View style={[{ flexDirection: 'row', gap: 8 }, mine && { justifyContent: 'flex-end' }]}>
                    {!mine && <Avatar name={p?.name ?? '?'} color={p?.color ?? colors.gray} size={32} />}
                    <View style={{ gap: 4, maxWidth: '75%', alignItems: mine ? 'flex-end' : 'flex-start' }}>
                      {!mine && p && (
                        <Pressable onPress={() => p.phone && Linking.openURL(`tel:${p.phone}`)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Call ${p.name}`}>
                          <Text style={s.author} numberOfLines={1}>
                            {p.name}
                            {p.shop && p.shop !== p.name ? <Text style={s.authorShop}>{` · ${p.shop}`}</Text> : null}
                          </Text>
                          {!!p.phone && <Text style={s.authorPhone}>{`+91 ${p.phone.slice(0, 5)} ${p.phone.slice(5)}`}</Text>}
                        </Pressable>
                      )}
                      <View style={[s.bubble, mine ? s.mine : s.theirs]}>
                        <Text style={[s.msg, mine && { color: colors.white }]}>{body}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 }}>
                        <Text style={s.msgTime}>{time(m.at)}</Text>
                        {mine && <TicksSm width={14} height={14} />}
                      </View>
                    </View>
                  </View>
                </View>
              );
            }}
          />
        )}

        <View style={[s.composer, { paddingBottom: Math.max(bottom, 6) }]}>
          <Pressable style={s.attach} onPress={() => pickFile().then(f => f && send(f))} accessibilityRole="button" accessibilityLabel="Attach file">
            <Attach width={22} height={22} />
          </Pressable>
          <TextInput
            style={s.input}
            value={text}
            onChangeText={setText}
            placeholder="Type a message..."
            placeholderTextColor="#9ca3af"
            multiline
            accessibilityLabel="Message"
          />
          <Pressable style={[s.send, (!text.trim() || sending) && { opacity: 0.5 }]} disabled={!text.trim() || sending} onPress={() => send()} accessibilityRole="button" accessibilityLabel="Send">
            <Send width={20} height={20} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// ---------- Room info ----------

export function ChatRoomInfoScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'ChatRoomInfo'>) {
  const { id } = route.params;
  const [room, setRoom] = useState<ChatRoom>();
  const [members, setMembers] = useState<Person[]>([]);

  useEffect(() => {
    getChatRoom(id).then(r => {
      setRoom(r.room);
      setMembers(r.members);
    });
  }, [id]);

  const toggleMute = (muted: boolean) => {
    setRoom(r => r && { ...r, muted });
    setRoomMuted(id, muted)
      .then(() => room && setRoomPush(room.topic, !muted))
      .catch(() => setRoom(r => r && { ...r, muted: !muted }));
  };


  return (
    <View style={s.screen}>
      <GradientHeader style={{ paddingBottom: 16 }}>
        <View style={s.bar}>
          <RoundBtn label="Back" onPress={navigation.goBack}>
            <Back width={22} height={22} />
          </RoundBtn>
          <Text style={s.title}>Group Info</Text>
          <RoundBtn label="" />
        </View>
      </GradientHeader>

      {!room ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={s.body}>
          <View style={[s.card, { alignItems: 'center', paddingVertical: 20, gap: 6 }]}>
            <Avatar name={room.name} color={room.color} size={80} />
            <Text style={s.infoName}>{room.name}</Text>
            <View style={s.pill}>
              <Text style={s.pillText}>{`${room.category === 'sales' ? 'Sales' : 'Service'} group · ${room.memberCount} retailers`}</Text>
            </View>
          </View>

          {/* ponytail: media / file galleries have no Figma screens yet; rows are informational. */}
          <View style={s.card}>
            <View style={s.action}>
              <View style={s.actionIcon}>
                <ImageIcon width={18} height={18} />
              </View>
              <Text style={s.actionText}>Shared Media</Text>
              <Text style={s.count}>{room.media}</Text>
              <Chev width={18} height={18} />
            </View>
            <View style={[s.action, s.divider]}>
              <View style={s.actionIcon}>
                <FileIcon width={18} height={18} />
              </View>
              <Text style={s.actionText}>Shared Files</Text>
              <Text style={s.count}>{room.files}</Text>
              <Chev width={18} height={18} />
            </View>
            <View style={[s.action, s.divider]}>
              <View style={s.actionIcon}>
                <Bell width={18} height={18} />
              </View>
              <Text style={s.actionText}>Mute Notifications</Text>
              <Switch value={room.muted} onValueChange={toggleMute} trackColor={{ true: colors.primary }} accessibilityLabel="Mute notifications" />
            </View>
          </View>

          <Text style={s.section}>RETAILERS</Text>
          <View style={s.card}>
            {members.map((m, i) => (
              <View key={m.id} style={[s.member, i > 0 && s.divider]}>
                <Avatar name={m.name} color={m.color} size={38} />
                <View style={{ gap: 2 }}>
                  <Text style={s.roomName}>{m.id === ME ? `${m.name} (You)` : m.name}</Text>
                  <Text style={s.memberRole}>{[m.shop !== m.name ? m.shop : '', m.phone && `+91 ${m.phone}`].filter(Boolean).join(' · ')}</Text>
                </View>
              </View>
            ))}
          </View>

        </ScrollView>
      )}

    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  bar: { height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.white, textAlign: 'center' },
  search: { marginTop: 12, marginHorizontal: 16, height: 46, borderRadius: 12, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontSize: 14, color: colors.refInk, padding: 0 },
  body: { padding: 16, gap: 16 },
  card: { backgroundColor: colors.white, borderRadius: 16, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: LINE },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  roomName: { fontSize: 15, fontWeight: '600', color: colors.refInk },
  preview: { fontSize: 13, color: colors.gray },
  previewUnread: { fontWeight: '500', color: colors.refInk },
  time: { fontSize: 11, color: colors.gray },
  timeUnread: { fontWeight: '600', color: colors.primary },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '600', color: colors.white },
  empty: { textAlign: 'center', color: colors.gray, padding: 24 },
  headName: { fontSize: 16, fontWeight: '700', color: colors.white },
  headSub: { fontSize: 12, color: colors.white, opacity: 0.8 },
  dayChip: { alignSelf: 'center', backgroundColor: colors.white, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4 },
  dayText: { fontSize: 12, fontWeight: '500', color: colors.gray },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  theirs: { backgroundColor: colors.white, borderBottomLeftRadius: 4 },
  mine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  msg: { fontSize: 15, lineHeight: 21, color: colors.refInk },
  msgTime: { fontSize: 11, fontWeight: '500', color: colors.gray },
  composer: { backgroundColor: colors.white, flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingTop: 10, paddingHorizontal: 16 },
  attach: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: '#eef4ff', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 14, color: colors.refInk },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  infoName: { fontSize: 20, fontWeight: '700', color: colors.refInk },
  pill: { backgroundColor: '#e3ecfd', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { fontSize: 12, fontWeight: '500', color: colors.primary },
  action: { height: 54, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  actionIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#e3ecfd', alignItems: 'center', justifyContent: 'center' },
  actionText: { flex: 1, fontSize: 15, fontWeight: '500', color: colors.refInk },
  section: { fontSize: 14, fontWeight: '700', color: colors.refInk, marginBottom: -6 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  count: { fontSize: 14, color: colors.gray },
  memberRole: { fontSize: 12, color: colors.gray },
  author: { fontSize: 12, fontWeight: '700', color: colors.primary, paddingHorizontal: 4 },
  authorShop: { fontWeight: '500', color: colors.gray },
  authorPhone: { fontSize: 11, color: colors.gray, paddingHorizontal: 4 },
});
