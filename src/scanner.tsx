import React from 'react';
import { NativeModules, Platform, Pressable } from 'react-native';
import Scan from './assets/ic/scan.svg';
import { showError } from './notify';

// Google code scanner (android/.../ScannerModule.kt). Not built for iOS: there the icon is just shown.
const native: { scan(): Promise<string | null> } | undefined = NativeModules.Scanner;

// Box / phone labels: "IMEI 356789012345678", "IMEI1:35678901234567 8" or a QR with both IMEIs -> first 15-digit number.
export const imeiFrom = (raw: string) => (raw.match(/\d{15}/) ?? [raw.replace(/\D/g, '').slice(0, 15)])[0];

// Scan icon for an IMEI Field's `right`: scans a barcode and hands back the digits.
export function ScanButton({ onScan, icon = <Scan width={18.75} height={18.75} /> }: { onScan: (imei: string) => void; icon?: React.ReactNode }) {
  if (Platform.OS !== 'android' || !native) return icon;
  const scan = async () => {
    try {
      const raw = await native.scan();
      if (raw) onScan(imeiFrom(raw));
    } catch (e) {
      showError(e, 'Could not open the scanner');
    }
  };
  return (
    <Pressable onPress={scan} hitSlop={10} accessibilityRole="button" accessibilityLabel="Scan IMEI barcode">
      {icon}
    </Pressable>
  );
}
