// API contract. Screens call only these functions; each one is a call to backend_api (/api/...).
// Dates are ISO 8601 strings; money is whole rupees (number).
import { api, ApiError, qs, saveToken, upload, uploadAll } from './http';
import type { PurchaseBill } from './whatsapp';
import { clearLock } from './lock';

// ---------- Auth ----------

export type LoginMode = 'owner' | 'technician';
export type SendOtpRequest = { phone: string; mode?: LoginMode }; // 10 digits, no +91
export type SendOtpResponse = { resendAfterSec: number };

export type VerifyOtpRequest = { phone: string; otp: string; mode?: LoginMode };
// status: new = fill the signup form; pending = waiting for admin approval; rejected = see rejectReason.
export type ShopStatus = 'new' | 'pending' | 'approved' | 'rejected';
export type User = { id: string; name: string; shopName: string; phone: string; role: 'owner' | 'technician'; status?: ShopStatus; rejectReason?: string };
export type VerifyOtpResponse = { token: string; user: User };

// Logged-in user's id (chat uses it to tell "my" messages apart). Set on login and on app start.
export let ME = '';
let onUserChanged: (user: User | null) => void = () => {};
export const setOnUserChanged = (listener: (user: User | null) => void) => { onUserChanged = listener; };

// POST /auth/send-otp
export const sendOtp = (req: SendOtpRequest) => api<SendOtpResponse>('POST', '/auth/send-otp', req);

// POST /auth/verify-otp  -> 401 { message } when the code is wrong
export async function verifyOtp(req: VerifyOtpRequest): Promise<VerifyOtpResponse> {
  const r = await api<VerifyOtpResponse>('POST', '/auth/verify-otp', req);
  if (req.mode === 'technician' && r.user.role !== 'technician') throw new Error('This number is not registered as a technician. Contact your shop owner.');
  return signedIn(r);
}

const signedIn = async (r: VerifyOtpResponse) => {
  await saveToken(r.token);
  ME = r.user.id;
  onUserChanged(r.user);
  return r;
};

// POST /auth/login { phone, password }: same password as the web dashboard (shop owners).
export const passwordLogin = async (phone: string, password: string) => signedIn(await api<VerifyOtpResponse>('POST', '/auth/login', { phone, password }));

// GET /me. After the admin approves a signup the server sends a fresh token with it.
export async function getMe(): Promise<User> {
  const { token, ...u } = await api<User & { token?: string }>('GET', '/me');
  if (token) await saveToken(token);
  ME = u.id;
  onUserChanged(u);
  return u;
}

// PUT /auth/signup: new shop's details, then it waits for admin approval (status 'pending').
export type SignupForm = { name: string; shopName: string; address: string; email: string; altPhone: string; photo: Attachment | null; password: string };
export async function submitSignup(f: SignupForm): Promise<User> {
  const u = await api<User>('PUT', '/auth/signup', { ...f, photo: await upload(f.photo) });
  onUserChanged(u);
  return u;
}

// PUT /me/password (owner): login password for the app and web dashboard.
export const setLoginPassword = async (password: string) => void (await api('PUT', '/me/password', { password }));

// PUT /me  { name }
export const updateMe = async (name: string) => void (await api('PUT', '/me', { name }));

// ---------- Shop profile (printed on invoices) ----------

export type Shop = {
  name: string;
  address: string;
  phone: string;
  email: string;
  state: string;
  gstin: string;
  bank: { name: string; account: string; ifsc: string; bank: string };
  hasTxnPassword: boolean;
  logo: Attachment | null; // top-left on invoices; set with setShopLogo
  catalogUrl?: string; // public web catalog to share (GET /shop only)
};

// GET /shop
export const getShop = () => api<Shop>('GET', '/shop');

// PUT /shop  (owner only)
export const updateShop = (shop: Omit<Shop, 'hasTxnPassword' | 'logo'>) => api<Shop>('PUT', '/shop', shop);

// PUT /shop/logo  (owner only; null removes it)
export const setShopLogo = async (logo: Attachment | null) => api<Shop>('PUT', '/shop/logo', { logo: await upload(logo) });

// PUT /shop/txn-password  (owner only; currentPassword needed once one is set) -> 403 when the current one is wrong
export const setTxnPassword = async (password: string, currentPassword?: string) => void (await api('PUT', '/shop/txn-password', { password, currentPassword }));

export async function logout() {
  ME = '';
  onUserChanged(null);
  await Promise.all([saveToken(null), clearLock()]);
}

// ---------- Stock ----------

export type StockItem = {
  id: string;
  brand: string;
  model: string; // "Apple iPhone 15 Pro"
  modelNumber?: string;
  memory: string;
  ram: string;
  color: string;
  serial: string;
  imei: string; // masked by backend
  imei1?: string;
  imei2?: string;
  customerPhone: string | null;
  buyerName?: string;
  buyerPhone?: string;
  saleName?: string;
  salePhone?: string;
  billNo?: string;
  purchaseBillNo?: string;
  saleBillNo?: string;
  invoiceId?: string | null; // sold: sales invoice; in stock: purchase bill
  inchargePerson?: string;
  date: string | null;
  status: 'in_stock' | 'sold';
  inCatalog: boolean;
  askingPrice?: number | null; // catalog price for customers
  catalogRemarks?: string; // shown with the catalog price
  imageUrl: string | null;
  price: number;
};
export type StockResponse = {
  summary: { totalCount: number; totalAmount: number; inStock: number; sold: number };
  items: StockItem[];
};

// GET /stock: in-stock phones + the newest sold ones. 'sold' = every sold phone.
export const getStock = (status?: 'sold') => api<StockResponse>('GET', status ? '/stock?status=sold' : '/stock');

