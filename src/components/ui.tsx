import React from 'react';
import { Image, ImageSourcePropType, KeyboardAvoidingView, Modal, Pressable, StatusBar, StyleSheet, Text, View, ViewStyle } from 'react-native';
import CloseGray from '../assets/ic/close-gray.svg';
import BackRound from '../assets/chat/back.svg';
import { initials } from '../api';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme';
import Plus from '../assets/ic/plus.svg';
import ChevronLeft from '../assets/ic/chevron-left-white.svg';
import Close from '../assets/ic/close-white.svg';

// Blue gradient header with rounded bottom (Home + every tab).
export function GradientHeader({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[s.header, { paddingTop: top }, style]}>
      <StatusBar barStyle="light-content" />
      <Svg style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="hg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#306fe2" />
            <Stop offset="1" stopColor="#06307b" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#hg)" />
      </Svg>
      {children}
    </View>
  );
}

export function TabHeader({ title }: { title: string }) {
  return (
    <GradientHeader style={{ paddingBottom: 8 }}>
      <View style={s.titleRow}>
        <Text style={s.title}>{title}</Text>
      </View>
    </GradientHeader>
  );
}

// Pushed screens: back chevron, centered title, optional close (X) that returns home.
export function BackHeader({ title, onBack, onClose, right }: { title: string; onBack: () => void; onClose?: () => void; right?: React.ReactNode }) {
  return (
    <GradientHeader style={{ paddingBottom: 8 }}>
      <View style={[s.titleRow, s.backRow]}>
        <Pressable style={s.navBtn} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft width={24} height={24} />
        </Pressable>
        <Text style={[s.title, { flex: 1 }]}>{title}</Text>
        {right ? (
          right
        ) : onClose ? (
          <Pressable style={s.navBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Close width={24} height={24} />
          </Pressable>
        ) : (
          <View style={s.navBtn} />
        )}
      </View>
    </GradientHeader>
  );
}

// White segmented control (Today / Week / Month / Year).
export function Segment<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={s.segment}>
      {items.map(it => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[s.segItem, on && s.segOn]}>
            <Text style={[s.segText, on && s.segTextOn]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export type GridItem = { label: string; img: ImageSourcePropType; bg?: string; onPress?: () => void };

// White card with a bold caps title and a 4-column grid of 42pt artwork + label.
export function IconGrid({ title, items }: { title: string; items: GridItem[] }) {
  return (
    <View style={s.panel}>
      <Text style={s.panelTitle}>{title}</Text>
      <View style={s.grid}>
        {items.map(it => (
          <Pressable key={it.label} style={s.gridItem} onPress={it.onPress} accessibilityRole="button">
            <Image source={it.img} style={[s.gridImg, it.bg ? { backgroundColor: it.bg } : null]} />
            <Text style={s.gridLabel} numberOfLines={2}>
              {it.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Centered modal card: tinted icon + close, title, body, then children (fields, actions).
export function Dialog({
  visible,
  onClose,
  icon,
  iconBg,
  title,
  body,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.scrim} behavior="padding">
        <View style={s.dialog}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={[s.dialogIcon, { backgroundColor: iconBg }]}>{icon}</View>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <CloseGray width={20} height={20} />
            </Pressable>
          </View>
          <View style={{ gap: 8 }}>
            <Text style={s.dialogTitle}>{title}</Text>
            <Text style={s.dialogBody}>{body}</Text>
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Bottom sheet: scrim tap / back button closes; content gets the rounded white panel.
export function Sheet({ visible, onClose, children, style }: { visible: boolean; onClose: () => void; children: React.ReactNode; style?: ViewStyle }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable style={s.sheetScrim} onPress={onClose} accessibilityLabel="Close" />
        <View style={[s.sheet, { paddingBottom: Math.max(bottom, 16) }, style]}>{children}</View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SheetHeader({ icon, title, right }: { icon: React.ReactNode; title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={s.sheetIcon}>{icon}</View>
      <Text style={s.sheetTitle}>{title}</Text>
      {right}
    </View>
  );
}

export function Avatar({ name, color, size, border }: { name: string; color: string; size: number; border?: boolean }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }, border && { borderWidth: 2, borderColor: colors.white }]}>
      <Text style={{ color: colors.white, fontWeight: '600', fontSize: size * 0.36 }}>{initials(name)}</Text>
    </View>
  );
}

export function RoundBtn({ onPress, label, children }: { onPress?: () => void; label: string; children?: React.ReactNode }) {
  return (
    <Pressable style={[s.roundBtn, !children && { backgroundColor: 'transparent' }]} onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </Pressable>
  );
}

// Header used by Chat / Technicians: round see-through back button, centered title, optional right button.
export function RoundHeader({ title, onBack, right, children }: { title: string; onBack: () => void; right?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <GradientHeader style={{ paddingBottom: 16 }}>
      <View style={s.roundBar}>
        <RoundBtn label="Back" onPress={onBack}>
          <BackRound width={22} height={22} />
        </RoundBtn>
        <Text style={[s.title, { flex: 1 }]}>{title}</Text>
        {right ?? <RoundBtn label="" />}
      </View>
      {children}
    </GradientHeader>
  );
}

export type Chip<K extends string> = { key: K; label: string; count?: number };

export function Chips<K extends string>({ items, value, onChange, bg }: { items: Chip<K>[]; value: K | null; onChange: (k: K) => void; bg?: string }) {
  return (
    <View style={s.chips}>
      {items.map(c => {
        const on = c.key === value;
        return (
          <Pressable
            key={c.key}
            onPress={() => onChange(c.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[s.chip, bg ? { backgroundColor: bg } : null, on && { backgroundColor: colors.primary }]}>
            <Text style={[s.chipLabel, on && { color: colors.white }]}>{c.label}</Text>
            {c.count !== undefined && <Text style={[s.chipCount, on && { color: colors.white }]}>{c.count}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

export function SectionHeading({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.heading}>
      <Text style={s.headingText}>{title}</Text>
      {action && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={s.headingAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function AddButton({ title, onPress }: { title: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.add, pressed && { opacity: 0.85 }]}>
      <Plus width={18} height={18} />
      <Text style={s.addText}>{title}</Text>
    </Pressable>
  );
}

export const STATUS = {
  pending: { label: 'Pending', bg: '#fff4e0', fg: '#b54708' },
  in_progress: { label: 'In progress', bg: colors.blueTint, fg: colors.primary },
  ready: { label: 'Ready', bg: '#e7f7ed', fg: '#168c50' },
  delivered: { label: 'Delivered', bg: '#f1f2f5', fg: '#6b7280' },
  cancelled: { label: 'Cancelled', bg: '#fdecec', fg: '#b42318' },
} as const;

export function Badge({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      <Text style={[s.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  header: { borderBottomLeftRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden' },
  titleRow: { height: 48, paddingHorizontal: 16, justifyContent: 'center' },
  title: { fontSize: 16, lineHeight: 28, fontWeight: '700', color: colors.white, textAlign: 'center' },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  roundBar: { height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetScrim: { flex: 1, backgroundColor: 'rgba(16,24,40,0.5)' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 20, paddingHorizontal: 16, gap: 16, maxHeight: '85%' },
  sheetIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.refInk },
  scrim: { flex: 1, backgroundColor: 'rgba(16,24,40,0.5)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 345, backgroundColor: colors.white, borderRadius: 20, padding: 16, gap: 20 },
  dialogIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dialogTitle: { fontSize: 20, fontWeight: '600', color: '#000' },
  dialogBody: { fontSize: 14, lineHeight: 20, color: colors.gray },
  navBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  segment: { backgroundColor: colors.white, borderRadius: 10, padding: 2, flexDirection: 'row' },
  segItem: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  segOn: { backgroundColor: colors.primary, boxShadow: '0px 1px 3px 0px rgba(0,0,0,0.12)' },
  segText: { fontSize: 13, fontWeight: '500', color: '#5b5f73' },
  segTextOn: { fontWeight: '700', color: colors.white },
  panel: { backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 6, paddingVertical: 12, gap: 16 },
  panelTitle: { paddingHorizontal: 6, fontSize: 14, fontWeight: '700', color: colors.refInk },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  gridItem: { width: '25%', paddingHorizontal: 4, alignItems: 'center', gap: 6 },
  gridImg: { width: 42, height: 42, borderRadius: 8 },
  gridLabel: { height: 32, fontSize: 12, lineHeight: 16, color: colors.refInk, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.white },
  chipLabel: { fontSize: 13, fontWeight: '500', color: colors.refInk },
  chipCount: { fontSize: 12, fontWeight: '500', color: colors.gray },
  heading: { flexDirection: 'row', alignItems: 'center' },
  headingText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.refInk },
  headingAction: { fontSize: 13, fontWeight: '500', color: colors.primary },
  add: { height: 46, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  addText: { fontSize: 14, fontWeight: '700', color: colors.white },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
