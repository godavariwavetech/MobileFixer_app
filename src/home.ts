// Where to go after login / app start: the signup form (or "waiting") until the admin approves,
// then the one-time "set app PIN" offer, then the app.
import type { NavigationProp } from '@react-navigation/native';
import type { RootStack } from '../App';
import type { User } from './api';
import { shouldOfferLock } from './lock';

export const startRoute = async (u: User): Promise<'Signup' | 'SetupLock' | 'Main'> =>
  u.status && u.status !== 'approved' ? 'Signup' : (await shouldOfferLock()) ? 'SetupLock' : 'Main';

export async function goHome(navigation: Pick<NavigationProp<RootStack>, 'reset'>, u: User) {
  navigation.reset({ index: 0, routes: [{ name: await startRoute(u) }] });
}
