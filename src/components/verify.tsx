// Paid customer verification sheet, from the m wallet.
// Verify Mobile (₹1): "Send OTP" charges the wallet -> enter the SMS code.
// Verify Aadhaar (₹8): DigiLocker. "Create link" (free) -> the customer opens it and consents -> the app checks every
// few seconds -> charged only when it succeeds. The link is valid for 10 minutes.
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Linking, NativeModules, Share, StyleSheet, Text, View } from 'react-native';
import { AadhaarLink, aadhaarStatus, checkMobileOtp, getMWallet, sendMobileOtp, startAadhaar } from '../api';
import { ApiError } from '../http';
import { showError } from '../notify';
import { colors } from '../theme';
import { Button } from './Button';
import { Checkbox, Field } from './form';
import { Sheet } from './ui';

export type VerifyKind = 'mobile' | 'aadhaar';
type Props = {
  kind: VerifyKind;
  value: string; // phone (10 digits) or Aadhaar (12 digits)
  customer: { name: string; phone: string }; // DigiLocker needs them
  visible: boolean;
  onClose: () => void;
  onVerified: (prefill: { name: string; address: string }) => void;
  onTopUp: () => void; // open the m wallet screen
  purpose?: string;
};

const mask = (kind: VerifyKind, v: string) => (kind === 'mobile' ? `+91 ${v.slice(0, 5)} ${v.slice(5)}` : `XXXX XXXX ${v.slice(-4)}`);
const POLL_MS = 3000;

// DigiLocker inside the app (Android): its last page has no way back, so we close it ourselves once the result is in.
const webPage: { open(url: string): Promise<void>; close(): void } | undefined = NativeModules.WebPage;

