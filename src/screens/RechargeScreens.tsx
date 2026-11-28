import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { checkRechargeStatus, CIRCLES, createRecharge, detectOperator, DTH_PROVIDERS, getRecharge, getRechargePlans, getRecharges, getWallet, OPERATORS, PlanCategory, Recharge, RechargeInput, RechargePlan, RechargeStatus, RechargeType } from '../api';
import { Button } from '../components/Button';
import { DateField, Field, Select } from '../components/form';
import { Badge, RoundHeader, Segment } from '../components/ui';
import { fmtDate, inr, time } from '../format';
import { colors } from '../theme';
import { digits } from './AddMobileScreen';
import { bs, Footer, Heading, KV, PickChips } from './bill/shared';
import Chev from '../assets/chat/chev.svg';
import ChevWhite from '../assets/rc/chev-white.svg';
import Phone from '../assets/rc/phone.svg';
import Tv from '../assets/rc/tv.svg';
import History from '../assets/rc/history.svg';
import Info from '../assets/rc/info.svg';
import Wallet from '../assets/rc/wallet.svg';
import Check20 from '../assets/rc/check20.svg';
import Check40 from '../assets/rc/check40.svg';
import Confetti from '../assets/rc/confetti.svg';
import Download from '../assets/rc/download.svg';
import ShareIcon from '../assets/rc/share.svg';
import Search from '../assets/rc/search.svg';
import Svg, { Circle, Path } from 'react-native-svg';

import { showError, showSuccess } from '../notify';
import { useTopup } from '../topup';
type P<K extends keyof RootStack> = NativeStackScreenProps<RootStack, K>;
export type RechargeDraft = Omit<RechargeInput, 'payVia'>;

export const RC_BADGE: Record<RechargeStatus, { label: string; bg: string; fg: string }> = {
  success: { label: 'Success', bg: '#dcfae6', fg: '#168c50' },
  pending: { label: 'Pending', bg: '#fef0c7', fg: '#b54708' },
  failed: { label: 'Failed', bg: '#fff0f2', fg: '#bc2740' },
};

const fmtPhone = (n: string) => (n.length === 10 ? `${n.slice(0, 5)} ${n.slice(5)}` : n);
const shortDate = (iso: string) => fmtDate(iso).slice(0, 6);
const operatorName = (r: Pick<Recharge, 'type' | 'operator'>) => (r.type === 'mobile' ? `${r.operator} Prepaid` : r.operator);

export function validateMobileRecharge(v: { number: string; operator: string; circle: string; amount: string }) {
  const bad: string[] = [];
  if (!/^[6-9]\d{9}$/.test(v.number)) bad.push('Mobile Number');
  if (!v.operator) bad.push('Operator');
  if (!v.circle) bad.push('Circle / State');
  if (!(Number(v.amount) >= 10 && Number(v.amount) <= 10000)) bad.push('Recharge Amount');
  return bad;
}

export function validateDth(v: { provider: string; subscriberId: string; amount: string }) {
  const bad: string[] = [];
  if (!v.provider) bad.push('DTH Provider');
  if (!/^\d{8,12}$/.test(v.subscriberId)) bad.push('Subscriber ID');
  if (!(Number(v.amount) >= 10 && Number(v.amount) <= 10000)) bad.push('Recharge Amount');
  return bad;
}

function TxnRow({ r, first, onPress, withDate }: { r: Recharge; first: boolean; onPress: () => void; withDate?: boolean }) {
  return (
    <Pressable style={[bs.row, !first && bs.divider]} onPress={onPress}>
      <View style={s.txnIcon}>{r.type === 'mobile' ? <Phone width={22.08} height={22.08} /> : <Tv width={22.08} height={22.08} />}</View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={bs.name15}>{r.type === 'mobile' ? fmtPhone(r.number) : r.number}</Text>
        <Text style={bs.small}>{`${r.operator} · ${withDate ? `${shortDate(r.date)}, ` : ''}${time(r.date)}`}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={bs.name15}>{inr(r.amount)}</Text>
        <Badge {...RC_BADGE[r.status]} />
      </View>
      <Chev width={18} height={18} />
    </Pressable>
  );
}

