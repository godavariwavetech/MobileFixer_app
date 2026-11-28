// App lock on this phone: a 4-digit PIN and optional fingerprint / face (android/.../BiometricModule.kt).
// The login token stays on the phone; the lock only guards opening the app. The PIN never leaves the phone.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';

const native: { available(): Promise<boolean>; authenticate(title: string): Promise<boolean>; sha256(text: string): Promise<string> } | undefined = NativeModules.Biometric;
const PIN = 'lock_pin'; // "salt:sha256(salt + pin)"
const BIO = 'lock_bio'; // '1' = fingerprint / face on
const TRIES = 'lock_tries'; // wrong PINs in a row (kept across restarts)
const ASKED = 'lock_asked'; // '1' = already offered to set a PIN after login
export const MAX_TRIES = 5;

const hash = async (salt: string, pin: string) => (native ? native.sha256(salt + pin) : salt + pin); // ponytail: plain only in Jest (no native)

export const hasPin = async () => !!(await AsyncStorage.getItem(PIN));
export const bioOn = async () => (await AsyncStorage.getItem(BIO)) === '1';
export const bioAvailable = () => native?.available().catch(() => false) ?? Promise.resolve(false);
export const bioUnlock = () => native?.authenticate('Unlock Mobile Fixer').catch(() => false) ?? Promise.resolve(false);

export async function setPin(pin: string) {
  const salt = Math.random().toString(36).slice(2, 10);
  await AsyncStorage.setMany({ [PIN]: `${salt}:${await hash(salt, pin)}`, [TRIES]: '0', [ASKED]: '1' });
}
export const setBio = (on: boolean) => AsyncStorage.setItem(BIO, on ? '1' : '0');

// true = right PIN. Wrong: { left } tries before the app logs out.
export async function checkPin(pin: string): Promise<true | { left: number }> {
  const [salt, h] = String(await AsyncStorage.getItem(PIN)).split(':');
  if ((await hash(salt, pin)) === h) {
    await AsyncStorage.setItem(TRIES, '0');
    return true;
  }
  const tries = Number(await AsyncStorage.getItem(TRIES)) + 1;
  await AsyncStorage.setItem(TRIES, String(tries));
  return { left: Math.max(0, MAX_TRIES - tries) };
}

// After login: offer the PIN once (Later = don't ask again; Profile → App Lock has it).
export const shouldOfferLock = async () => !(await AsyncStorage.getItem(ASKED)) && !(await hasPin());
export const markOffered = () => AsyncStorage.setItem(ASKED, '1');

// Logout: the next person logs in fresh and sets their own lock.
export const clearLock = () => AsyncStorage.removeMany([PIN, BIO, TRIES, ASKED]);
// Profile → Remove app lock (keeps "already offered" so it isn't offered again after the next start).
export const removeLock = () => AsyncStorage.removeMany([PIN, BIO, TRIES]);
