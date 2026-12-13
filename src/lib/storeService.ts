import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_SETTINGS,
} from '../data/storeDefaults.ts';
import type {
  Address,
  CartItem,
  Category,
  ContactMessage,
  Coupon,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  Review,
  StoreSettings,
  UserProfile,
} from '../types.ts';
import { adminAuthFetch, isAdminSessionActive } from './adminSession.ts';
import { ADMIN_BOOTSTRAP_EMAIL, authFetch, db, handleFirestoreError, OperationType } from './firebase.ts';
import { getMobileSession, isMobileSessionActive, mobileAuthFetch } from './mobileAuth.ts';
import { isSupabaseConfigured } from './supabase.ts';
import {
  sbCancelOrderByCustomer,
  sbClearRemoteCart,
  sbCreateProductReview,
  sbDeleteAddress,
  sbDeleteCartItem,
  sbDeleteCategoryAdmin,
  sbDeleteCouponAdmin,
  sbDeleteProductAdmin,
  sbEnsureUserProfile,
  sbFetchCategories,
  sbFetchCoupons,
  sbFetchProductReviews,
  sbFetchProducts,
  sbFetchStoreSettings,
  sbGetOrderById,
  sbListAddresses,
  sbListAllCustomersAdmin,
  sbListAllOrdersAdmin,
  sbListCartItems,
  sbListContactMessagesAdmin,
  sbListUserOrders,
  sbListWishlistIds,
  sbPlaceOrder,
  sbRequestRefundByCustomer,
  sbSaveAddress,
  sbSaveCategoryAdmin,
  sbSaveCouponAdmin,
  sbSaveProductAdmin,
  sbSaveStoreSettingsAdmin,
  sbSeedStoreDatabase,
  sbSetWishlistDoc,
  sbSubmitContactMessage,
  sbUpdateOrderStatusAdmin,
  sbUpdateUserProfile,
  sbUpsertCartItem,
} from './supabaseStoreService.ts';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

interface CatalogExtras {
  coupons: Coupon[];
  productMeta: Record<string, { brand?: string; isActive?: boolean; isBestSeller?: boolean; isFeatured?: boolean }>;
  categoryMeta: Record<string, { imageUrl?: string }>;
  settingsMeta: { logoUrl?: string; whatsapp?: string; email?: string; bannerImageUrl?: string };
}

async function fetchCatalogExtras(): Promise<CatalogExtras> {
  try {
    const res = await fetch('/api/catalog/extras');
    if (res.ok) {
      const json = (await res.json()) as Partial<CatalogExtras>;
      return {
        coupons: Array.isArray(json.coupons) ? json.coupons : [],
        productMeta: json.productMeta || {},
        categoryMeta: json.categoryMeta || {},
        settingsMeta: json.settingsMeta || {},
      };
    }
  } catch {
    // Ignore if unreachable
  }
  return { coupons: [], productMeta: {}, categoryMeta: {}, settingsMeta: {} };
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  const extras = await fetchCatalogExtras();
  if (isSupabaseConfigured) {
    const sbSettings = await sbFetchStoreSettings();
    return {
      ...sbSettings,
      logoUrl: sbSettings.logoUrl || extras.settingsMeta.logoUrl || '',
      whatsapp: sbSettings.whatsapp || extras.settingsMeta.whatsapp || sbSettings.phone,
      email: sbSettings.email || extras.settingsMeta.email || '',
      bannerImageUrl: sbSettings.bannerImageUrl || extras.settingsMeta.bannerImageUrl || '',
    };
  }
  try {
    const snap = await getDoc(doc(db, 'storeSettings', 'main'));
    if (snap.exists()) {
      return snap.data() as StoreSettings;
    }
    return DEFAULT_STORE_SETTINGS;
  } catch (error) {
    console.warn('Using default store settings:', error);
    return DEFAULT_STORE_SETTINGS;
  }
}

