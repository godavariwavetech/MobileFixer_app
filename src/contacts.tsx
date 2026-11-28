import React from 'react';
import { NativeModules, PermissionsAndroid, Platform, Pressable } from 'react-native';
import UserPlus from './assets/ic/user-plus-blue.svg';
import { showError } from './notify';

// Android's contact picker (android/.../ContactPickerModule.kt). Not built for iOS, so the button hides there.
const native: { pickPhone(): Promise<{ name: string; phone: string } | null>; nameForPhone(phone: string): Promise<string | null> } | undefined = NativeModules.ContactPicker;

// "+91 98765-43210" / "098765 43210" -> "9876543210" (last 10 digits).
export const tenDigits = (raw: string) => raw.replace(/\D/g, '').slice(-10);

// Name saved in this phone's contacts for a 10-digit number (asks for contacts permission the first time), else null.
export async function contactName(phone: string) {
  if (Platform.OS !== 'android' || !native) return null;
  const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_CONTACTS).catch(() => null);
  return ok === PermissionsAndroid.RESULTS.GRANTED ? (await native.nameForPhone(phone).catch(() => null))?.trim() || null : null;
}

// Icon for a phone Field's `right`: opens the picker and hands back { name, phone } (phone = 10 digits).
export function ContactButton({ onPick }: { onPick: (c: { name: string; phone: string }) => void }) {
  if (Platform.OS !== 'android' || !native) return null;
  const pick = async () => {
    try {
      const c = await native.pickPhone();
      if (c) onPick({ name: c.name.trim(), phone: tenDigits(c.phone) });
    } catch (e) {
      showError(e, 'Could not open contacts');
    }
  };
  return (
    <Pressable onPress={pick} hitSlop={8} accessibilityRole="button" accessibilityLabel="Pick from contacts">
      <UserPlus width={20} height={20} />
    </Pressable>
  );
}
