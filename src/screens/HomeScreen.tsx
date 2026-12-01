import React, { useCallback, useState } from 'react';
import { Image, ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle, useWindowDimensions } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getMe, User } from '../api';
import { GradientHeader } from '../components/ui';
import { colors } from '../theme';
import Search from '../assets/search.svg';
import Chevron from '../assets/chevron.svg';
import Arrow from '../assets/arrow.svg';

const SPRITE = require('../assets/home/sprite.png');

// Figma crops artwork out of larger images with % offsets: [left, top, width, height] relative to the box.
function Crop({ src, w, h, box: [l, t, bw, bh], style }: { src: ImageSourcePropType; w: number; h: number; box: number[]; style?: ViewStyle }) {
  return (
    <View style={[{ width: w, height: h, overflow: 'hidden' }, style]}>
      <Image source={src} style={{ position: 'absolute', left: (l / 100) * w, top: (t / 100) * h, width: (bw / 100) * w, height: (bh / 100) * h }} />
    </View>
  );
}

function SeeAll({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <View style={s.sectionHead}>
      <Text style={s.sectionTitle}>{title}</Text>
      <Pressable style={s.seeAll} hitSlop={8} onPress={onPress}>
        <Text style={s.seeAllText}>See all</Text>
        <Chevron width={16} height={16} />
      </Pressable>
    </View>
  );
}

function Tile({ title, width, img, imgW = 70, imgH = 58, box = [-9.3, -8.93, 115.99, 140.49], onPress }: { title: string; width: number; img: ImageSourcePropType; imgW?: number; imgH?: number; box?: number[]; onPress?: () => void }) {
  return (
    <Pressable style={[s.tile, { width }]} onPress={onPress}>
      <Text style={s.tileTitle}>{title}</Text>
      <Crop src={img} w={imgW} h={imgH} box={box} style={s.tileImg} />
    </Pressable>
  );
}

const ACTIONS = [
  { label: 'Chat Rooms', box: [-83.7, -1434.78, 914.13, 2032.61] },
  { label: 'Enquiries', box: [-296.77, -1400, 904.3, 1989.36] },
  { label: 'Notes', box: [-527.47, -1416.13, 924.18, 2010.75] },
  { label: 'All Actions', box: [-803.57, -1569.05, 1001.19, 2226.19] },
];

