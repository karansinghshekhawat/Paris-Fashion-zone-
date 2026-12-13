import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { DEFAULT_CATEGORIES, DEFAULT_STORE_SETTINGS } from '../data/storeDefaults.ts';
import { ADMIN_AUTH_EVENT, getAdminSession } from '../lib/adminSession.ts';
import { auth, authFetch } from '../lib/firebase.ts';
import { getMobileSession, MOBILE_AUTH_EVENT } from '../lib/mobileAuth.ts';
import { initSupabaseFromServer, isSupabaseConfigured, supabase } from '../lib/supabase.ts';
import {
  clearRemoteCart,
  deleteCartItem,
  ensureUserProfile,
  fetchCategories,
  fetchCoupons,
  fetchProducts,
  fetchStoreSettings,
  listCartItems,
  listUserOrders,
  listWishlistIds,
  setWishlistDoc,
  upsertCartItem,
} from '../lib/storeService.ts';
import type {
  AdminTab,
  CartItem,
  Category,
  Coupon,
  GarmentSize,
  Order,
  PageRoute,
  Product,
  ProductColorVariant,
  StoreSettings,
  UserProfile,
} from '../types.ts';

const GUEST_CART_KEY = 'ptfz_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'ptfz_guest_wishlist_v1';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  mobile?: string | null;
  emailVerified: boolean;
}

