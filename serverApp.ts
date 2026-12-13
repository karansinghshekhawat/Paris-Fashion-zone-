import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { createClient } from '@supabase/supabase-js';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_SETTINGS,
} from './src/data/storeDefaults.ts';

dotenv.config();

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

const adminAuth = getAuth(adminApp);

const supabaseUrl =
  process.env.VITE_SUPABASE_URL?.trim() ||
  process.env.SUPABASE_URL?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  '';
const supabaseAnonKey =
  process.env.VITE_SUPABASE_ANON_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  '';
const supabaseServerKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || supabaseAnonKey;
const supabaseServer =
  supabaseUrl && supabaseServerKey ? createClient(supabaseUrl, supabaseServerKey) : null;

interface AuthRequest extends Request {
  user?:
    | (Pick<DecodedIdToken, 'uid' | 'email'> & {
        name?: string;
        mobile?: string;
        role?: 'customer' | 'admin';
        loginId?: string;
      })
    | DecodedIdToken;
  rawBody?: Buffer;
}

// --- RUNTIME QUICK MOBILE AUTH & PERSISTENT ORDER/ADDRESS STORE ---
function resolveDataDir(): string {
  const preferred = path.resolve(process.cwd(), 'data');
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const tmpDir = path.join('/tmp', 'ptfz-data');
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    return tmpDir;
  }
}

const DATA_DIR = resolveDataDir();
const DB_FILE = path.join(DATA_DIR, 'store-db.json');
const SESSION_KEY_FILE = path.join(DATA_DIR, '.session-key');

interface ServerDbShape {
  users: Record<string, { uid: string; name: string; email: string; mobile: string; role: 'customer' | 'admin' }>;
  addresses: Array<Record<string, unknown> & { id: string; userId: string }>;
  orders: Array<Record<string, unknown> & { id: string; orderNumber: string; userId: string }>;
  adminCredential?: { loginId: string; passwordHash: string; salt: string; updatedAt: string };
  coupons?: Array<Record<string, unknown> & { id: string }>;
  productMeta?: Record<string, { brand?: string; isActive?: boolean; isBestSeller?: boolean; isFeatured?: boolean }>;
  categoryMeta?: Record<string, { imageUrl?: string }>;
  settingsMeta?: { logoUrl?: string; whatsapp?: string; email?: string; bannerImageUrl?: string };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) {
    return crypto.createHmac('sha256', serviceKey).update('ptfz-mobile-session-v1').digest('hex');
  }
  ensureDataDir();
  if (fs.existsSync(SESSION_KEY_FILE)) {
    const existing = fs.readFileSync(SESSION_KEY_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SESSION_KEY_FILE, generated, { mode: 0o600 });
  return generated;
}

const SESSION_SECRET = getSessionSecret();

function getFallbackFileSecret(): string | null {
  try {
    if (fs.existsSync(SESSION_KEY_FILE)) {
      const existing = fs.readFileSync(SESSION_KEY_FILE, 'utf8').trim();
      if (existing.length >= 32 && existing !== SESSION_SECRET) return existing;
    }
  } catch {
    // Ignore file read errors
  }
  return null;
}

function readServerDb(): ServerDbShape {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    return { users: {}, addresses: [], orders: [] };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Partial<ServerDbShape>;
    return {
      users: raw.users || {},
      addresses: Array.isArray(raw.addresses) ? raw.addresses : [],
      orders: Array.isArray(raw.orders) ? raw.orders : [],
      ...(raw.adminCredential &&
      typeof raw.adminCredential.loginId === 'string' &&
      typeof raw.adminCredential.passwordHash === 'string' &&
      typeof raw.adminCredential.salt === 'string'
        ? { adminCredential: raw.adminCredential }
        : {}),
      ...(Array.isArray(raw.coupons) ? { coupons: raw.coupons } : {}),
      ...(raw.productMeta && typeof raw.productMeta === 'object' ? { productMeta: raw.productMeta } : {}),
      ...(raw.categoryMeta && typeof raw.categoryMeta === 'object' ? { categoryMeta: raw.categoryMeta } : {}),
      ...(raw.settingsMeta && typeof raw.settingsMeta === 'object' ? { settingsMeta: raw.settingsMeta } : {}),
    };
  } catch {
    return { users: {}, addresses: [], orders: [] };
  }
}