export async function fetchCategories(): Promise<{ items: Category[]; fromDb: boolean }> {
  const extras = await fetchCatalogExtras();
  if (isSupabaseConfigured) {
    const res = await sbFetchCategories();
    return {
      ...res,
      items: res.items.map((c) => ({
        ...c,
        imageUrl: c.imageUrl || extras.categoryMeta[c.id]?.imageUrl || '',
      })),
    };
  }
  try {
    const q = query(collection(db, 'categories'), orderBy('displayOrder', 'asc'), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) {
      return { items: DEFAULT_CATEGORIES, fromDb: false };
    }
    return {
      items: snap.docs.map((d) => d.data() as Category),
      fromDb: true,
    };
  } catch (error) {
    console.warn('Using default categories fallback:', error);
    return { items: DEFAULT_CATEGORIES, fromDb: false };
  }
}

export async function fetchProducts(): Promise<{ items: Product[]; fromDb: boolean }> {
  const extras = await fetchCatalogExtras();
  if (isSupabaseConfigured) {
    const res = await sbFetchProducts();
    return {
      ...res,
      items: res.items.map((p) => {
        const meta = extras.productMeta[p.id];
        if (!meta) return p;
        return {
          ...p,
          brand: meta.brand || p.brand,
          isActive: meta.isActive !== undefined ? meta.isActive : p.isActive,
          isBestSeller: meta.isBestSeller !== undefined ? meta.isBestSeller : p.isBestSeller,
          isFeatured: meta.isFeatured !== undefined ? meta.isFeatured : p.isFeatured,
        };
      }),
    };
  }
  try {
    const q = query(collection(db, 'products'), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) {
      return { items: [], fromDb: false };
    }
    return {
      items: snap.docs.map((d) => d.data() as Product),
      fromDb: true,
    };
  } catch (error) {
    console.warn('Products load fallback:', error);
    return { items: [], fromDb: false };
  }
}

export async function fetchCoupons(): Promise<{ items: Coupon[]; fromDb: boolean }> {
  const extras = await fetchCatalogExtras();
  if (isSupabaseConfigured) {
    const res = await sbFetchCoupons();
    if (res.items.length === 0 && extras.coupons.length > 0) {
      return { items: extras.coupons, fromDb: true };
    }
    const byId = new Map<string, Coupon>();
    [...extras.coupons, ...res.items].forEach((c) => byId.set(c.id, c));
    return { items: Array.from(byId.values()), fromDb: res.fromDb || extras.coupons.length > 0 };
  }
  try {
    const q = query(collection(db, 'coupons'), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) {
      return { items: extras.coupons, fromDb: extras.coupons.length > 0 };
    }
    return {
      items: snap.docs.map((d) => d.data() as Coupon),
      fromDb: true,
    };
  } catch (error) {
    console.warn('Coupons load fallback:', error);
    return { items: extras.coupons, fromDb: extras.coupons.length > 0 };
  }
}

export async function fetchProductReviews(productId: string): Promise<Review[]> {
  if (isSupabaseConfigured) return sbFetchProductReviews(productId);
  try {
    const path = `products/${productId}/reviews`;
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Review & { createdAt?: { toDate?: () => Date } | string };
        const dateStr =
          typeof data.createdAt === 'string'
            ? data.createdAt
            : data.createdAt && typeof data.createdAt === 'object' && 'toDate' in data.createdAt && typeof data.createdAt.toDate === 'function'
              ? data.createdAt.toDate().toISOString().slice(0, 10)
              : 'Recent';
        return {
          ...data,
          createdAt: dateStr,
        };
      })
      .filter((r) => r.isApproved !== false);
  } catch (error) {
    console.warn('Reviews fallback:', error);
    return [];
  }
}

