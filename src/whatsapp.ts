import { Alert, Linking } from 'react-native';
import { getMe, sendPurchaseWhatsapp } from './api';
import { ApiError } from './http';
import { inr } from './format';
import { showError, showSuccess } from './notify';

export type PurchaseBill = { id: string; number: string; total: number };
type Phone = { brand: string; model: string; imei1: string; serial: string };

const ddmmyyyy = (iso: string | null) => {
  const d = iso ? new Date(iso) : new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

// Same wording as the approved "purchase_bill" WhatsApp template, so both ways read alike.
export function purchaseMessage(v: { customer: string; shop: string; bill: PurchaseBill; phones: Phone[]; date: string | null }) {
  const ids = v.phones.map(p => [p.imei1 && `IMEI ${p.imei1}`, p.serial && `S/N ${p.serial}`].filter(Boolean).join(' / ') || '—');
  return [
    `Hello ${v.customer.trim() || 'Customer'},`,
    `Thank you for selling your mobile to ${v.shop}.`,
    '',
    `Bill No: ${v.bill.number}`,
    `Mobile: ${v.phones.map(p => (p.brand && !p.model.toLowerCase().startsWith(p.brand.toLowerCase()) ? `${p.brand} ${p.model}` : p.model)).join(', ')}`,
    `Serial / IMEI: ${ids.join(', ')}`,
    `Amount: ${inr(v.bill.total)}`,
    `Date: ${ddmmyyyy(v.date)}`,
    '',
    'Please keep this message for your records.',
  ].join('\n');
}

// Opens the phone's own WhatsApp on that customer's chat with the text typed in (free; the user taps Send).
export async function openWhatsApp(phone: string, text: string) {
  try {
    await Linking.openURL(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`);
  } catch (e) {
    showError(e, 'Could not open WhatsApp');
  }
}

// Success pop-up after buying phones, with "Send on WhatsApp" to message the bill to the seller.
// autoSend: the "Send bill on WhatsApp" box was ticked, so the server sends it at once (₹1) and the pop-up says how it went.
export function purchaseSaved(title: string, body: string, v: { phone: string; customer: string; bill: PurchaseBill; phones: Phone[]; date: string | null }, autoSend = false) {
  const head = `${body}\n\nBill ${v.bill.number} · ${inr(v.bill.total)}`;
  if (!autoSend) return sendChoices(title, head, v);
  // One pop-up with the result: a second pop-up on top of "Mobile added" hid the failure reason (low balance, no mobile).
  sendPurchaseWhatsapp(v.bill.id).then(
    r => Alert.alert(title, `${head}\n\nWhatsApp bill sent to the seller. ₹${r.price} taken from your m wallet (balance ₹${r.balance}).`),
    e => sendChoices(title, `${head}\n\nWhatsApp bill NOT sent: ${(e instanceof Error && e.message) || 'please try again.'}`, v),
  );
}

function sendChoices(title: string, msg: string, v: { phone: string; customer: string; bill: PurchaseBill; phones: Phone[]; date: string | null }) {
  Alert.alert(title, msg, [
    { text: 'OK', style: 'cancel' },
    {
      text: 'Send on WhatsApp',
      onPress: async () => {
        const shop = (await getMe().catch(() => null))?.shopName || 'our shop';
        openWhatsApp(v.phone, purchaseMessage({ ...v, shop }));
      },
    },
    // Sent by the server from the Mobile Fixer WhatsApp number (approved purchase_bill template), ₹1 from the m wallet.
    { text: 'Send as Mobile Fixer (₹1)', onPress: () => sendAsMobileFixer(v.bill) },
  ]);
}

async function sendAsMobileFixer(bill: PurchaseBill) {
  try {
    const r = await sendPurchaseWhatsapp(bill.id);
    showSuccess('Bill sent on WhatsApp', `Bill ${bill.number} sent to the seller. ₹${r.price} taken from your m wallet (balance ₹${r.balance}).`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 402) Alert.alert('Not enough balance', e.message);
    else showError(e, 'WhatsApp not sent');
  }
}