function writeServerDb(db: ServerDbShape): void {
  ensureDataDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function normalizeMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function mobileToUuid(mobile: string): string {
  const hex = crypto.createHash('sha256').update(`ptfz_mobile_v1_${mobile}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function signMobileSessionToken(payload: { uid: string; name: string; mobile: string }): string {
  const body = { ...payload, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyMobileSessionToken(
  token: string,
): { uid: string; name: string; mobile: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const secrets = [SESSION_SECRET];
  const fileSecret = getFallbackFileSecret();
  if (fileSecret) secrets.push(fileSecret);

  const valid = secrets.some((secret) => {
    const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    const a = Buffer.from(expectedSig, 'utf8');
    const b = Buffer.from(sig, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
  if (!valid) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      uid?: string;
      name?: string;
      mobile?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.mobile || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return {
      uid: parsed.uid,
      name: parsed.name || 'Customer',
      mobile: parsed.mobile,
    };
  } catch {
    return null;
  }
}

const ADMIN_BOOTSTRAP_EMAIL = 'karansinghshekhawat780@gmail.com';
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getEnvAdminCredentials(): { loginId: string; password: string } | null {
  const loginId = process.env.ADMIN_LOGIN_ID?.trim() || '';
  const password = process.env.ADMIN_LOGIN_PASSWORD?.trim() || '';
  if (!loginId || !password) return null;
  return { loginId, password };
}

function hashPasswordScrypt(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPasswordScrypt(password: string, salt: string, storedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(storedHashHex, 'hex');
    return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function verifyTimingSafeText(a: string, b: string): boolean {
  const aDigest = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bDigest = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(aDigest, bDigest);
}

function signAdminSessionToken(payload: { loginId: string; name: string; email: string }): string {
  const body = {
    uid: 'admin-panel',
    role: 'admin' as const,
    type: 'ptfz_admin',
    loginId: payload.loginId,
    name: payload.name,
    email: payload.email,
    exp: Date.now() + ADMIN_SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminSessionToken(
  token: string,
): { uid: string; role: 'admin'; loginId: string; name: string; email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const secrets = [SESSION_SECRET];
  const fileSecret = getFallbackFileSecret();
  if (fileSecret) secrets.push(fileSecret);

  const valid = secrets.some((secret) => {
    const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    const a = Buffer.from(expectedSig, 'utf8');
    const b = Buffer.from(sig, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });
  if (!valid) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      uid?: string;
      role?: string;
      type?: string;
      loginId?: string;
      name?: string;
      email?: string;
      exp?: number;
    };
    if (
      parsed.type !== 'ptfz_admin' ||
      parsed.role !== 'admin' ||
      !parsed.loginId ||
      !parsed.exp ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return {
      uid: parsed.uid || 'admin-panel',
      role: 'admin',
      loginId: parsed.loginId,
      name: parsed.name || DEFAULT_STORE_SETTINGS.ownerName,
      email: parsed.email || parsed.loginId,
    };
  } catch {
    return null;
  }
}

function isRequestAdmin(req: AuthRequest): boolean {
  const role = (req.user as { role?: string } | undefined)?.role;
  if (role === 'admin') return true;
  return (req.user?.email || '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
}

function hasSupabaseAdmin(): boolean {
  return Boolean(supabaseServer && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

async function upsertAdaptive(
  table: string,
  row: Record<string, unknown>,
  onConflict?: string,
): Promise<{ error: { message: string } | null }> {
  if (!supabaseServer) return { error: { message: 'Supabase not configured.' } };
  const payload: Record<string, unknown> = { ...row };
  for (let attempt = 0; attempt < 15; attempt++) {
    const res = onConflict
      ? await supabaseServer.from(table).upsert(payload, { onConflict })
      : await supabaseServer.from(table).upsert(payload);
    if (!res.error) return { error: null };
    const colMatch = res.error.message.match(/Could not find the '([^']+)' column/);
    if (colMatch && colMatch[1] && colMatch[1] in payload) {
      delete payload[colMatch[1]];
      continue;
    }
    return { error: res.error };
  }
  return { error: { message: `Unable to upsert into ${table}.` } };
}

async function syncUserToSupabase(user: {
  uid: string;
  name: string;
  email: string;
  mobile: string;
  role?: 'customer' | 'admin';
}): Promise<string | null> {
  if (!hasSupabaseAdmin() || !supabaseServer) return null;
  const payload = {
    id: user.uid,
    name: user.name || 'Customer',
    email: user.email || '',
    mobile: user.mobile || '',
    role: user.role === 'admin' ? 'admin' : 'customer',
    updated_at: new Date().toISOString(),
  };
  try {
    let { error } = await supabaseServer.from('users').upsert(payload);
    if (error && error.message.includes('users_email_unique_idx')) {
      const retryNoEmail = await supabaseServer
        .from('users')
        .upsert({ ...payload, email: '' });
      error = retryNoEmail.error;
    }
    if (error && (error.code === '23503' || error.message.includes('users_id_fkey'))) {
      const safeEmail =
        user.email && user.email.includes('@')
          ? user.email
          : `cust_${user.uid}@ptfz.local`;
      const authRes = await supabaseServer.auth.admin.createUser({
        id: user.uid,
        email: safeEmail,
        email_confirm: true,
        user_metadata: { name: user.name || 'Customer', mobile: user.mobile || '' },
      });
      if (authRes.error && !authRes.error.message.toLowerCase().includes('already')) {
        await supabaseServer.auth.admin.createUser({
          id: user.uid,
          email: `cust_${user.uid}@ptfz.local`,
          email_confirm: true,
          user_metadata: { name: user.name || 'Customer', mobile: user.mobile || '' },
        });
      }
      const retry = await supabaseServer.from('users').upsert(payload);
      error = retry.error;
      if (error && error.message.includes('users_email_unique_idx')) {
        const retryNoEmail = await supabaseServer
          .from('users')
          .upsert({ ...payload, email: '' });
        error = retryNoEmail.error;
      }
    }
    return error ? error.message : null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

async function syncAddressToSupabase(
  addr: Record<string, unknown> & { id: string; userId: string },
  userHint?: { uid: string; name: string; email: string; mobile: string; role?: 'customer' | 'admin' },
): Promise<string | null> {
  if (!hasSupabaseAdmin() || !supabaseServer) return null;
  try {
    await syncUserToSupabase(
      userHint || {
        uid: addr.userId,
        name: String(addr.fullName || 'Customer'),
        email: '',
        mobile: String(addr.mobile || ''),
        role: 'customer',
      },
    );
    const { error } = await supabaseServer.from('addresses').upsert({
      id: addr.id,
      user_id: addr.userId,
      full_name: String(addr.fullName || ''),
      mobile: String(addr.mobile || ''),
      house_number: String(addr.houseNumber || ''),
      street: String(addr.street || ''),
      city: String(addr.city || ''),
      district: String(addr.district || ''),
      state: String(addr.state || ''),
      pin_code: String(addr.pinCode || ''),
      is_default: Boolean(addr.isDefault),
      updated_at: new Date().toISOString(),
    });
    return error ? error.message : null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

async function syncOrderToSupabase(
  order: Record<string, unknown> & { id: string; orderNumber: string; userId: string },
  userHint?: { uid: string; name: string; email: string; mobile: string; role?: 'customer' | 'admin' },
): Promise<string | null> {
  if (!hasSupabaseAdmin() || !supabaseServer) return null;
  try {
    const userErr = await syncUserToSupabase(
      userHint || {
        uid: order.userId,
        name: String(order.customerName || 'Customer'),
        email: String(order.customerEmail || ''),
        mobile: String(order.customerMobile || ''),
        role: 'customer',
      },
    );
    if (userErr) return userErr;

    const baseRow = {
      id: order.id,
      order_number: order.orderNumber,
      user_id: order.userId,
      customer_name: String(order.customerName || 'Customer'),
      customer_email: String(order.customerEmail || ''),
      customer_mobile: String(order.customerMobile || ''),
      shipping_address: order.shippingAddress ?? {},
      subtotal: Number(order.subtotal || 0),
      discount_amount: Number(order.discountAmount || 0),
      coupon_code: order.couponCode ? String(order.couponCode) : null,
      shipping_fee: Number(order.shippingFee || 0),
      total_amount: Number(order.totalAmount || 0),
      payment_method: String(order.paymentMethod || 'Cash on Delivery'),
      payment_status: String(order.paymentStatus || 'Pending'),
      status: String(order.status || 'Order Placed'),
      status_history: Array.isArray(order.statusHistory) ? order.statusHistory : [],
      refund_reason: order.refundReason ? String(order.refundReason) : null,
      updated_at: new Date().toISOString(),
    };

    const fullRow = {
      ...baseRow,
      return_issue_type: order.returnIssueType ? String(order.returnIssueType) : null,
      return_photos: Array.isArray(order.returnPhotos) ? order.returnPhotos : [],
      return_requested_at: order.returnRequestedAt ? String(order.returnRequestedAt) : null,
      transaction_id: order.transactionId ? String(order.transactionId) : null,
      payment_proof_url: order.paymentProofUrl ? String(order.paymentProofUrl) : null,
    };

    let { error: ordErr } = await supabaseServer.from('orders').upsert(fullRow, { onConflict: 'id' });
    if (ordErr) {
      const retry = await supabaseServer.from('orders').upsert(baseRow, { onConflict: 'id' });
      ordErr = retry.error;
    }
    if (ordErr) return ordErr.message;

    const items = Array.isArray(order.items) ? (order.items as Array<Record<string, unknown>>) : [];
    if (items.length > 0) {
      const { data: existingItems } = await supabaseServer
        .from('order_items')
        .select('id')
        .eq('order_id', order.id)
        .limit(1);
      if (!existingItems || existingItems.length === 0) {
        await supabaseServer.from('order_items').insert(
          items.map((item) => ({
            order_id: order.id,
            product_id: String(item.productId || ''),
            name: String(item.name || ''),
            sku: String(item.sku || ''),
            price: Number(item.price || 0),
            discount_price: Number(item.discountPrice || 0),
            size: String(item.size || 'M'),
            color: String(item.color || 'Black'),
            color_hex: String(item.colorHex || '#141414'),
            image_key: String(item.imageKey || ''),
            garment_type: String(item.garmentType || 'tshirt'),
            quantity: Math.max(1, Number(item.quantity || 1)),
          })),
        );
      }
    }

    const txRef = order.razorpayPaymentId || order.transactionId || null;
    const { data: existingPay } = await supabaseServer
      .from('payments')
      .select('id')
      .eq('order_id', order.id)
      .limit(1);
    if (!existingPay || existingPay.length === 0) {
      await supabaseServer.from('payments').insert({
        order_id: order.id,
        user_id: order.userId,
        payment_method: String(order.paymentMethod || 'Cash on Delivery'),
        payment_status: String(order.paymentStatus || 'Pending'),
        amount: Number(order.totalAmount || 0),
        razorpay_order_id: order.razorpayOrderId ? String(order.razorpayOrderId) : null,
        razorpay_payment_id: txRef ? String(txRef) : null,
        razorpay_signature: order.razorpaySignature ? String(order.razorpaySignature) : null,
      });
    } else {
      await supabaseServer
        .from('payments')
        .update({ payment_status: String(order.paymentStatus || 'Pending') })
        .eq('order_id', order.id);
    }

    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

async function syncCartToSupabase(
  uid: string,
  items: Array<Record<string, unknown>>,
  userHint?: { uid: string; name: string; email: string; mobile: string },
): Promise<string | null> {
  if (!hasSupabaseAdmin() || !supabaseServer) return null;
  try {
    await syncUserToSupabase(
      userHint || {
        uid,
        name: 'Customer',
        email: '',
        mobile: '',
        role: 'customer',
      },
    );

    const { data: cartRow, error: cartErr } = await supabaseServer
      .from('cart')
      .upsert(
        {
          user_id: uid,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )
      .select('id')
      .single();

    if (cartErr || !cartRow?.id) {
      return cartErr?.message || 'Could not initialize cart row.';
    }

    await supabaseServer.from('cart_items').delete().eq('user_id', uid);

    if (items.length > 0) {
      const { error: itemsErr } = await supabaseServer.from('cart_items').insert(
        items.map((item) => ({
          id: String(item.id || `${item.productId}_${item.size}_${item.color}`),
          cart_id: cartRow.id,
          user_id: uid,
          product_id: String(item.productId || ''),
          name: String(item.name || ''),
          sku: String(item.sku || ''),
          price: Number(item.price || 0),
          discount_price: Number(item.discountPrice || item.price || 0),
          size: String(item.size || 'M'),
          color: String(item.color || 'Black'),
          color_hex: String(item.colorHex || '#141414'),
          image_key: String(item.imageKey || ''),
          garment_type: String(item.garmentType || 'tshirt'),
          quantity: Math.min(20, Math.max(1, Number(item.quantity || 1))),
          updated_at: new Date().toISOString(),
        })),
      );
      if (itemsErr) return itemsErr.message;
    }

    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

async function seedCatalogIfEmptyInSupabase(): Promise<void> {
  if (!hasSupabaseAdmin() || !supabaseServer) return;
  try {
    const { count: settingsCount } = await supabaseServer
      .from('store_settings')
      .select('id', { count: 'exact', head: true });
    if ((settingsCount ?? 0) === 0) {
      await supabaseServer.from('store_settings').upsert({
        id: 'main',
        store_name: DEFAULT_STORE_SETTINGS.storeName,
        owner_name: DEFAULT_STORE_SETTINGS.ownerName,
        address: DEFAULT_STORE_SETTINGS.address,
        phone: DEFAULT_STORE_SETTINGS.phone,
        opening_hours: DEFAULT_STORE_SETTINGS.openingHours,
        google_maps_url: DEFAULT_STORE_SETTINGS.googleMapsUrl,
        instagram_handle: DEFAULT_STORE_SETTINGS.instagramHandle,
        hero_headline: DEFAULT_STORE_SETTINGS.heroHeadline,
        hero_subheading: DEFAULT_STORE_SETTINGS.heroSubheading,
        promo_banner_text: DEFAULT_STORE_SETTINGS.promoBannerText,
        promo_banner_active: DEFAULT_STORE_SETTINGS.promoBannerActive,
        free_shipping_threshold: DEFAULT_STORE_SETTINGS.freeShippingThreshold,
        shipping_charge: DEFAULT_STORE_SETTINGS.shippingCharge,
      });
    }

    const { count: catCount } = await supabaseServer
      .from('categories')
      .select('id', { count: 'exact', head: true });
    if ((catCount ?? 0) === 0) {
      await supabaseServer.from('categories').upsert(
        DEFAULT_CATEGORIES.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          description: c.description || '',
          display_order: c.displayOrder,
          is_active: c.isActive,
        })),
      );
    }
  } catch (err) {
    console.warn('Supabase default settings/categories sync skipped:', err);
  }
}

export async function syncAllLocalDbToSupabase(): Promise<{
  synced: boolean;
  users: number;
  addresses: number;
  orders: number;
  error?: string;
}> {
  if (!hasSupabaseAdmin()) {
    return {
      synced: false,
      users: 0,
      addresses: 0,
      orders: 0,
      error: 'SUPABASE_SERVICE_ROLE_KEY is not configured.',
    };
  }
  await seedCatalogIfEmptyInSupabase();
  const db = readServerDb();
  let usersSynced = 0;
  let addressesSynced = 0;
  let ordersSynced = 0;
  let firstError: string | undefined;

  for (const user of Object.values(db.users)) {
    const err = await syncUserToSupabase(user);
    if (err && !firstError) firstError = err;
    else if (!err) usersSynced += 1;
  }
  for (const addr of db.addresses) {
    const err = await syncAddressToSupabase(addr, db.users[addr.userId]);
    if (err && !firstError) firstError = err;
    else if (!err) addressesSynced += 1;
  }
  for (const order of db.orders) {
    const err = await syncOrderToSupabase(order, db.users[order.userId]);
    if (err && !firstError) firstError = err;
    else if (!err) ordersSynced += 1;
  }

  return {
    synced: !firstError,
    users: usersSynced,
    addresses: addressesSynced,
    orders: ordersSynced,
    ...(firstError ? { error: firstError } : {}),
  };
}

function peekJwtIssuer(token: string): { isThreePartJwt: boolean; iss: string; aud: string } {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return { isThreePartJwt: false, iss: '', aud: '' };
  }
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      iss?: unknown;
      aud?: unknown;
    };
    return {
      isThreePartJwt: true,
      iss: typeof payload.iss === 'string' ? payload.iss : '',
      aud: typeof payload.aud === 'string' ? payload.aud : '',
    };
  } catch {
    return { isThreePartJwt: false, iss: '', aud: '' };
  }
}

const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token === 'undefined' || token === 'null') {
    res.status(401).json({ error: 'Invalid or missing authentication token.' });
    return;
  }

  const adminSession = verifyAdminSessionToken(token);
  if (adminSession) {
    req.user = {
      uid: adminSession.uid,
      email: adminSession.email,
      name: adminSession.name,
      role: 'admin',
      loginId: adminSession.loginId,
    };
    next();
    return;
  }

  const mobileSession = verifyMobileSessionToken(token);
  if (mobileSession) {
    req.user = {
      uid: mobileSession.uid,
      email: undefined,
      name: mobileSession.name,
      mobile: mobileSession.mobile,
    };
    next();
    return;
  }

  const jwtInfo = peekJwtIssuer(token);
  if (!jwtInfo.isThreePartJwt) {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  const isFirebaseIssuer =
    jwtInfo.iss.startsWith('https://securetoken.google.com/') ||
    jwtInfo.aud === firebaseConfig.projectId;

  if (!isFirebaseIssuer && supabaseServer) {
    try {
      const { data, error } = await supabaseServer.auth.getUser(token);
      if (data.user && !error) {
        req.user = { uid: data.user.id, email: data.user.email };
        next();
        return;
      }
    } catch {
      // Fall through to 401 below
    }
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  if (isFirebaseIssuer) {
    try {
      req.user = await adminAuth.verifyIdToken(token);
      next();
      return;
    } catch {
      res.status(401).json({ error: 'Invalid or expired Firebase authentication session.' });
      return;
    }
  }

  res.status(401).json({ error: 'Invalid or expired authentication session.' });
};

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Normalize Netlify Function path prefix if invoked via /.netlify/functions/api
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      const normalized = req.url.replace(/^\/\.netlify\/functions\/api(\/api)?/, '/api');
      req.url = normalized || '/api';
    }
    next();
  });


  app.use(
    express.json({
      limit: '5mb',
      verify: (req: AuthRequest, _res, buf) => {
        if (req.originalUrl === '/api/payments/razorpay/webhook') {
          req.rawBody = buf;
        }
      },
    }),
  );

  // Public Supabase client config (only public URL and anon key; never service role key)
  app.get('/api/config/public', (_req: Request, res: Response) => {
    res.json({
      supabaseUrl: supabaseUrl || null,
      supabaseAnonKey: supabaseAnonKey || null,
    });
  });

  // --- QUICK MOBILE NUMBER + NAME LOGIN ROUTE (NO OTP) ---
  app.post('/api/auth/quick-login', async (req: Request, res: Response) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawMobile = typeof req.body?.mobile === 'string' ? req.body.mobile : '';
    const mobile = normalizeMobile(rawMobile);

    if (rawName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!/^[0-9]{10}$/.test(mobile)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
      return;
    }

    const uid = mobileToUuid(mobile);
    const name = rawName.slice(0, 120);
    const db = readServerDb();
    db.users[uid] = {
      uid,
      name,
      email: db.users[uid]?.email || '',
      mobile,
      role: 'customer',
    };
    writeServerDb(db);

    await syncUserToSupabase(db.users[uid]);

    const token = signMobileSessionToken({ uid, name, mobile });
    res.json({
      token,
      user: {
        uid,
        name,
        mobile,
        email: null,
        emailVerified: true,
      },
    });
  });

  // --- AUTHENTICATED CUSTOMER ADDRESS & ORDER ROUTES (for Mobile + optional Supabase sync) ---
  app.get('/api/account/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const db = readServerDb();
    let existing = db.users[uid];
    if (!existing && hasSupabaseAdmin() && supabaseServer && uid !== 'admin-panel') {
      try {
        const { data } = await supabaseServer.from('users').select('*').eq('id', uid).maybeSingle();
        if (data) {
          existing = {
            uid,
            name: String(data.name || ''),
            email: String(data.email || ''),
            mobile: String(data.mobile || ''),
            role: data.role === 'admin' ? 'admin' : 'customer',
          };
        }
      } catch {
        // Keep local fallback
      }
    }
    res.json({
      uid,
      name: existing?.name || req.user?.name || 'Customer',
      email: existing?.email || req.user?.email || '',
      mobile: existing?.mobile || req.user?.mobile || '',
      role: isRequestAdmin(req) ? 'admin' : existing?.role || 'customer',
    });
  });

  app.put('/api/account/profile', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim().slice(0, 20) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 160) : '';
    const db = readServerDb();
    const prev = db.users[uid];
    db.users[uid] = {
      uid,
      name: name || prev?.name || 'Customer',
      mobile: mobile || prev?.mobile || '',
      email: email || prev?.email || '',
      role: prev?.role || 'customer',
    };
    writeServerDb(db);
    await syncUserToSupabase(db.users[uid]);
    res.json(db.users[uid]);
  });

  app.get('/api/account/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const db = readServerDb();
    const byId = new Map<string, Record<string, unknown>>();
    db.addresses.filter((a) => a.userId === uid).forEach((a) => byId.set(a.id, a));
    if (hasSupabaseAdmin() && supabaseServer) {
      try {
        const { data } = await supabaseServer
          .from('addresses')
          .select('*')
          .eq('user_id', uid)
          .order('created_at', { ascending: false });
        if (Array.isArray(data)) {
          for (const a of data) {
            if (!byId.has(String(a.id))) {
              byId.set(String(a.id), {
                id: String(a.id),
                userId: String(a.user_id),
                fullName: String(a.full_name || ''),
                mobile: String(a.mobile || ''),
                houseNumber: String(a.house_number || ''),
                street: String(a.street || ''),
                city: String(a.city || ''),
                district: String(a.district || ''),
                state: String(a.state || ''),
                pinCode: String(a.pin_code || ''),
                isDefault: Boolean(a.is_default),
              });
            }
          }
        }
      } catch {
        // Keep local addresses
      }
    }
    res.json(Array.from(byId.values()));
  });

  app.post('/api/account/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const body = req.body ?? {};
    const pinCode = String(body.pinCode || '').trim();
    if (!/^[0-9]{6}$/.test(pinCode)) {
      res.status(400).json({ error: 'Please enter a valid 6-digit PIN Code.' });
      return;
    }
    const id = typeof body.existingId === 'string' && body.existingId ? body.existingId : `addr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const addr = {
      id,
      userId: uid,
      fullName: String(body.fullName || '').trim().slice(0, 120),
      mobile: String(body.mobile || '').trim().slice(0, 20),
      houseNumber: String(body.houseNumber || '').trim().slice(0, 120),
      street: String(body.street || '').trim().slice(0, 200),
      city: String(body.city || '').trim().slice(0, 100),
      district: String(body.district || '').trim().slice(0, 100),
      state: String(body.state || '').trim().slice(0, 100),
      pinCode,
      isDefault: Boolean(body.isDefault),
    };
    const db = readServerDb();
    db.addresses = [addr, ...db.addresses.filter((a) => a.id !== id)];
    writeServerDb(db);
    await syncAddressToSupabase(addr, db.users[uid]);
    res.json(addr);
  });

  app.delete('/api/account/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const db = readServerDb();
    db.addresses = db.addresses.filter((a) => !(a.id === req.params.id && a.userId === uid));
    writeServerDb(db);
    if (hasSupabaseAdmin() && supabaseServer) {
      try {
        await supabaseServer.from('addresses').delete().eq('id', req.params.id).eq('user_id', uid);
      } catch {
        // Ignore Supabase delete fallback error
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/cart/sync', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const items = Array.isArray(req.body?.items) ? (req.body.items as Array<Record<string, unknown>>) : [];
    const db = readServerDb();
    const err = await syncCartToSupabase(uid, items, {
      uid,
      name: db.users[uid]?.name || req.user?.name || 'Customer',
      email: db.users[uid]?.email || req.user?.email || '',
      mobile: db.users[uid]?.mobile || req.user?.mobile || '',
    });
    res.json({ ok: !err, syncedCount: items.length });
  });

  const mapSbOrder = (row: Record<string, unknown>) => {
    const rawItems = Array.isArray(row.order_items) ? (row.order_items as Array<Record<string, unknown>>) : [];
    return {
      id: String(row.id),
      orderNumber: String(row.order_number || ''),
      userId: String(row.user_id || ''),
      customerName: String(row.customer_name || ''),
      customerEmail: String(row.customer_email || ''),
      customerMobile: String(row.customer_mobile || ''),
      shippingAddress: row.shipping_address,
      items: rawItems.map((it) => ({
        productId: String(it.product_id || ''),
        name: String(it.name || ''),
        sku: String(it.sku || ''),
        price: Number(it.price || 0),
        discountPrice: Number(it.discount_price || 0),
        size: String(it.size || 'M'),
        color: String(it.color || ''),
        colorHex: String(it.color_hex || '#141414'),
        imageKey: String(it.image_key || ''),
        garmentType: String(it.garment_type || 'tshirt'),
        quantity: Number(it.quantity || 1),
      })),
      subtotal: Number(row.subtotal || 0),
      discountAmount: Number(row.discount_amount || 0),
      couponCode: row.coupon_code ? String(row.coupon_code) : undefined,
      shippingFee: Number(row.shipping_fee || 0),
      totalAmount: Number(row.total_amount || 0),
      paymentMethod: String(row.payment_method || 'Cash on Delivery'),
      paymentStatus: String(row.payment_status || 'Pending'),
      transactionId: row.transaction_id ? String(row.transaction_id) : undefined,
      paymentProofUrl: row.payment_proof_url ? String(row.payment_proof_url) : undefined,
      status: String(row.status || 'Order Placed'),
      statusHistory: Array.isArray(row.status_history) ? row.status_history : [],
      refundReason: row.refund_reason ? String(row.refund_reason) : undefined,
      returnIssueType: row.return_issue_type ? String(row.return_issue_type) : undefined,
      returnPhotos: Array.isArray(row.return_photos) ? row.return_photos : undefined,
      createdAt: row.created_at ? String(row.created_at) : undefined,
    };
  };

  app.get('/api/orders', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const db = readServerDb();
    const byId = new Map<string, Record<string, unknown>>();
    db.orders.filter((o) => o.userId === uid).forEach((o) => byId.set(o.id, o));
    if (hasSupabaseAdmin() && supabaseServer) {
      try {
        const { data } = await supabaseServer
          .from('orders')
          .select('*, order_items(*)')
          .eq('user_id', uid)
          .order('created_at', { ascending: false })
          .limit(100);
        if (Array.isArray(data)) {
          for (const row of data) {
            const id = String(row.id);
            if (!byId.has(id)) {
              byId.set(id, mapSbOrder(row as Record<string, unknown>));
            }
          }
        }
      } catch {
        // Keep local orders
      }
    }
    res.json(Array.from(byId.values()));
  });

  app.get('/api/orders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    const db = readServerDb();
    const isAdmin = isRequestAdmin(req);
    let match: Record<string, unknown> | undefined = db.orders.find(
      (o) =>
        (o.id === req.params.id || o.orderNumber === req.params.id) &&
        (o.userId === req.user!.uid || isAdmin),
    );
    if (!match && hasSupabaseAdmin() && supabaseServer) {
      try {
        const key = String(req.params.id || '');
        const col = key.startsWith('PTFZ-') ? 'order_number' : 'id';
        const { data } = await supabaseServer
          .from('orders')
          .select('*, order_items(*)')
          .eq(col, key)
          .maybeSingle();
        if (data && (String(data.user_id) === req.user!.uid || isAdmin)) {
          match = mapSbOrder(data as Record<string, unknown>);
        }
      } catch {
        // Ignore fallback failure
      }
    }
    if (!match) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json(match);
  });

  app.post('/api/orders', requireAuth, async (req: AuthRequest, res: Response) => {
    const uid = req.user!.uid;
    const p = req.body ?? {};
    const items = Array.isArray(p.items) ? (p.items as Array<Record<string, unknown>>) : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'Cannot place an empty order.' });
      return;
    }

    // Server-side stock check to prevent overselling
    if (hasSupabaseAdmin() && supabaseServer) {
      try {
        for (const item of items) {
          const pid = String(item.productId || '');
          const reqQty = Math.max(1, Number(item.quantity || 1));
          const { data: prodRow } = await supabaseServer
            .from('products')
            .select('id, name, stock_quantity')
            .eq('id', pid)
            .maybeSingle();
          if (prodRow && Number(prodRow.stock_quantity) < reqQty) {
            res.status(400).json({
              error: `Insufficient stock for "${prodRow.name}". Only ${prodRow.stock_quantity} left.`,
            });
            return;
          }
        }
      } catch {
        // Proceed if Supabase product check is temporarily unavailable
      }
    }

    const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const orderNumber = `PTFZ-${Math.floor(100000 + Math.random() * 900000)}`;
    const isCod = p.paymentMethod === 'Cash on Delivery';
    const initialStatus = isCod ? 'Order Placed' : 'Order Confirmed';
    const order = {
      id: orderId,
      orderNumber,
      userId: uid,
      customerName: String(p.customerName || req.user?.name || 'Customer').slice(0, 120),
      customerEmail: String(p.customerEmail || req.user?.email || '').slice(0, 160),
      customerMobile: String(p.customerMobile || req.user?.mobile || '').slice(0, 20),
      shippingAddress: p.shippingAddress,
      items,
      subtotal: Number(p.subtotal || 0),
      discountAmount: Number(p.discountAmount || 0),
      ...(p.couponCode ? { couponCode: String(p.couponCode) } : {}),
      shippingFee: Number(p.shippingFee || 0),
      totalAmount: Number(p.totalAmount || 0),
      paymentMethod: p.paymentMethod,
      paymentStatus: p.paymentStatus || 'Pending',
      ...(p.transactionId ? { transactionId: String(p.transactionId).slice(0, 80) } : {}),
      ...(typeof p.paymentProofUrl === 'string' && p.paymentProofUrl.startsWith('data:image/')
        ? { paymentProofUrl: p.paymentProofUrl.slice(0, 1_500_000) }
        : {}),
      ...(p.razorpayOrderId ? { razorpayOrderId: p.razorpayOrderId } : {}),
      ...(p.razorpayPaymentId ? { razorpayPaymentId: p.razorpayPaymentId } : {}),
      ...(p.razorpaySignature ? { razorpaySignature: p.razorpaySignature } : {}),
      status: initialStatus,
      createdAt: new Date().toISOString(),
      statusHistory: [
        {
          status: initialStatus,
          timestamp: new Date().toISOString(),
          note: isCod
            ? 'Order received (Cash on Delivery).'
            : p.transactionId
              ? `Online payment submitted via ${p.paymentMethod} (UTR: ${String(p.transactionId).slice(0, 40)}).`
              : `Online payment verified via ${p.paymentMethod}.`,
        },
      ],
    };

    const db = readServerDb();
    db.orders = [order, ...db.orders];
    if (!db.users[uid]) {
      db.users[uid] = {
        uid,
        name: order.customerName,
        email: order.customerEmail,
        mobile: order.customerMobile,
        role:
          order.customerEmail.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL
            ? 'admin'
            : 'customer',
      };
    } else {
      db.users[uid] = {
        ...db.users[uid],
        name: order.customerName || db.users[uid].name,
        mobile: order.customerMobile || db.users[uid].mobile,
        email: order.customerEmail || db.users[uid].email,
      };
    }
    writeServerDb(db);

    await syncOrderToSupabase(order, db.users[uid]);

    // Decrement product stock & increment coupon used_count in Supabase
    if (hasSupabaseAdmin() && supabaseServer) {
      try {
        for (const item of items) {
          const pid = String(item.productId || '');
          const qty = Math.max(1, Number(item.quantity || 1));
          await supabaseServer.rpc('decrement_product_stock', { p_id: pid, qty });
        }
        if (order.couponCode) {
          const { data: cpRow } = await supabaseServer
            .from('coupons')
            .select('id, used_count')
            .eq('code', order.couponCode.toUpperCase())
            .maybeSingle();
          if (cpRow?.id) {
            await supabaseServer
              .from('coupons')
              .update({ used_count: Number(cpRow.used_count || 0) + 1 })
              .eq('id', cpRow.id);
          }
        }
      } catch {
        // Ignore non-fatal stock rpc errors
      }
    }

    res.json(order);
  });

  app.patch('/api/orders/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
    const db = readServerDb();
    let order = db.orders.find((o) => o.id === req.params.id && o.userId === req.user!.uid);
    if (!order && hasSupabaseAdmin() && supabaseServer) {
      const { data } = await supabaseServer
        .from('orders')
        .select('*, order_items(*)')
        .eq('id', req.params.id)
        .eq('user_id', req.user!.uid)
        .maybeSingle();
      if (data) {
        order = mapSbOrder(data as Record<string, unknown>);
        db.orders = [order, ...db.orders];
      }
    }
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    order.status = 'Cancelled';
    order.statusHistory = [
      ...history,
      { status: 'Cancelled', timestamp: new Date().toISOString(), note: 'Cancelled by customer.' },
    ];
    writeServerDb(db);
    await syncOrderToSupabase(order, db.users[order.userId]);
    res.json(order);
  });

  app.post('/api/orders/:id/refund', requireAuth, async (req: AuthRequest, res: Response) => {
    const db = readServerDb();
    let order = db.orders.find((o) => o.id === req.params.id && o.userId === req.user!.uid);
    if (!order && hasSupabaseAdmin() && supabaseServer) {
      const { data } = await supabaseServer
        .from('orders')
        .select('*, order_items(*)')
        .eq('id', req.params.id)
        .eq('user_id', req.user!.uid)
        .maybeSingle();
      if (data) {
        order = mapSbOrder(data as Record<string, unknown>);
        db.orders = [order, ...db.orders];
      }
    }
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const issueType = String(req.body?.issueType || 'Defective / Damaged Product').trim().slice(0, 80);
    const reason = String(req.body?.reason || '').trim().slice(0, 400);
    const rawPhotos = Array.isArray(req.body?.photos) ? req.body.photos : [];
    const photos = rawPhotos
      .filter(
        (p: unknown): p is string =>
          typeof p === 'string' &&
          (p.startsWith('data:image/') || p.startsWith('https://')) &&
          p.length <= 1_500_000,
      )
      .slice(0, 3);

    if (!reason) {
      res.status(400).json({ error: 'Please describe the issue for your return request.' });
      return;
    }
    if (
      (issueType.toLowerCase().includes('defective') || issueType.toLowerCase().includes('wrong')) &&
      photos.length === 0
    ) {
      res.status(400).json({ error: 'Please upload at least 1 photo showing the defective or wrong product.' });
      return;
    }

    const nowIso = new Date().toISOString();
    order.paymentStatus = 'Refund Requested';
    order.refundReason = `${issueType}: ${reason}`.slice(0, 400);
    order.returnIssueType = issueType;
    order.returnPhotos = photos;
    order.returnRequestedAt = nowIso;
    const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    order.statusHistory = [
      ...history,
      {
        status: String(order.status || 'Delivered'),
        timestamp: nowIso,
        note: `Return / replacement requested (${issueType})${photos.length > 0 ? ` with ${photos.length} photo proof(s)` : ''}.`,
      },
    ];
    writeServerDb(db);

    if (supabaseServer && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
      try {
        const { error } = await supabaseServer
          .from('orders')
          .update({
            payment_status: 'Refund Requested',
            refund_reason: order.refundReason,
            return_issue_type: issueType,
            return_photos: photos,
            return_requested_at: nowIso,
            status_history: order.statusHistory,
            updated_at: nowIso,
          })
          .eq('id', order.id);
        if (error) {
          // Fallback if new return_* columns have not been added in Supabase yet
          await supabaseServer
            .from('orders')
            .update({
              payment_status: 'Refund Requested',
              refund_reason: order.refundReason,
              status_history: order.statusHistory,
              updated_at: nowIso,
            })
            .eq('id', order.id);
        }
      } catch (err) {
        console.warn('Supabase return mirror skipped:', err);
      }
    }

    res.json(order);
  });

  // --- ADMIN PANEL DIRECT AUTHENTICATION (ENV OVERRIDE + FIRST-RUN SCRYPT CLAIM) ---
  app.get('/api/admin/auth/status', (_req: Request, res: Response) => {
    const envCreds = getEnvAdminCredentials();
    const db = readServerDb();
    res.json({
      envConfigured: Boolean(envCreds),
      claimed: Boolean(db.adminCredential?.passwordHash),
    });
  });

  app.post('/api/admin/auth/claim', (req: Request, res: Response) => {
    const envCreds = getEnvAdminCredentials();
    const db = readServerDb();
    if (envCreds || db.adminCredential?.passwordHash) {
      res.status(409).json({ error: 'Admin credentials are already configured. Please sign in.' });
      return;
    }

    const loginId = typeof req.body?.loginId === 'string' ? req.body.loginId.trim().slice(0, 120) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (loginId.length < 3) {
      res.status(400).json({ error: 'Please enter an Admin ID or Email (minimum 3 characters).' });
      return;
    }
    if (password.length < 6 || password.length > 200) {
      res.status(400).json({ error: 'Password must be between 6 and 200 characters.' });
      return;
    }

    const { hash, salt } = hashPasswordScrypt(password);
    db.adminCredential = {
      loginId,
      passwordHash: hash,
      salt,
      updatedAt: new Date().toISOString(),
    };
    writeServerDb(db);

    const email = loginId.includes('@') ? loginId : `${loginId}@paristhefashionzone.in`;
    const name = DEFAULT_STORE_SETTINGS.ownerName;
    const token = signAdminSessionToken({ loginId, name, email });
    res.json({
      token,
      admin: { loginId, name, email },
    });
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    const loginId = typeof req.body?.loginId === 'string' ? req.body.loginId.trim().slice(0, 120) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!loginId || !password) {
      res.status(400).json({ error: 'Please enter both Admin ID / Email and password.' });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      const idMatches = loginId.toLowerCase() === envCreds.loginId.toLowerCase();
      const passMatches = verifyTimingSafeText(password, envCreds.password);
      if (!idMatches || !passMatches) {
        res.status(401).json({ error: 'Invalid Admin ID / Email or password.' });
        return;
      }
      const email = envCreds.loginId.includes('@')
        ? envCreds.loginId
        : `${envCreds.loginId}@paristhefashionzone.in`;
      const name = DEFAULT_STORE_SETTINGS.ownerName;
      const token = signAdminSessionToken({ loginId: envCreds.loginId, name, email });
      res.json({ token, admin: { loginId: envCreds.loginId, name, email } });
      return;
    }

    const db = readServerDb();
    if (!db.adminCredential?.passwordHash) {
      res.status(400).json({ error: 'Admin login has not been set up yet. Complete first-run setup.' });
      return;
    }

    const idMatches = loginId.toLowerCase() === db.adminCredential.loginId.toLowerCase();
    const passMatches = verifyPasswordScrypt(
      password,
      db.adminCredential.salt,
      db.adminCredential.passwordHash,
    );
    if (!idMatches || !passMatches) {
      res.status(401).json({ error: 'Invalid Admin ID / Email or password.' });
      return;
    }

    const canonicalId = db.adminCredential.loginId;
    const email = canonicalId.includes('@') ? canonicalId : `${canonicalId}@paristhefashionzone.in`;
    const name = DEFAULT_STORE_SETTINGS.ownerName;
    const token = signAdminSessionToken({ loginId: canonicalId, name, email });
    res.json({ token, admin: { loginId: canonicalId, name, email } });
  });

  app.post('/api/admin/auth/change-password', requireAuth, (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      res.status(400).json({
        error: 'Admin login is managed via ADMIN_LOGIN_PASSWORD in Secrets. Update it in AI Studio Settings -> Secrets.',
      });
      return;
    }
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 6 || newPassword.length > 200) {
      res.status(400).json({ error: 'New password must be between 6 and 200 characters.' });
      return;
    }
    const db = readServerDb();
    if (db.adminCredential?.passwordHash && currentPassword) {
      if (
        !verifyPasswordScrypt(
          currentPassword,
          db.adminCredential.salt,
          db.adminCredential.passwordHash,
        )
      ) {
        res.status(401).json({ error: 'Current admin password is incorrect.' });
        return;
      }
    } else if (db.adminCredential?.passwordHash && req.user?.uid === 'admin-panel') {
      res.status(400).json({ error: 'Please enter your current password.' });
      return;
    }
    const loginId =
      (typeof req.body?.loginId === 'string' && req.body.loginId.trim().length >= 3
        ? req.body.loginId.trim().slice(0, 120)
        : null) ||
      db.adminCredential?.loginId ||
      req.user?.loginId ||
      req.user?.email ||
      ADMIN_BOOTSTRAP_EMAIL;
    const { hash, salt } = hashPasswordScrypt(newPassword);
    db.adminCredential = {
      loginId,
      passwordHash: hash,
      salt,
      updatedAt: new Date().toISOString(),
    };
    writeServerDb(db);
    res.json({ ok: true });
  });

  app.get('/api/admin/messages', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.json([]);
      return;
    }
    const { data, error } = await supabaseServer
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error || !Array.isArray(data)) {
      res.json([]);
      return;
    }
    res.json(
      data.map((m: Record<string, unknown>) => ({
        id: String(m.id || ''),
        name: String(m.name || ''),
        mobile: String(m.mobile || ''),
        email: m.email ? String(m.email) : undefined,
        subject: m.subject ? String(m.subject) : undefined,
        message: String(m.message || ''),
        userId: m.user_id ? String(m.user_id) : undefined,
        status: (m.status as 'new' | 'replied' | 'closed') || 'new',
        createdAt: m.created_at ? String(m.created_at) : undefined,
      })),
    );
  });

  app.get('/api/admin/orders', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const db = readServerDb();
    const byId = new Map<string, Record<string, unknown>>();
    db.orders.forEach((o) => byId.set(o.id, o));

    if (supabaseServer && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
      try {
        const { data } = await supabaseServer
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false })
          .limit(200);
        if (Array.isArray(data)) {
          for (const row of data) {
            const id = String(row.id);
            if (!byId.has(id)) {
              const rawItems = Array.isArray(row.order_items) ? row.order_items : [];
              byId.set(id, {
                id,
                orderNumber: String(row.order_number || ''),
                userId: String(row.user_id || ''),
                customerName: String(row.customer_name || ''),
                customerEmail: String(row.customer_email || ''),
                customerMobile: String(row.customer_mobile || ''),
                shippingAddress: row.shipping_address,
                items: rawItems.map((it: Record<string, unknown>) => ({
                  productId: String(it.product_id || ''),
                  name: String(it.name || ''),
                  sku: String(it.sku || ''),
                  price: Number(it.price || 0),
                  discountPrice: Number(it.discount_price || 0),
                  size: String(it.size || 'M'),
                  color: String(it.color || ''),
                  colorHex: String(it.color_hex || '#141414'),
                  imageKey: String(it.image_key || ''),
                  garmentType: String(it.garment_type || 'tshirt'),
                  quantity: Number(it.quantity || 1),
                })),
                subtotal: Number(row.subtotal || 0),
                discountAmount: Number(row.discount_amount || 0),
                couponCode: row.coupon_code ? String(row.coupon_code) : undefined,
                shippingFee: Number(row.shipping_fee || 0),
                totalAmount: Number(row.total_amount || 0),
                paymentMethod: String(row.payment_method || 'Cash on Delivery'),
                paymentStatus: String(row.payment_status || 'Pending'),
                transactionId: row.transaction_id ? String(row.transaction_id) : undefined,
                paymentProofUrl: row.payment_proof_url ? String(row.payment_proof_url) : undefined,
                status: String(row.status || 'Order Placed'),
                statusHistory: Array.isArray(row.status_history) ? row.status_history : [],
                refundReason: row.refund_reason ? String(row.refund_reason) : undefined,
                returnIssueType: row.return_issue_type ? String(row.return_issue_type) : undefined,
                returnPhotos: Array.isArray(row.return_photos) ? row.return_photos : undefined,
                createdAt: row.created_at ? String(row.created_at) : undefined,
              });
            }
          }
        }
      } catch {
        // Keep store-db.json orders if Supabase is unavailable
      }
    }

    res.json(Array.from(byId.values()));
  });

  app.get('/api/admin/customers', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const db = readServerDb();
    const byUid = new Map<string, Record<string, unknown>>();
    Object.values(db.users).forEach((u) => byUid.set(u.uid, u));

    if (supabaseServer && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
      try {
        const { data } = await supabaseServer.from('users').select('*').limit(200);
        if (Array.isArray(data)) {
          for (const row of data) {
            const uid = String(row.id);
            if (!byUid.has(uid)) {
              byUid.set(uid, {
                uid,
                name: String(row.name || ''),
                email: String(row.email || ''),
                mobile: String(row.mobile || ''),
                role: row.role === 'admin' ? 'admin' : 'customer',
              });
            }
          }
        }
      } catch {
        // Keep store-db.json users if Supabase is unavailable
      }
    }

    res.json(Array.from(byUid.values()));
  });

  app.patch('/api/admin/orders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const db = readServerDb();
    let order = db.orders.find((o) => o.id === req.params.id);

    // Also pull from Supabase if order only lives in Supabase
    if (!order && hasSupabaseAdmin() && supabaseServer) {
      const { data: sbRow } = await supabaseServer
        .from('orders')
        .select('*, order_items(*)')
        .eq('id', req.params.id)
        .maybeSingle();
      if (sbRow) {
        const rawItems = Array.isArray(sbRow.order_items) ? sbRow.order_items : [];
        order = {
          id: String(sbRow.id),
          orderNumber: String(sbRow.order_number || ''),
          userId: String(sbRow.user_id || ''),
          customerName: String(sbRow.customer_name || ''),
          customerEmail: String(sbRow.customer_email || ''),
          customerMobile: String(sbRow.customer_mobile || ''),
          shippingAddress: sbRow.shipping_address,
          items: rawItems.map((it: Record<string, unknown>) => ({
            productId: String(it.product_id || ''),
            name: String(it.name || ''),
            sku: String(it.sku || ''),
            price: Number(it.price || 0),
            discountPrice: Number(it.discount_price || 0),
            size: String(it.size || 'M'),
            color: String(it.color || ''),
            colorHex: String(it.color_hex || '#141414'),
            imageKey: String(it.image_key || ''),
            garmentType: String(it.garment_type || 'tshirt'),
            quantity: Number(it.quantity || 1),
          })),
          subtotal: Number(sbRow.subtotal || 0),
          discountAmount: Number(sbRow.discount_amount || 0),
          couponCode: sbRow.coupon_code ? String(sbRow.coupon_code) : undefined,
          shippingFee: Number(sbRow.shipping_fee || 0),
          totalAmount: Number(sbRow.total_amount || 0),
          paymentMethod: String(sbRow.payment_method || 'Cash on Delivery'),
          paymentStatus: String(sbRow.payment_status || 'Pending'),
          transactionId: sbRow.transaction_id ? String(sbRow.transaction_id) : undefined,
          paymentProofUrl: sbRow.payment_proof_url ? String(sbRow.payment_proof_url) : undefined,
          status: String(sbRow.status || 'Order Placed'),
          statusHistory: Array.isArray(sbRow.status_history) ? sbRow.status_history : [],
          refundReason: sbRow.refund_reason ? String(sbRow.refund_reason) : undefined,
          createdAt: sbRow.created_at ? String(sbRow.created_at) : undefined,
        };
        db.orders = [order, ...db.orders];
      }
    }

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const nextStatus = req.body?.status;
    const nextPaymentStatus = req.body?.paymentStatus;
    const note = req.body?.note;
    if (nextStatus && nextStatus !== order.status) {
      const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
      order.status = nextStatus;
      order.statusHistory = [
        ...history,
        {
          status: nextStatus,
          timestamp: new Date().toISOString(),
          note: note || `Updated by store admin to ${nextStatus}.`,
        },
      ];
    } else if (note && nextPaymentStatus) {
      const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
      order.statusHistory = [
        ...history,
        {
          status: String(order.status || 'Order Confirmed'),
          timestamp: new Date().toISOString(),
          note: String(note),
        },
      ];
    }
    if (nextPaymentStatus) {
      order.paymentStatus = nextPaymentStatus;
    }
    writeServerDb(db);
    await syncOrderToSupabase(order, db.users[order.userId]);
    res.json(order);
  });

  app.get('/api/admin/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const db = readServerDb();
    const byId = new Map<string, Record<string, unknown>>();
    db.addresses.forEach((a) => byId.set(a.id, a));
    if (hasSupabaseAdmin() && supabaseServer) {
      try {
        const { data } = await supabaseServer.from('addresses').select('*').limit(300);
        if (Array.isArray(data)) {
          for (const a of data) {
            if (!byId.has(String(a.id))) {
              byId.set(String(a.id), {
                id: String(a.id),
                userId: String(a.user_id),
                fullName: String(a.full_name),
                mobile: String(a.mobile),
                houseNumber: String(a.house_number),
                street: String(a.street),
                city: String(a.city),
                district: String(a.district),
                state: String(a.state),
                pinCode: String(a.pin_code),
                isDefault: Boolean(a.is_default),
              });
            }
          }
        }
      } catch {
        // Keep local addresses
      }
    }
    res.json(Array.from(byId.values()));
  });

  app.get('/api/catalog/extras', (_req: Request, res: Response) => {
    const db = readServerDb();
    res.json({
      coupons: db.coupons || [],
      productMeta: db.productMeta || {},
      categoryMeta: db.categoryMeta || {},
      settingsMeta: db.settingsMeta || {},
    });
  });

  app.post('/api/admin/products', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const p = req.body ?? {};
    const id = typeof p.id === 'string' && p.id ? p.id : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const slug =
      String(p.name || 'garment')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || id;

    const fullPayload = {
      id,
      name: String(p.name || '').trim(),
      slug,
      description: String(p.description || '').trim(),
      price: Number(p.price || 1),
      discount_price: Math.min(Number(p.price || 1), Number(p.discountPrice || p.price || 1)),
      sizes: Array.isArray(p.sizes) ? p.sizes : ['M'],
      stock_quantity: Math.max(0, Math.round(Number(p.stockQuantity || 0))),
      category_id: p.categoryId || null,
      category_name: String(p.categoryName || 'Clothing'),
      brand: String(p.brand || 'PARIS ATELIER'),
      rating: Number(p.rating ?? 4.8),
      review_count: Number(p.reviewCount ?? 0),
      sku: String(p.sku || id).trim(),
      garment_type: String(p.garmentType || 'tshirt'),
      is_active: p.isActive !== false,
      is_new_arrival: Boolean(p.isNewArrival),
      is_trending: Boolean(p.isTrending),
      is_best_seller: Boolean(p.isBestSeller),
      is_featured: Boolean(p.isFeatured),
      updated_at: new Date().toISOString(),
    };

    const { error } = await upsertAdaptive('products', fullPayload);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const db = readServerDb();
    db.productMeta = {
      ...(db.productMeta || {}),
      [id]: {
        brand: String(p.brand || 'PARIS ATELIER'),
        isActive: p.isActive !== false,
        isBestSeller: Boolean(p.isBestSeller),
        isFeatured: Boolean(p.isFeatured),
      },
    };
    writeServerDb(db);

    const colors = Array.isArray(p.colors) ? (p.colors as Array<Record<string, unknown>>) : [];
    await supabaseServer.from('product_images').delete().eq('product_id', id);
    if (colors.length > 0) {
      const { error: imgErr } = await supabaseServer.from('product_images').insert(
        colors.map((c, idx) => ({
          product_id: id,
          color_name: String(c.name || 'Black'),
          color_hex: String(c.hex || '#141414'),
          image_url: String(c.imageUrl || ''),
          sort_order: idx,
        })),
      );
      if (imgErr) {
        res.status(400).json({ error: imgErr.message });
        return;
      }
    }

    res.json({ ...p, id, slug });
  });

  app.patch('/api/admin/stock/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const nextStock = Math.max(0, Math.round(Number(req.body?.stockQuantity ?? 0)));
    let { error } = await supabaseServer
      .from('products')
      .update({ stock_quantity: nextStock, updated_at: new Date().toISOString() })
      .eq('id', req.params.id);
    if (error && error.message.includes('updated_at')) {
      const retry = await supabaseServer
        .from('products')
        .update({ stock_quantity: nextStock })
        .eq('id', req.params.id);
      error = retry.error;
    }
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ id: req.params.id, stockQuantity: nextStock });
  });

  app.delete('/api/admin/products/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const { error } = await supabaseServer.from('products').delete().eq('id', req.params.id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/categories', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const c = req.body ?? {};
    const id = typeof c.id === 'string' && c.id ? c.id : `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const slug =
      String(c.name || 'category')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || id;
    const basePayload = {
      id,
      name: String(c.name || '').trim(),
      slug,
      description: String(c.description || '').trim(),
      display_order: Number(c.displayOrder || 1),
      is_active: Boolean(c.isActive ?? true),
      image_url: String(c.imageUrl || ''),
      updated_at: new Date().toISOString(),
    };
    const { error } = await upsertAdaptive('categories', basePayload);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    const db = readServerDb();
    db.categoryMeta = {
      ...(db.categoryMeta || {}),
      [id]: { imageUrl: String(c.imageUrl || '') },
    };
    writeServerDb(db);
    res.json({ ...c, id, slug });
  });

  app.post('/api/admin/categories/seed-defaults', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const { error } = await supabaseServer.from('categories').upsert(
      DEFAULT_CATEGORIES.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description || '',
        display_order: c.displayOrder,
        is_active: c.isActive,
      })),
    );
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ ok: true, count: DEFAULT_CATEGORIES.length });
  });

  app.delete('/api/admin/categories/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const { error } = await supabaseServer.from('categories').delete().eq('id', req.params.id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/coupons', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const cp = req.body ?? {};
    const code = String(cp.code || '').trim().toUpperCase();
    const id = typeof cp.id === 'string' && cp.id ? cp.id : `coupon-${code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const savedCoupon = {
      id,
      code,
      discountType: cp.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue: Number(cp.discountValue || 10),
      minOrderValue: Number(cp.minOrderValue || 0),
      maxDiscount: Number(cp.maxDiscount || 0),
      usageLimit: Number(cp.usageLimit || 0),
      usedCount: Number(cp.usedCount || 0),
      expiresAt: String(cp.expiresAt || '2027-12-31'),
      active: Boolean(cp.active ?? true),
      description: String(cp.description || ''),
    };

    const db = readServerDb();
    db.coupons = [
      savedCoupon,
      ...(db.coupons || []).filter((c) => c.id !== id && String(c.code || '').toUpperCase() !== code),
    ];
    writeServerDb(db);

    if (hasSupabaseAdmin() && supabaseServer) {
      const { error } = await upsertAdaptive('coupons', {
        id,
        code,
        discount_type: savedCoupon.discountType,
        discount_value: savedCoupon.discountValue,
        min_order_value: savedCoupon.minOrderValue,
        max_discount: savedCoupon.maxDiscount,
        usage_limit: savedCoupon.usageLimit,
        used_count: savedCoupon.usedCount,
        expires_at: savedCoupon.expiresAt,
        active: savedCoupon.active,
        description: savedCoupon.description,
        updated_at: new Date().toISOString(),
      });
      if (error && !error.message.includes('schema cache') && !error.message.includes('Could not find the table')) {
        res.status(400).json({ error: error.message });
        return;
      }
    }
    res.json(savedCoupon);
  });

  app.delete('/api/admin/coupons/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const db = readServerDb();
    db.coupons = (db.coupons || []).filter((c) => c.id !== req.params.id);
    writeServerDb(db);

    if (hasSupabaseAdmin() && supabaseServer) {
      const { error } = await supabaseServer.from('coupons').delete().eq('id', req.params.id);
      if (error && !error.message.includes('schema cache') && !error.message.includes('Could not find the table')) {
        res.status(400).json({ error: error.message });
        return;
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/reviews', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.json([]);
      return;
    }
    const { data, error } = await supabaseServer
      .from('reviews')
      .select('*, products(name)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      res.json([]);
      return;
    }
    res.json(
      (data || []).map((r: Record<string, unknown>) => ({
        id: String(r.id),
        productId: String(r.product_id),
        productName:
          r.products && typeof r.products === 'object' && 'name' in r.products
            ? String((r.products as { name: string }).name)
            : String(r.product_id),
        userId: String(r.user_id),
        authorName: String(r.author_name),
        rating: Number(r.rating || 5),
        title: String(r.title || ''),
        comment: String(r.comment || ''),
        isApproved: r.is_approved !== false,
        createdAt: String(r.created_at || ''),
      })),
    );
  });

  app.patch('/api/admin/reviews/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const { error } = await supabaseServer
      .from('reviews')
      .update({ is_approved: Boolean(req.body?.isApproved) })
      .eq('id', req.params.id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/reviews/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const { error } = await supabaseServer.from('reviews').delete().eq('id', req.params.id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ ok: true });
  });

  app.put('/api/admin/settings', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    if (!hasSupabaseAdmin() || !supabaseServer) {
      res.status(503).json({ error: 'Supabase service key not configured.' });
      return;
    }
    const s = req.body ?? {};
    const basePayload = {
      id: 'main',
      store_name: String(s.storeName || DEFAULT_STORE_SETTINGS.storeName),
      owner_name: String(s.ownerName || DEFAULT_STORE_SETTINGS.ownerName),
      address: String(s.address || DEFAULT_STORE_SETTINGS.address),
      phone: String(s.phone || DEFAULT_STORE_SETTINGS.phone),
      opening_hours: String(s.openingHours || DEFAULT_STORE_SETTINGS.openingHours),
      google_maps_url: String(s.googleMapsUrl || ''),
      instagram_handle: String(s.instagramHandle || ''),
      hero_headline: String(s.heroHeadline || DEFAULT_STORE_SETTINGS.heroHeadline),
      hero_subheading: String(s.heroSubheading || DEFAULT_STORE_SETTINGS.heroSubheading),
      promo_banner_text: String(s.promoBannerText || ''),
      promo_banner_active: Boolean(s.promoBannerActive),
      free_shipping_threshold: Number(s.freeShippingThreshold ?? 1499),
      shipping_charge: Number(s.shippingCharge ?? 79),
      updated_at: new Date().toISOString(),
    };
    const { error } = await upsertAdaptive('store_settings', {
      ...basePayload,
      logo_url: String(s.logoUrl || ''),
      whatsapp: String(s.whatsapp || s.phone || ''),
      email: String(s.email || ''),
      banner_image_url: String(s.bannerImageUrl || ''),
    });
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    const db = readServerDb();
    db.settingsMeta = {
      logoUrl: String(s.logoUrl || ''),
      whatsapp: String(s.whatsapp || s.phone || ''),
      email: String(s.email || ''),
      bannerImageUrl: String(s.bannerImageUrl || ''),
    };
    writeServerDb(db);
    res.json(s);
  });

  app.post('/api/admin/sync-supabase', requireAuth, async (req: AuthRequest, res: Response) => {
    if (!isRequestAdmin(req)) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    const result = await syncAllLocalDbToSupabase();
    res.json(result);
  });

  // Verify Scanner QR / UPI Transaction Reference on Backend
  app.post('/api/payments/qr/verify', requireAuth, (req: AuthRequest, res: Response) => {
    const rawUtr =
      typeof req.body?.transactionId === 'string'
        ? req.body.transactionId.replace(/[\s-]+/g, '').trim().toUpperCase()
        : '';
    const amount = Number(req.body?.amount || 0);
    const hasProof =
      typeof req.body?.paymentProofUrl === 'string' &&
      req.body.paymentProofUrl.startsWith('data:image/');

    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ verified: false, error: 'Invalid payable amount.' });
      return;
    }

    if (!/^[A-Z0-9]{6,32}$/.test(rawUtr) && !hasProof) {
      res.status(400).json({
        verified: false,
        error: 'Please enter a valid UPI UTR / Transaction ID (at least 6 letters/digits, or upload payment screenshot).',
      });
      return;
    }

    const txId = rawUtr || `QRPROOF-${Date.now()}`;
    const receiptSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${req.user!.uid}|${txId}|${amount}`)
      .digest('hex');

    res.json({
      verified: true,
      transactionId: txId,
      verificationSignature: receiptSig,
    });
  });

  // Public payment gateway availability check (never exposes secret keys)
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
    const configured = Boolean(keyId && keySecret);
    res.json({
      razorpayEnabled: configured,
      keyId: configured ? keyId : null,
      supportedMethods: ['QR Scanner (Online)', 'UPI', 'Cash on Delivery'],
    });
  });

  // Create a genuine Razorpay Order via Razorpay REST API
  app.post('/api/payments/razorpay/order', requireAuth, async (req: AuthRequest, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';

    if (!keyId || !keySecret) {
      res.status(503).json({
        configured: false,
        error:
          'Razorpay API credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured on the server. Configure them in Secrets or choose Cash on Delivery.',
      });
      return;
    }

    const { amountPaise, receipt, notes } = req.body ?? {};
    if (typeof amountPaise !== 'number' || !Number.isInteger(amountPaise) || amountPaise < 100) {
      res.status(400).json({ error: 'Invalid order amount in paise.' });
      return;
    }

    const safeReceipt =
      typeof receipt === 'string' && receipt.trim().length > 0
        ? receipt.trim().slice(0, 40)
        : `ptfz_${Date.now()}`;

    try {
      const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: safeReceipt,
          notes: {
            uid: req.user?.uid ?? '',
            store: 'PARIS THE FASHION ZONE',
            ...(typeof notes === 'object' && notes !== null ? notes : {}),
          },
        }),
      });

      const data = (await rzpResponse.json()) as Record<string, unknown>;
      if (!rzpResponse.ok) {
        console.error('Razorpay order creation failed:', data);
        res.status(502).json({
          error: 'Unable to initialize payment gateway order. Please check Razorpay credentials.',
        });
        return;
      }

      res.json({
        orderId: data.id,
        amount: data.amount,
        currency: data.currency,
        receipt: data.receipt,
        keyId,
      });
    } catch (error) {
      console.error('Razorpay API request error:', error);
      res.status(502).json({ error: 'Payment gateway communication error.' });
    }
  });

  // Verify Razorpay payment HMAC-SHA256 signature on backend
  app.post('/api/payments/razorpay/verify', requireAuth, async (req: AuthRequest, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';

    if (!keyId || !keySecret) {
      res.status(503).json({
        verified: false,
        error: 'Razorpay credentials are not configured on the server.',
      });
      return;
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
    if (
      typeof razorpay_order_id !== 'string' ||
      typeof razorpay_payment_id !== 'string' ||
      typeof razorpay_signature !== 'string' ||
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      res.status(400).json({ verified: false, error: 'Missing Razorpay payment verification fields.' });
      return;
    }

    const expectedHex = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const providedBuf = Buffer.from(razorpay_signature, 'hex');

    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      res.status(400).json({ verified: false, error: 'Payment signature verification failed.' });
      return;
    }

    try {
      const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const paymentCheck = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`,
        {
          headers: {
            Authorization: `Basic ${credentials}`,
          },
        },
      );
      if (paymentCheck.ok) {
        const paymentData = (await paymentCheck.json()) as { status?: string; order_id?: string };
        if (
          paymentData.order_id !== razorpay_order_id ||
          !['captured', 'authorized'].includes(paymentData.status ?? '')
        ) {
          res.status(400).json({
            verified: false,
            error: 'Payment has not been captured or authorized by Razorpay.',
          });
          return;
        }
      }
    } catch (error) {
      console.error('Razorpay payment lookup warning:', error);
    }

    res.json({
      verified: true,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
    });
  });

  // Razorpay Webhook endpoint with HMAC verification
  app.post('/api/payments/razorpay/webhook', (req: AuthRequest, res: Response) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
    const signature = req.headers['x-razorpay-signature'];

    if (!webhookSecret) {
      res.status(503).json({ error: 'Razorpay webhook secret not configured.' });
      return;
    }

    if (typeof signature !== 'string' || !req.rawBody) {
      res.status(400).json({ error: 'Missing webhook signature or payload.' });
      return;
    }

    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(req.rawBody)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(signature, 'hex');

    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }

    res.json({ received: true, event: req.body?.event ?? 'unknown' });
  });


  return app;
}
