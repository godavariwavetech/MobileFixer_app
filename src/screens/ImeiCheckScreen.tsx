import React, { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { Button } from '../components/Button';
import { BackHeader } from '../components/ui';
import { isValidImei } from '../format';
import { colors } from '../theme';
import { digits } from './AddMobileScreen';
import ScanQr from '../assets/ic/scan-qr.svg';
import { ScanButton } from '../scanner';
import Accents from '../assets/imei/accents.svg';
import Phone from '../assets/imei/phone.svg';
import Magnifier from '../assets/imei/magnifier.svg';

// Official DoT service (Know Your Mobile). The site can't be pre-filled; the SMS route can.
const SANCHAR_SAATHI = 'https://ceir.sancharsaathi.gov.in/Device/SancharSaathiKym.jsp'; // Know Your Mobile (IMEI check)
const KYM_SMS = (imei: string) => `sms:14422${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(`KYM ${imei}`)}`;

// Figma "Tools · IMEI Check": illustration is 3 layers placed on a 361×271 canvas.
function Illustration() {
  return (
    <View style={s.art}>
      <Accents width={215.5} height={191.05} style={{ position: 'absolute', left: 68.2, top: 34.6 }} />
      <View style={{ position: 'absolute', left: 106.5, top: 29.5, width: 133.5, height: 202, alignItems: 'center', justifyContent: 'center' }}>
        <Phone width={105.48} height={187.83} style={{ transform: [{ rotate: '-9deg' }] }} />
      </View>
      <Magnifier width={93.07} height={98.71} style={{ position: 'absolute', left: 176, top: 108.3 }} />
    </View>
  );
}

export function ImeiCheckScreen({ navigation }: NativeStackScreenProps<RootStack, 'ImeiCheck'>) {
  const [imei, setImei] = useState('');
  const [touched, setTouched] = useState(false);
  const valid = isValidImei(imei);
  const showError = touched && imei.length === 15 && !valid;

  return (
    <View style={s.screen}>
      <BackHeader title="IMEI Check" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Illustration />
          <View style={{ gap: 8 }}>
            <Text style={s.label}>IMEI Number</Text>
            <View style={[s.field, showError && { borderColor: '#dc2626', borderWidth: 1 }]}>
              <TextInput
                style={s.input}
                value={imei}
                onChangeText={t => {
                  setImei(digits(t));
                  setTouched(true);
                }}
                placeholder="Enter 15-digit IMEI"
                placeholderTextColor={colors.ink}
                keyboardType="number-pad"
                maxLength={15}
                accessibilityLabel="IMEI Number"
              />
              <ScanButton
                icon={<ScanQr width={22} height={22} />}
                onScan={t => {
                  setImei(t);
                  setTouched(true);
                }}
              />
            </View>
            <Text style={[s.hint, showError && { color: '#dc2626' }]}>
              {showError ? 'This IMEI looks wrong — please check the digits.' : 'Dial *#06# to find your IMEI.'}
            </Text>
          </View>

          <View style={{ gap: 12, alignItems: 'center' }}>
            <Button title="Continue to Sanchar Saathi" onPress={() => Linking.openURL(SANCHAR_SAATHI)} disabled={!valid} style={s.btn} />
            <Text style={[s.hint, { textAlign: 'center' }]}>Verification opens on the official service.</Text>
            {valid && (
              <Pressable onPress={() => Linking.openURL(KYM_SMS(imei))} hitSlop={8} accessibilityRole="link">
                <Text style={s.sms}>Or check by SMS: “KYM {imei}” to 14422</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 24, gap: 32 },
  art: { width: 361, height: 271, alignSelf: 'center' },
  label: { fontSize: 12, color: colors.gray },
  field: { height: 50, borderRadius: 10, backgroundColor: '#f4f7ff', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  input: { flex: 1, fontSize: 14, fontWeight: '500', color: '#000', padding: 0 },
  hint: { fontSize: 12, lineHeight: 18, color: colors.gray },
  btn: { height: 50, alignSelf: 'stretch' },
  sms: { fontSize: 13, fontWeight: '600', color: colors.primary },
});