export type SearchField = 'all' | 'imei' | 'serial' | 'phone' | 'brand' | 'model';
export const FIELD_LABEL: Record<Exclude<SearchField, 'all'>, string> = { imei: 'IMEI', serial: 'Serial No.', phone: 'Mobile No.', brand: 'Brand', model: 'Model' };
export type StockHit = { item: StockItem; matchedOn: { field: Exclude<SearchField, 'all'>; value: string } };
export type RecentSearch = { q: string; field: Exclude<SearchField, 'all'> | 'all' };

// GET /stock/search?q=&field=all   (case-insensitive "contains"; newest first)
export const searchStock = (q: string, field: SearchField = 'all') => api<StockHit[]>('GET', `/stock/search${qs({ q, field })}`);

// GET /stock/recent-searches   ·   DELETE /stock/recent-searches
export const getRecentSearches = () => api<RecentSearch[]>('GET', '/stock/recent-searches');
export const clearRecentSearches = async () => void (await api('DELETE', '/stock/recent-searches'));

// GET /stock/brands  -> in-stock count per brand
export const getStockBrands = () => api<{ brand: string; count: number }[]>('GET', '/stock/brands');

// PATCH /stock/:id  { inCatalog }
// askingPrice: catalog price customers see (null = "Ask in shop"); left out = unchanged.
export const setStockCatalog = async (id: string, inCatalog: boolean, askingPrice?: number | null, catalogRemarks?: string) =>
  void (await api('PATCH', `/stock/${id}`, { inCatalog, askingPrice, catalogRemarks }));

// ---------- Sales ----------

export type SalesPeriod = 'all' | 'today' | 'week' | 'month' | 'year';
export type Sale = {
  id: string;
  billNo: string;
  serial?: string;
  brand?: string;
  model: string;
  modelNumber?: string;
  imei1?: string;
  imei2?: string;
  color?: string;
  memory?: string;
  inchargePerson?: string;
  customer: string;
  customerPhone: string;
  soldAt: string;
  amount: number;
  imageUrl: string | null;
};
export type SalesSummary = {
  total: number;
  growthPct: number; // vs previous period, may be negative
  trend: number[]; // last 5 buckets, any scale
  mobilesSold: number;
  profit: number;
  customers: number;
  recent: Sale[];
};

// GET /sales/summary?period=today
export const getSalesSummary = (period: SalesPeriod) => api<SalesSummary>('GET', `/sales/summary${qs({ period })}`);

export type Report = { amount: number; count: number; growthPct?: number };
export type ReportsSummary = { stock: Report; buy: Report; sell: Report };

// GET /reports/summary?period=today   (stock is a snapshot; buy/sell are for the period)
// GET /sales/pending?phone=  -> sold phones with money still to collect
export type PendingSale = { id: string; model: string; serial: string; name: string; phone: string; date: string | null; total: number; paid: number; balance: number; imageUrl: string | null; invoiceId: string | null };
export type PendingSales = { count: number; due: number; items: PendingSale[] };
export const getPendingSales = (phone = '') => api<PendingSales>('GET', `/sales/pending${qs({ phone })}`);

export const getReports = (period: SalesPeriod) => api<ReportsSummary>('GET', `/reports/summary${qs({ period })}`);

// POST /reports/mobiles  (needs the transaction password: shows buying prices and profit)
export type ReportKind = 'sell' | 'purchase';
export type MobileReportItem = { id: string; model: string; serial: string; date: string; party: string; buy: number; repair: number; sell: number | null; profit: number | null; imageUrl: string | null; invoiceId: string | null };
export type MobileReport = { kind: ReportKind; count: number; total: number; profit: number | null; items: MobileReportItem[] };
export const getMobileReport = (kind: ReportKind, from: string, to: string, password: string) =>
  api<MobileReport>('POST', '/reports/mobiles', { kind, from, to, password });

// ---------- Repairs ----------

export type JobStatus = 'pending' | 'in_progress' | 'ready' | 'delivered' | 'cancelled';
export type JobSheet = {
  id: string;
  number: string; // "JS-1042"
  trackUrl: string; // "/r/<key>": customer's repair status page on SERVER
  device: string;
  problem: string;
  customer: string;
  customerPhone: string; // masked by backend
  dueAt: string | null;
  amount: number;
  status: JobStatus;
  technicianId: string | null;
  technicianName: string | null;
  priority: 'normal' | 'urgent';
  problems: { name: string; price: number }[];
  advance: number; // paid
  discount?: number; // let go when receiving payment (missing from older servers)
  createdAt: string;
  photo: Attachment | null; // phone front (or back) photo taken at intake
};

// GET /job-sheets  (newest first)
export const getJobSheets = () => api<JobSheet[]>('GET', '/job-sheets');

// POST /job-sheets/:id/cancel  (owner; open or repaired jobs only)
export const cancelJob = async (id: string) => void (await api('POST', `/job-sheets/${id}/cancel`, {}));

// POST /job-sheets/:id/payment { amount, discount }  (owner; together up to the balance) -> the job with the new Paid / Discount
export const receiveJobPayment = (id: string, amount: number, discount = 0) => api<JobSheet>('POST', `/job-sheets/${id}/payment`, { amount, discount });

// ---------- Customers ----------

export type Customer = { id: string; name: string; phone: string; type: string };

