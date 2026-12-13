export interface MobileUser {
  uid: string;
  name: string;
  mobile: string;
  email: null;
  emailVerified: true;
}

export interface MobileSession {
  token: string;
  user: MobileUser;
}

const MOBILE_SESSION_KEY = 'ptfz_mobile_session_v1';
export const MOBILE_AUTH_EVENT = 'ptfz-mobile-auth-change';

export function getMobileSession(): MobileSession | null {
  try {
    const raw = localStorage.getItem(MOBILE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MobileSession;
    if (!parsed?.token || !parsed?.user?.uid || !parsed?.user?.mobile) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isMobileSessionActive(): boolean {
  return Boolean(getMobileSession());
}

export function saveMobileSession(session: MobileSession): void {
  localStorage.setItem(MOBILE_SESSION_KEY, JSON.stringify(session));
  window.dispatchEvent(new Event(MOBILE_AUTH_EVENT));
}

export function clearMobileSession(): void {
  if (localStorage.getItem(MOBILE_SESSION_KEY)) {
    localStorage.removeItem(MOBILE_SESSION_KEY);
    window.dispatchEvent(new Event(MOBILE_AUTH_EVENT));
  }
}

export async function quickMobileLogin(name: string, mobile: string): Promise<MobileSession> {
  const res = await fetch('/api/auth/quick-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), mobile: mobile.trim() }),
  });
  const data = (await res.json()) as Partial<MobileSession> & { error?: string };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Could not sign in. Please check your name and mobile number.');
  }
  const session: MobileSession = {
    token: data.token,
    user: data.user,
  };
  saveMobileSession(session);
  return session;
}

export async function mobileAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const session = getMobileSession();
  if (!session) {
    throw new Error('User must be signed in.');
  }
  const makeRequest = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { ...init, headers });
  };

  let res = await makeRequest(session.token);
  if (res.status === 401 && session.user.name && session.user.mobile) {
    try {
      const refreshed = await quickMobileLogin(session.user.name, session.user.mobile);
      res = await makeRequest(refreshed.token);
    } catch {
      // Keep original 401 response if refresh fails
    }
  }
  return res;
}
