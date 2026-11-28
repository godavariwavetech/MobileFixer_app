import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { InvoiceStatus } from '../../api';
import { colors } from '../../theme';
import CheckWhite from '../../assets/tech/check-white.svg';

export const INVOICE_BADGE: Record<InvoiceStatus, { label: string; bg: string; fg: string }> = {
  paid: { label: 'Paid', bg: '#dcfae6', fg: '#168c50' },
  partial: { label: 'Partial', bg: '#fef0c7', fg: '#b54708' },
  unpaid: { label: 'Unpaid', bg: '#fff0f2', fg: '#bc2740' },
};

export function Stat({ value, label, color = colors.refInk }: { value: string | number; label: string; color?: string }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={s.small}>{label}</Text>
    </View>
  );
}

export function Footer({ children, row }: { children: React.ReactNode; row?: boolean }) {
  const { bottom } = useSafeAreaInsets();
  return <View style={[s.footer, row && { flexDirection: 'row', gap: 12 }, { paddingBottom: Math.max(bottom, 12) }]}>{children}</View>;
}

export function Heading({ children, style }: { children: string; style?: ViewStyle }) {
  return <Text style={[s.heading, style]}>{children}</Text>;
}

// Dark totals card used across billing (Figma "Cost summary" style).
export function DarkCard({
  left,
  right,
  bottom,
}: {
  left: { label: string; value: string; live?: boolean };
  right: { label: string; value: string; live?: boolean };
  bottom: { label: string; value: string; danger?: boolean };
}) {
  return (
    <View style={s.dark}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[s.darkLabel, { color: '#a9aabd' }]}>{left.label}</Text>
          <Text style={[s.darkValue, left.live && { color: colors.white }]} numberOfLines={1} adjustsFontSizeToFit>
            {left.value}
          </Text>
        </View>
        <View style={s.darkDivider} />
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[s.darkLabel, { color: '#41d585' }]}>{right.label}</Text>
          <Text style={[s.darkValue, right.live && { color: colors.white }]} numberOfLines={1} adjustsFontSizeToFit>
            {right.value}
          </Text>
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: '#2a2c42' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 14, fontWeight: '500', color: '#c9cad8' }}>{bottom.label}</Text>
        <Text style={{ fontSize: 22, fontWeight: '700', color: bottom.danger ? '#ff6b6b' : '#5b8dff' }}>{bottom.value}</Text>
      </View>
    </View>
  );
}

// Single-choice chips with a ✓ on the selected one (payment mode, date range).
export function PickChips({ items, value, onChange }: { items: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={s.chips}>
      {items.map(it => {
        const on = it === value;
        return (
          <Pressable key={it} style={[s.chip, on && s.chipOn]} onPress={() => onChange(it)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
            {on && <CheckWhite width={14} height={14} />}
            <Text style={[s.chipText, on && { color: colors.white }]}>{it}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Label / value line used in summary cards.
export function KV({ k, v, strong, color }: { k: string; v: string; strong?: boolean; color?: string }) {
  return (
    <View style={s.kv}>
      <Text style={s.kvKey}>{k}</Text>
      <Text style={[s.kvVal, strong && { fontWeight: '700' }, color ? { color } : null]} numberOfLines={1}>
        {v}
      </Text>
    </View>
  );
}

export const bs = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
  card: { backgroundColor: colors.white, borderRadius: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14, paddingRight: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: '#e3eaf8' },
  name15: { fontSize: 15, fontWeight: '600', color: colors.refInk },
  small: { fontSize: 12, color: colors.gray },
  stats: { flexDirection: 'row', gap: 10 },
  empty: { textAlign: 'center', color: colors.gray, padding: 24 },
  btn: { height: 52, borderRadius: 14 },
  search: { marginTop: 12, marginHorizontal: 16, height: 46, borderRadius: 12, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontSize: 14, color: colors.refInk, padding: 0 },
  error: { color: '#dc2626', fontSize: 13, textAlign: 'center' },
  toggleCard: { backgroundColor: colors.white, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  toggleIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#eaf0fb', alignItems: 'center', justifyContent: 'center' },
});

const s = StyleSheet.create({
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  statValue: { fontSize: 22, fontWeight: '700' },
  small: { fontSize: 12, color: colors.gray },
  footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.bg },
  heading: { fontSize: 14, fontWeight: '700', color: colors.refInk },
  dark: { backgroundColor: '#101124', borderRadius: 20, paddingHorizontal: 20, paddingVertical: 18, gap: 16 },
  darkLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  darkValue: { fontSize: 28, fontWeight: '700', color: '#5b5e78' },
  darkDivider: { width: 1, height: 52, backgroundColor: '#2a2c42' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, paddingHorizontal: 10, paddingVertical: 7 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '500', color: colors.refInk },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  kvKey: { fontSize: 13, color: colors.gray },
  kvVal: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: colors.refInk, textAlign: 'right' },
});