export async function createProductReview(
  productId: string,
  userId: string,
  authorName: string,
  rating: number,
  title: string,
  comment: string,
): Promise<void> {
  if (isSupabaseConfigured) {
    return sbCreateProductReview(productId, userId, authorName, rating, title, comment);
  }
  const reviewId = makeSafeId('rev');
  const path = `products/${productId}/reviews`;
  try {
    await setDoc(doc(db, path, reviewId), {
      id: reviewId,
      productId,
      userId,
      authorName: authorName.slice(0, 80),
      rating: Math.max(1, Math.min(5, Math.round(rating))),
      title: title.trim().slice(0, 120),
      comment: comment.trim().slice(0, 1000),
      isApproved: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  emailVerified: boolean,
): Promise<{ profile: UserProfile; isAdmin: boolean }> {
  const mobileSession = getMobileSession();
  if (mobileSession && mobileSession.user.uid === uid) {
    return {
      profile: {
        uid,
        name: mobileSession.user.name,
        email: '',
        mobile: mobileSession.user.mobile,
        role: 'customer',
      },
      isAdmin: false,
    };
  }
  if (isSupabaseConfigured) {
    return sbEnsureUserProfile(uid, email, displayName);
  }
  const isBootstrappedAdmin = email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL && emailVerified;
  let adminDocExists = false;

  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    adminDocExists = adminSnap.exists();
  } catch {
    adminDocExists = false;
  }

  const isAdmin = isBootstrappedAdmin || adminDocExists;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      return { profile: existing, isAdmin: isAdmin || existing.role === 'admin' };
    }

    const fallbackProfile: UserProfile = {
      uid,
      name: (displayName || email.split('@')[0] || 'Valued Guest').slice(0, 120),
      email: email.slice(0, 160),
      mobile: '',
      role: 'customer',
    };

    if (emailVerified) {
      await setDoc(userRef, {
        ...fallbackProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return { profile: fallbackProfile, isAdmin };
  } catch (error) {
    console.warn('Could not sync user profile:', error);
    return {
      profile: {
        uid,
        name: displayName || email.split('@')[0] || 'Customer',
        email,
        mobile: '',
        role: isAdmin ? 'admin' : 'customer',
      },
      isAdmin,
    };
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { name: string; mobile: string; email: string },
): Promise<void> {
  if (isMobileSessionActive()) {
    const res = await mobileAuthFetch('/api/account/profile', {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Could not update profile.');
    return;
  }
  if (isSupabaseConfigured) return sbUpdateUserProfile(uid, updates);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: updates.name.trim().slice(0, 120),
      mobile: updates.mobile.trim().slice(0, 20),
      email: updates.email.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAddresses(uid: string): Promise<Address[]> {
  let serverList: Address[] = [];
  try {
    const res = await authFetch('/api/account/addresses');
    if (res.ok) {
      serverList = (await res.json()) as Address[];
    }
  } catch {
    serverList = [];
  }

  let dbList: Address[] = [];
  if (!isMobileSessionActive()) {
    try {
      if (isSupabaseConfigured) {
        dbList = await sbListAddresses(uid);
      } else {
        const snap = await getDocs(query(collection(db, `users/${uid}/addresses`), limit(20)));
        dbList = snap.docs.map((d) => d.data() as Address);
      }
    } catch {
      dbList = [];
    }
  }

  const byId = new Map<string, Address>();
  [...dbList, ...serverList].forEach((a) => byId.set(a.id, a));
  return Array.from(byId.values());
}

export async function saveAddress(
  uid: string,
  addr: Omit<Address, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Address> {
  let apiError = '';
  try {
    const res = await authFetch('/api/account/addresses', {
      method: 'POST',
      body: JSON.stringify({ ...addr, existingId }),
    });
    const data = (await res.json().catch(() => ({}))) as Address & { error?: string };
    if (res.ok && data.id) {
      return data;
    }
    apiError = data.error || '';
    if (res.status >= 400 && res.status < 500 && data.error) {
      throw new Error(data.error);
    }
  } catch (err) {
    if (
      isMobileSessionActive() ||
      (err instanceof Error && (err.message.includes('PIN') || err.message.includes('fields') || Boolean(apiError)))
    ) {
      throw err instanceof Error ? err : new Error(apiError || 'Could not save delivery address.');
    }
  }

  if (isMobileSessionActive()) {
    throw new Error(apiError || 'Could not save delivery address. Please try again.');
  }
  if (isSupabaseConfigured) return sbSaveAddress(uid, addr, existingId);
  const id = existingId || makeSafeId('addr');
  const path = `users/${uid}/addresses`;
  try {
    const ref = doc(db, path, id);
    if (existingId) {
      await updateDoc(ref, {
        ...addr,
        id,
        userId: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...addr,
        id,
        userId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ...addr, id, userId: uid };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAddress(uid: string, addressId: string): Promise<void> {
  try {
    await authFetch(`/api/account/addresses/${encodeURIComponent(addressId)}`, {
      method: 'DELETE',
    });
  } catch {
    // Ignore and try DB delete
  }
  if (isMobileSessionActive()) return;
  try {
    if (isSupabaseConfigured) {
      await sbDeleteAddress(addressId);
    } else {
      await deleteDoc(doc(db, `users/${uid}/addresses`, addressId));
    }
  } catch {
    // Ignore fallback errors
  }
}

export async function listCartItems(uid: string): Promise<CartItem[]> {
  if (isMobileSessionActive()) return [];
  if (isSupabaseConfigured) return sbListCartItems(uid);
  const path = `users/${uid}/cart`;
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CartItem);
  } catch (error) {
    console.warn('Cart load warning:', error);
    return [];
  }
}

export async function upsertCartItem(uid: string, item: CartItem): Promise<void> {
  if (isMobileSessionActive()) return;
  if (isSupabaseConfigured) return sbUpsertCartItem(uid, item);
  try {
    await setDoc(doc(db, `users/${uid}/cart`, item.id), {
      id: item.id,
      productId: item.productId,
      name: item.name.slice(0, 180),
      sku: item.sku.slice(0, 64),
      price: item.price,
      discountPrice: item.discountPrice,
      size: item.size,
      color: item.color.slice(0, 60),
      colorHex: item.colorHex.slice(0, 16),
      imageKey: (item.imageKey || '').slice(0, 240),
      garmentType: item.garmentType || 'tshirt',
      quantity: Math.max(1, Math.min(20, item.quantity)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Cart sync skipped:', error);
  }
}

export async function deleteCartItem(uid: string, itemId: string): Promise<void> {
  if (isMobileSessionActive()) return;
  if (isSupabaseConfigured) return sbDeleteCartItem(uid, itemId);
  try {
    await deleteDoc(doc(db, `users/${uid}/cart`, itemId));
  } catch (error) {
    console.warn('Cart delete skipped:', error);
  }
}

export async function clearRemoteCart(uid: string, items: CartItem[]): Promise<void> {
  if (isMobileSessionActive()) return;
  if (isSupabaseConfigured) return sbClearRemoteCart(uid);
  try {
    const batch = writeBatch(db);
    items.forEach((item) => {
      batch.delete(doc(db, `users/${uid}/cart`, item.id));
    });
    await batch.commit();
  } catch (error) {
    console.warn('Remote cart clear skipped:', error);
  }
}

export async function listWishlistIds(uid: string): Promise<string[]> {
  if (isMobileSessionActive()) return [];
  if (isSupabaseConfigured) return sbListWishlistIds(uid);
  const path = `users/${uid}/wishlist`;
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch (error) {
    console.warn('Wishlist load warning:', error);
    return [];
  }
}

export async function setWishlistDoc(uid: string, productId: string, add: boolean): Promise<void> {
  if (isMobileSessionActive()) return;
  if (isSupabaseConfigured) return sbSetWishlistDoc(uid, productId, add);
  try {
    const ref = doc(db, `users/${uid}/wishlist`, productId);
    if (add) {
      await setDoc(ref, {
        productId,
        addedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    console.warn('Wishlist sync warning:', error);
  }
}

export async function placeOrder(params: {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  shippingAddress: Order['shippingAddress'];
  items: Order['items'];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: Order['paymentMethod'];
  paymentStatus: PaymentStatus;
  transactionId?: string;
  paymentProofUrl?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
}): Promise<Order> {
  const res = await authFetch('/api/orders', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as Order & { error?: string };
  if (res.ok && data.id) {
    return data;
  }
  if (res.status >= 400 && res.status < 500 && data.error) {
    throw new Error(data.error);
  }
  if (isMobileSessionActive()) {
    throw new Error(data.error || 'Could not place order.');
  }

  if (isSupabaseConfigured) return sbPlaceOrder(params);
  const orderId = makeSafeId('ord');
  const orderNumber = `PTFZ-${Math.floor(100000 + Math.random() * 900000)}`;
  const initialStatus: OrderStatus =
    params.paymentMethod === 'Cash on Delivery' ? 'Order Placed' : 'Order Confirmed';
  const nowIso = new Date().toISOString();

  const orderDoc: Order = {
    id: orderId,
    orderNumber,
    userId: params.userId,
    customerName: params.customerName.slice(0, 120),
    customerEmail: params.customerEmail.slice(0, 160),
    customerMobile: params.customerMobile.slice(0, 20),
    shippingAddress: params.shippingAddress,
    items: params.items,
    subtotal: params.subtotal,
    discountAmount: params.discountAmount,
    ...(params.couponCode ? { couponCode: params.couponCode } : {}),
    shippingFee: params.shippingFee,
    totalAmount: params.totalAmount,
    paymentMethod: params.paymentMethod,
    paymentStatus: params.paymentStatus,
    ...(params.transactionId ? { transactionId: params.transactionId } : {}),
    ...(params.paymentProofUrl ? { paymentProofUrl: params.paymentProofUrl } : {}),
    ...(params.razorpayOrderId ? { razorpayOrderId: params.razorpayOrderId } : {}),
    ...(params.razorpayPaymentId ? { razorpayPaymentId: params.razorpayPaymentId } : {}),
    ...(params.razorpaySignature ? { razorpaySignature: params.razorpaySignature } : {}),
    status: initialStatus,
    statusHistory: [
      {
        status: initialStatus,
        timestamp: nowIso,
        note:
          params.paymentMethod === 'Cash on Delivery'
            ? 'Order received (Cash on Delivery).'
            : `Online payment submitted via ${params.paymentMethod}.`,
      },
    ],
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), {
      ...orderDoc,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const item of params.items) {
      const prodRef = doc(db, 'products', item.productId);
      const prodSnap = await getDoc(prodRef);
      if (prodSnap.exists()) {
        const currentStock = Number((prodSnap.data() as Product).stockQuantity || 0);
        const nextStock = Math.max(0, currentStock - item.quantity);
        if (nextStock < currentStock) {
          batch.update(prodRef, {
            stockQuantity: nextStock,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
    return orderDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function listUserOrders(uid: string): Promise<Order[]> {
  let serverOrders: Order[] = [];
  try {
    const res = await authFetch('/api/orders');
    if (res.ok) {
      serverOrders = (await res.json()) as Order[];
    }
  } catch {
    serverOrders = [];
  }

  let dbOrders: Order[] = [];
  if (!isMobileSessionActive()) {
    try {
      if (isSupabaseConfigured) {
        dbOrders = await sbListUserOrders(uid);
      } else {
        const snap = await getDocs(query(collection(db, 'orders'), where('userId', '==', uid), limit(50)));
        dbOrders = snap.docs.map((d) => d.data() as Order);
      }
    } catch {
      dbOrders = [];
    }
  }

  const byId = new Map<string, Order>();
  [...dbOrders, ...serverOrders].forEach((o) => byId.set(o.id, o));
  return Array.from(byId.values()).sort((a, b) => {
    const aTime = a.statusHistory?.[0]?.timestamp || '';
    const bTime = b.statusHistory?.[0]?.timestamp || '';
    return bTime.localeCompare(aTime);
  });
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  try {
    const res = await authFetch(`/api/orders/${encodeURIComponent(orderId)}`);
    if (res.ok) {
      return (await res.json()) as Order;
    }
  } catch {
    // Fall through to DB lookup
  }
  if (isMobileSessionActive()) return null;
  if (isSupabaseConfigured) {
    try {
      return await sbGetOrderById(orderId);
    } catch {
      return null;
    }
  }
  const path = `orders/${orderId}`;
  try {
    const snap = await getDoc(doc(db, 'orders', orderId));
    return snap.exists() ? (snap.data() as Order) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function cancelOrderByCustomer(order: Order): Promise<void> {
  try {
    const res = await authFetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
      method: 'PATCH',
    });
    if (res.ok) return;
  } catch {
    // Fall through
  }
  if (isMobileSessionActive()) {
    throw new Error('Could not cancel order.');
  }
  if (isSupabaseConfigured) return sbCancelOrderByCustomer(order);
  const path = `orders/${order.id}`;
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status: 'Cancelled',
      statusHistory: [
        ...order.statusHistory,
        {
          status: 'Cancelled',
          timestamp: new Date().toISOString(),
          note: 'Cancelled by customer prior to dispatch.',
        },
      ],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestRefundByCustomer(
  orderId: string,
  payload: string | { reason: string; issueType?: string; photos?: string[] },
): Promise<void> {
  const normalized =
    typeof payload === 'string'
      ? { reason: payload, issueType: 'Return / Refund', photos: [] as string[] }
      : {
          reason: payload.reason.trim().slice(0, 400),
          issueType: (payload.issueType || 'Defective / Damaged Product').trim().slice(0, 80),
          photos: (payload.photos || []).slice(0, 3),
        };

  try {
    const res = await authFetch(`/api/orders/${encodeURIComponent(orderId)}/refund`, {
      method: 'POST',
      body: JSON.stringify(normalized),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) return;
    if (res.status >= 400 && res.status < 500 && data.error) {
      throw new Error(data.error);
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('photo') || err.message.includes('describe'))) {
      throw err;
    }
    if (isMobileSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not submit return request.');
    }
  }

  if (isSupabaseConfigured) return sbRequestRefundByCustomer(orderId, normalized);
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentStatus: 'Refund Requested',
      refundReason: `${normalized.issueType}: ${normalized.reason}`.slice(0, 400),
      returnIssueType: normalized.issueType,
      returnPhotos: normalized.photos,
      returnRequestedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitContactMessage(payload: {
  name: string;
  mobile: string;
  email?: string;
  subject?: string;
  message: string;
  userId?: string;
}): Promise<void> {
  if (isSupabaseConfigured) return sbSubmitContactMessage(payload);
  const id = makeSafeId('msg');
  const path = `contactMessages/${id}`;
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      id,
      name: payload.name.trim().slice(0, 120),
      mobile: payload.mobile.trim().slice(0, 20),
      ...(payload.email ? { email: payload.email.trim().slice(0, 160) } : {}),
      ...(payload.subject ? { subject: payload.subject.trim().slice(0, 160) } : {}),
      message: payload.message.trim().slice(0, 2000),
      ...(payload.userId ? { userId: payload.userId } : {}),
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- ADMIN OPERATIONS (via authenticated /api/admin/* service-role backend + DB fallbacks) ---

export async function seedStoreDatabase(): Promise<void> {
  if (isSupabaseConfigured) return sbSeedStoreDatabase();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'storeSettings', 'main'), {
      ...DEFAULT_STORE_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    DEFAULT_CATEGORIES.forEach((cat) => {
      batch.set(doc(db, 'categories', cat.id), {
        ...cat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedStoreDatabase');
  }
}

export async function saveProductAdmin(
  product: Omit<Product, 'id' | 'slug' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Product> {
  try {
    const res = await authFetch('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({ ...product, id: existingId }),
    });
    if (res.ok) return (await res.json()) as Product;
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    if (isAdminSessionActive() || (res.status >= 400 && res.status < 500 && errBody.error)) {
      throw new Error(errBody.error || 'Could not save product.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not save product.');
    }
  }

  if (isSupabaseConfigured) return sbSaveProductAdmin(product, existingId);
  const id = existingId || makeSafeId('prod');
  const slug = slugify(product.name);
  const path = `products/${id}`;
  const ref = doc(db, 'products', id);
  try {
    if (existingId) {
      await updateDoc(ref, { ...product, id, slug, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...product, id, slug, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    return { ...product, id, slug };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function updateProductStockAdmin(productId: string, stockQuantity: number): Promise<void> {
  const res = await authFetch(`/api/admin/stock/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ stockQuantity }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Could not update stock.');
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  try {
    const res = await authFetch(`/api/admin/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    });
    if (res.ok) return;
    if (isAdminSessionActive()) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not delete product.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not delete product.');
    }
  }
  if (isSupabaseConfigured) return sbDeleteProductAdmin(productId);
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryAdmin(
  category: Omit<Category, 'id' | 'slug' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Category> {
  try {
    const res = await authFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ ...category, id: existingId }),
    });
    if (res.ok) return (await res.json()) as Category;
    if (isAdminSessionActive()) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not save category.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not save category.');
    }
  }
  if (isSupabaseConfigured) return sbSaveCategoryAdmin(category, existingId);
  const id = existingId || makeSafeId('cat');
  const slug = slugify(category.name);
  const path = `categories/${id}`;
  const ref = doc(db, 'categories', id);
  try {
    if (existingId) {
      await updateDoc(ref, { ...category, id, slug, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...category, id, slug, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    return { ...category, id, slug };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function seedDefaultCategoriesAdmin(): Promise<void> {
  const res = await authFetch('/api/admin/categories/seed-defaults', {
    method: 'POST',
  });
  if (!res.ok) {
    if (isAdminSessionActive()) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not seed default categories.');
    }
    await sbSeedStoreDatabase();
  }
}

export async function deleteCategoryAdmin(categoryId: string): Promise<void> {
  try {
    const res = await authFetch(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
      method: 'DELETE',
    });
    if (res.ok) return;
    if (isAdminSessionActive()) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not delete category.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not delete category.');
    }
  }
  if (isSupabaseConfigured) return sbDeleteCategoryAdmin(categoryId);
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAllOrdersAdmin(): Promise<Order[]> {
  let serverOrders: Order[] = [];
  try {
    const res = await authFetch('/api/admin/orders');
    if (res.ok) {
      serverOrders = (await res.json()) as Order[];
    }
  } catch {
    serverOrders = [];
  }

  let dbOrders: Order[] = [];
  if (!isAdminSessionActive()) {
    if (isSupabaseConfigured) {
      try {
        dbOrders = await sbListAllOrdersAdmin();
      } catch {
        dbOrders = [];
      }
    } else {
      const path = 'orders';
      try {
        const q = query(collection(db, path), limit(100));
        const snap = await getDocs(q);
        dbOrders = snap.docs.map((d) => d.data() as Order);
      } catch (error) {
        if (serverOrders.length === 0) {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      }
    }
  }

  const byId = new Map<string, Order>();
  [...dbOrders, ...serverOrders].forEach((o) => byId.set(o.id, o));
  return Array.from(byId.values()).sort((a, b) => {
    const aTime = a.statusHistory?.[0]?.timestamp || '';
    const bTime = b.statusHistory?.[0]?.timestamp || '';
    return bTime.localeCompare(aTime);
  });
}

export async function updateOrderStatusAdmin(
  order: Order,
  nextStatus: OrderStatus,
  nextPaymentStatus?: PaymentStatus,
  note?: string,
): Promise<void> {
  try {
    const serverRes = await authFetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus, paymentStatus: nextPaymentStatus, note }),
    });
    if (serverRes.ok) return;
    if (isAdminSessionActive()) {
      const err = (await serverRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not update order status.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not update order status.');
    }
  }
  if (isSupabaseConfigured) {
    return sbUpdateOrderStatusAdmin(order, nextStatus, nextPaymentStatus, note);
  }
  const path = `orders/${order.id}`;
  try {
    const history =
      nextStatus !== order.status
        ? [
            ...order.statusHistory,
            {
              status: nextStatus,
              timestamp: new Date().toISOString(),
              note: note || `Updated by store admin to ${nextStatus}.`,
            },
          ]
        : order.statusHistory;

    await updateDoc(doc(db, 'orders', order.id), {
      status: nextStatus,
      ...(nextPaymentStatus ? { paymentStatus: nextPaymentStatus } : {}),
      statusHistory: history,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAllCustomersAdmin(): Promise<UserProfile[]> {
  let serverUsers: UserProfile[] = [];
  try {
    const res = await authFetch('/api/admin/customers');
    if (res.ok) {
      serverUsers = (await res.json()) as UserProfile[];
    }
  } catch {
    serverUsers = [];
  }

  let dbUsers: UserProfile[] = [];
  if (!isAdminSessionActive()) {
    if (isSupabaseConfigured) {
      try {
        dbUsers = await sbListAllCustomersAdmin();
      } catch {
        dbUsers = [];
      }
    } else {
      const path = 'users';
      try {
        const q = query(collection(db, path), limit(100));
        const snap = await getDocs(q);
        dbUsers = snap.docs.map((d) => d.data() as UserProfile);
      } catch (error) {
        if (serverUsers.length === 0) {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      }
    }
  }

  const byUid = new Map<string, UserProfile>();
  [...dbUsers, ...serverUsers].forEach((u) => byUid.set(u.uid, u));
  return Array.from(byUid.values());
}

export async function listAllAddressesAdmin(): Promise<Address[]> {
  try {
    const res = await authFetch('/api/admin/addresses');
    if (res.ok) return (await res.json()) as Address[];
  } catch {
    // Ignore
  }
  return [];
}

export async function saveCouponAdmin(
  coupon: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Coupon> {
  try {
    const res = await authFetch('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({ ...coupon, id: existingId }),
    });
    if (res.ok) return (await res.json()) as Coupon;
    if (isAdminSessionActive()) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not save coupon.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not save coupon.');
    }
  }
  if (isSupabaseConfigured) return sbSaveCouponAdmin(coupon, existingId);
  const id = existingId || `coupon-${slugify(coupon.code)}`;
  const path = `coupons/${id}`;
  const ref = doc(db, 'coupons', id);
  try {
    const normalizedCode = coupon.code.trim().toUpperCase();
    if (existingId) {
      await updateDoc(ref, { ...coupon, id, code: normalizedCode, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...coupon, id, code: normalizedCode, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    return { ...coupon, id, code: normalizedCode };
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCouponAdmin(couponId: string): Promise<void> {
  try {
    const res = await authFetch(`/api/admin/coupons/${encodeURIComponent(couponId)}`, {
      method: 'DELETE',
    });
    if (res.ok) return;
    if (isAdminSessionActive()) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not delete coupon.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not delete coupon.');
    }
  }
  if (isSupabaseConfigured) return sbDeleteCouponAdmin(couponId);
  const path = `coupons/${couponId}`;
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAllReviewsAdmin(): Promise<Review[]> {
  try {
    const res = await authFetch('/api/admin/reviews');
    if (res.ok) return (await res.json()) as Review[];
  } catch {
    // Ignore
  }
  return [];
}

export async function moderateReviewAdmin(reviewId: string, isApproved: boolean): Promise<void> {
  const res = await authFetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ isApproved }),
  });
  if (!res.ok) throw new Error('Could not update review visibility.');
}

export async function deleteReviewAdmin(reviewId: string): Promise<void> {
  const res = await authFetch(`/api/admin/reviews/${encodeURIComponent(reviewId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Could not delete review.');
}

export async function saveStoreSettingsAdmin(settings: StoreSettings): Promise<void> {
  try {
    const res = await authFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    if (res.ok) return;
    if (isAdminSessionActive()) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not save store settings.');
    }
  } catch (err) {
    if (isAdminSessionActive()) {
      throw err instanceof Error ? err : new Error('Could not save store settings.');
    }
  }
  if (isSupabaseConfigured) return sbSaveStoreSettingsAdmin(settings);
  const path = 'storeSettings/main';
  try {
    await setDoc(doc(db, 'storeSettings', 'main'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listContactMessagesAdmin(): Promise<ContactMessage[]> {
  try {
    const res = await (isAdminSessionActive()
      ? adminAuthFetch('/api/admin/messages')
      : authFetch('/api/admin/messages'));
    if (res.ok) return (await res.json()) as ContactMessage[];
  } catch {
    // Fall through if not admin token
  }
  if (isAdminSessionActive()) return [];
  if (isSupabaseConfigured) {
    try {
      return await sbListContactMessagesAdmin();
    } catch {
      return [];
    }
  }
  const path = 'contactMessages';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ContactMessage);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncSupabaseAdmin(): Promise<{
  synced: boolean;
  users: number;
  addresses: number;
  orders: number;
  error?: string;
}> {
  const res = await authFetch('/api/admin/sync-supabase', { method: 'POST' });
  return (await res.json()) as {
    synced: boolean;
    users: number;
    addresses: number;
    orders: number;
    error?: string;
  };
}