interface StoreContextValue {
  route: PageRoute;
  navigate: (next: PageRoute) => void;
  user: AuthUser | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  refreshUserProfile: () => Promise<void>;
  storeSettings: StoreSettings;
  categories: Category[];
  products: Product[];
  coupons: Coupon[];
  catalogFromDb: boolean;
  loadingCatalog: boolean;
  refreshCatalog: () => Promise<void>;
  cart: CartItem[];
  wishlistIds: string[];
  orders: Order[];
  refreshOrders: () => Promise<void>;
  addToCart: (product: Product, size: GarmentSize, color: ProductColorVariant, quantity?: number) => Promise<void>;
  updateCartItem: (itemId: string, updates: { quantity?: number; size?: GarmentSize; color?: ProductColorVariant }, product?: Product) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  appliedCoupon: Coupon | null;
  applyCouponCode: (code: string, subtotal: number) => { ok: boolean; message: string };
  removeCoupon: () => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function makeCartItemId(productId: string, size: GarmentSize, colorName: string): string {
  const safeColor = colorName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${productId}__${size}__${safeColor}`.slice(0, 150);
}

function loadGuestCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadGuestWishlist(): string[] {
  try {
    const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const VALID_ADMIN_TABS: AdminTab[] = [
  'overview',
  'products',
  'categories',
  'orders',
  'returns',
  'inventory',
  'customers',
  'payments',
  'coupons',
  'banners',
  'reviews',
  'reports',
  'settings',
];

function pathToRoute(pathname: string, search: string): PageRoute {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }
  const normalized = decoded
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
  const params = new URLSearchParams(search);

  if (
    normalized === 'admin' ||
    normalized === 'admin-panel' ||
    normalized === 'admin-panal' ||
    normalized === 'adminpanel' ||
    normalized === 'admin/panel' ||
    normalized === 'admin/panal' ||
    normalized.startsWith('admin/')
  ) {
    const rawTab = (params.get('tab') || normalized.split('/')[1] || 'overview') as AdminTab;
    const tab = VALID_ADMIN_TABS.includes(rawTab) ? rawTab : 'overview';
    return { name: 'admin', tab };
  }
  if (normalized === 'shop') {
    const filter = params.get('filter') as 'all' | 'new' | 'trending' | 'bestsellers' | 'offers' | null;
    return { name: 'shop', filter: filter || 'all' };
  }
  if (normalized.startsWith('category/')) {
    const slug = normalized.slice('category/'.length);
    if (slug) return { name: 'category', slug };
  }
  if (normalized.startsWith('product/')) {
    const id = decoded.trim().replace(/^\/+|\/+$/g, '').slice('product/'.length);
    if (id) return { name: 'product', id };
  }
  if (normalized === 'search') {
    return { name: 'search', query: params.get('q') || '' };
  }
  if (normalized === 'cart') return { name: 'cart' };
  if (normalized === 'wishlist') return { name: 'wishlist' };
  if (normalized === 'auth' || normalized === 'login' || normalized === 'signin') {
    return { name: 'auth', mode: 'login' };
  }
  if (normalized === 'signup' || normalized === 'register') {
    return { name: 'auth', mode: 'signup' };
  }
  if (normalized === 'checkout') return { name: 'checkout' };
  if (normalized.startsWith('order-confirmation/')) {
    const orderId = decoded.trim().replace(/^\/+|\/+$/g, '').slice('order-confirmation/'.length);
    if (orderId) return { name: 'order-confirmation', orderId };
  }
  if (normalized === 'order-tracking' || normalized === 'track-order') {
    const orderId = params.get('orderId') || undefined;
    return { name: 'order-tracking', ...(orderId ? { orderId } : {}) };
  }
  if (normalized === 'account') {
    const tab = params.get('tab') as 'profile' | 'addresses' | 'orders' | 'wishlist' | null;
    return { name: 'account', ...(tab ? { tab } : {}) };
  }
  if (normalized === 'contact') return { name: 'contact' };
  if (normalized === 'about') return { name: 'about' };
  if (normalized === 'privacy') return { name: 'privacy' };
  if (normalized === 'returns') return { name: 'returns' };
  return { name: 'home' };
}

function routeToPath(next: PageRoute): string {
  switch (next.name) {
    case 'home':
      return '/';
    case 'shop':
      return next.filter && next.filter !== 'all' ? `/shop?filter=${encodeURIComponent(next.filter)}` : '/shop';
    case 'category':
      return `/category/${encodeURIComponent(next.slug)}`;
    case 'product':
      return `/product/${encodeURIComponent(next.id)}`;
    case 'search':
      return `/search?q=${encodeURIComponent(next.query)}`;
    case 'cart':
      return '/cart';
    case 'wishlist':
      return '/wishlist';
    case 'auth':
      return next.mode === 'signup' ? '/signup' : '/auth';
    case 'checkout':
      return '/checkout';
    case 'order-confirmation':
      return `/order-confirmation/${encodeURIComponent(next.orderId)}`;
    case 'order-tracking':
      return next.orderId ? `/order-tracking?orderId=${encodeURIComponent(next.orderId)}` : '/order-tracking';
    case 'account':
      return next.tab && next.tab !== 'profile' ? `/account?tab=${encodeURIComponent(next.tab)}` : '/account';
    case 'contact':
      return '/contact';
    case 'about':
      return '/about';
    case 'privacy':
      return '/privacy';
    case 'returns':
      return '/returns';
    case 'admin':
      return next.tab && next.tab !== 'overview' ? `/admin?tab=${encodeURIComponent(next.tab)}` : '/admin';
  }
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<PageRoute>(() =>
    typeof window !== 'undefined'
      ? pathToRoute(window.location.pathname, window.location.search)
      : { name: 'home' },
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [products, setProducts] = useState<Product[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [catalogFromDb, setCatalogFromDb] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(loadGuestCart);
  const [wishlistIds, setWishlistIds] = useState<string[]>(loadGuestWishlist);
  const [orders, setOrders] = useState<Order[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const navigate = useCallback((next: PageRoute) => {
    setRoute(next);
    if (typeof window !== 'undefined') {
      const targetUrl = routeToPath(next);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(pathToRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      await initSupabaseFromServer();
      const [settingsRes, catRes, prodRes, coupRes] = await Promise.all([
        fetchStoreSettings(),
        fetchCategories(),
        fetchProducts(),
        fetchCoupons(),
      ]);
      setStoreSettings(settingsRes);
      setCategories(catRes.items);
      setProducts(prodRes.items);
      setCoupons(coupRes.items);
      setCatalogFromDb(prodRes.fromDb);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  const refreshUserProfile = useCallback(async () => {
    const adminSession = getAdminSession();
    const mobileSession = getMobileSession();
    if (mobileSession) {
      const res = await ensureUserProfile(
        mobileSession.user.uid,
        '',
        mobileSession.user.name,
        true,
      );
      setUserProfile(res.profile);
      setIsAdmin(res.isAdmin || Boolean(adminSession));
      return;
    }

    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getUser();
      const sbUser = data.user;
      if (!sbUser) {
        if (adminSession) {
          setUserProfile({
            uid: 'admin-panel',
            name: adminSession.admin.name,
            email: adminSession.admin.email,
            mobile: DEFAULT_STORE_SETTINGS.phone,
            role: 'admin',
          });
          setIsAdmin(true);
          return;
        }
        setUserProfile(null);
        setIsAdmin(false);
        return;
      }
      const displayName =
        (sbUser.user_metadata?.name as string | undefined) ||
        (sbUser.user_metadata?.full_name as string | undefined) ||
        sbUser.email?.split('@')[0] ||
        '';
      const res = await ensureUserProfile(sbUser.id, sbUser.email || '', displayName, true);
      setUserProfile(res.profile);
      setIsAdmin(res.isAdmin || Boolean(adminSession));
      return;
    }

    const current = auth.currentUser;
    if (!current) {
      if (adminSession) {
        setUserProfile({
          uid: 'admin-panel',
          name: adminSession.admin.name,
          email: adminSession.admin.email,
          mobile: DEFAULT_STORE_SETTINGS.phone,
          role: 'admin',
        });
        setIsAdmin(true);
        return;
      }
      setUserProfile(null);
      setIsAdmin(false);
      return;
    }
    await current.reload();
    const res = await ensureUserProfile(
      current.uid,
      current.email || '',
      current.displayName || '',
      current.emailVerified,
    );
    setUserProfile(res.profile);
    setIsAdmin(res.isAdmin || Boolean(adminSession));
  }, []);

  const refreshOrders = useCallback(async () => {
    let uid: string | null = null;
    const mobileSession = getMobileSession();
    if (mobileSession) {
      uid = mobileSession.user.uid;
    } else if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      uid = data.session?.user?.id || null;
    } else {
      uid = auth.currentUser?.uid || null;
    }
    if (!uid) {
      setOrders([]);
      return;
    }
    try {
      const list = await listUserOrders(uid);
      setOrders(list);
    } catch {
      setOrders([]);
    }
  }, []);

  useEffect(() => {
    const syncSignedInState = async (nextUser: AuthUser | null) => {
      const adminSession = getAdminSession();
      if (!nextUser) {
        if (adminSession) {
          setUser({
            uid: 'admin-panel',
            email: adminSession.admin.email,
            displayName: adminSession.admin.name,
            emailVerified: true,
          });
          setUserProfile({
            uid: 'admin-panel',
            name: adminSession.admin.name,
            email: adminSession.admin.email,
            mobile: DEFAULT_STORE_SETTINGS.phone,
            role: 'admin',
          });
          setIsAdmin(true);
          setAuthReady(true);
          return;
        }
        setUser(null);
        setAuthReady(true);
        setUserProfile(null);
        setIsAdmin(false);
        setOrders([]);
        setCart(loadGuestCart());
        setWishlistIds(loadGuestWishlist());
        return;
      }

      setUser(nextUser);
      setAuthReady(true);

      const { profile, isAdmin: adminFlag } = await ensureUserProfile(
        nextUser.uid,
        nextUser.email || '',
        nextUser.displayName || '',
        nextUser.emailVerified,
      );
      setUserProfile(profile);
      setIsAdmin(adminFlag || Boolean(adminSession));

      // Merge guest cart into remote cart on login
      const guestCart = loadGuestCart();
      const remoteCart = await listCartItems(nextUser.uid);
      const mergedMap = new Map<string, CartItem>();
      remoteCart.forEach((item) => mergedMap.set(item.id, item));
      for (const gItem of guestCart) {
        const existing = mergedMap.get(gItem.id);
        const nextItem: CartItem = existing
          ? { ...existing, quantity: Math.min(20, existing.quantity + gItem.quantity) }
          : gItem;
        mergedMap.set(gItem.id, nextItem);
        if (nextUser.emailVerified) {
          await upsertCartItem(nextUser.uid, nextItem);
        }
      }
      const mergedCart = Array.from(mergedMap.values());
      setCart(mergedCart);
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(mergedCart));
      if (mergedCart.length > 0) {
        void authFetch('/api/cart/sync', {
          method: 'POST',
          body: JSON.stringify({ items: mergedCart }),
        }).catch(() => {});
      }

      // Merge guest wishlist
      const guestWish = loadGuestWishlist();
      const remoteWish = await listWishlistIds(nextUser.uid);
      const mergedWish = Array.from(new Set([...remoteWish, ...guestWish]));
      if (nextUser.emailVerified) {
        for (const pid of guestWish) {
          if (!remoteWish.includes(pid)) {
            await setWishlistDoc(nextUser.uid, pid, true);
          }
        }
      }
      setWishlistIds(mergedWish);
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(mergedWish));

      try {
        const userOrders = await listUserOrders(nextUser.uid);
        setOrders(userOrders);
      } catch {
        setOrders([]);
      }
    };

    let cleanup: (() => void) | undefined;
    let cancelled = false;

    const applyMobileIfPresent = (): boolean => {
      const mobileSession = getMobileSession();
      if (!mobileSession) return false;
      void syncSignedInState({
        uid: mobileSession.user.uid,
        email: null,
        displayName: mobileSession.user.name,
        mobile: mobileSession.user.mobile,
        emailVerified: true,
      });
      return true;
    };

    const handleMobileAuthEvent = () => {
      if (applyMobileIfPresent()) return;
      if (isSupabaseConfigured && supabase) {
        void supabase.auth.getSession().then(({ data }) => {
          if (!data.session) void syncSignedInState(null);
        });
      } else if (!auth.currentUser) {
        void syncSignedInState(null);
      }
    };

    const handleAdminAuthEvent = () => {
      const adminSession = getAdminSession();
      if (adminSession) {
        setIsAdmin(true);
        setUser((prev) =>
          prev || {
            uid: 'admin-panel',
            email: adminSession.admin.email,
            displayName: adminSession.admin.name,
            emailVerified: true,
          },
        );
        setUserProfile((prev) =>
          prev || {
            uid: 'admin-panel',
            name: adminSession.admin.name,
            email: adminSession.admin.email,
            mobile: DEFAULT_STORE_SETTINGS.phone,
            role: 'admin',
          },
        );
        setAuthReady(true);
        return;
      }
      setIsAdmin(false);
      setUser((prev) => (prev?.uid === 'admin-panel' ? null : prev));
      setUserProfile((prev) => (prev?.uid === 'admin-panel' ? null : prev));
      if (!applyMobileIfPresent()) {
        if (isSupabaseConfigured && supabase) {
          void supabase.auth.getSession().then(({ data }) => {
            if (!data.session) void syncSignedInState(null);
          });
        } else if (!auth.currentUser) {
          void syncSignedInState(null);
        }
      }
    };

    window.addEventListener(MOBILE_AUTH_EVENT, handleMobileAuthEvent);
    window.addEventListener(ADMIN_AUTH_EVENT, handleAdminAuthEvent);

    void initSupabaseFromServer().then(() => {
      if (cancelled) return;

      if (applyMobileIfPresent()) {
        // Still attach listener if mobile session later signs out
      }

      if (isSupabaseConfigured && supabase) {
        const activeSupabase = supabase;
        const mapSbUser = (
          sbUser: {
            id: string;
            email?: string;
            user_metadata?: Record<string, unknown>;
            email_confirmed_at?: string | null;
          } | null,
          hasSession: boolean,
        ): AuthUser | null => {
          if (!sbUser) return null;
          return {
            uid: sbUser.id,
            email: sbUser.email ?? null,
            displayName:
              (sbUser.user_metadata?.name as string | undefined) ||
              (sbUser.user_metadata?.full_name as string | undefined) ||
              sbUser.email?.split('@')[0] ||
              null,
            emailVerified: Boolean(sbUser.email_confirmed_at || hasSession),
          };
        };

        void activeSupabase.auth.getSession().then(({ data }) => {
          if (!cancelled && !getMobileSession()) {
            void syncSignedInState(mapSbUser(data.session?.user ?? null, Boolean(data.session)));
          }
        });

        const { data: sub } = activeSupabase.auth.onAuthStateChange((_event, session) => {
          if (!getMobileSession()) {
            void syncSignedInState(mapSbUser(session?.user ?? null, Boolean(session)));
          }
        });

        cleanup = () => {
          sub.subscription.unsubscribe();
        };
        return;
      }

      const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (getMobileSession()) return;
        const mapped: AuthUser | null = fbUser
          ? {
              uid: fbUser.uid,
              email: fbUser.email,
              displayName: fbUser.displayName,
              emailVerified: fbUser.emailVerified,
            }
          : null;
        void syncSignedInState(mapped);
      });

      cleanup = unsubscribe;
    });

    return () => {
      cancelled = true;
      window.removeEventListener(MOBILE_AUTH_EVENT, handleMobileAuthEvent);
      window.removeEventListener(ADMIN_AUTH_EVENT, handleAdminAuthEvent);
      if (cleanup) cleanup();
    };
  }, []);

  const persistCartLocally = useCallback((nextCart: CartItem[]) => {
    setCart(nextCart);
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(nextCart));
  }, []);

  const syncServerCart = useCallback(
    (nextCart: CartItem[]) => {
      if (!user) return;
      void authFetch('/api/cart/sync', {
        method: 'POST',
        body: JSON.stringify({ items: nextCart }),
      }).catch(() => {});
    },
    [user],
  );

  const addToCart = useCallback(
    async (
      product: Product,
      size: GarmentSize,
      color: ProductColorVariant,
      quantity = 1,
    ) => {
      if (product.stockQuantity <= 0) {
        notify('This item is currently out of stock.', 'error');
        return;
      }
      const id = makeCartItemId(product.id, size, color.name);
      const existing = cart.find((c) => c.id === id);
      const nextQty = Math.min(
        Math.min(20, product.stockQuantity),
        (existing?.quantity || 0) + quantity,
      );

      const newItem: CartItem = {
        id,
        productId: product.id,
        name: product.name,
        sku: product.sku,
        price: product.price,
        discountPrice: product.discountPrice,
        size,
        color: color.name,
        colorHex: color.hex,
        imageKey: color.imageUrl || '',
        garmentType: product.garmentType,
        quantity: nextQty,
      };

      const nextCart = existing
        ? cart.map((c) => (c.id === id ? newItem : c))
        : [...cart, newItem];

      persistCartLocally(nextCart);
      syncServerCart(nextCart);
      if (user && user.emailVerified) {
        await upsertCartItem(user.uid, newItem);
      }
      notify(`Added ${product.name} (${size}, ${color.name}) to bag.`, 'success');
    },
    [cart, notify, persistCartLocally, syncServerCart, user],
  );

  const updateCartItem = useCallback(
    async (
      itemId: string,
      updates: { quantity?: number; size?: GarmentSize; color?: ProductColorVariant },
      product?: Product,
    ) => {
      const target = cart.find((c) => c.id === itemId);
      if (!target) return;

      const nextSize = updates.size || target.size;
      const nextColor = updates.color ? updates.color.name : target.color;
      const nextColorHex = updates.color ? updates.color.hex : target.colorHex;
      const nextImageKey = updates.color ? updates.color.imageUrl || '' : target.imageKey;
      const maxStock = product ? Math.min(20, product.stockQuantity) : 20;
      const nextQty = Math.max(1, Math.min(maxStock, updates.quantity ?? target.quantity));

      const nextId = makeCartItemId(target.productId, nextSize, nextColor);
      const updatedItem: CartItem = {
        ...target,
        id: nextId,
        size: nextSize,
        color: nextColor,
        colorHex: nextColorHex,
        imageKey: nextImageKey,
        quantity: nextQty,
      };

      let nextCart: CartItem[];
      if (nextId !== itemId) {
        const collision = cart.find((c) => c.id === nextId);
        nextCart = cart.filter((c) => c.id !== itemId && c.id !== nextId);
        nextCart.push(
          collision
            ? { ...updatedItem, quantity: Math.min(maxStock, collision.quantity + nextQty) }
            : updatedItem,
        );
        if (user && user.emailVerified) {
          await deleteCartItem(user.uid, itemId);
        }
      } else {
        nextCart = cart.map((c) => (c.id === itemId ? updatedItem : c));
      }

      persistCartLocally(nextCart);
      syncServerCart(nextCart);
      if (user && user.emailVerified) {
        await upsertCartItem(user.uid, updatedItem);
      }
    },
    [cart, persistCartLocally, syncServerCart, user],
  );

  const removeFromCart = useCallback(
    async (itemId: string) => {
      const nextCart = cart.filter((c) => c.id !== itemId);
      persistCartLocally(nextCart);
      syncServerCart(nextCart);
      if (user && user.emailVerified) {
        await deleteCartItem(user.uid, itemId);
      }
      notify('Removed item from bag.', 'info');
    },
    [cart, notify, persistCartLocally, syncServerCart, user],
  );

  const clearCart = useCallback(async () => {
    const snapshot = [...cart];
    persistCartLocally([]);
    syncServerCart([]);
    setAppliedCoupon(null);
    if (user && user.emailVerified && snapshot.length > 0) {
      await clearRemoteCart(user.uid, snapshot);
    }
  }, [cart, persistCartLocally, syncServerCart, user]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlistIds.includes(productId);
      const next = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId];
      setWishlistIds(next);
      localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(next));
      if (user && user.emailVerified) {
        await setWishlistDoc(user.uid, productId, !exists);
      }
      notify(exists ? 'Removed from wishlist.' : 'Saved to your wishlist.', 'success');
    },
    [notify, user, wishlistIds],
  );

  const applyCouponCode = useCallback(
    (code: string, subtotal: number): { ok: boolean; message: string } => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) {
        return { ok: false, message: 'Please enter a coupon code.' };
      }
      const match = coupons.find((c) => c.code.toUpperCase() === normalized);
      if (!match || !match.active) {
        return { ok: false, message: `Coupon "${normalized}" is not active or invalid.` };
      }
      const today = new Date().toISOString().slice(0, 10);
      if (match.expiresAt && match.expiresAt < today) {
        return { ok: false, message: `Coupon "${normalized}" has expired.` };
      }
      if (subtotal < match.minOrderValue) {
        return {
          ok: false,
          message: `Minimum order of ₹${match.minOrderValue.toLocaleString('en-IN')} required for ${normalized}.`,
        };
      }
      setAppliedCoupon(match);
      return { ok: true, message: `Coupon ${match.code} applied!` };
    },
    [coupons],
  );

  const removeCoupon = useCallback(() => {
    setAppliedCoupon(null);
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      route,
      navigate,
      user,
      authReady,
      userProfile,
      isAdmin,
      refreshUserProfile,
      storeSettings,
      categories,
      products,
      coupons,
      catalogFromDb,
      loadingCatalog,
      refreshCatalog,
      cart,
      wishlistIds,
      orders,
      refreshOrders,
      addToCart,
      updateCartItem,
      removeFromCart,
      clearCart,
      toggleWishlist,
      appliedCoupon,
      applyCouponCode,
      removeCoupon,
      notify,
      toasts,
      dismissToast,
    }),
    [
      route,
      navigate,
      user,
      authReady,
      userProfile,
      isAdmin,
      refreshUserProfile,
      storeSettings,
      categories,
      products,
      coupons,
      catalogFromDb,
      loadingCatalog,
      refreshCatalog,
      cart,
      wishlistIds,
      orders,
      refreshOrders,
      addToCart,
      updateCartItem,
      removeFromCart,
      clearCart,
      toggleWishlist,
      appliedCoupon,
      applyCouponCode,
      removeCoupon,
      notify,
      toasts,
      dismissToast,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used inside StoreProvider');
  }
  return ctx;
}
