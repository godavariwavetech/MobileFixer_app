import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMe, User } from '../api';
import { TabHeader } from '../components/ui';
import { colors } from '../theme';
import CaretRight from '../assets/ic/caret-right.svg';
import Users from '../assets/ic/users.svg';
import UserIcon from '../assets/ic/user.svg';
import FileText from '../assets/ic/file-text.svg';
import ShieldCheck from '../assets/ic/shield-check.svg';
import Chat from '../assets/ic/chat.svg';
import Pencil from '../assets/ic/pencil.svg';
import Wallet from '../assets/ic/wallet.svg';
import CreditCard from '../assets/ic/credit-card.svg';
import Receipt from '../assets/ic/receipt.svg';
import DeviceMobile from '../assets/ic/device-mobile.svg';
import Sliders from '../assets/ic/sliders.svg';
import Question from '../assets/ic/question.svg';
import SignOut from '../assets/ic/sign-out.svg';

type Item = { label: string; Icon: typeof Users; to?: 'Customers' | 'Technicians' | 'ChatList' | 'Enquiries' | 'MWallet' | 'Notes' | 'BillDashboard' | 'RechargeHome' | 'DcHome'; rc?: boolean };

const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: 'BUSINESS',
    items: [
      { label: 'Customers', Icon: Users, to: 'Customers' },
      { label: 'Technicians', Icon: UserIcon, to: 'Technicians' },
      { label: 'Documents', Icon: FileText },
      { label: 'Insurance', Icon: ShieldCheck, to: 'DcHome' },
      { label: 'Service Enquiries', Icon: Chat, to: 'Enquiries' },
      { label: 'Shop Notes', Icon: Pencil, to: 'Notes' },
    ],
  },
  {
    title: 'WALLET & BILLS',
    items: [
      { label: 'm wallet', Icon: Wallet, to: 'MWallet' },
      { label: 'RC WALLET', Icon: CreditCard, to: 'MWallet', rc: true },
      { label: 'm BILL', Icon: Receipt, to: 'BillDashboard' },
      { label: 'Recharges', Icon: DeviceMobile, to: 'RechargeHome' },
    ],
  },
  {
    title: 'SUPPORT',
    items: [
      { label: 'Settings', Icon: Sliders },
      { label: 'Help & Support', Icon: Question },
    ],
  },
];

function Row({ Icon, label, danger, onPress, last }: Item & { danger?: boolean; onPress?: () => void; last?: boolean }) {
  return (
    <>
      <Pressable style={s.row} onPress={onPress} accessibilityRole="button">
        <View style={[s.iconBox, danger && { backgroundColor: '#feecea' }]}>
          <Icon width={18} height={18} />
        </View>
        <Text style={[s.rowText, danger && { color: colors.danger }]}>{label}</Text>
        {!danger && <CaretRight width={16} height={16} />}
      </Pressable>
      {!last && <View style={s.divider} />}
    </>
  );
}

export function MoreScreen({ onLogout }: { onLogout: () => void }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStack>>();
  const [me, setMe] = useState<User>();
  useFocusEffect(
    useCallback(() => {
      getMe().then(setMe).catch(() => {});
    }, []),
  );

  return (
    <View style={s.screen}>
      <TabHeader title="More" />
      <ScrollView contentContainerStyle={s.body}>
        <Pressable style={s.profile} onPress={() => navigation.navigate('Profile')} accessibilityRole="button" accessibilityLabel="My profile">
          <View style={s.avatar}>
            <Text style={s.avatarText}>{(me?.name || me?.shopName || '')[0] ?? ''}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.name}>{me?.name || 'Add your name'}</Text>
            <Text style={s.shop}>{me?.shopName}</Text>
          </View>
          <CaretRight width={16} height={16} />
        </Pressable>

        {SECTIONS.map(sec => (
          <View key={sec.title} style={{ gap: 8 }}>
            <Text style={s.secTitle}>{sec.title}</Text>
            <View style={s.list}>
              {sec.items.map((it, i) => (
                <Row key={it.label} {...it} onPress={it.to && (() => (it.rc ? navigation.navigate('MWallet', { wallet: 'rc' }) : navigation.navigate(it.to!)))} last={i === sec.items.length - 1 && sec.title !== 'SUPPORT'} />
              ))}
              {sec.title === 'SUPPORT' && <Row label="Log out" Icon={SignOut} danger last onPress={onLogout} />}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  profile: { backgroundColor: colors.white, borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '700', color: colors.primary },
  name: { fontSize: 16, fontWeight: '700', color: colors.refInk },
  shop: { fontSize: 13, color: colors.gray },
  secTitle: { fontSize: 12, fontWeight: '500', letterSpacing: 0.48, color: colors.gray },
  list: { backgroundColor: colors.white, borderRadius: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  iconBox: { width: 32, height: 32, borderRadius: 10, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.refInk },
  divider: { height: 1, marginLeft: 56, backgroundColor: colors.divider },
});
