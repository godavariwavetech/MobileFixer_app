import React, { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { Button } from '../components/Button';
import { cardShadow, colors } from '../theme';
import BrandDevice from '../assets/brand-device.svg';
import Orbit from '../assets/onb1-orbit.svg';
import Wrench from '../assets/wrench.svg';
import Sparkles from '../assets/sparkles.svg';
import Sparkles2 from '../assets/sparkles-2.svg';
import DeviceMobile from '../assets/device-mobile.svg';
import ShieldCheck from '../assets/shield-check.svg';
import Calendar from '../assets/calendar.svg';
import BadgeCheck from '../assets/badge-check.svg';

const CANVAS_W = 393;
const CANVAS_H = 378;

// Figma places rotated items by their rotated bounding box; center the item inside that box and rotate it.
function Tilt({ x, y, w, h, deg, children }: { x: number; y: number; w: number; h: number; deg: number; children: React.ReactNode }) {
  return (
    <View style={{ position: 'absolute', left: x, top: y, width: w, height: h, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ transform: [{ rotate: `${deg}deg` }] }}>{children}</View>
    </View>
  );
}

function Highlight({ Icon, title, sub }: { Icon: typeof Wrench; title: string; sub: string }) {
  return (
    <View style={[s.card, s.highlight]}>
      <View style={s.iconBox}>
        <Icon width={19} height={19} />
      </View>
      <View style={{ gap: 3 }}>
        <Text style={s.hlTitle}>{title}</Text>
        <Text style={s.hlSub}>{sub}</Text>
      </View>
    </View>
  );
}

function Canvas({ glow, children }: { glow: string; children: React.ReactNode }) {
  return (
    <View style={s.canvasWrap}>
      <View style={s.canvas}>
        <Svg style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="g" cx="50%" cy="47%" r="55%">
              <Stop offset="0" stopColor={glow} />
              <Stop offset="1" stopColor="#ffffff" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#g)" />
        </Svg>
        {children}
      </View>
    </View>
  );
}

const Collage1 = () => (
  <Canvas glow="rgb(220,235,255)">
    <Tilt x={41} y={-28.69} w={361.7} h={338.39} deg={-16}>
      <Orbit width={300} height={266} />
    </Tilt>
    <Tilt x={72} y={-20.52} w={305.09} h={351.64} deg={-9}>
      <Image source={require('../assets/onb1-phone.png')} style={{ width: 259, height: 315 }} resizeMode="cover" />
    </Tilt>
    <Tilt x={279.94} y={59} w={68.79} h={68.79} deg={12}>
      <View style={[s.card, s.sticker, { width: 58, height: 58, borderRadius: 20 }]}>
        <Wrench width={27} height={27} />
      </View>
    </Tilt>
    <Tilt x={25} y={171.16} w={99.6} h={112.7} deg={-12}>
      <Image source={require('../assets/onb1-portrait.jpg')} style={s.portrait1} />
    </Tilt>
    <Sparkles width={24} height={24} style={{ position: 'absolute', left: 38, top: 82 }} />
    <Tilt x={112.77} y={296} w={211.75} h={68.86} deg={3}>
      <Highlight Icon={DeviceMobile} title="Phone troubles? Sorted." sub="Repairs, made simple." />
    </Tilt>
    <Tilt x={225.08} y={206} w={163.47} h={51.13} deg={8}>
      <View style={[s.card, { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 }]}>
        <Text style={s.label11}>Screens · Batteries · More</Text>
      </View>
    </Tilt>
  </Canvas>
);

const Collage2 = () => (
  <Canvas glow="rgb(255,235,221)">
    <Tilt x={52.2} y={39} w={265.5} h={289.53} deg={6}>
      <Image source={require('../assets/onb2-technician.jpg')} style={s.technician} />
    </Tilt>
    <Tilt x={23} y={30.28} w={199.31} h={74.78} deg={-5}>
      <Highlight Icon={ShieldCheck} title="Trusted technicians" sub="A little extra peace of mind" />
    </Tilt>
    <Tilt x={267.19} y={213} w={78.78} h={78.78} deg={10}>
      <View style={[s.card, s.sticker, { width: 68, height: 68, borderRadius: 23 }]}>
        <Image source={require('../assets/maintenance.png')} style={{ width: 46, height: 46 }} resizeMode="contain" />
      </View>
    </Tilt>
    <Tilt x={43} y={275.02} w={203.56} h={71.81} deg={-4}>
      <Highlight Icon={Calendar} title="Your time. Your repair." sub="Choose a slot that suits you" />
    </Tilt>
    <Sparkles width={24} height={24} style={{ position: 'absolute', left: 329, top: 85 }} />
    <View style={s.pill}>
      <Text style={[s.label11, { fontSize: 10 }]}>Care in every detail</Text>
    </View>
  </Canvas>
);

const Collage3 = () => (
  <Canvas glow="rgb(225,242,237)">
    <Tilt x={37} y={44.06} w={123.84} h={228.32} deg={-7}>
      <Image source={require('../assets/onb3-a.jpg')} style={[s.story, { height: 218 }]} />
    </Tilt>
    <Tilt x={141.83} y={26} w={102.16} h={240.67} deg={1}>
      <Image source={require('../assets/onb3-b.jpg')} style={[s.story, { height: 239 }]} />
    </Tilt>
    <Tilt x={231.43} y={66} w={123.84} h={228.32} deg={7}>
      <Image source={require('../assets/onb3-c.jpg')} style={[s.story, { height: 218 }]} />
    </Tilt>
    <Sparkles2 width={23} height={23} style={{ position: 'absolute', left: 21, top: 26 }} />
    <Tilt x={60} y={252.71} w={276.5} h={88.19} deg={-3}>
      <View style={[s.card, s.update]}>
        <View style={[s.iconBox, { width: 38, height: 38, borderRadius: 12 }]}>
          <BadgeCheck width={24} height={24} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 9, fontWeight: '700', color: colors.primary }}>MOBILE FIXER</Text>
            <Text style={{ fontSize: 9, color: colors.gray }}>now</Text>
          </View>
          <Text style={s.hlTitle}>Your phone is ready!</Text>
          <Text style={s.hlSub}>All fixed. All set for your day.</Text>
        </View>
      </View>
    </Tilt>
    <View style={s.progress}>
      {[0.25, 0.25, 1].map((o, i) => (
        <View key={i} style={[s.progressBar, { opacity: o }]} />
      ))}
    </View>
  </Canvas>
);