// GET /customers/by-phone/:phone  -> null when unknown
export async function findCustomer(phone: string): Promise<Customer | null> {
  try {
    return await api<Customer>('GET', `/customers/by-phone/${phone}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

// Everyone the shop dealt with (repairs, bought from, sold to), one row per phone, newest first.
export type ShopCustomer = { name: string; phone: string; address: string; kinds: string[]; visits: number; last: string | null };
// GET /customers?q=  (name or phone contains q; max 200)
export const getCustomers = (q = '') => api<ShopCustomer[]>('GET', `/customers${qs({ q })}`);

// PUT /customers/:id  { name, type }
export const updateCustomer = (id: string, input: Pick<Customer, 'name' | 'type'>) => api<Customer>('PUT', `/customers/${id}`, input);

// POST /customers
export const createCustomer = (input: Omit<Customer, 'id'>) => api<Customer>('POST', '/customers', input);

// ---------- New job sheet ----------

export type RepairOptions = {
  brands: string[];
  problems: { name: string; emoji: string }[];
  warranty: string[];
  assignees: string[]; // first = default
  customerTypes: string[];
  accessories: string[];
};

// GET /job-sheets/options
export const getRepairOptions = () => api<RepairOptions>('GET', '/job-sheets/options');

export type JobSheetInput = {
  customerId: string;
  product: string;
  brand: string;
  model: string;
  problems: { name: string; price: number }[];
  advance: number;
  deliveryDate: string | null;
  imeiOrSerial: string;
  lockType: 'none' | 'pin' | 'pattern'; // none = phone given without a lock
  screenLock: string; // PIN / password, or pattern dots in order "1-4-7-8-9"
  warranty: string;
  assignTo: string;
  accessories: string[];
  notes: string;
  photos: Partial<Record<'phoneFront' | 'phoneBack' | 'idFront' | 'idBack', Attachment>>;
  sendWhatsApp: boolean;
  enquiryId?: string; // set when converted from an enquiry
};

// POST /job-sheets  -> created sheet (photos are uploaded first)
export const createJobSheet = async (input: JobSheetInput) => api<JobSheet>('POST', '/job-sheets', { ...input, photos: await uploadAll(input.photos) });

// ---------- Mobiles (buy from customer / sell to customer) ----------
// "Buyer" in the Figma = the person the shop BUYS the phone from; "Seller" = who the shop SELLS it to.

export type Attachment = { name: string; uri: string; type: string | null };
export type DocKind = 'mobile' | 'buyer' | 'aadhaar' | 'aadhaarBack' | 'bill' | 'imei' | 'other' | 'billPdf' | 'seller' | 'sellerBill' | 'sellerAadhaar';

export type MobileInput = {
  product: string;
  brand: string;
  model: string;
  color: string;
  memory: string;
  ram: string;
  imei1: string;
  imei2: string;
  serial: string;
  batteryHealth: string; // "92%"
  finance: string;
  showInCatalog: boolean;
  askingPrice: number | null; // catalog price shown to customers (buying price stays hidden)
  catalogRemarks: string; // shown with the catalog price
  buyer: { name: string; phone: string; address: string; aadhaar: string };
  buyingPrice: number;
  inchargePerson: string;
  billDate: string | null;
  purchaseDate: string | null;
  hasBill: boolean;
  hasWarranty: boolean; // old phones only; the app now ticks Cable / Charger
  hasCable: boolean;
  hasCharger: boolean;
  hasBox: boolean;
  remarks: string;
  verifyMobile: boolean;
  verifyAadhaar: boolean;
  docs: Partial<Record<DocKind, Attachment>>;
};

export type SellInput = {
  name: string;
  phone: string;
  address: string;
  aadhaar: string;
  sellingDate: string | null;
  sellingPrice: number;
  paidAmount: number;
  remarks: string;
  mode: SaleMode;
  // Finance only
  downPayment: number;
  financedAmount: number;
  financeName: string;
  fileNo: string;
  inchargePerson?: string; // staff who sold it
};
export const SALE_MODES = ['Cash', 'Credit', 'Finance'] as const;
export type SaleMode = (typeof SALE_MODES)[number];

// buyingPrice is never sent with the record; it needs the transaction password (revealBuyingPrice).
export type MobileRecord = Omit<MobileInput, 'buyingPrice'> & { id: string; sale: SellInput | null; repairCost: number; repairNote: string };
export type MobileSummary = { id: string; brand: string; model: string; memory: string; imei1: string; buyerName: string; purchaseDate: string | null };

// POST /mobiles/options/brands  -> this shop's own brand (model '') or model; returns the names to use + the new list
export const addBrandOption = (brand: string, model = '') =>
  api<{ brand: string; model: string; brands: MobileOptions['brands'] }>('POST', '/mobiles/options/brands', { brand, model });

export type MobileOptions = {
  products: string[];
  brands: { name: string; models: string[] }[];
  colors: string[];
  memories: string[];
  finance: string[];
  staff: string[];
  nextSerial?: string; // shop's next stock serial no. (server gives it on save)
};

const JUNK_MEMORIES = new Set([
  '8+128', '6+128', '4+64', '8+256', '4+128', '12+256', '2+32', '12+512', '8-128',
  '128gb..77battery',
]);
export const isJunkMemory = (m?: string | null): boolean => {
  if (!m) return true;
  const raw = String(m).trim().toLowerCase();
  const s = raw.replace(/\s+/g, '');
  if (JUNK_MEMORIES.has(s)) return true;
  if (/^\d+[\+\-]\d+$/i.test(s)) return true;
  if (/battery|batt|\.\./i.test(raw)) return true;
  return false;
};

const JUNK_STAFF = new Set([
  'test', 'testing', 'tester', 'test user', 'test staff', 'test 1', 'test 2', 'test1', 'test2',
  'dummy', 'dummy user', 'demo', 'sample', 'temp',
  'admin', 'admin user', 'administrator', 'super admin', 'owner', 'staff',
  'asdf', 'asd', 'qwerty', 'xyz', 'abc', 'aaa', 'bbb',
  'dealer', 'walk-in', 'customer', 'unknown', 'user', 'user 1', 'user 2',
  'n/a', 'na', 'none', 'null', 'undefined', '-', '.', '..', '...',
]);

export const isJunkStaff = (s?: string | null): boolean => {
  if (!s) return true;
  const raw = String(s).trim().toLowerCase();
  const compact = raw.replace(/[^a-z0-9]/g, '');
  if (!compact || compact.length <= 1) return true;
  if (JUNK_STAFF.has(raw) || JUNK_STAFF.has(compact)) return true;
  if (/^[\d\s+\-]+$/.test(raw)) return true;
  if (/^(test|dummy|demo|sample|temp|asdf|qwerty)\b/i.test(raw)) return true;
  if (/\b(test|dummy|demo|sample)\b/i.test(raw)) return true;
  if (/^(.)\1{2,}$/.test(compact)) return true;
  return false;
};

// GET /mobiles/options
export const getMobileOptions = async () => {
  const opts = await api<MobileOptions>('GET', '/mobiles/options');
  if (opts) {
    if (Array.isArray(opts.memories)) {
      opts.memories = opts.memories.filter(m => !isJunkMemory(m));
    }
    if (Array.isArray(opts.staff)) {
      opts.staff = opts.staff.filter(s => !isJunkStaff(s));
    }
  }
  return opts;
};

// POST /mobiles  (documents are uploaded first)
// -> the new phone and the purchase bill made with it (Bill Free PUR-…)
export const createMobile = async (input: MobileInput) => api<{ id: string; serial: string; bill: PurchaseBill }>('POST', '/mobiles', { ...input, docs: await uploadAll(input.docs) });

export type MobileSearch = { product: string; brand: string; model: string; imei1: string; serial: string; phone: string; date: string | null };

// GET /mobiles/search?...  (any filled field narrows the result)
export const searchMobiles = (q: MobileSearch) => api<MobileSummary[]>('GET', `/mobiles/search${qs(q)}`);

// GET /mobiles/:id
export const getMobile = (id: string) => api<MobileRecord>('GET', `/mobiles/${id}`);

// POST /mobiles/:id/reveal-price  { password } -> 403 when wrong
export const revealBuyingPrice = async (id: string, password: string) => (await api<{ buyingPrice: number }>('POST', `/mobiles/${id}/reveal-price`, { password })).buyingPrice;

// PATCH /mobiles/:id
// buyingPrice needs the transaction password (403 when wrong).
export async function updateMobile(id: string, patch: Partial<MobileRecord> & { buyingPrice?: number; password?: string }): Promise<void> {
  await api('PATCH', `/mobiles/${id}`, patch.docs ? { ...patch, docs: await uploadAll(patch.docs) } : patch);
}

// POST /mobiles/:id/sell
// docs: the seller photos picked on the form; uploaded here and saved with the sale. Returns them as saved.
export async function sellMobile(id: string, sale: SellInput, docs: MobileRecord['docs'] = {}): Promise<{ docs: MobileRecord['docs']; bill?: PurchaseBill }> {
  const saved = await uploadAll(docs);
  const r = await api<{ bill?: PurchaseBill }>('POST', `/mobiles/${id}/sell`, { ...sale, docs: saved });
  return { docs: saved, bill: r.bill }; // no bill from a server older than 2026-12-19
}

// POST /mobiles/:id/restock (owner): sold phone taken back -> in stock again, its sale and sales bill removed
export const restockMobile = async (id: string) => void (await api('POST', `/mobiles/${id}/restock`));

// DELETE /mobiles/:id
export const deleteMobile = async (id: string) => void (await api('DELETE', `/mobiles/${id}`));

// ---------- Chat: Mobile Fixer-wide retailer groups (Sales / Service). Owners only; groups are made by the admin. ----------
// ponytail: the open group polls GET /chat/rooms/:id/messages?after=<id> every few seconds; add a WebSocket if that gets heavy.

// A retailer as shown in chat: name, shop and phone are visible to every retailer.
export type Person = { id: string; name: string; color: string; role: string; shop?: string; phone?: string };
export type ChatRoom = {
  id: string;
  name: string;
  color: string;
  category: 'sales' | 'service';
  memberCount: number;
  online: number;
  last: { authorId: string; authorName: string; text: string; at: string } | null;
  unread: number;
  muted: boolean;
  topic: string; // push notifications for this group (src/push.ts)
  media: number;
  files: number;
};
export type ChatMessage = { id: string; authorId: string; text: string; at: string; attachment?: Attachment };

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');

// GET /chat/rooms  (most recent first)
export const getChatRooms = () => api<ChatRoom[]>('GET', '/chat/rooms');

// GET /chat/rooms/:id  -> group + all retailers
export const getChatRoom = (id: string) => api<{ room: ChatRoom; members: Person[] }>('GET', `/chat/rooms/${id}`);

// GET /chat/rooms/:id/messages?after=<id>  (oldest first; opening a group marks it read; `after` = only newer ones)
export const getMessages = (roomId: string, after?: string) =>
  api<{ messages: ChatMessage[]; people: Record<string, Person> }>('GET', `/chat/rooms/${roomId}/messages${after ? `?after=${after}` : ''}`);

// POST /chat/rooms/:id/messages
export const sendMessage = async (roomId: string, text: string, attachment?: Attachment) =>
  api<ChatMessage>('POST', `/chat/rooms/${roomId}/messages`, { text, attachment: await upload(attachment) });

// PATCH /chat/rooms/:id  { muted }
export const setRoomMuted = async (roomId: string, muted: boolean) => void (await api('PATCH', `/chat/rooms/${roomId}`, { muted }));

// ---------- Technicians ----------

export type TechStatus = 'available' | 'busy' | 'off';
export type Technician = {
  id: string;
  name: string;
  color: string;
  phone: string;
  role: string; // "Technician" | "Senior Technician" | ...
  since: number; // year joined
  skills: string[];
  status: TechStatus;
  activeJobs: number;
  doneThisMonth: number;
  rating: number | null;
  appLogin: boolean;
  photo: Attachment | null;
};

export const TECH_SKILLS = ['Display', 'Battery', 'Charging port', 'Software', 'Water damage', 'Camera', 'Speaker', 'Board repair', 'Face ID', 'Unlocking'];
export const TECH_ROLES = ['Technician', 'Senior Technician', 'Helper'];

// GET /technicians
export const getTechnicians = () => api<{ technicians: Technician[]; summary: { total: number; available: number; activeJobs: number } }>('GET', '/technicians');

// GET /technicians/:id  -> technician + their jobs (open first)
export const getTechnician = (id: string) => api<{ technician: Technician; jobs: JobSheet[] }>('GET', `/technicians/${id}`);

export const getMyTechnician = () => api<{ technician: Technician; jobs: JobSheet[] }>('GET', '/technicians/me');

export type TechnicianInput = { name: string; phone: string; role: string; skills: string[]; appLogin: boolean; photo: Attachment | null };

// POST /technicians  (backend creates the login when appLogin is on)
export const createTechnician = async (input: TechnicianInput) => api<Technician>('POST', '/technicians', { ...input, photo: await upload(input.photo) });

// ---------- Job progress / assignment ----------

export type ProgressStep = 'received' | 'diagnosing' | 'in_progress' | 'ready' | 'delivered';
export const PROGRESS_STEPS: { key: ProgressStep; label: string; hint: string }[] = [
  { key: 'received', label: 'Received', hint: 'Device checked in' },
  { key: 'diagnosing', label: 'Diagnosing', hint: 'Finding the fault' },
  { key: 'in_progress', label: 'In Progress', hint: 'Repair under way' },
  { key: 'ready', label: 'Ready for Pickup', hint: 'Notify customer' },
  { key: 'delivered', label: 'Delivered', hint: 'Handed to customer' },
];
// The job-sheet status shown in lists, derived from the furthest progress step.
export const stepStatus = (step: ProgressStep): JobStatus =>
  step === 'received' || step === 'diagnosing' ? 'pending' : step === 'in_progress' ? 'in_progress' : step;

export type ProgressEntry = { step: ProgressStep; at: string; note: string };
export type JobDetail = JobSheet & {
  progress: ProgressEntry[];
  photos: Attachment[];
  lockType: 'none' | 'pin' | 'pattern';
  screenLock: string;
  notes?: string;
  imeiSerial?: string;
  warranty?: string;
  accessories?: string[];
};

export type JobSheetUpdateInput = {
  model?: string;
  problems?: { name: string; price: number }[];
  advance?: number;
  deliveryDate?: string | null;
  imeiOrSerial?: string;
  lockType?: 'none' | 'pin' | 'pattern';
  screenLock?: string;
  priority?: 'normal' | 'urgent';
  warranty?: string;
  notes?: string;
  technicianId?: string | null;
  assignTo?: string;
};

// GET /job-sheets/:id
export const getJob = (id: string) => api<JobDetail>('GET', `/job-sheets/${id}`);

// PUT /job-sheets/:id
export const updateJobSheet = (id: string, input: JobSheetUpdateInput) =>
  api<JobDetail>('PUT', `/job-sheets/${id}`, input);

// GET /job-sheets/unassigned  -> first open job with nobody assigned (used by "Assign New Job")
export const getUnassignedJob = () => api<JobSheet | null>('GET', '/job-sheets/unassigned');

// POST /job-sheets/:id/assign
export const assignJob = async (id: string, input: { technicianId: string; priority: 'normal' | 'urgent'; note: string }) => void (await api('POST', `/job-sheets/${id}/assign`, input));

// POST /job-sheets/:id/progress  { step, note, photos }  -> job status follows the step
export async function updateJobProgress(id: string, input: { step: ProgressStep; note: string; photos: Attachment[] }): Promise<void> {
  const photos = await Promise.all(input.photos.map(p => upload(p)));
  await api('POST', `/job-sheets/${id}/progress`, { ...input, photos });
}

// ---------- Buy multiple mobiles (one seller, many phones) ----------

export type BulkItem = {
  brand: string;
  model: string;
  imei1: string;
  imei2: string;
  color: string;
  memory: string;
  ram: string;
  batteryHealth: string;
  finance: string;
  buyingPrice: number;
  billDate: string | null;
  addToCatalog: boolean;
  askingPrice?: number | null;
  catalogRemarks?: string;
  docs: Partial<Record<'mobile' | 'imei', Attachment>>;
};
export type BulkBuyInput = {
  buyer: { name: string; phone: string; address: string; aadhaar: string };
  inchargePerson: string;
  purchaseDate: string | null;
  remarks: string;
  hasBill: boolean;
  hasWarranty: boolean; // old phones only; the app now ticks Cable / Charger
  hasCable: boolean;
  hasCharger: boolean;
  hasBox: boolean;
  docs: Partial<Record<DocKind, Attachment>>;
  items: BulkItem[];
};

// POST /mobiles/bulk  -> one mobile record per item (all-or-nothing on the backend)
export async function createMobilesBulk(input: BulkBuyInput): Promise<{ ids: string[]; serials: string[]; bill: PurchaseBill }> {
  const items: BulkItem[] = await Promise.all(input.items.map(async it => ({ ...it, docs: await uploadAll(it.docs) })));
  return api<{ ids: string[]; serials: string[]; bill: PurchaseBill }>('POST', '/mobiles/bulk', { ...input, docs: await uploadAll(input.docs), items });
}

// ---------- Enquiries ----------

export type EnquiryStatus = 'new' | 'follow_up' | 'quoted' | 'converted' | 'closed';
export type EnquiryActivity = { title: string; sub: string; at: string; badge: { label: string; tone: 'blue' | 'green' | 'amber' | 'gray' } };
export type Enquiry = {
  id: string;
  name: string;
  phone: string;
  color: string;
  type: string; // Repair | Buy | Sell | Other
  brand: string;
  model: string;
  issue: string;
  quote: number | null;
  followUpAt: string | null;
  source: string;
  urgent: boolean;
  status: EnquiryStatus;
  createdAt: string;
  activity: EnquiryActivity[];
};
export type EnquiryInput = Pick<Enquiry, 'name' | 'phone' | 'type' | 'brand' | 'model' | 'issue' | 'quote' | 'followUpAt' | 'source'>;

export const ENQUIRY_TYPES = ['Repair', 'Buy', 'Sell', 'Other'];
export const ENQUIRY_SOURCES = ['Walk-in', 'Phone call', 'WhatsApp', 'Social Media', 'Referral'];

// GET /enquiries  (newest first)
export const getEnquiries = () => api<{ enquiries: Enquiry[]; summary: { total: number; new: number; followUp: number } }>('GET', '/enquiries');

// GET /enquiries/:id
export const getEnquiry = (id: string) => api<Enquiry>('GET', `/enquiries/${id}`);

// POST /enquiries  -> status starts as follow_up / quoted / new depending on what was filled
export const createEnquiry = (input: EnquiryInput) => api<Enquiry>('POST', '/enquiries', input);

// PATCH /enquiries/:id  { status, note }
export const setEnquiryStatus = async (id: string, status: EnquiryStatus, note: string) => void (await api('PATCH', `/enquiries/${id}`, { status, note }));

// ---------- Bill Free (invoices & payments) ----------

export type Party = { id: string; name: string; phone: string; email: string; address: string; gstin: string; state: string; balance: number };
export type BillItemKind = 'mobile' | 'accessory' | 'spare';
export type BillItem = { id: string; name: string; kind: BillItemKind; code: string; stock: number; price: number; purchasePrice: number | null; description: string; model: string };
export type InvoiceStatus = 'paid' | 'partial' | 'unpaid';
export type InvoiceLine = { itemId: string; name: string; code: string; hsn?: string; qty: number; price: number };
export type Invoice = {
  id: string;
  number: string;
  kind?: 'sale' | 'purchase'; // purchase = made automatically when a phone is bought (PUR-…)
  mode?: 'stock' | 'manual' | 'quick'; // from stock / without stock / quick bill
  date: string;
  dueDate: string | null;
  gst: boolean;
  party: Party;
  lines: InvoiceLine[];
  discount: number;
  charges: number;
  tax: string;
  finance: { company: string; fileNo: string; downPayment: number } | null;
  notes: string;
  narration?: string;
  subtotal: number;
  taxable: number;
  taxAmount: number;
  total: number;
  received: number;
  status: InvoiceStatus;
};
export type PaymentIn = {
  id: string;
  number: string;
  partyId: string;
  partyName: string;
  invoiceId: string;
  invoiceNo: string;
  amount: number;
  discount: number;
  mode: string;
  date: string;
  notes: string;
};

export const PAY_MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer'];
export const FINANCE_COMPANIES = ['Bajaj Finserv', 'HDB Financial', 'Home Credit', 'TVS Credit'];

// GET /bill/invoices  -> list + headline numbers
export const getBillDashboard = () => api<{ invoices: Invoice[]; summary: { count: number; received: number; pending: number } }>('GET', '/bill/invoices');

// GET /bill/invoices/next-number
export const nextInvoiceNumber = async () => (await api<{ number: string }>('GET', '/bill/invoices/next-number')).number;

// GET /bill/invoices/:id
export const getInvoice = (id: string) => api<Invoice>('GET', `/bill/invoices/${id}`);

// GET /bill/parties  (balance = unpaid amount across their invoices)
export const getParties = () => api<Party[]>('GET', '/bill/parties');

// POST /bill/parties
export const createParty = (input: Omit<Party, 'id' | 'balance'>) => api<Party>('POST', '/bill/parties', input);

// GET /bill/items  (stock that can be billed)
export const getBillItems = () => api<BillItem[]>('GET', '/bill/items');

// POST /bill/items
export const createBillItem = (input: Omit<BillItem, 'id'>) => api<BillItem>('POST', '/bill/items', input);

export type InvoiceInput = Omit<Invoice, 'id' | 'received' | 'status'> & { payments: { mode: string; amount: number }[] };

// POST /bill/invoices  -> server recomputes totals from its own prices, records initial payment(s), reduces stock
export const createInvoice = (input: InvoiceInput) => api<Invoice>('POST', '/bill/invoices', input);

// POST /bill/invoices/manual  -> Invoice without stock (typed lines + HSN, GST optional) or Quick Bill (one line, no GST)
export type ManualLine = { name: string; hsn: string; qty: number; price: number };
export type ManualInvoiceInput = {
  mode: 'manual' | 'quick';
  customer: { name: string; phone: string; address: string };
  gst: boolean;
  tax: string;
  lines: ManualLine[];
  discount: number;
  payments: { mode: string; amount: number }[];
  date: string;
  notes: string;
};
export const createManualInvoice = (input: ManualInvoiceInput) => api<Invoice>('POST', '/bill/invoices/manual', input);

// GET /bill/purchases  -> purchase invoices made when phones are bought
export const getPurchases = () => api<{ invoices: Invoice[]; summary: { count: number; total: number } }>('GET', '/bill/purchases');

// GET /bill/payments?from=ISO
export const getPayments = (fromIso: string) => api<{ payments: PaymentIn[]; summary: { received: number; count: number; pending: number } }>('GET', `/bill/payments${qs({ from: fromIso })}`);

// GET /bill/payments/next-number
export const nextPaymentNumber = async () => (await api<{ number: string }>('GET', '/bill/payments/next-number')).number;

// GET /bill/payments/:id
export const getPayment = (id: string) => api<{ payment: PaymentIn; invoice: Invoice }>('GET', `/bill/payments/${id}`);

// POST /bill/payments  -> amount + discount settle the invoice's due; rejects overpayment
export const recordPayment = (input: Omit<PaymentIn, 'id' | 'partyName' | 'invoiceNo'>) => api<{ payment: PaymentIn; invoice: Invoice }>('POST', '/bill/payments', input);

// ---------- Recharge (mobile prepaid & DTH) ----------

export type RechargeType = 'mobile' | 'dth';
export type RechargeStatus = 'success' | 'pending' | 'failed';
export type PlanCategory = 'popular' | 'unlimited' | 'data' | 'talktime';
export type RechargePlan = { id: string; amount: number; validity: string; data: string; calls: string; sms: string; categories: PlanCategory[]; note?: string };
export type RechargeInput = { type: RechargeType; number: string; operator: string; circle: string; amount: number; plan?: { validity: string; benefits: string }; payVia: 'RC Wallet' | 'UPI' };
export type Recharge = RechargeInput & { id: string; txnId: string; status: RechargeStatus; date: string };

export const OPERATORS = ['Jio', 'Airtel', 'Vi', 'BSNL'];
export const CIRCLES = ['Andhra Pradesh', 'Assam', 'Bihar', 'Delhi NCR', 'Gujarat', 'Haryana', 'Karnataka', 'Kerala', 'Kolkata', 'Madhya Pradesh', 'Maharashtra', 'Mumbai', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'West Bengal'];
export const DTH_PROVIDERS = ['Tata Play', 'Airtel Digital TV', 'Dish TV', 'Sun Direct', 'd2h'];

// GET /recharge/detect?number=  -> operator + circle guessed from the number series
export const detectOperator = (number: string) => api<{ operator: string; circle: string }>('GET', `/recharge/detect${qs({ number })}`);

// GET /recharge/plans?operator=&circle=
export const getRechargePlans = (operator: string, circle: string) => api<RechargePlan[]>('GET', `/recharge/plans${qs({ operator, circle })}`);

// GET /recharge/wallet
export const getWallet = () => api<{ balance: number; minTopup: number; history: MWalletTxn[] }>('GET', '/recharge/wallet');

// GET /recharge/history?type=&from=ISO
export const getRecharges = (type: RechargeType | 'all' = 'all', fromIso = '') => api<Recharge[]>('GET', `/recharge/history${qs({ type, from: fromIso })}`);

// GET /recharge/:id
export const getRecharge = (id: string) => api<Recharge>('GET', `/recharge/${id}`);

// POST /recharge  -> debits the wallet, calls the operator; failed recharges are refunded to the wallet
export const createRecharge = (input: RechargeInput) => api<Recharge>('POST', '/recharge', input);

// GET /recharge/:id/status  -> re-asks the operator about a pending recharge
export const checkRechargeStatus = (id: string) => api<Recharge>('GET', `/recharge/${id}/status`);

// ---------- m wallet (paid services; top-ups go to Mobile Fixer through the payment gateway, TWM Pay) ----------

export type MWalletTxn = { id: string; amount: number; type: 'topup' | 'verify_mobile' | 'verify_aadhaar' | 'refund'; title: string; note: string; at: string };
export type MWallet = { balance: number; minTopup: number; prices: { verifyMobile: number; verifyAadhaar: number }; history: MWalletTxn[] };

// GET /mwallet  (also settles top-ups paid while the app was closed)
export const getMWallet = () => api<MWallet>('GET', '/mwallet');

// POST /mwallet/topups { amount, wallet }  -> payment page to open (m wallet or RC wallet)
export const createTopup = (amount: number, wallet: 'm' | 'rc' = 'm') => api<{ id: string; url: string; amount: number }>('POST', '/mwallet/topups', { amount, wallet });

// POST /mwallet/topups/:id/check  -> 'paid' once the gateway confirms; 'verifying' = UPI payment waiting to be confirmed
export type TopupStatus = 'created' | 'verifying' | 'paid' | 'rejected' | 'expired' | 'cancelled';
export const checkTopup = (id: string) => api<{ status: TopupStatus; balance: number }>('POST', `/mwallet/topups/${id}/check`);

// ---------- Customer verification (charged to the m wallet when the OTP is sent) ----------

export type VerifySent = { verificationId: string; price: number; balance: number };

// POST /verify/mobile/send  -> 402 when the m wallet can't cover it
export const sendMobileOtp = (phone: string) => api<VerifySent>('POST', '/verify/mobile/send', { phone });
export const checkMobileOtp = (verificationId: string, otp: string) => api<{ verified: true }>('POST', '/verify/mobile/check', { verificationId, otp });

// Verify Aadhaar through DigiLocker: POST /verify/aadhaar/start makes a link for the customer (nothing charged yet);
// GET /verify/aadhaar/:id until 'verified' (₹ taken then) / 'failed' / 'expired'. Name / address come back once, to fill the form.
export type AadhaarLink = { verificationId: string; url: string; expiresAt: string; price: number; balance: number };
export const startAadhaar = (b: { aadhaar: string; name: string; phone: string }) => api<AadhaarLink>('POST', '/verify/aadhaar/start', { ...b, consent: true });
export type AadhaarStatus = { status: 'waiting' | 'verified' | 'failed' | 'expired'; name?: string; address?: string; reason?: string; balance: number };
export const aadhaarStatus = (id: string) => api<AadhaarStatus>('GET', `/verify/aadhaar/${id}`);

// POST /bill/purchases|sales/:id/whatsapp -> bill sent to the other party as Mobile Fixer (₹ from the m wallet; 402 when short)
export const sendBillWhatsapp = (kind: 'purchase' | 'sale', billId: string) => api<{ sent: true; price: number; balance: number }>('POST', `/bill/${kind}s/${billId}/whatsapp`);

// ---------- Shop Notes ----------

export type Note = { id: string; title: string; body: string; createdAt: string; updatedAt: string };

// GET /notes (latest edited first) · POST /notes · PUT /notes/:id · DELETE /notes/:id
export const getNotes = () => api<Note[]>('GET', '/notes');
export const createNote = (n: { title: string; body: string }) => api<Note>('POST', '/notes', n);
export const updateNote = (id: string, n: { title: string; body: string }) => api<Note>('PUT', `/notes/${id}`, n);
export const deleteNote = async (id: string) => void (await api('DELETE', `/notes/${id}`));

// PUT /enquiries/:id  (same fields as create; status is kept)
export const updateEnquiry = (id: string, input: EnquiryInput) => api<Enquiry>('PUT', `/enquiries/${id}`, input);

// DELETE /enquiries/:id
export const deleteEnquiry = async (id: string) => void (await api('DELETE', `/enquiries/${id}`));

// POST /mobiles/:id/finance-received  (finance company paid its share: the sale invoice's due becomes 0)
export const markFinanceReceived = async (id: string) => void (await api('POST', `/mobiles/${id}/finance-received`));

// POST /job-sheets/:id/whatsapp  (job sheet to the customer from the Mobile Fixer number, ₹1 from the m wallet)
export const sendJobWhatsapp = (id: string) => api<{ sent: boolean; price: number; balance: number }>('POST', `/job-sheets/${id}/whatsapp`);

// ---------- Damage Care (Mobile Fixer's own phone protection; server /api/dc/*) ----------

export type DcPlan = {
  id: string; kind: 'monthly' | 'band'; name: string; price: number | null; phones: number | null; days: number | null;
  price1y: number | null; price2y: number | null; minPrice: number; maxPrice: number; referral: { type: 'percent' | 'flat'; value: number };
};
export type DcPurchase = {
  id: string; kind: 'monthly' | 'band'; planName: string; years: number | null; amount: number;
  creditsTotal: number; creditsUsed: number; minPrice: number; maxPrice: number; validFrom: string; validTo: string | null;
};
export type DcState = 'pending' | 'rejected' | 'waiting' | 'eligible' | 'claimed' | 'expired';
export type DcDevice = {
  id: string; regNo: string; status: 'pending' | 'approved' | 'rejected'; state: DcState;
  customer: { name: string; phone: string; email: string; address: string };
  brand: string; model: string; imei1: string; imei2: string; ramStorage: string; price: number; voucherNo: string; planName: string;
  docs: { imei: Attachment | null; invoice: Attachment | null; voucher: Attachment | null };
  registeredAt: string; approvedAt: string | null; coverStart: string; coverEnd: string; rejectReason: string;
  claim: { id: string; claimNo: string; status: DcClaim['status'] } | null;
  verifyUrl: string | null; // relative to SERVER, approved phones only
};
export type DcDamage = 'screen' | 'display' | 'touch' | 'water' | 'motherboard' | 'other';
export type DcClaim = {
  id: string; claimNo: string; status: 'pending' | 'approved' | 'paid' | 'rejected';
  device: { id: string; regNo: string; brand: string; model: string; imei1: string; price: number; customer: { name: string; phone: string }; coverStart: string; coverEnd: string };
  damageType: DcDamage; damageOther: string; damageDate: string; description: string;
  parts: number; gst: number; service: number; total: number; suggested: number; suggestedPct: number;
  approvedAmount: number | null; rejectReason: string; paidRef: string; paidAt: string | null;
  docs: { photo: Attachment | null; bill: Attachment | null; invoice: Attachment | null; receipt: Attachment | null };
  createdAt: string;
};
export type DcSummary = { devices: number; pending: number; approved: number; claims: number; active: DcPurchase | null; recent: DcDevice[] };
export type DcPlans = { monthly: DcPlan[]; bands: DcPlan[]; active: DcPurchase | null; unusedBands: DcPurchase[]; balance: number; minTopup: number };
export type DcDeviceInput = {
  purchaseId?: string; mobileId?: string; customer: DcDevice['customer']; brand: string; model: string; imei1: string; imei2: string;
  ramStorage: string; price: number; voucherNo: string; docs: { imei?: Attachment; invoice?: Attachment; voucher?: Attachment };
};
export type DcClaimInput = {
  deviceId: string; damageType: DcDamage; damageOther: string; damageDate: string; description: string; parts: number; gst: number; service: number;
  docs: { photo?: Attachment; bill?: Attachment; invoice?: Attachment; receipt?: Attachment };
};

export const getDcPlans = () => api<DcPlans>('GET', '/dc/plans');
// 402 { message, shortfall } when the m wallet is short (ApiError.status 402).
export const buyDcPlan = (planId: string, years?: 1 | 2) => api<{ purchase: DcPurchase; balance: number }>('POST', '/dc/purchases', { planId, years });
export const getDcSummary = () => api<DcSummary>('GET', '/dc/summary');
export const checkDcImei = (imei: string) => api<{ available: boolean }>('GET', `/dc/imei/${imei}`);
export const registerDcDevice = async (d: DcDeviceInput) => api<DcDevice>('POST', '/dc/devices', { ...d, docs: await uploadAll(d.docs) });
export const getDcDevices = (status = 'all', q = '') => api<DcDevice[]>('GET', `/dc/devices${qs({ status, q })}`);
export const getDcDevice = (id: string) => api<DcDevice>('GET', `/dc/devices/${id}`);
export const getDcClaimable = () => api<DcDevice[]>('GET', '/dc/claimable');
export const fileDcClaim = async (c: DcClaimInput) => api<DcClaim>('POST', '/dc/claims', { ...c, docs: await uploadAll(c.docs) });
export const getDcClaims = () => api<DcClaim[]>('GET', '/dc/claims');
export const getDcClaim = (id: string) => api<DcClaim>('GET', `/dc/claims/${id}`);
