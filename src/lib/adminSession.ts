export interface AdminSessionUser {
  loginId: string;
  name: string;
  email: string;
}

export interface AdminSession {
  token: string;
  admin: AdminSessionUser;
}

export const ADMIN_AUTH_EVENT = 'ptfz-admin-auth-changed';

// Strictly held in JS memory only (never stored in localStorage/sessionStorage)
let currentAdminSession: AdminSession | null = null;

function notifyAdminAuthChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ADMIN_AUTH_EVENT));
  }
}

export function getAdminSession(): AdminSession | null {
  return currentAdminSession;
}

export function getAdminSessionToken(): string | null {
  return currentAdminSession?.token || null;
}

export function isAdminSessionActive(): boolean {
  return Boolean(currentAdminSession?.token);
}

export function setAdminSession(session: AdminSession): void {
  currentAdminSession = session;
  notifyAdminAuthChanged();
}

export function clearAdminSession(): void {
  if (!currentAdminSession) return;
  currentAdminSession = null;
  notifyAdminAuthChanged();
}

export async function adminAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getAdminSessionToken();
  if (!token) {
    throw new Error('Admin session required. Please sign in at /admin.');
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(input, { ...init, headers });
  if (res.status === 401) {
    clearAdminSession();
  }
  return res;
}
