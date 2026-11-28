// Pop-up feedback for every save in the app (native Alert, so it shows over screens and dialogs).
import { Alert } from 'react-native';

export const showSuccess = (title: string, message?: string) => Alert.alert(title, message, [{ text: 'OK' }]);

export const showError = (e: unknown, title = 'Could not complete') =>
  Alert.alert(title, (e instanceof Error && e.message) || 'Something went wrong. Please try again.', [{ text: 'OK' }]);

// For "please fill" checks: lists what's missing.
export const showMissing = (fields: string[]) => Alert.alert('Please check the form', `Fill in or fix: ${fields.join(', ')}`, [{ text: 'OK' }]);