// ---------- RC 01 · Home ----------

export function RechargeHomeScreen({ navigation }: P<'RechargeHome'>) {
  const [recent, setRecent] = useState<Recharge[]>();

  useFocusEffect(
    useCallback(() => {
      getRecharges().then(r => setRecent(r.slice(0, 4)));
    }, []),
  );

  const service = (title: string, sub: string, img: number, to: 'MobileRecharge' | 'DthRecharge') => (
    <Pressable style={s.service} onPress={() => navigation.navigate(to, {})} accessibilityRole="button">
      <Image source={img} style={{ width: 64, height: 64 }} resizeMode="contain" />
      <Text style={bs.name15}>{title}</Text>
      <Text style={[bs.small, { lineHeight: 16, minHeight: 48 }]}>{sub}</Text>
      <View style={s.pill}>
        <Text style={s.pillText}>Recharge now</Text>
        <ChevWhite width={14} height={14} />
      </View>
    </Pressable>
  );

  return (
    <View style={bs.screen}>
      <RoundHeader title="Recharge" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={bs.body}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {service('Mobile Recharge', 'Prepaid · Jio, Airtel, Vi, BSNL', require('../assets/rc/mobile-recharge.png'), 'MobileRecharge')}
          {service('DTH Recharge', DTH_PROVIDERS.join(', '), require('../assets/rc/dth.png'), 'DthRecharge')}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Heading>RECENT RECHARGES</Heading>
          <Pressable onPress={() => navigation.navigate('RechargeHistory')} hitSlop={8}>
            <Text style={s.link}>View all</Text>
          </Pressable>
        </View>
        <View style={bs.card}>
          {!recent ? (
            <ActivityIndicator style={{ padding: 24 }} color={colors.primary} />
          ) : recent.length === 0 ? (
            <Text style={bs.empty}>No recharges yet.</Text>
          ) : (
            recent.map((r, i) => <TxnRow key={r.id} r={r} first={i === 0} withDate onPress={() => navigation.navigate('RechargeStatus', { id: r.id, details: true })} />)
          )}
        </View>
        <Pressable style={s.outline} onPress={() => navigation.navigate('RechargeHistory')} accessibilityRole="button">
          <History width={20} height={20} />
          <Text style={s.outlineText}>View Recharge History</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

// ---------- RC 02 · Mobile recharge ----------

export function MobileRechargeScreen({ navigation, route }: P<'MobileRecharge'>) {
  const [number, setNumber] = useState(route.params?.number ?? '');
  const [operator, setOperator] = useState(route.params?.operator ?? '');
  const [circle, setCircle] = useState(route.params?.circle ?? '');
  const [amount, setAmount] = useState('');
  const [plan, setPlan] = useState<RechargePlan>();
  const [showErrors, setShowErrors] = useState(false);
  const bad = validateMobileRecharge({ number, operator, circle, amount });
  const err = (l: string) => showErrors && bad.includes(l);

  // A plan picked on the Plans screen comes back as a route param.
  const picked = route.params?.plan;
  useEffect(() => {
    if (picked) {
      setPlan(picked);
      setAmount(String(picked.amount));
    }
  }, [picked]);

  const onNumber = (t: string) => {
    const n = digits(t);
    setNumber(n);
    if (/^[6-9]\d{9}$/.test(n)) {
      detectOperator(n).then(d => {
        if (d.operator) setOperator(d.operator); // blank = provider has no lookup: keep what the retailer picked
        if (d.circle) setCircle(d.circle);
      });
    }
  };

  const draft = (): RechargeDraft => ({ type: 'mobile', number, operator, circle, amount: Number(amount), plan: plan && { validity: plan.validity, benefits: `${plan.data} · ${plan.calls}` } });
  const next = () => {
    setShowErrors(true);
    if (!bad.length) navigation.navigate('RechargeReview', { input: draft() });
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Mobile Recharge" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <Field label="Mobile Number" required error={err('Mobile Number')} value={number} onChangeText={onNumber} keyboardType="phone-pad" maxLength={10} placeholder="10-digit mobile number" style={{ flex: 0 }} />
          {err('Mobile Number') && <Text style={s.fieldErr}>Enter a valid 10-digit mobile number.</Text>}
          <View style={{ gap: 8 }}>
            <Text style={s.label}>
              Operator<Text style={{ color: 'red' }}> *</Text>
            </Text>
            <Segment items={OPERATORS.map(o => ({ key: o, label: o }))} value={operator} onChange={setOperator} />
            {err('Operator') && <Text style={s.fieldErr}>Choose the operator.</Text>}
          </View>
          <Select label="Circle / State" required error={err('Circle / State')} value={circle} options={CIRCLES} onChange={setCircle} style={{ flex: 0 }} />
          <View style={{ gap: 6 }}>
            <Field
              label="Recharge Amount"
              required
              error={err('Recharge Amount')}
              value={amount ? `₹${amount}` : ''}
              onChangeText={t => {
                const a = digits(t);
                setAmount(a);
                if (plan && Number(a) !== plan.amount) setPlan(undefined);
              }}
              keyboardType="number-pad"
              placeholder="₹0"
              style={{ flex: 0 }}
            />
            {plan ? (
              <Text style={bs.small}>{`${inr(plan.amount)} · ${plan.validity} · ${plan.data} · ${plan.calls} calls`}</Text>
            ) : err('Recharge Amount') ? (
              <Text style={s.fieldErr}>Enter an amount between ₹10 and ₹10,000.</Text>
            ) : null}
          </View>
          <View style={s.note}>
            <Info width={18} height={18} />
            <Text style={s.noteText}>Choose the operator and circle, then type the recharge amount.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title="Continue" onPress={next} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- RC 03 · Plans ----------

const PLAN_TABS: { key: PlanCategory; label: string }[] = [
  { key: 'popular', label: 'Popular' },
  { key: 'unlimited', label: 'Unlimited' },
  { key: 'data', label: 'Data' },
  { key: 'talktime', label: 'Talktime' },
];

export function RechargePlansScreen({ navigation, route }: P<'RechargePlans'>) {
  const { number, operator, circle, selectedId } = route.params;
  const [plans, setPlans] = useState<RechargePlan[]>();
  const [error, setError] = useState('');
  const [tab, setTab] = useState<PlanCategory>('popular');

  const load = useCallback(() => {
    setPlans(undefined);
    getRechargePlans(operator, circle)
      .then(setPlans)
      .catch(e => setError(e.message ?? 'Could not load plans'));
  }, [operator, circle]);
  useEffect(load, [load]);

  const choose = (plan: RechargePlan) => navigation.popTo('MobileRecharge', { number, operator, circle, plan });

  return (
    <View style={bs.screen}>
      <RoundHeader title="Select Plan" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[bs.body, { gap: 14 }]}>
        <View style={[bs.card, bs.row]}>
          <View style={s.opBadge}>
            <Text style={s.opText} numberOfLines={1} adjustsFontSizeToFit>
              {operator}
            </Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={bs.name15}>{fmtPhone(number)}</Text>
            <Text style={bs.small}>{`${operator} Prepaid · ${circle}`}</Text>
          </View>
          <Pressable onPress={navigation.goBack} hitSlop={8}>
            <Text style={s.link}>Change</Text>
          </Pressable>
        </View>
        <Segment items={PLAN_TABS} value={tab} onChange={setTab} />
        {error ? (
          <View style={[bs.card, { padding: 20, alignItems: 'center', gap: 12 }]}>
            <Text style={bs.name15}>Couldn't load plans</Text>
            <Text style={[bs.small, { textAlign: 'center' }]}>{`${error} Check your connection, or enter the amount yourself.`}</Text>
            <Button kind="outline" small title="Retry" onPress={load} />
          </View>
        ) : !plans ? (
          <View style={{ alignItems: 'center', gap: 10, paddingTop: 30 }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={bs.small}>{`Fetching ${operator} plans…`}</Text>
          </View>
        ) : (
          plans
            .filter(p => p.categories.includes(tab))
            .map(p => {
              const on = p.id === selectedId;
              return (
                <View key={p.id} style={[s.plan, on && s.planOn]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={s.planAmt}>{inr(p.amount)}</Text>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <Text style={bs.small}>Validity</Text>
                      <Text style={[bs.name15, { fontSize: 14 }]}>{p.validity}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[
                      ['Data', p.data],
                      ['Calls', p.calls],
                      ['SMS', p.sms],
                    ].map(([k, v]) => (
                      <View key={k} style={{ flex: 1, gap: 2 }}>
                        <Text style={bs.small}>{k}</Text>
                        <Text style={[bs.name15, { fontSize: 13 }]}>{v}</Text>
                      </View>
                    ))}
                  </View>
                  {!!p.note && <Text style={bs.small}>{p.note}</Text>}
                  <Pressable style={[s.planBtn, on && s.planBtnOn]} onPress={() => choose(p)} accessibilityRole="button">
                    {on && <Check20 width={20} height={20} />}
                    <Text style={[s.planBtnText, on && { color: colors.white }]}>{on ? 'Selected' : 'Select Plan'}</Text>
                  </Pressable>
                </View>
              );
            })
        )}
      </ScrollView>
    </View>
  );
}

// ---------- RC 04 · DTH ----------

export function DthRechargeScreen({ navigation, route }: P<'DthRecharge'>) {
  const [provider, setProvider] = useState(route.params?.operator ?? DTH_PROVIDERS[0]);
  const [subscriberId, setSubscriberId] = useState(route.params?.number ?? '');
  const [amount, setAmount] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const bad = validateDth({ provider, subscriberId, amount });
  const err = (l: string) => showErrors && bad.includes(l);

  const next = () => {
    setShowErrors(true);
    if (!bad.length) navigation.navigate('RechargeReview', { input: { type: 'dth', number: subscriberId, operator: provider, circle: '', amount: Number(amount) } });
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="DTH Recharge" onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 6 }}>
            <Select label="DTH Provider" required error={err('DTH Provider')} value={provider} options={DTH_PROVIDERS} onChange={setProvider} style={{ flex: 0 }} />
            <Text style={bs.small}>{DTH_PROVIDERS.join(', ')}</Text>
          </View>
          <View style={{ gap: 6 }}>
            <Field label="Customer ID / Subscriber ID" required error={err('Subscriber ID')} value={subscriberId} onChangeText={t => setSubscriberId(digits(t))} keyboardType="number-pad" maxLength={12} placeholder="Subscriber ID" style={{ flex: 0 }} />
            <Text style={err('Subscriber ID') ? s.fieldErr : bs.small}>{err('Subscriber ID') ? 'Subscriber ID is 8–12 digits.' : "Find it on your set-top box menu or in the provider's SMS."}</Text>
          </View>
          <View style={{ gap: 6 }}>
            <Field label="Recharge Amount" required error={err('Recharge Amount')} value={amount ? `₹${amount}` : ''} onChangeText={t => setAmount(digits(t))} keyboardType="number-pad" placeholder="₹0" style={{ flex: 0 }} />
            {err('Recharge Amount') && <Text style={s.fieldErr}>Enter an amount between ₹10 and ₹10,000.</Text>}
          </View>
          <Text style={[bs.small, { textAlign: 'center' }]}>Plans are shown only for providers that support plan lookup.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer>
        <Button title="Continue" onPress={next} style={bs.btn} />
      </Footer>
    </View>
  );
}

// ---------- RC 05 · Review & pay ----------

// What to add when the RC Wallet is short: the missing amount, but at least the minimum top-up.
export const addMoneyAmount = (price: number, balance: number, min: number) => Math.max(price - balance, min);

export function RechargeReviewScreen({ navigation, route }: P<'RechargeReview'>) {
  const { input } = route.params;
  const [balance, setBalance] = useState<number>();
  const [minTopup, setMinTopup] = useState(100);
  const [processing, setProcessing] = useState(false);
  const mobile = input.type === 'mobile';
  const short = balance !== undefined && balance < input.amount;

  const loadWallet = useCallback(() => {
    getWallet()
      .then(w => {
        setBalance(w.balance);
        setMinTopup(w.minTopup ?? 100);
      })
      .catch(e => showError(e, 'Could not load RC Wallet'));
  }, []);
  useEffect(loadWallet, [loadWallet]);
  const { start, busy } = useTopup('rc', loadWallet);
  const addAmount = addMoneyAmount(input.amount, balance ?? 0, minTopup);

  const pay = async () => {
    setProcessing(true);
    try {
      const r = await createRecharge({ ...input, payVia: 'RC Wallet' });
      navigation.replace('RechargeStatus', { id: r.id });
    } catch (e: any) {
      showError(e, 'Recharge failed');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <View style={bs.screen}>
      <RoundHeader title="Review & Pay" onBack={() => !processing && navigation.goBack()} />
      <ScrollView contentContainerStyle={bs.body}>
        <View style={s.kvCard}>
          <Text style={s.cardTitle}>RECHARGE DETAILS</Text>
          <KV k="Recharge type" v={mobile ? 'Mobile Prepaid' : 'DTH'} />
          {mobile ? (
            <>
              <KV k="Mobile number" v={fmtPhone(input.number)} />
              <KV k="Operator / Circle" v={`${input.operator} · ${input.circle}`} />
              {input.plan ? (
                <>
                  <KV k="Plan" v={`${inr(input.amount)} · ${input.plan.validity}`} />
                  <KV k="Benefits" v={input.plan.benefits} />
                </>
              ) : (
                <KV k="Recharge amount" v={inr(input.amount)} />
              )}
            </>
          ) : (
            <>
              <KV k="Subscriber ID" v={input.number} />
              <KV k="Provider" v={input.operator} />
              <KV k="Recharge amount" v={inr(input.amount)} />
            </>
          )}
        </View>
        <View style={s.kvCard}>
          <Text style={s.cardTitle}>PAYMENT SUMMARY</Text>
          <KV k={input.plan ? 'Plan amount' : 'Recharge amount'} v={`${inr(input.amount)}.00`} />
          <KV k="Convenience fee" v="₹0.00" />
          <View style={{ height: 1, backgroundColor: '#eef0f3', marginVertical: 4 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
            <Text style={{ fontSize: 14, color: colors.gray }}>Total payable</Text>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.primary }}>{`${inr(input.amount)}.00`}</Text>
          </View>
        </View>
        <Heading>PAY USING</Heading>
        <View style={bs.card}>
          <View style={s.method}>
            <View style={s.methodIcon}>
              <Wallet width={20} height={20} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={bs.name15}>RC Wallet</Text>
              <Text style={bs.small}>{balance === undefined ? 'Checking balance…' : `Balance ${inr(balance)}.00${short ? ' · Not enough' : ''}`}</Text>
            </View>
          </View>
        </View>
        {short && (
          <>
            <Button kind="outline" title={`Add ${inr(addAmount)} to RC Wallet`} onPress={() => start(addAmount)} loading={busy} style={bs.btn} />
            <Text style={bs.small}>Pay online (UPI and other options on the payment page). The balance is added once the payment is confirmed, then confirm the recharge here.</Text>
          </>
        )}
      </ScrollView>
      <Footer>
        <Button title={`Confirm Recharge · ${inr(input.amount)}`} onPress={pay} disabled={balance === undefined || short} style={bs.btn} />
      </Footer>
      <Modal visible={processing} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={s.scrim}>
          <View style={s.processing}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[bs.name15, { fontSize: 18, fontWeight: '700' }]}>Processing recharge</Text>
            <Text style={[bs.small, { fontSize: 13, textAlign: 'center' }]}>{`Confirming with ${input.operator}. Please don't close the app or press back.`}</Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ---------- RC 06 · Status / RC 07 · Transaction details ----------

const HERO: Record<RechargeStatus, { ring: string; fill: string; title: string; amount: (a: string) => string; color: string }> = {
  success: { ring: '#dcfae6', fill: '#12b76a', title: 'Recharge successful!', amount: a => `${a} recharged`, color: colors.primary },
  pending: { ring: '#fef0c7', fill: '#f79009', title: 'Recharge pending', amount: a => `${a} in progress`, color: colors.primary },
  failed: { ring: '#fee4e2', fill: '#f04438', title: 'Recharge failed', amount: a => `${a} refunded`, color: '#168c50' },
};

export function heroMessage(r: Pick<Recharge, 'status' | 'type' | 'operator' | 'number' | 'amount' | 'date' | 'payVia'>) {
  const what = r.type === 'mobile' ? `${r.operator} prepaid recharge for ${fmtPhone(r.number)}` : `${r.operator} recharge for ${r.number}`;
  if (r.status === 'success') return `${what} was completed on ${fmtDate(r.date)}.`;
  if (r.status === 'pending') return `${r.operator} hasn't confirmed this recharge yet. Most confirm within 30 minutes. You won't be charged twice.`;
  return `${r.operator} couldn't process this recharge. ${inr(r.amount)} has been refunded to your ${r.payVia}.`;
}

export function RechargeStatusScreen({ navigation, route }: P<'RechargeStatus'>) {
  const { id, details } = route.params;
  const [r, setR] = useState<Recharge>();
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    getRecharge(id).then(setR);
  }, [id]);

  const title = details ? 'Transaction Details' : 'Recharge Status';
  if (!r) {
    return (
      <View style={bs.screen}>
        <RoundHeader title={title} onBack={navigation.goBack} />
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      </View>
    );
  }
  const h = HERO[r.status];
  const recheck = () => {
    setChecking(true);
    checkRechargeStatus(r.id)
      .then(x => {
        setR(x);
        showSuccess('Status checked', x.status === 'pending' ? 'Still pending with the operator. Check again in a few minutes.' : `Recharge ${x.status === 'success' ? 'successful' : 'failed'}.`);
      })
      .catch(e => showError(e, 'Could not check status'))
      .finally(() => setChecking(false));
  };
  const retry = () => {
    const { id: _i, txnId: _t, status: _s, date: _d, payVia: _p, ...input } = r;
    navigation.navigate('RechargeReview', { input });
  };
  const share = () =>
    Share.share({
      message: [`Recharge ${RC_BADGE[r.status].label}`, `${operatorName(r)} · ${r.type === 'mobile' ? fmtPhone(r.number) : r.number}`, `Amount: ${inr(r.amount)}`, `Txn ID: ${r.txnId}`, `${fmtDate(r.date)}, ${time(r.date)} · Paid via ${r.payVia}`].join('\n'),
    });

  return (
    <View style={bs.screen}>
      <RoundHeader title={title} onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={[bs.body, { gap: 14 }]}>
        <View style={s.hero}>
          {r.status === 'success' && (
            <View style={s.confetti} pointerEvents="none">
              <Confetti />
            </View>
          )}
          <View style={[s.ring, { backgroundColor: h.ring }]}>
            <View style={[s.fill, { backgroundColor: h.fill, shadowColor: h.fill }]}>
              {r.status === 'success' ? <Check40 width={40} height={40} /> : r.status === 'pending' ? <PendingIcon /> : <FailedIcon />}
            </View>
          </View>
          <View style={{ height: 8 }} />
          <Text style={s.heroTitle}>{h.title}</Text>
          <Text style={[s.heroAmt, { color: h.color }]}>{h.amount(inr(r.amount))}</Text>
          <Text style={s.heroText}>{heroMessage(r)}</Text>
        </View>

        <View style={[s.kvCard, { gap: 4 }]}>
          <Text style={[s.cardTitle, { fontSize: 14 }]}>TRANSACTION DETAILS</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
            <Text style={{ fontSize: 13, color: colors.gray }}>Status</Text>
            <Badge {...RC_BADGE[r.status]} />
          </View>
          <KV k="Operator" v={operatorName(r)} />
          <KV k={r.type === 'mobile' ? 'Mobile number' : 'Subscriber ID'} v={r.type === 'mobile' ? fmtPhone(r.number) : r.number} />
          <KV k="Transaction ID" v={r.txnId} />
          <KV k="Date & time" v={`${fmtDate(r.date)}, ${time(r.date)}`} />
          <KV k="Paid via" v={r.payVia} />
          {r.status === 'failed' && <KV k="Refund" v={`${inr(r.amount)} to ${r.payVia}`} color="#168c50" />}
        </View>

        {r.status === 'success' ? (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {/* ponytail: receipt PDF needs the same print/PDF module as invoices; Share sends text for now */}
            <Pressable style={[s.outline, { flex: 1, opacity: 0.5 }]} disabled accessibilityRole="button" accessibilityLabel="Download (coming soon)">
              <Download width={20} height={20} />
              <Text style={s.outlineText}>Download</Text>
            </Pressable>
            <Pressable style={[s.outline, { flex: 1 }]} onPress={share} accessibilityRole="button">
              <ShareIcon width={20} height={20} />
              <Text style={s.outlineText}>Share Receipt</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable style={s.outline} onPress={r.status === 'pending' ? recheck : retry} disabled={checking} accessibilityRole="button">
            {checking ? <ActivityIndicator color={colors.primary} /> : <History width={20} height={20} />}
            <Text style={s.outlineText}>{r.status === 'pending' ? 'Check Status' : 'Retry Recharge'}</Text>
          </Pressable>
        )}
      </ScrollView>
      <Footer>
        <Button title="Done" onPress={() => (details ? navigation.goBack() : navigation.popTo('RechargeHome'))} style={bs.btn} />
      </Footer>
    </View>
  );
}

// Pending/failed icon nodes didn't export from Figma; same 40px white stroke style as the success check.
const PendingIcon = () => (
  <Svg width={40} height={40} viewBox="0 0 40 40" fill="none">
    <Circle cx={20} cy={20} r={13} stroke="white" strokeWidth={3} />
    <Path d="M20 13v7l4.5 3" stroke="white" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
const FailedIcon = () => (
  <Svg width={40} height={40} viewBox="0 0 40 40" fill="none">
    <Path d="M12 12l16 16M28 12L12 28" stroke="white" strokeWidth={3.5} strokeLinecap="round" />
  </Svg>
);

// ---------- RC 07 · History ----------

const RANGES = ['Today', '7 days', '30 days', 'Custom'];

export function historyFrom(range: string, custom: string | null, now = new Date()) {
  const d = new Date(range === 'Custom' && custom ? custom : now);
  d.setHours(0, 0, 0, 0);
  if (range === '7 days') d.setDate(d.getDate() - 6);
  if (range === '30 days') d.setDate(d.getDate() - 29);
  return d.toISOString();
}

export function RechargeHistoryScreen({ navigation }: P<'RechargeHistory'>) {
  const [type, setType] = useState<RechargeType | 'all'>('all');
  const [range, setRange] = useState('30 days');
  const [custom, setCustom] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [list, setList] = useState<Recharge[]>();

  useFocusEffect(
    useCallback(() => {
      setList(undefined);
      getRecharges(type, historyFrom(range, custom)).then(setList);
    }, [type, range, custom]),
  );

  const needle = digits(q);
  const shown = (list ?? []).filter(r => !needle || r.number.includes(needle));
  const groups: [string, Recharge[]][] = [];
  for (const r of shown) {
    const day = fmtDate(r.date).toUpperCase();
    const g = groups.find(x => x[0] === day);
    g ? g[1].push(r) : groups.push([day, [r]]);
  }

  return (
    <View style={bs.screen}>
      <RoundHeader title="Recharge History" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search mobile number or subscriber ID" placeholderTextColor="#9ca3af" keyboardType="number-pad" />
        </View>
      </RoundHeader>
      <ScrollView contentContainerStyle={[bs.body, { gap: 12 }]} keyboardShouldPersistTaps="handled">
        <Segment
          items={[
            { key: 'all', label: 'All' },
            { key: 'mobile', label: 'Mobile' },
            { key: 'dth', label: 'DTH' },
          ]}
          value={type}
          onChange={setType}
        />
        <PickChips items={RANGES} value={range} onChange={setRange} />
        {range === 'Custom' && <DateField label="From date" value={custom} onChange={setCustom} style={{ flex: 0 }} />}
        {!list ? (
          <ActivityIndicator style={{ marginTop: 30 }} color={colors.primary} />
        ) : groups.length === 0 ? (
          <Text style={bs.empty}>No recharges in this period.</Text>
        ) : (
          groups.map(([day, rs]) => (
            <View key={day} style={{ gap: 12 }}>
              <Text style={s.day}>{day}</Text>
              <View style={bs.card}>
                {rs.map((r, i) => (
                  <TxnRow key={r.id} r={r} first={i === 0} onPress={() => navigation.navigate('RechargeStatus', { id: r.id, details: true })} />
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  service: { flex: 1, backgroundColor: colors.white, borderRadius: 16, padding: 16, gap: 12, alignItems: 'flex-start' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primary, borderRadius: 32, paddingHorizontal: 16, paddingVertical: 8 },
  pillText: { fontSize: 13, fontWeight: '600', color: colors.white },
  link: { fontSize: 14, fontWeight: '600', color: colors.primary },
  txnIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#eaf0fd', alignItems: 'center', justifyContent: 'center' },
  outline: { height: 52, borderRadius: 14, borderWidth: 1, borderColor: '#d6e2fb', backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  outlineText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  label: { fontSize: 12, color: colors.muted },
  fieldErr: { fontSize: 12, color: '#dc2626', marginTop: -10 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#eaf0fd', borderRadius: 12, padding: 12 },
  noteText: { flex: 1, fontSize: 12, lineHeight: 16, color: colors.refInk },
  opBadge: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  opText: { fontSize: 14, fontWeight: '700', color: colors.white },
  plan: { backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, gap: 10, borderWidth: 1.5, borderColor: 'transparent' },
  planOn: { borderColor: colors.primary },
  planAmt: { fontSize: 22, fontWeight: '700', color: colors.refInk },
  planBtn: { height: 40, borderRadius: 14, borderWidth: 1, borderColor: '#d6e2fb', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  planBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  planBtnText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  kvCard: { backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 2 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: colors.refInk, marginBottom: 4 },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  methodIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#eaf0fd', alignItems: 'center', justifyContent: 'center' },
  upi: { fontSize: 12, fontWeight: '700', color: colors.primary },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#c5cad3', alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.primary },
  scrim: { flex: 1, backgroundColor: 'rgba(16,17,36,0.45)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  processing: { backgroundColor: colors.white, borderRadius: 20, padding: 24, alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  hero: { alignItems: 'center', gap: 10, paddingTop: 44 },
  confetti: { position: 'absolute', top: 0, left: -2 },
  ring: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  fill: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 8 },
  heroTitle: { fontSize: 26, fontWeight: '700', color: '#101828', textAlign: 'center' },
  heroAmt: { fontSize: 20, fontWeight: '600', textAlign: 'center' },
  heroText: { fontSize: 14, lineHeight: 21, color: '#475467', textAlign: 'center' },
  day: { fontSize: 12, fontWeight: '700', color: colors.gray },
});