export function VerifySheet({ kind, value, customer, visible, onClose, onVerified, onTopUp, purpose }: Props) {
  const [wallet, setWallet] = useState<{ balance: number; price: number }>();
  const [consent, setConsent] = useState(false);
  const [sent, setSent] = useState<string>(); // mobile: verificationId once the OTP went out
  const [otp, setOtp] = useState('');
  const [link, setLink] = useState<AadhaarLink>(); // aadhaar: the DigiLocker link
  const [problem, setProblem] = useState(''); // aadhaar: failed / expired
  const [left, setLeft] = useState(0); // seconds the link is still valid
  const [busy, setBusy] = useState(false);
  const done = useRef(false);
  const verifiedRef = useRef(onVerified); // the parent passes a new function each render
  verifiedRef.current = onVerified;

  // Fresh start every time the sheet opens.
  useEffect(() => {
    if (!visible) return;
    setSent(undefined);
    setOtp('');
    setConsent(false);
    setLink(undefined);
    setProblem('');
    setWallet(undefined);
    done.current = false;
    getMWallet()
      .then(w => setWallet({ balance: w.balance, price: kind === 'mobile' ? w.prices.verifyMobile : w.prices.verifyAadhaar }))
      .catch(e => showError(e, 'Could not load m wallet'));
  }, [visible, kind]);

  // Aadhaar: wait for DigiLocker's result while the link is open.
  useEffect(() => {
    if (!visible || !link) return;
    const tick = async () => {
      setLeft(Math.max(0, Math.round((new Date(link.expiresAt).getTime() - Date.now()) / 1000)));
      if (done.current) return;
      try {
        const r = await aadhaarStatus(link.verificationId);
        if (done.current) return;
        if (r.status === 'verified') {
          done.current = true;
          setWallet(w => w && { ...w, balance: r.balance });
          verifiedRef.current({ name: r.name || '', address: r.address || '' });
        } else if (r.status !== 'waiting') {
          done.current = true;
          webPage?.close();
          setProblem(r.status === 'expired' ? 'The link expired before the customer finished. Create a new link (no charge).' : r.reason || 'Not verified.');
        }
      } catch {
        // network blip: try again on the next tick
      }
    };
    tick();
    const t = setInterval(tick, POLL_MS);
    return () => {
      clearInterval(t);
      webPage?.close(); // verified, or the sheet was closed
    };
  }, [visible, link]);

  const short = !!wallet && wallet.balance < wallet.price;
  const title = kind === 'mobile' ? 'Verify Mobile' : 'Verify Aadhaar';
  const lowBalance = (e: unknown) => {
    if (e instanceof ApiError && e.status === 402) {
      Alert.alert('Not enough balance', e.message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Top up', onPress: onTopUp }]);
      return true;
    }
    return false;
  };

  const send = async () => {
    setBusy(true);
    try {
      const r = await sendMobileOtp(value);
      setSent(r.verificationId);
      setWallet({ balance: r.balance, price: r.price });
    } catch (e) {
      if (!lowBalance(e)) showError(e, 'OTP not sent');
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    try {
      await checkMobileOtp(sent!, otp);
      onVerified({ name: '', address: '' });
    } catch (e) {
      showError(e, 'Not verified');
    } finally {
      setBusy(false);
    }
  };

  const makeLink = async () => {
    setBusy(true);
    try {
      const r = await startAadhaar({ aadhaar: value, name: customer.name, phone: customer.phone });
      done.current = false;
      setProblem('');
      setLink(r);
      setWallet({ balance: r.balance, price: r.price });
    } catch (e) {
      if (!lowBalance(e)) showError(e, 'Link not created');
    } finally {
      setBusy(false);
    }
  };
  const inBrowser = () => Linking.openURL(link!.url).catch(e => showError(e, 'Could not open the link'));
  const openHere = () => (webPage ? webPage.open(link!.url).catch(inBrowser) : inBrowser());
  const shareLink = () => {
    const reason = purpose || 'your verification';
    link && Share.share({ message: `Please verify your Aadhaar on DigiLocker for ${reason}. The link is valid for 10 minutes: ${link.url}` }).catch(() => {});
  };

  const priceCard = (
    <View style={s.priceCard}>
      <View style={{ flex: 1 }}>
        <Text style={s.small}>{kind === 'mobile' ? 'Charge per OTP' : 'Charge when verified'}</Text>
        <Text style={s.price}>{wallet ? `₹${wallet.price}` : '…'}</Text>
      </View>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>
        <Text style={s.small}>m wallet balance</Text>
        <Text style={[s.price, short && { color: colors.danger }]}>{wallet ? `₹${wallet.balance}` : '…'}</Text>
      </View>
    </View>
  );
  const topUp = (
    <>
      <Text style={[s.small, { color: colors.danger }]}>Not enough balance. Top up your m wallet to use this service.</Text>
      <Button title="Top up m wallet" onPress={onTopUp} style={s.btn} />
    </>
  );

  if (kind === 'aadhaar')
    return (
      <Sheet visible={visible} onClose={onClose} style={{ gap: 14 }}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.sub}>
          The customer verifies Aadhaar <Text style={s.strong}>{mask(kind, value)}</Text> in DigiLocker on their phone. The name and address are filled in for you.
        </Text>
        {priceCard}
        {!link || problem ? (
          <>
            {!!problem && <Text style={[s.small, { color: colors.danger }]}>{problem}</Text>}
            {!link && <Checkbox label="Customer agrees to verify their Aadhaar for this purchase" value={consent} onChange={setConsent} />}
            {short ? (
              topUp
            ) : (
              <Button title={link ? 'Create a new link' : 'Create DigiLocker link'} onPress={makeLink} loading={busy} disabled={!wallet || (!link && !consent)} style={s.btn} />
            )}
            <Text style={s.small}>Nothing is charged for the link. ₹{wallet?.price ?? '…'} is taken only when the Aadhaar is verified.</Text>
          </>
        ) : (
          <>
            <View style={s.wait}>
              <Text style={s.strong}>Waiting for the customer…</Text>
              <Text style={s.small}>{left > 0 ? `Link valid for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Link expired'}</Text>
            </View>
            <Button title="Send link to customer" onPress={shareLink} style={s.btn} />
            <Button kind="outline" title="Open here (customer uses this phone)" onPress={openHere} style={s.btn} />
            {!!webPage && (
              <Text style={s.link} onPress={inBrowser} accessibilityRole="link">
                Page not working? Open in browser
              </Text>
            )}
            <Text style={s.small}>The customer logs in to DigiLocker and allows sharing. This screen updates by itself.</Text>
          </>
        )}
      </Sheet>
    );

  return (
    <Sheet visible={visible} onClose={onClose} style={{ gap: 14 }}>
      <Text style={s.title}>{title}</Text>
      <Text style={s.sub}>
        An OTP is sent by SMS to <Text style={s.strong}>{mask(kind, value)}</Text>.
      </Text>
      {priceCard}
      {!sent ? (
        <>
          {short ? topUp : <Button title={wallet ? `Send OTP · ₹${wallet.price}` : 'Send OTP'} onPress={send} loading={busy} disabled={!wallet} style={s.btn} />}
          <Text style={s.small}>The charge is taken when the OTP is sent. Sending again charges again.</Text>
        </>
      ) : (
        <>
          <Field label="Enter OTP" value={otp} onChangeText={t => setOtp(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={6} placeholder="6-digit code" style={{ flex: 0 }} />
          <Button title="Verify" onPress={check} loading={busy} disabled={otp.length < 6} style={s.btn} />
          <Button kind="outline" title={wallet ? `Resend OTP · ₹${wallet.price}` : 'Resend OTP'} onPress={send} disabled={busy || short} style={s.btn} />
        </>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '700', color: colors.refInk },
  sub: { fontSize: 13, color: colors.gray, lineHeight: 19 },
  strong: { fontWeight: '700', color: colors.refInk },
  priceCard: { flexDirection: 'row', backgroundColor: '#eaf0fd', borderRadius: 12, padding: 12 },
  small: { fontSize: 12, color: colors.gray },
  link: { fontSize: 13, fontWeight: '600', color: colors.primary, textAlign: 'center', paddingVertical: 6 },
  price: { fontSize: 18, fontWeight: '700', color: colors.refInk, marginTop: 2 },
  btn: { height: 48, borderRadius: 14 },
  wait: { backgroundColor: '#fff7e6', borderRadius: 12, padding: 12, gap: 4, alignItems: 'center' },
});
