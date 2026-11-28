// Talks to backend_api. Dev phone reaches the PC through `adb reverse tcp:2410 tcp:2410`, so localhost works.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ImageURISource } from 'react-native';

// ponytail: one fixed URL; switch on __DEV__ when the production server exists.
export const SERVER = 'https://api.mobilefixer.in';
// export const SERVER = 'http://localhost:2410';
const BASE = `${SERVER}/api`;
const TOKEN_KEY = 'token';

let token: string | null = null;
let onLoggedOut = () => {};

export const loadToken = async () => (token = await AsyncStorage.getItem(TOKEN_KEY));
export async function saveToken(t: string | null) {
  token = t;
  if (t) await AsyncStorage.setItem(TOKEN_KEY, t);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}
// App.tsx sends the user to Login when the server says the session is over.
export const setOnLoggedOut = (f: () => void) => (onLoggedOut = f);

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// JSON request; throws ApiError(status, server message) on failure.
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection.');
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && token) {
    await saveToken(null);
    onLoggedOut();
  }
  if (!res.ok) throw new ApiError(res.status, data?.message ?? 'Something went wrong. Please try again.');
  return data as T;
}

// Query string from an object, skipping empty values.
export const qs = (o: Record<string, string | number | null | undefined>) => {
  const p = Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}` : '';
};

type Attachment = { name: string; uri: string; type: string | null };

// Picked files are local (file:// or content://); server files start with /api/files/. Upload only the local ones.
export async function upload<A extends Attachment | null | undefined>(a: A): Promise<A> {
  if (!a || a.uri.startsWith('/api/')) return a;
  const form = new FormData();
  form.append('file', { uri: a.uri, name: a.name || 'file', type: a.type || 'application/octet-stream' } as unknown as Blob);
  let res: Response;
  try {
    res = await fetch(`${BASE}/files`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
  } catch {
    throw new ApiError(0, 'Could not upload the file. Check your internet connection.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.message ?? 'Upload failed.');
  return data as A;
}

// Uploads every local file in a { kind: attachment } map.
export async function uploadAll<K extends string>(docs: Partial<Record<K, Attachment>>): Promise<Partial<Record<K, Attachment>>> {
  // All at once, not one after another: Buyer Details can carry 7 photos.
  const entries = (Object.entries(docs) as [K, Attachment | undefined][]).filter((e): e is [K, Attachment] => !!e[1]);
  const done = await Promise.all(entries.map(async ([k, a]) => [k, await upload(a)] as const));
  return Object.fromEntries(done) as Partial<Record<K, Attachment>>;
}

// Server file -> "data:image/png;base64,..." for HTML that can't send the login header (printing).
export async function dataUri(uri: string): Promise<string> {
  const { uri: url, headers } = src(uri);
  const blob = await (await fetch(url!, { headers })).blob();
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = fail;
    r.readAsDataURL(blob);
  });
}

// <Image source={src(uri)} />: server files need the full URL and the login header; local files pass through.
export const src = (uri: string): ImageURISource =>
  uri.startsWith('/api/') ? { uri: SERVER + uri, headers: token ? { Authorization: `Bearer ${token}` } : undefined } : { uri };
