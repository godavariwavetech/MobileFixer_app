import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import { colors, radius } from '../theme';

const RED = '#dc2626';

// [background, border, text]
const KINDS = {
  primary: [colors.primary, colors.primary, colors.white],
  secondary: [colors.white, colors.border, colors.ink],
  outline: [colors.white, colors.primary, colors.primary],
  danger: [RED, RED, colors.white],
  dangerOutline: [colors.white, RED, RED],
} as const;

type Props = {
  title: string;
  onPress: () => void;
  kind?: keyof typeof KINDS;
  small?: boolean; // 46pt / radius 14 / 14pt bold — footers and dialogs
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
};

// Figma "Kind=Primary/Secondary": 54-56pt, radius 12, one primary per form.
export function Button({ title, onPress, kind = 'primary', small, disabled, loading, style }: Props) {
  const [bg, border, fg] = KINDS[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        small && styles.small,
        { backgroundColor: bg, borderColor: border },
        (disabled || pressed) && { opacity: disabled ? 0.5 : 0.85 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.text, small && styles.smallText, { color: fg }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 56, borderRadius: radius[12], borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  small: { height: 46, borderRadius: 14, flex: 1 },
  text: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  smallText: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
});