export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStack>>();
  const { width } = useWindowDimensions();
  const modules = () => navigation.navigate('BusinessModules');
  const [me, setMe] = useState<User>();
  useFocusEffect(
    useCallback(() => {
      getMe().then(setMe).catch(() => {});
    }, []),
  );

  // Three tiles per row with 13pt gaps, like Figma's 112pt tiles on a 362pt row.
  const tile = (width - 32 - 26) / 3;

  return (
    <View style={s.screen}>
      <GradientHeader style={{ paddingBottom: 16 }}>
        <View style={s.greetRow}>
          <View style={{ gap: 4 }}>
            <Text style={s.brand}>Mobile Fixer</Text>
            <Text style={s.hello}>Hello, {me?.name ?? ''}</Text>
          </View>
          <Pressable onPress={() => navigation.navigate('Profile')} hitSlop={8} accessibilityRole="button" accessibilityLabel="My profile">
            <Image source={require('../assets/home/profile.png')} style={s.avatar} />
          </Pressable>
        </View>
        <Pressable style={s.search} accessibilityRole="search" onPress={() => navigation.navigate('UniversalSearch')}>
          <Search width={20} height={20} />
          <Text style={s.searchText}>Search</Text>
        </Pressable>
      </GradientHeader>

      <ScrollView contentContainerStyle={s.body}>
        <View style={{ gap: 14 }}>
          <SeeAll title="Your Business" onPress={modules} />
          <View style={{ gap: 12 }}>
            <View style={s.row}>
              <Tile title={'Sales\nDetails'} width={tile} img={require('../assets/home/sales.png')} onPress={() => navigation.navigate('SalesDetails')} />
              <Tile title="Catalog" width={tile} img={require('../assets/home/catalog.png')} onPress={() => navigation.navigate('Catalog')} />
              <Tile title="Insurance" width={tile} img={require('../assets/home/insurance.png')} onPress={() => navigation.navigate('DcHome')} />
            </View>
            <View style={s.row}>
              <Pressable style={[s.repair, { width: tile * 2 + 13 }]} onPress={() => navigation.navigate('Main', { screen: 'Repairs' })}>
                <View style={{ paddingHorizontal: 12, gap: 8 }}>
                  <View style={{ gap: 4 }}>
                    <Text style={s.repairTitle}>Mobile Repair</Text>
                    <Text style={s.repairSub}>Manage repair jobs</Text>
                  </View>
                  <View style={s.repairPill}>
                    <Arrow width={17} height={17} />
                  </View>
                </View>
                <Crop src={require('../assets/home/repair.png')} w={99} h={104} box={[-3.06, 15.84, 106.12, 100]} />
              </Pressable>
              <Tile title="Bill Free" width={tile} img={require('../assets/home/billfree.png')} imgW={76} imgH={66} box={[0, -5.42, 100, 120.69]} onPress={() => navigation.navigate('BillDashboard')} />
            </View>
          </View>
        </View>

        <View style={{ gap: 14 }}>
          <SeeAll title="Services & tools" onPress={modules} />
          <View style={{ gap: 16 }}>
            <Pressable style={s.imei} onPress={() => navigation.navigate('ImeiCheck')}>
              <Image source={require('../assets/home/recharge.png')} style={s.imeiArt} />
              <Text style={s.imeiText}>IMEI Mobile Check</Text>
            </Pressable>
            <View style={s.row}>
              {ACTIONS.map(a => (
                <Pressable key={a.label} style={s.action} onPress={{ 'All Actions': modules, 'Chat Rooms': () => navigation.navigate('ChatList'), Enquiries: () => navigation.navigate('Enquiries') }[a.label]}>
                  <Crop src={SPRITE} w={36} h={36} box={a.box} style={{ borderRadius: 8 }} />
                  <Text style={s.actionText}>{a.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* ponytail: sponsor is static; move to an API field once sponsors are managed from the backend. */}
        <View style={s.sponsor}>
          <View style={{ width: 171 }}>
            <Text style={{ fontSize: 10, lineHeight: 14, color: colors.refInk }}>SPONSORED</Text>
            <Text style={s.sponsorName}>ANKIT JAIN</Text>
            <Text style={{ fontSize: 12, lineHeight: 16, color: colors.refInk }}>Multi-brand Mobile Store</Text>
          </View>
          <Crop src={SPRITE} w={168} h={114} box={[-204.87, -992.81, 372.12, 1222.22]} />
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  greetRow: { paddingTop: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 14, fontWeight: '500', color: colors.white },
  hello: { fontSize: 22, fontWeight: '800', color: colors.white },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  search: { marginTop: 16, marginHorizontal: 16, height: 44, borderRadius: 16, backgroundColor: '#f2f5f8', flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12 },
  searchText: { fontSize: 14, lineHeight: 20, color: colors.refMuted },
  body: { padding: 16, gap: 16 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: colors.refInk },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  seeAllText: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: colors.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  tile: { height: 104, borderRadius: 12, backgroundColor: '#f2f4f9', paddingTop: 12, justifyContent: 'space-between', overflow: 'hidden' },
  tileTitle: { paddingHorizontal: 12, fontSize: 14, lineHeight: 18, fontWeight: '500', color: colors.refInk },
  tileImg: { alignSelf: 'flex-end', marginRight: 8, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  repair: { height: 104, borderRadius: 12, backgroundColor: '#feebf3', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden' },
  repairTitle: { fontSize: 16, fontWeight: '700', color: colors.refInk },
  repairSub: { fontSize: 10, color: colors.refMuted },
  repairPill: { width: 38, height: 24, borderRadius: 12, backgroundColor: '#ee1968', alignItems: 'center', justifyContent: 'center' },
  imei: { backgroundColor: '#ff3535', borderRadius: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  imeiArt: { width: 36, height: 36, borderRadius: 8, backgroundColor: colors.white },
  imeiText: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: colors.white },
  action: { flex: 1, height: 72, alignItems: 'center', gap: 6 },
  actionText: { fontSize: 12, lineHeight: 16, color: colors.refInk, textAlign: 'center' },
  sponsor: { height: 126, borderRadius: 12, backgroundColor: '#fff4db', paddingLeft: 16, paddingTop: 12, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  sponsorName: { fontSize: 24, lineHeight: 26, fontWeight: '900', color: colors.refInk },
});
