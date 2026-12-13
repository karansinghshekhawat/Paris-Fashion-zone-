import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  initSupabaseFromServer,
  isSupabaseConfigured,
  supabase,
  supabaseAuthFetch,
  supabaseSignOut,
} from './supabase.ts';
import {
  clearMobileSession,
  isMobileSessionActive,
  mobileAuthFetch,
} from './mobileAuth.ts';
import {
  adminAuthFetch,
  clearAdminSession,
  isAdminSessionActive,
} from './adminSession.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const ADMIN_BOOTSTRAP_EMAIL = 'karansinghshekhawat780@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export const signInWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);

export const signUpWithEmail = async (name: string, email: string, password: string) => {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  if (name.trim()) {
    await updateProfile(credential.user, { displayName: name.trim() });
  }
  await sendEmailVerification(credential.user);
  return credential;
};

export const resendVerificationEmail = async () => {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.auth.getUser();
    if (data.user?.email) {
      await supabase.auth.resend({ type: 'signup', email: data.user.email });
    }
    return;
  }
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
};

export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);

export const logOut = async () => {
  clearAdminSession();
  clearMobileSession();
  if (isSupabaseConfigured) {
    await supabaseSignOut();
    return;
  }
  await signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (isAdminSessionActive() && input.startsWith('/api/admin/')) {
    return adminAuthFetch(input, init);
  }
  if (isMobileSessionActive()) {
    return mobileAuthFetch(input, init);
  }
  await initSupabaseFromServer();
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      return supabaseAuthFetch(input, init);
    }
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    if (isAdminSessionActive()) {
      return adminAuthFetch(input, init);
    }
    throw new Error('User must be signed in.');
  }
  const sendWithToken = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetch(input, { ...init, headers });
  };
  const token = await user.getIdToken();
  let res = await sendWithToken(token);
  if (res.status === 401) {
    const freshToken = await user.getIdToken(true);
    if (freshToken && freshToken !== token) {
      res = await sendWithToken(freshToken);
    }
  }
  return res;
}
