/** Supabase Auth and PostgREST. Only the project URL and public key ship with the app. */
export type Company = { id: string; name: string };
export type Directory = {
  companies: Company[];
  membership: null | {
    name: string;
    role: 'planter' | 'crew-boss';
    companyId: string;
    companyName: string;
    status: 'pending' | 'approved' | 'rejected';
    crewId: string | null;
    crewName: string | null;
  };
  adminCompanies: Company[];
};
export type Session = { access: string; refresh: string; expiresAt: number; id: string; email: string };

export class InvalidSession extends Error {
  constructor() {
    super('Your session has expired. Sign in again.');
  }
}

const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
export const configured = /^(?:https:\/\/[^/?#@\s]+|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)$/.test(base)
  && key.startsWith('sb_publishable_');

const OTP = '/auth/v1/otp';
const VERIFY = '/auth/v1/verify';
const REFRESH = '/auth/v1/token?grant_type=refresh_token';
const LOGOUT = '/auth/v1/logout?scope=local';

async function post(path: string, body: object, access?: string): Promise<unknown> {
  if (!configured) throw new Error('Email sign-in is not configured for this build.');
  const controller = new AbortController();
  const transfer = path.endsWith('/publish_plan') || path.endsWith('/fetch_plan');
  const timer = setTimeout(() => controller.abort(), transfer ? 60000 : 15000);
  let response: Response;
  let data: string;
  try {
    response = await fetch(base + path, {
      method: 'POST',
      headers: {
        apikey: key,
        'Content-Type': 'application/json',
        ...(access ? { Authorization: 'Bearer ' + access } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    data = await response.text();
  } catch {
    throw new Error(controller.signal.aborted
      ? 'The request timed out. Check your connection and try again.'
      : 'Could not reach Blockline. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    const status = response.status;
    if (status === 413) throw new Error('Map too large for account delivery. Use file sharing.');
    if (status === 409 && path.endsWith('/publish_plan')) throw new Error('Conflicting plan version. Check the latest publication with your crew.');
    if (status === 429) throw new Error('Too many attempts. Wait a minute and try again.');
    if (status >= 500) throw new Error('The service is temporarily unavailable. Try again later.');
    if (path === VERIFY && [400, 403, 422].includes(status)) {
      throw new Error('Invalid or expired code. Check your email or request a new code.');
    }
    if ((path === REFRESH && [400, 401, 403].includes(status)) || (access && status === 401)) {
      throw new InvalidSession();
    }
    if (status === 403) throw new Error('You do not have permission for this action.');
    if (path === OTP) throw new Error('Could not send a code. Check your email address and try again.');
    if (status === 409) throw new Error('That record already exists. Refresh and try again.');
    throw new Error('Could not complete this request. Check your details and refresh.');
  }
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    throw new Error('Unexpected response from the service. Try again.');
  }
}

function session(payload: unknown): Session {
  const data = payload as {
    access_token?: string; refresh_token?: string; expires_at?: number; expires_in?: number;
    user?: { id?: string; email?: string };
  } | null;
  const expiresAt = data?.expires_at != null ? data.expires_at * 1000 : Date.now() + (data?.expires_in ?? 0) * 1000;
  if (!data?.access_token || !data.refresh_token || !data.user?.id || !data.user.email ||
      !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('The service did not return a valid session. Please sign in again.');
  }
  return { access: data.access_token, refresh: data.refresh_token, expiresAt, id: data.user.id, email: data.user.email };
}

export async function sendCode(email: string, mode: 'join' | 'recover' = 'join'): Promise<void> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error('Enter a valid email address.');
  await post(OTP, { email: email.trim(), create_user: mode === 'join' });
}

export async function verifyCode(email: string, code: string): Promise<Session> {
  const token = code.trim();
  // New Supabase projects send a confirmation link until the operator enables code templates.
  // Extract only its one-time hash. Never navigate to a pasted URL or use its redirect.
  let result: Session;
  if (token.startsWith('https://')) {
    const link = new URL(token);
    const hash = link.searchParams.get('token');
    const type = link.searchParams.get('type');
    if (link.origin !== base || link.pathname !== VERIFY || !hash || !['signup', 'magiclink'].includes(type ?? '')) {
      throw new Error('Use the sign-in link from your Blockline email.');
    }
    result = session(await post(VERIFY, { type: 'email', token_hash: hash }));
  } else {
    if (!/^\d{6,10}$/.test(token)) throw new Error('Enter the numeric code from your email.');
    result = session(await post(VERIFY, { type: 'email', email: email.trim(), token }));
  }
  if (result.email.toLowerCase() !== email.trim().toLowerCase()) {
    await logout(result.access).catch(() => undefined);
    throw new Error('This sign-in belongs to a different email address.');
  }
  return result;
}

export async function logoutOthers(access: string): Promise<void> {
  await post('/auth/v1/logout?scope=others', {}, access);
}

export async function renew(token: string): Promise<Session> {
  return session(await post(REFRESH, { refresh_token: token }));
}

export async function logout(access: string): Promise<void> {
  await post(LOGOUT, {}, access);
}

export async function rpc<T>(access: string, name: string, args: Record<string, unknown>): Promise<T> {
  if (!/^[a-z_]+$/.test(name)) throw new Error('Unknown operation.');
  return await post('/rest/v1/rpc/' + name, args, access) as T;
}

/** A short-lived second session proves control of the current account's inbox.
 * Never replace the signed-in identity with the proof session. */
export async function deleteWithProof(owner: string, email: string, code: string, prepare: () => Promise<void>) {
  const proof = await verifyCode(email, code);
  let deleted = false;
  try {
    if (proof.id !== owner) throw new Error('This code belongs to a different account.');
    await prepare();
    try {
      const result = await rpc<{ deleted: boolean; reason?: string }>(proof.access, 'delete_my_account', {});
      if (result?.deleted === true) {
        deleted = true;
        return 'deleted';
      }
      if (result?.deleted === false && (result.reason === 'last_admin' || result.reason === 'reauthenticate')) {
        return result.reason;
      }
    } catch {
      // A dropped reply can mean the transaction already committed.
    }
    return 'unknown';
  } finally {
    if (!deleted) await logout(proof.access).catch(() => undefined);
  }
}
