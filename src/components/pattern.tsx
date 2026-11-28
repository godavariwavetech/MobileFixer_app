// Android-style 3x3 pattern lock: PatternPad to draw it, PatternView to show a saved one.
// A pattern is stored as the dots in drawing order, numbered 1-9 left-to-right, top-to-bottom: "1-4-7-8-9".
import React, { useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { colors } from '../theme';

export const parsePattern = (v: string) => (v ? v.split('-').map(Number).filter(n => n >= 1 && n <= 9) : []);
export const isPattern = (v: string) => parsePattern(v).length >= 4;

// Dot n (1-9) -> centre in a box of `size`.
const centre = (n: number, size: number) => {
  const step = size / 3;
  return { x: (((n - 1) % 3) + 0.5) * step, y: (Math.floor((n - 1) / 3) + 0.5) * step };
};

function Grid({ dots, size, live }: { dots: number[]; size: number; live?: boolean }) {
  const r = size / 18;
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Svg width={size} height={size}>
        {dots.length > 1 && (
          <Polyline points={dots.map(n => `${centre(n, size).x},${centre(n, size).y}`).join(' ')} fill="none" stroke={colors.primary} strokeWidth={r * 0.7} strokeLinejoin="round" strokeLinecap="round" />
        )}
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => {
          const c = centre(n, size);
          const on = dots.includes(n);
          return <Circle key={n} cx={c.x} cy={c.y} r={on ? r * 1.4 : r} fill={on ? colors.primary : '#c5cad3'} />;
        })}
      </Svg>
      {/* Order numbers so the technician can redraw it exactly. */}
      {!live &&
        dots.map((n, i) => {
          const c = centre(n, size);
          return (
            <Text key={n} style={[s.order, { left: c.x + r * 1.6, top: c.y - r * 3.2, fontSize: Math.max(10, r * 1.6) }]}>
              {i + 1}
            </Text>
          );
        })}
    </View>
  );
}

export function PatternView({ value, size = 120 }: { value: string; size?: number }) {
  return <Grid dots={parsePattern(value)} size={size} />;
}

// Drag across the dots to draw; onChange gets "1-4-7-8-9" when the finger lifts.
export function PatternPad({ value, onChange, size = 240 }: { value: string; onChange: (v: string) => void; size?: number }) {
  const [dots, setDots] = useState<number[]>(parsePattern(value));
  const drawn = useRef<number[]>([]);

  const hit = (x: number, y: number) => {
    for (let n = 1; n <= 9; n++) {
      const c = centre(n, size);
      if (Math.hypot(c.x - x, c.y - y) < size / 7) return n;
    }
    return 0;
  };
  const add = (x: number, y: number) => {
    const n = hit(x, y);
    if (n && !drawn.current.includes(n)) {
      drawn.current = [...drawn.current, n];
      setDots(drawn.current);
    }
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => {
        drawn.current = [];
        setDots([]);
        add(e.nativeEvent.locationX, e.nativeEvent.locationY);
      },
      onPanResponderMove: e => add(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderRelease: () => onChange(drawn.current.join('-')),
    }),
  ).current;

  return (
    <View style={[s.pad, { width: size, height: size }]} {...pan.panHandlers} accessibilityLabel="Pattern lock pad">
      <Grid dots={dots} size={size} live />
    </View>
  );
}

const s = StyleSheet.create({
  pad: { alignSelf: 'center', backgroundColor: '#f6f8fc', borderRadius: 16 },
  order: { position: 'absolute', fontWeight: '700', color: colors.primary },
});
