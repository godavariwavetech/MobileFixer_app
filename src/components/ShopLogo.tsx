import React from 'react';
import { Image, View } from 'react-native';
import type { Attachment } from '../api';
import { src } from '../http';
import { colors } from '../theme';
import PhoneIcon from '../assets/ic/device-mobile-lg.svg';

// The shop's logo / photo (Profile -> Shop logo), or a phone icon when none is set. Top-left on invoices.
export function ShopLogo({ logo, size = 44 }: { logo: Attachment | null; size?: number }) {
  const box = { width: size, height: size, borderRadius: 8 };
  return logo ? (
    <Image source={src(logo.uri)} style={box} resizeMode="cover" />
  ) : (
    <View style={[box, { backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' }]}>
      <PhoneIcon width={size * 0.55} height={size * 0.55} />
    </View>
  );
}