const SLIDES = [
  {
    Collage: Collage1,
    eyebrow: 'MEET MOBILE FIXER',
    title: 'A little fix.\nA fresh start.',
    body: 'Cracked screen or a tired battery? Get your phone back to its best, without the stress.',
  },
  {
    Collage: Collage2,
    eyebrow: 'GOOD HANDS. GREAT CARE.',
    title: 'Expert care.\nZero guesswork.',
    body: 'Find a trusted technician, choose your repair, and pick a time that works for you.',
  },
  {
    Collage: Collage3,
    eyebrow: 'LESS WORRY. MORE LIVING.',
    title: 'Back to your phone.\nBack to your day.',
    body: 'Follow your repair from start to finish. We’ll keep you in the loop, every step.',
  },
];

export function OnboardingScreen({ navigation }: NativeStackScreenProps<RootStack, 'Onboarding'>) {
  const { width } = useWindowDimensions();
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const last = page === SLIDES.length - 1;
  const toLogin = () => navigation.replace('Login');

  const next = () => {
    if (last) return toLogin();
    pager.current?.scrollTo({ x: width * (page + 1), animated: true });
    setPage(page + 1);
  };

  return (
    <SafeAreaView style={s.screen}>
      <View style={s.topBar}>
        <View style={s.wordmark}>
          <BrandDevice width={24} height={24} />
          <Text style={s.wordmarkText}>Mobile Fixer</Text>
        </View>
        <Pressable onPress={toLogin} hitSlop={12}>
          <Text style={s.skip}>Skip</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={e => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}>
        {SLIDES.map(({ Collage, eyebrow, title, body }) => (
          <View key={eyebrow} style={{ width }}>
            <Collage />
            <View style={s.copy}>
              <Text style={s.eyebrow}>{eyebrow}</Text>
              <Text style={s.title}>{title}</Text>
              <Text style={s.body}>{body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={s.actions}>
        <View style={s.dots}>
          {SLIDES.map((_, i) => (
            <View key={i} style={[s.dot, i === page && s.dotOn]} />
          ))}
        </View>
        <Button title={last ? 'Get started' : 'Next'} onPress={next} style={{ alignSelf: 'stretch', height: 54, borderRadius: 14 }} />
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <Text style={{ fontSize: 12, color: colors.gray }}>Already have an account?</Text>
          <Pressable onPress={toLogin} hitSlop={8}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: colors.primary }}>Log in</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.onbBg },
  topBar: { height: 54, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  wordmarkText: { fontSize: 16, fontWeight: '700', color: colors.heading },
  skip: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: colors.gray },
  // ponytail: collage is fixed at Figma's 393pt; narrower phones clip the edges. Scale it if that looks bad on small devices.
  canvasWrap: { height: CANVAS_H, alignItems: 'center', overflow: 'hidden' },
  canvas: { width: CANVAS_W, height: CANVAS_H },
  card: { backgroundColor: colors.white, boxShadow: cardShadow },
  sticker: { alignItems: 'center', justifyContent: 'center' },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16 },
  iconBox: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  hlTitle: { fontSize: 12, fontWeight: '600', color: colors.heading },
  hlSub: { fontSize: 10, color: colors.gray },
  label11: { fontSize: 11, fontWeight: '600', color: colors.primary },
  portrait1: { width: 81, height: 98, borderRadius: 32, borderWidth: 4, borderColor: colors.white },
  technician: { width: 239, height: 266, borderTopLeftRadius: 90, borderTopRightRadius: 90, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  pill: { position: 'absolute', left: 216, top: 328, backgroundColor: colors.blueTint, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
  story: { width: 98, borderRadius: 42 },
  update: { width: 273, flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, borderRadius: 16 },
  progress: { position: 'absolute', left: 139, top: 354, flexDirection: 'row', gap: 5 },
  progressBar: { width: 35, height: 3, borderRadius: 2, backgroundColor: colors.primary },
  copy: { paddingTop: 8, paddingHorizontal: 28, alignItems: 'center', gap: 12 },
  eyebrow: { fontSize: 11, fontWeight: '700', color: colors.primary },
  title: { fontSize: 32, lineHeight: 37, fontWeight: '700', color: colors.heading, textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 22, color: colors.gray, textAlign: 'center' },
  actions: { paddingTop: 24, paddingBottom: 20, paddingHorizontal: 24, alignItems: 'center', gap: 20 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.dotOff },
  dotOn: { width: 24, backgroundColor: colors.primary },
});
