// Online top-up for either wallet: opens the gateway's page (TWM Pay), and when the user comes back to the app
// asks the server whether it was paid. The balance only ever changes on the server, after the gateway confirms.
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { checkTopup, createTopup, TopupStatus } from './api';
import { inr } from './format';
import { showError, showSuccess } from './notify';

export function topupMessage(status: TopupStatus, balance: number): { ok: boolean; title: string; body: string } {
  if (status === 'paid') return { ok: true, title: 'Wallet topped up', body: `New balance ${inr(balance)}.` };
  if (status === 'verifying') return { ok: true, title: 'Payment being verified', body: 'Your UPI payment is being checked. The balance is added once it is confirmed.' };
  if (status === 'created') return { ok: true, title: 'Payment not finished', body: 'If you paid, the balance updates in a minute. Open this screen again later.' };
  if (status === 'rejected') return { ok: false, title: 'Payment not received', body: 'This payment was marked as not received. Contact Mobile Fixer if money was debited.' };
  return { ok: false, title: 'Top-up not done', body: 'The payment expired or was cancelled. Please try again.' };
}

// onDone: reload the balance after coming back from the payment page.
export function useTopup(wallet: 'm' | 'rc', onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const pending = useRef<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', async state => {
      if (state !== 'active' || !pending.current) return;
      const id = pending.current;
      pending.current = null;
      try {
        const r = await checkTopup(id);
        const m = topupMessage(r.status, r.balance);
        if (m.ok) showSuccess(m.title, m.body);
        else showError(new Error(m.body), m.title);
      } catch (e) {
        showError(e, 'Could not check payment');
      }
      onDone();
    });
    return () => sub.remove();
  }, [onDone]);

  const start = async (amount: number) => {
    setBusy(true);
    try {
      const r = await createTopup(amount, wallet);
      pending.current = r.id;
      await Linking.openURL(r.url);
    } catch (e) {
      showError(e, 'Top-up not started');
    } finally {
      setBusy(false);
    }
  };
  return { start, busy };
}
