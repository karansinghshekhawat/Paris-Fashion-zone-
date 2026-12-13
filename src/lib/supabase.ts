import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const buildUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const buildAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export let isSupabaseConfigured = Boolean(buildUrl && buildAnonKey);

export let supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(buildUrl, buildAnonKey)
  : null;

let initPromise: Promise<boolean> | null = null;

export async function initSupabaseFromServer(): Promise<boolean> {
  if (isSupabaseConfigured && supabase) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/config/public');
      if (!res.ok) return false;
      const data = (await res.json()) as {
        supabaseUrl?: string | null;
        supabaseAnonKey?: string | null;
      };
      const url = data.supabaseUrl?.trim() || '';
      const key = data.supabaseAnonKey?.trim() || '';
      if (url && key) {
        supabase = createClient(url, key);
        isSupabaseConfigured = true;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })();

  return initPromise;
}

export async function supabaseSignInWithGoogle() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
}

export async function supabaseSignInWithEmail(email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function supabaseSignUpWithEmail(name: string, email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name: name.trim() } },
  });
  if (error) throw error;
  return data;
}

export async function supabaseResetPassword(email: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw error;
}

export async function supabaseSignOut() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function supabaseAuthFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data } = await supabase.auth.getSession();
  let token = data.session?.access_token;
  if (!token) {
    const refreshed = await supabase.auth.refreshSession();
    token = refreshed.data.session?.access_token;
  }
  if (!token) throw new Error('User must be signed in.');

  const sendWithToken = (bearer: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${bearer}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { ...init, headers });
  };

  let res = await sendWithToken(token);
  if (res.status === 401) {
    const refreshed = await supabase.auth.refreshSession();
    const nextToken = refreshed.data.session?.access_token;
    if (nextToken && nextToken !== token) {
      res = await sendWithToken(nextToken);
    }
  }
  return res;
}
