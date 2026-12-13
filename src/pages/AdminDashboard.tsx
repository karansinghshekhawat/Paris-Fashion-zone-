import React, { useEffect, useMemo, useState } from 'react';
import { updatePassword } from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderTree,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { AdminSalesChart, buildSalesSeries, getOrderDate } from '../components/AdminCharts.tsx';
import { useStore } from '../context/StoreContext.tsx';
import {
  adminAuthFetch,
  clearAdminSession,
  getAdminSession,
  isAdminSessionActive,
  setAdminSession,
} from '../lib/adminSession.ts';
import { auth, logOut } from '../lib/firebase.ts';
import { compressReturnPhoto } from '../lib/imageUpload.ts';
import { isSupabaseConfigured, supabase } from '../lib/supabase.ts';
import {
  deleteCategoryAdmin,
  deleteCouponAdmin,
  deleteProductAdmin,
  deleteReviewAdmin,
  listAllAddressesAdmin,
  listAllCustomersAdmin,
  listAllOrdersAdmin,
  listAllReviewsAdmin,
  listContactMessagesAdmin,
  moderateReviewAdmin,
  saveCategoryAdmin,
  saveCouponAdmin,
  saveProductAdmin,
  saveStoreSettingsAdmin,
  seedDefaultCategoriesAdmin,
  syncSupabaseAdmin,
  updateOrderStatusAdmin,
  updateProductStockAdmin,
} from '../lib/storeService.ts';
import type {
  Address,
  AdminTab,
  Category,
  ContactMessage,
  Coupon,
  GarmentSize,
  GarmentType,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductColorVariant,
  Review,
  StoreSettings,
  UserProfile,
} from '../types.ts';

const ORDER_STATUSES: OrderStatus[] = [
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
];

const PAYMENT_STATUSES: PaymentStatus[] = [
  'Pending',
  'Paid',
  'Failed',
  'Refund Requested',
  'Refunded',
];

const ALL_SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL', 'XXL'];
const GARMENT_TYPES: GarmentType[] = [
  'tshirt',
  'shirt',
  'jeans',
  'trousers',
  'shorts',
  'hoodie',
  'jacket',
  'kurta',
  'blazer',
];

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'returns', label: 'Returns & Refunds', icon: RotateCcw },
  { id: 'inventory', label: 'Inventory', icon: Archive },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'coupons', label: 'Coupons', icon: Tag },
  { id: 'banners', label: 'Banners & Home', icon: Sparkles },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
  { id: 'settings', label: 'Store & Security', icon: Settings },
];

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function buildInvoiceHtml(order: Order, store: StoreSettings): string {
  const dateStr = getOrderDate(order).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const rows = order.items
    .map(
      (it, idx) => `
      <tr>
        <td style="padding:10px;border-bottom:1px solid #e5e0d5;">${idx + 1}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e0d5;">
          <strong>${it.name}</strong><br/>
          <span style="color:#666;font-size:12px;">SKU: ${it.sku} · Size: ${it.size} · Color: ${it.color}</span>
        </td>
        <td style="padding:10px;border-bottom:1px solid #e5e0d5;text-align:center;">${it.quantity}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e0d5;text-align:right;">₹${it.discountPrice.toLocaleString('en-IN')}</td>
        <td style="padding:10px;border-bottom:1px solid #e5e0d5;text-align:right;">₹${(it.discountPrice * it.quantity).toLocaleString('en-IN')}</td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice ${order.orderNumber} - ${store.storeName}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 32px; background: #fff; }
    .head { display:flex; justify-content:space-between; border-bottom:2px solid #111; padding-bottom:16px; margin-bottom:20px; }
    .gold { color:#8E6B29; font-weight:700; letter-spacing:1px; font-size:12px; text-transform:uppercase; }
    table { width:100%; border-collapse:collapse; margin-top:16px; }
    th { background:#111; color:#D4AF37; padding:10px; text-align:left; font-size:12px; }
    .totals { margin-top:20px; width:300px; margin-left:auto; font-size:14px; }
    .totals div { display:flex; justify-content:space-between; padding:4px 0; }
    .grand { border-top:2px solid #111; margin-top:6px; padding-top:8px; font-weight:700; font-size:16px; }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <div class="gold">${store.storeName}</div>
      <h1 style="margin:4px 0;font-size:24px;">TAX INVOICE</h1>
      <div style="font-size:12px;color:#555;">Owner: ${store.ownerName} · Ph: +91 ${store.phone}</div>
      <div style="font-size:12px;color:#555;">${store.address}</div>
    </div>
    <div style="text-align:right;font-size:13px;">
      <div><strong>Invoice / Order:</strong> ${order.orderNumber}</div>
      <div><strong>Date:</strong> ${dateStr}</div>
      <div><strong>Payment:</strong> ${order.paymentMethod} (${order.paymentStatus})</div>
      ${order.transactionId ? `<div><strong>UTR / Ref:</strong> ${order.transactionId}</div>` : ''}
      <div><strong>Status:</strong> ${order.status}</div>
    </div>
  </div>
  <div style="background:#faf7f2;padding:14px;border:1px solid #e5e0d5;border-radius:8px;font-size:13px;">
    <strong>Billed &amp; Shipped To:</strong><br/>
    ${order.shippingAddress.fullName} (${order.shippingAddress.mobile})<br/>
    ${order.shippingAddress.houseNumber}, ${order.shippingAddress.street}, ${order.shippingAddress.city},
    ${order.shippingAddress.district}, ${order.shippingAddress.state} — ${order.shippingAddress.pinCode}
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Item Description</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Rate</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>₹${order.subtotal.toLocaleString('en-IN')}</span></div>
    ${order.discountAmount > 0 ? `<div><span>Discount ${order.couponCode ? `(${order.couponCode})` : ''}</span><span>- ₹${order.discountAmount.toLocaleString('en-IN')}</span></div>` : ''}
    <div><span>Shipping</span><span>${order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}</span></div>
    <div class="grand"><span>Total Payable</span><span>₹${order.totalAmount.toLocaleString('en-IN')}</span></div>
  </div>
  <p style="margin-top:36px;font-size:11px;color:#666;text-align:center;">
    Thank you for shopping at ${store.storeName} · Shri Madhopur, Sikar, Rajasthan
  </p>
</body>
</html>`;
}

export const AdminDashboard: React.FC<{ initialTab?: AdminTab }> = ({
  initialTab = 'overview',
}) => {
  const {
    user,
    isAdmin,
    products,
    categories,
    coupons,
    storeSettings,
    refreshCatalog,
    navigate,
    notify,
  } = useStore();

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [allAddresses, setAllAddresses] = useState<Address[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);
  const [syncingDb, setSyncingDb] = useState(false);

  // Filters & Modals
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('all');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | 'active' | 'inactive' | 'low'>('all');

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [inspectOrder, setInspectOrder] = useState<Order | null>(null);

  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'low' | 'out'>('all');
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});

  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<UserProfile | null>(null);

  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);

  // Product Form State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [prodForm, setProdForm] = useState({
    name: '',
    description: '',
    price: 1499,
    discountPrice: 999,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'] as GarmentSize[],
    colors: [{ name: 'Obsidian Black', hex: '#141414', imageUrl: '' }] as ProductColorVariant[],
    stockQuantity: 25,
    categoryId: categories[0]?.id || 'cat-tshirts',
    brand: 'PARIS ATELIER',
    sku: 'PTFZ-NEW-101',
    garmentType: 'tshirt' as GarmentType,
    isActive: true,
    isNewArrival: true,
    isTrending: false,
    isBestSeller: false,
    isFeatured: true,
  });

  // Category Form State
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState({
    name: '',
    description: '',
    imageUrl: '',
    displayOrder: 11,
    isActive: true,
  });

  // Coupon Form State
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: 10,
    minOrderValue: 999,
    maxDiscount: 500,
    usageLimit: 100,
    usedCount: 0,
    expiresAt: '2027-12-31',
    active: true,
    description: '',
  });

  // Website Settings & Password State
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(storeSettings);
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Direct Admin Panel Login / First-Run Claim State
  const [authStatus, setAuthStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [loadingAuthStatus, setLoadingAuthStatus] = useState(false);
  const [adminLoginId, setAdminLoginId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [submittingAdminAuth, setSubmittingAdminAuth] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState('');

  useEffect(() => {
    setSettingsForm(storeSettings);
  }, [storeSettings]);

  useEffect(() => {
    if (isAdmin) return;
    let cancelled = false;
    setLoadingAuthStatus(true);
    fetch('/api/admin/auth/status')
      .then((res) => res.json())
      .then((data: { envConfigured?: boolean; claimed?: boolean }) => {
        if (!cancelled) {
          setAuthStatus({
            envConfigured: Boolean(data.envConfigured),
            claimed: Boolean(data.claimed),
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthStatus({ envConfigured: false, claimed: true });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAuthStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const loadAdminRecords = async () => {
    if (!isAdmin) return;
    setLoadingAdminData(true);
    try {
      const [ordersRes, custRes, addrRes, revRes, msgRes] = await Promise.allSettled([
        listAllOrdersAdmin(),
        listAllCustomersAdmin(),
        listAllAddressesAdmin(),
        listAllReviewsAdmin(),
        listContactMessagesAdmin(),
      ]);
      if (ordersRes.status === 'fulfilled') setAllOrders(ordersRes.value);
      if (custRes.status === 'fulfilled') setCustomers(custRes.value);
      if (addrRes.status === 'fulfilled') setAllAddresses(addrRes.value);
      if (revRes.status === 'fulfilled') setReviews(revRes.value);
      if (msgRes.status === 'fulfilled') setMessages(msgRes.value);
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAdminRecords();
    }
  }, [isAdmin]);

  // Real derived analytics (100% from DB)
  const validOrders = useMemo(
    () => allOrders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned'),
    [allOrders],
  );
  const totalRevenue = useMemo(
    () => validOrders.reduce((sum, o) => sum + o.totalAmount, 0),
    [validOrders],
  );
  const pendingOrdersCount = useMemo(
    () => allOrders.filter((o) => !['Delivered', 'Cancelled', 'Returned'].includes(o.status)).length,
    [allOrders],
  );
  const completedOrdersCount = useMemo(
    () => allOrders.filter((o) => o.status === 'Delivered').length,
    [allOrders],
  );
  const cancelledOrdersCount = useMemo(
    () => allOrders.filter((o) => o.status === 'Cancelled').length,
    [allOrders],
  );
  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockQuantity > 0 && p.stockQuantity <= 10),
    [products],
  );
  const outOfStockProducts = useMemo(
    () => products.filter((p) => p.stockQuantity <= 0),
    [products],
  );

  // Units sold per product from actual non-cancelled orders
  const soldByProductId = useMemo(() => {
    const map = new Map<string, { qty: number; revenue: number }>();
    for (const o of validOrders) {
      for (const it of o.items) {
        const prev = map.get(it.productId) || { qty: 0, revenue: 0 };
        prev.qty += it.quantity;
        prev.revenue += it.discountPrice * it.quantity;
        map.set(it.productId, prev);
      }
    }
    return map;
  }, [validOrders]);

  const bestSellingProducts = useMemo(() => {
    return [...products]
      .map((p) => ({
        product: p,
        sold: soldByProductId.get(p.id)?.qty || 0,
        revenue: soldByProductId.get(p.id)?.revenue || 0,
      }))
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 6);
  }, [products, soldByProductId]);

  const returnOrders = useMemo(
    () =>
      allOrders.filter(
        (o) =>
          o.paymentStatus === 'Refund Requested' ||
          o.paymentStatus === 'Refunded' ||
          o.status === 'Returned' ||
          Boolean(o.refundReason),
      ),
    [allOrders],
  );

  // Real Admin Notifications computed from DB state
  const adminAlerts = useMemo(() => {
    const list: { id: string; title: string; detail: string; targetTab: AdminTab; tone: 'gold' | 'red' | 'amber' }[] = [];
    const newOrders = allOrders.filter((o) => o.status === 'Order Placed' || o.status === 'Order Confirmed');
    if (newOrders.length > 0) {
      list.push({
        id: 'new-orders',
        title: `${newOrders.length} active order(s) awaiting fulfillment`,
        detail: `Latest: ${newOrders[0].orderNumber} (${newOrders[0].customerName})`,
        targetTab: 'orders',
        tone: 'gold',
      });
    }
    const pendingVerifyPay = allOrders.filter(
      (o) => o.paymentMethod !== 'Cash on Delivery' && o.paymentStatus === 'Pending',
    );
    if (pendingVerifyPay.length > 0) {
      list.push({
        id: 'pending-qr',
        title: `${pendingVerifyPay.length} QR/UPI payment(s) to verify`,
        detail: `Check UTR / receipt screenshot in Payments`,
        targetTab: 'payments',
        tone: 'amber',
      });
    }
    const openReturns = returnOrders.filter((o) => o.paymentStatus === 'Refund Requested');
    if (openReturns.length > 0) {
      list.push({
        id: 'returns',
        title: `${openReturns.length} new return / refund request(s)`,
        detail: `Latest: ${openReturns[0].orderNumber}`,
        targetTab: 'returns',
        tone: 'red',
      });
    }
    if (outOfStockProducts.length > 0) {
      list.push({
        id: 'oos',
        title: `${outOfStockProducts.length} product(s) out of stock`,
        detail: outOfStockProducts.map((p) => p.name).slice(0, 2).join(', '),
        targetTab: 'inventory',
        tone: 'red',
      });
    }
    if (lowStockProducts.length > 0) {
      list.push({
        id: 'low-stock',
        title: `${lowStockProducts.length} product(s) running low`,
        detail: `10 units or fewer remaining`,
        targetTab: 'inventory',
        tone: 'amber',
      });
    }
    if (messages.length > 0) {
      list.push({
        id: 'msgs',
        title: `${messages.length} customer contact inquiry(ies)`,
        detail: `Latest from ${messages[0].name}`,
        targetTab: 'customers',
        tone: 'gold',
      });
    }
    return list;
  }, [allOrders, returnOrders, outOfStockProducts, lowStockProducts, messages]);

  const isFirstRunSetup = Boolean(authStatus && !authStatus.envConfigured && !authStatus.claimed);

  const handleAdminGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAuthError('');
    const trimmedId = adminLoginId.trim();
    if (trimmedId.length < 3) {
      setAdminAuthError('Please enter your Admin ID or Email.');
      return;
    }
    if (adminPassword.length < 6) {
      setAdminAuthError('Password must be at least 6 characters.');
      return;
    }
    if (isFirstRunSetup && adminPassword !== adminConfirmPassword) {
      setAdminAuthError('Passwords do not match.');
      return;
    }

    setSubmittingAdminAuth(true);
    try {
      const endpoint = isFirstRunSetup ? '/api/admin/auth/claim' : '/api/admin/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ loginId: trimmedId, password: adminPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        admin?: { loginId: string; name: string; email: string };
        error?: string;
      };
      if (!res.ok || !data.token || !data.admin) {
        if (res.status === 409) {
          setAuthStatus({ envConfigured: false, claimed: true });
        }
        setAdminAuthError(data.error || 'Could not sign in to Admin Panel.');
        return;
      }

      setAdminSession({ token: data.token, admin: data.admin });
      setAdminPassword('');
      setAdminConfirmPassword('');
      notify(
        isFirstRunSetup
          ? 'Admin credentials configured and signed in.'
          : 'Welcome to PARIS THE FASHION ZONE Admin Command.',
        'success',
      );
    } catch {
      setAdminAuthError('Network error while verifying admin login.');
    } finally {
      setSubmittingAdminAuth(false);
    }
  };

  if (!user || !isAdmin) {
    return (
      <main className="min-h-[calc(100vh-80px)] bg-[#FAF7F2] px-4 py-12 sm:py-16 flex items-center justify-center">
        <div className="w-full max-w-md bg-white border border-black/12 rounded-2xl shadow-[0_24px_60px_-28px_rgba(17,17,17,0.3)] overflow-hidden">
          <div className="bg-[#111111] text-[#FAF7F2] px-7 py-6 border-b border-[#B68D40]/40">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              <ShieldCheck className="w-4 h-4" />
              {storeSettings.storeName}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1.5">
              {isFirstRunSetup ? 'Admin Panel First-Run Setup' : 'Admin Panel Sign In'}
            </h1>
            <p className="text-xs text-[#CFC9BE] mt-1">
              {isFirstRunSetup
                ? 'Create your store Admin ID / Email and password once to lock and access your command center.'
                : 'Enter your Admin ID / Email and password to manage orders, inventory, and store settings.'}
            </p>
          </div>

          <div className="p-7 space-y-5">
            {loadingAuthStatus ? (
              <div className="py-10 text-center space-y-2 text-xs text-[#6B665E]">
                <RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#B68D40]" />
                <p>Checking admin security status...</p>
              </div>
            ) : (
              <form onSubmit={handleAdminGateSubmit} className="space-y-4">
                {adminAuthError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{adminAuthError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111111]">
                    Admin ID or Email
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={adminLoginId}
                    onChange={(e) => setAdminLoginId(e.target.value)}
                    placeholder="Enter your Admin ID or Email"
                    className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm text-[#111111] focus:outline-none focus:border-[#B68D40]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111111]">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={isFirstRunSetup ? 'new-password' : 'current-password'}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter admin password"
                      className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 pr-10 text-sm text-[#111111] focus:outline-none focus:border-[#B68D40]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((v) => !v)}
                      aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B665E] hover:text-[#111111] cursor-pointer"
                    >
                      {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {isFirstRunSetup && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#111111]">
                      Confirm Password
                    </label>
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={adminConfirmPassword}
                      onChange={(e) => setAdminConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border border-black/15 px-3.5 py-2.5 text-sm text-[#111111] focus:outline-none focus:border-[#B68D40]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingAdminAuth}
                  className="w-full py-3 rounded-xl bg-[#111111] text-[#D4AF37] text-sm font-semibold hover:bg-[#23211E] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  {submittingAdminAuth
                    ? 'Verifying...'
                    : isFirstRunSetup
                      ? 'Save Credentials & Enter Admin Panel'
                      : 'Sign In to Admin Panel'}
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-black/8 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => navigate({ name: 'auth', mode: 'login' })}
                className="flex-1 py-2.5 px-3 rounded-xl border border-black/15 text-xs font-semibold text-[#111111] hover:border-[#B68D40] cursor-pointer"
              >
                Owner Email / Google Login
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'home' })}
                className="flex-1 py-2.5 px-3 rounded-xl border border-black/15 text-xs font-semibold text-[#6B665E] hover:text-[#111111] cursor-pointer"
              >
                Back to Storefront
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Upload Helpers
  const handleColorImageUpload = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressReturnPhoto(file);
      const next = [...prodForm.colors];
      next[idx] = { ...next[idx], imageUrl: url };
      setProdForm({ ...prodForm, colors: next });
      notify('Color variant image uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSingleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (dataUrl: string) => void,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressReturnPhoto(file);
      onResult(url);
      notify('Image uploaded & optimized.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const openEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setProdForm({
      name: p.name,
      description: p.description,
      price: p.price,
      discountPrice: p.discountPrice,
      sizes: p.sizes,
      colors: p.colors.length ? p.colors : [{ name: 'Black', hex: '#141414', imageUrl: '' }],
      stockQuantity: p.stockQuantity,
      categoryId: p.categoryId,
      brand: p.brand,
      sku: p.sku,
      garmentType: p.garmentType,
      isActive: p.isActive !== false,
      isNewArrival: p.isNewArrival,
      isTrending: p.isTrending,
      isBestSeller: p.isBestSeller,
      isFeatured: p.isFeatured,
    });
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.id === prodForm.categoryId);
    const cleanedColors = prodForm.colors
      .filter((c) => c.name.trim())
      .map((c) => ({
        name: c.name.trim(),
        hex: c.hex || '#141414',
        ...(c.imageUrl?.trim() ? { imageUrl: c.imageUrl.trim() } : {}),
      }));

    if (cleanedColors.length === 0 || prodForm.sizes.length === 0) {
      notify('Please include at least one size and one color.', 'error');
      return;
    }

    try {
      await saveProductAdmin(
        {
          name: prodForm.name.trim(),
          description: prodForm.description.trim(),
          price: Number(prodForm.price),
          discountPrice: Math.min(Number(prodForm.price), Number(prodForm.discountPrice)),
          sizes: prodForm.sizes,
          colors: cleanedColors,
          stockQuantity: Math.max(0, Math.round(Number(prodForm.stockQuantity))),
          categoryId: prodForm.categoryId,
          categoryName: cat?.name || 'Clothing',
          brand: prodForm.brand.trim() || 'PARIS ATELIER',
          rating: 4.8,
          reviewCount: 0,
          sku: prodForm.sku.trim(),
          garmentType: prodForm.garmentType,
          isActive: prodForm.isActive,
          isNewArrival: prodForm.isNewArrival,
          isTrending: prodForm.isTrending,
          isBestSeller: prodForm.isBestSeller,
          isFeatured: prodForm.isFeatured,
        },
        editingProductId || undefined,
      );
      await refreshCatalog();
      setShowProductForm(false);
      setEditingProductId(null);
      notify('Product saved to database.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save product.', 'error');
    }
  };

  const toggleProductFlag = async (
    product: Product,
    field: 'isActive' | 'isFeatured' | 'isTrending' | 'isNewArrival' | 'isBestSeller',
  ) => {
    try {
      await saveProductAdmin(
        {
          name: product.name,
          description: product.description,
          price: product.price,
          discountPrice: product.discountPrice,
          sizes: product.sizes,
          colors: product.colors,
          stockQuantity: product.stockQuantity,
          categoryId: product.categoryId,
          categoryName: product.categoryName,
          brand: product.brand,
          rating: product.rating,
          reviewCount: product.reviewCount,
          sku: product.sku,
          garmentType: product.garmentType,
          isActive: field === 'isActive' ? product.isActive === false : product.isActive !== false,
          isNewArrival: field === 'isNewArrival' ? !product.isNewArrival : product.isNewArrival,
          isTrending: field === 'isTrending' ? !product.isTrending : product.isTrending,
          isBestSeller: field === 'isBestSeller' ? !product.isBestSeller : product.isBestSeller,
          isFeatured: field === 'isFeatured' ? !product.isFeatured : product.isFeatured,
        },
        product.id,
      );
      await refreshCatalog();
      notify('Storefront merchandising updated.', 'success');
    } catch {
      notify('Could not update product flag.', 'error');
    }
  };

  const handlePrintInvoice = (order: Order) => {
    const html = buildInvoiceHtml(order, storeSettings);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    frame.src = url;
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } finally {
        setTimeout(() => {
          document.body.removeChild(frame);
          URL.revokeObjectURL(url);
        }, 1500);
      }
    };
    document.body.appendChild(frame);
  };

  const handleDownloadInvoice = (order: Order) => {
    const html = buildInvoiceHtml(order, storeSettings);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Invoice-${order.orderNumber}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      notify('Password must be at least 6 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      notify('Passwords do not match.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      if (isAdminSessionActive()) {
        const res = await adminAuthFetch('/api/admin/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: currentAdminPassword,
            newPassword,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not update Admin Panel password.');
        }
        setCurrentAdminPassword('');
      } else if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
      } else if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPassword);
      }
      setNewPassword('');
      setConfirmPassword('');
      notify('Administrator password updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Please re-authenticate and retry.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  // Filtered Lists
  const filteredProducts = products.filter((p) => {
    if (productCatFilter !== 'all' && p.categoryId !== productCatFilter) return false;
    if (productStatusFilter === 'active' && p.isActive === false) return false;
    if (productStatusFilter === 'inactive' && p.isActive !== false) return false;
    if (productStatusFilter === 'low' && p.stockQuantity > 10) return false;
    const q = productSearch.trim().toLowerCase();
    if (q) {
      const hay = `${p.name} ${p.sku} ${p.categoryName} ${p.brand}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredOrders = allOrders.filter((o) => {
    if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
    const q = orderSearch.trim().toLowerCase();
    if (q) {
      const hay = `${o.orderNumber} ${o.customerName} ${o.customerMobile} ${o.customerEmail}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filteredCustomers = customers.filter((c) => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return true;
    return `${c.name} ${c.email} ${c.mobile}`.toLowerCase().includes(q);
  });

  const filteredInventory = products.filter((p) => {
    if (inventoryFilter === 'low') return p.stockQuantity > 0 && p.stockQuantity <= 10;
    if (inventoryFilter === 'out') return p.stockQuantity <= 0;
    return true;
  });

  const filteredPayments = allOrders.filter((o) => {
    if (paymentMethodFilter !== 'all' && o.paymentMethod !== paymentMethodFilter) return false;
    if (paymentStatusFilter !== 'all' && o.paymentStatus !== paymentStatusFilter) return false;
    return true;
  });

  return (
    <div className="min-h-[calc(100vh-80px)] bg-[#FAF7F2] text-[#111111]">
      <div className="max-w-[1480px] mx-auto flex flex-col lg:flex-row">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-[#111111] text-[#FAF7F2] min-h-[calc(100vh-80px)] border-r border-black/15">
          <div className="p-5 border-b border-white/10 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              PARIS THE FASHION ZONE
            </p>
            <h2 className="font-display text-xl font-semibold text-white">
              Admin Command
            </h2>
            <p className="text-[11px] text-[#9E978B]">
              {storeSettings.ownerName} · +91 {storeSettings.phone}
            </p>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Admin Modules">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#111111] shadow-sm'
                      : 'text-[#CFC9BE] hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.id === 'returns' && returnOrders.filter((o) => o.paymentStatus === 'Refund Requested').length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono tabular-nums">
                      {returnOrders.filter((o) => o.paymentStatus === 'Refund Requested').length}
                    </span>
                  )}
                  {item.id === 'orders' && pendingOrdersCount > 0 && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${active ? 'bg-[#111111] text-[#D4AF37]' : 'bg-white/15 text-white'}`}>
                      {pendingOrdersCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-white/10 space-y-2 text-xs">
            <button
              type="button"
              onClick={() => navigate({ name: 'home' })}
              className="w-full py-2 px-3 rounded-lg border border-white/15 text-[#FAF7F2] hover:bg-white/10 text-left font-medium cursor-pointer"
            >
              View Live Storefront
            </button>
            <button
              type="button"
              onClick={() => {
                clearAdminSession();
                void logOut().then(() => navigate({ name: 'home' }));
              }}
              className="w-full py-2 px-3 rounded-lg text-red-300 hover:bg-red-500/15 flex items-center gap-2 font-medium cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out Admin
            </button>
          </div>
        </aside>

        {/* Mobile Sidebar Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-72 bg-[#111111] text-[#FAF7F2] h-full flex flex-col p-4 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">Admin Panel</p>
                  <p className="font-display text-lg font-semibold">{storeSettings.storeName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="p-1.5 text-white/70 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-1 flex-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        tab === item.id
                          ? 'bg-[#D4AF37] text-[#111111]'
                          : 'text-[#CFC9BE] hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex-1 bg-black/50" onClick={() => setSidebarOpen(false)} />
          </div>
        )}

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          {/* Top Bar */}
          <header className="bg-white border border-black/10 rounded-2xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_8px_24px_-18px_rgba(17,17,17,0.16)]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-black/15 text-[#111111] cursor-pointer"
                aria-label="Open admin menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8E6B29]">
                  {storeSettings.storeName} · {storeSettings.address || 'Nangal, Shri Madhopur, Sikar'}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
                  {NAV_ITEMS.find((n) => n.id === tab)?.label || 'Admin Dashboard'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 relative">
              <button
                type="button"
                disabled={syncingDb}
                onClick={() => {
                  setSyncingDb(true);
                  void syncSupabaseAdmin()
                    .then((r) => {
                      notify(
                        r.synced
                          ? `Synced ${r.orders} orders & ${r.users} customers to Supabase.`
                          : r.error || 'Sync completed.',
                        r.synced ? 'success' : 'info',
                      );
                      void loadAdminRecords();
                      void refreshCatalog();
                    })
                    .finally(() => setSyncingDb(false));
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-black/12 text-xs font-semibold text-[#111111] hover:border-[#B68D40] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingDb ? 'animate-spin' : ''}`} />
                Sync DB
              </button>

              <button
                type="button"
                onClick={() => {
                  void loadAdminRecords();
                  void refreshCatalog();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold hover:bg-[#23211E] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingAdminData ? 'animate-spin' : ''}`} />
                Refresh
              </button>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Admin notifications"
                  className="relative p-2.5 rounded-lg border border-black/12 bg-white hover:border-[#B68D40] cursor-pointer"
                >
                  <Bell className="w-4 h-4 text-[#111111]" />
                  {adminAlerts.length > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B68D40] text-[#111111] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {adminAlerts.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-black/15 rounded-2xl shadow-xl z-40 p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-black/8 pb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
                        Store Alerts ({adminAlerts.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-[#6B665E] hover:text-[#111111] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    {adminAlerts.length === 0 ? (
                      <p className="text-xs text-[#6B665E] py-3 text-center">
                        No pending store alerts right now.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto">
                        {adminAlerts.map((al) => (
                          <button
                            key={al.id}
                            type="button"
                            onClick={() => {
                              setTab(al.targetTab);
                              setNotifOpen(false);
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-[#FAF7F2] hover:bg-[#EFE6D5] transition-colors space-y-0.5 cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-[#111111]">{al.title}</p>
                            <p className="text-[11px] text-[#6B665E]">{al.detail}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* 1. DASHBOARD OVERVIEW */}
          {tab === 'overview' && (
            <section className="space-y-6">
              {/* 8 Real KPI Cards with 3D Lift */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Revenue', value: `₹${totalRevenue.toLocaleString('en-IN')}`, dark: true },
                  { label: 'Total Orders', value: String(allOrders.length), dark: false },
                  { label: 'Total Products', value: String(products.length), dark: false },
                  { label: 'Total Customers', value: String(customers.length), dark: false },
                  { label: 'Pending Orders', value: String(pendingOrdersCount), dark: false },
                  { label: 'Completed Orders', value: String(completedOrdersCount), dark: false },
                  { label: 'Cancelled Orders', value: String(cancelledOrdersCount), dark: false },
                  { label: 'Low Stock Products', value: String(lowStockProducts.length + outOfStockProducts.length), dark: false },
                ].map((kpi) => (
                  <div key={kpi.label} className="perspective-card">
                    <div
                      className={`card-3d-inner rounded-2xl p-5 border space-y-1.5 shadow-[0_8px_24px_-16px_rgba(17,17,17,0.2)] ${
                        kpi.dark
                          ? 'bg-[#111111] text-[#FAF7F2] border-[#B68D40]/40'
                          : 'bg-white text-[#111111] border-black/10'
                      }`}
                    >
                      <p className={`text-xs font-medium ${kpi.dark ? 'text-[#D4AF37]' : 'text-[#6B665E]'}`}>
                        {kpi.label}
                      </p>
                      <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums">
                        {kpi.value}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Interactive Multi-Granularity Sales Chart */}
              <AdminSalesChart orders={allOrders} />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Recent Orders */}
                <div className="lg:col-span-7 bg-white border border-black/10 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#111111]">Recent Orders</h2>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-semibold text-[#8E6B29] hover:underline cursor-pointer"
                    >
                      View All Orders
                    </button>
                  </div>
                  {allOrders.length === 0 ? (
                    <p className="text-sm text-[#6B665E] py-4">No orders placed yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="text-[#6B665E] border-b border-black/8">
                          <tr>
                            <th className="py-2 pr-3">Order</th>
                            <th className="py-2 pr-3">Customer</th>
                            <th className="py-2 pr-3">Method</th>
                            <th className="py-2 pr-3">Amount</th>
                            <th className="py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/6">
                          {allOrders.slice(0, 6).map((o) => (
                            <tr key={o.id}>
                              <td className="py-2.5 pr-3 font-mono font-semibold">{o.orderNumber}</td>
                              <td className="py-2.5 pr-3">{o.customerName}</td>
                              <td className="py-2.5 pr-3 text-[#6B665E]">{o.paymentMethod}</td>
                              <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums">
                                ₹{o.totalAmount.toLocaleString('en-IN')}
                              </td>
                              <td className="py-2.5 font-semibold text-[#8E6B29]">{o.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Best Selling Products & Recent Customers */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="bg-white border border-black/10 rounded-2xl p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-[#B68D40]" />
                        Best Selling Products
                      </h2>
                    </div>
                    {bestSellingProducts.length === 0 ? (
                      <p className="text-xs text-[#6B665E]">Add products to track top performers.</p>
                    ) : (
                      <div className="divide-y divide-black/6 text-xs">
                        {bestSellingProducts.map(({ product, sold, revenue }) => (
                          <div key={product.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold truncate">{product.name}</p>
                              <p className="text-[#6B665E] font-mono">{product.sku}</p>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <p className="font-bold">{sold} sold</p>
                              <p className="text-[#8E6B29]">₹{revenue.toLocaleString('en-IN')}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-black/10 rounded-2xl p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-semibold">Recent Customers</h2>
                      <button
                        type="button"
                        onClick={() => setTab('customers')}
                        className="text-xs font-semibold text-[#8E6B29] hover:underline cursor-pointer"
                      >
                        Directory
                      </button>
                    </div>
                    {customers.length === 0 ? (
                      <p className="text-xs text-[#6B665E]">No registered customers yet.</p>
                    ) : (
                      <div className="divide-y divide-black/6 text-xs">
                        {customers.slice(0, 5).map((c) => (
                          <div key={c.uid} className="py-2 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold">{c.name}</p>
                              <p className="text-[#6B665E]">{c.mobile || c.email || 'Member'}</p>
                            </div>
                            <span className="font-mono text-[#8E6B29] tabular-nums">
                              {allOrders.filter((o) => o.userId === c.uid).length} orders
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 2. PRODUCT MANAGEMENT */}
          {tab === 'products' && (
            <section className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6B665E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product or SKU..."
                      className="pl-8 pr-3 py-2 rounded-lg border border-black/15 bg-white text-xs w-56"
                    />
                  </div>
                  <select
                    value={productCatFilter}
                    onChange={(e) => setProductCatFilter(e.target.value)}
                    className="rounded-lg border border-black/15 bg-white px-3 py-2 text-xs"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <select
                    value={productStatusFilter}
                    onChange={(e) => setProductStatusFilter(e.target.value as typeof productStatusFilter)}
                    className="rounded-lg border border-black/15 bg-white px-3 py-2 text-xs"
                  >
                    <option value="all">All Status</option>
                    <option value="active">Enabled Only</option>
                    <option value="inactive">Disabled Only</option>
                    <option value="low">Low Stock (&le; 10)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingProductId(null);
                    setProdForm({
                      name: '',
                      description: '',
                      price: 1499,
                      discountPrice: 999,
                      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
                      colors: [{ name: 'Obsidian Black', hex: '#141414', imageUrl: '' }],
                      stockQuantity: 25,
                      categoryId: categories[0]?.id || 'cat-tshirts',
                      brand: 'PARIS ATELIER',
                      sku: `PTFZ-${Math.floor(100 + Math.random() * 899)}`,
                      garmentType: 'tshirt',
                      isActive: true,
                      isNewArrival: true,
                      isTrending: false,
                      isBestSeller: false,
                      isFeatured: true,
                    });
                    setShowProductForm((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add New Product
                </button>
              </div>

              {showProductForm && (
                <form
                  onSubmit={handleSaveProduct}
                  className="bg-white border border-black/10 rounded-2xl p-6 space-y-5 shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-black/8 pb-3">
                    <h3 className="font-display text-2xl font-semibold">
                      {editingProductId ? 'Edit Product' : 'Add New Product'}
                    </h3>
                    <span className="font-mono text-xs font-semibold text-[#8E6B29] tabular-nums">
                      Discount:{' '}
                      {prodForm.price > prodForm.discountPrice
                        ? `${Math.round(((prodForm.price - prodForm.discountPrice) / prodForm.price) * 100)}% OFF`
                        : '0%'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Product Name</label>
                      <input
                        required
                        value={prodForm.name}
                        onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Category</label>
                      <select
                        value={prodForm.categoryId}
                        onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Garment Silhouette</label>
                      <select
                        value={prodForm.garmentType}
                        onChange={(e) => setProdForm({ ...prodForm, garmentType: e.target.value as GarmentType })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                      >
                        {GARMENT_TYPES.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Original Price / MRP (₹)</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={prodForm.price}
                        onChange={(e) => setProdForm({ ...prodForm, price: Number(e.target.value) })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Selling Price (₹)</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={prodForm.discountPrice}
                        onChange={(e) => setProdForm({ ...prodForm, discountPrice: Number(e.target.value) })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Stock Quantity</label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={prodForm.stockQuantity}
                        onChange={(e) => setProdForm({ ...prodForm, stockQuantity: Number(e.target.value) })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Product SKU</label>
                      <input
                        required
                        value={prodForm.sku}
                        onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Brand</label>
                      <input
                        required
                        value={prodForm.brand}
                        onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })}
                        className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium">Product Description</label>
                    <textarea
                      rows={2}
                      required
                      value={prodForm.description}
                      onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>

                  {/* Sizes */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium block">Available Sizes</label>
                    <div className="flex flex-wrap gap-2">
                      {ALL_SIZES.map((sz) => {
                        const checked = prodForm.sizes.includes(sz);
                        return (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => {
                              const next = checked
                                ? prodForm.sizes.filter((s) => s !== sz)
                                : [...prodForm.sizes, sz];
                              setProdForm({ ...prodForm, sizes: next });
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              checked
                                ? 'bg-[#111111] text-[#D4AF37] border-[#111111]'
                                : 'bg-white border-black/15'
                            }`}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Color Variations with Direct File Upload + URL */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold">
                        Color Images (selecting a color on website shows its uploaded image)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setProdForm({
                            ...prodForm,
                            colors: [...prodForm.colors, { name: 'Navy Blue', hex: '#1C2E4A', imageUrl: '' }],
                          })
                        }
                        className="text-xs font-semibold text-[#8E6B29] hover:underline cursor-pointer"
                      >
                        + Add Color Variant
                      </button>
                    </div>
                    <div className="space-y-2">
                      {prodForm.colors.map((c, idx) => (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#FAF7F2] border border-black/8">
                          <input
                            placeholder="Color Name"
                            value={c.name}
                            onChange={(e) => {
                              const next = [...prodForm.colors];
                              next[idx] = { ...c, name: e.target.value };
                              setProdForm({ ...prodForm, colors: next });
                            }}
                            className="sm:col-span-3 rounded-lg border border-black/15 bg-white px-3 py-2 text-xs"
                          />
                          <div className="sm:col-span-2 flex items-center gap-2">
                            <input
                              type="color"
                              value={c.hex}
                              onChange={(e) => {
                                const next = [...prodForm.colors];
                                next[idx] = { ...c, hex: e.target.value };
                                setProdForm({ ...prodForm, colors: next });
                              }}
                              className="h-8 w-10 rounded border border-black/15 cursor-pointer"
                            />
                            <span className="font-mono text-[11px]">{c.hex}</span>
                          </div>
                          <input
                            placeholder="Image URL or upload file"
                            value={c.imageUrl || ''}
                            onChange={(e) => {
                              const next = [...prodForm.colors];
                              next[idx] = { ...c, imageUrl: e.target.value };
                              setProdForm({ ...prodForm, colors: next });
                            }}
                            className="sm:col-span-4 rounded-lg border border-black/15 bg-white px-3 py-2 text-xs"
                          />
                          <div className="sm:col-span-2 flex items-center gap-2">
                            <label className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#111111] text-white text-[11px] font-semibold cursor-pointer">
                              <ImagePlus className="w-3.5 h-3.5 text-[#D4AF37]" />
                              Upload
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleColorImageUpload(idx, e)}
                                className="hidden"
                              />
                            </label>
                            {c.imageUrl && (
                              <img
                                src={c.imageUrl}
                                alt={c.name}
                                className="w-8 h-8 rounded object-cover border border-black/15 shrink-0"
                              />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (prodForm.colors.length <= 1) return;
                              setProdForm({
                                ...prodForm,
                                colors: prodForm.colors.filter((_, i) => i !== idx),
                              });
                            }}
                            className="sm:col-span-1 text-xs text-red-600 hover:underline cursor-pointer text-center"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Flags */}
                  <div className="flex flex-wrap gap-4 text-xs pt-1">
                    {[
                      { key: 'isActive', label: 'Enabled on Storefront' },
                      { key: 'isNewArrival', label: 'New Arrival' },
                      { key: 'isTrending', label: 'Trending' },
                      { key: 'isBestSeller', label: 'Best Seller' },
                      { key: 'isFeatured', label: 'Featured' },
                    ].map((f) => (
                      <label key={f.key} className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(prodForm[f.key as keyof typeof prodForm])}
                          onChange={(e) => setProdForm({ ...prodForm, [f.key]: e.target.checked })}
                          className="accent-[#111111]"
                        />
                        <span>{f.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                    >
                      Save Product
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowProductForm(false)}
                      className="px-5 py-2.5 rounded-lg border border-black/15 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-black/10 rounded-2xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-[#6B665E] border-b border-black/8 bg-[#FAF7F2]">
                    <tr>
                      <th className="p-3.5">Product</th>
                      <th className="p-3.5">SKU</th>
                      <th className="p-3.5">Category</th>
                      <th className="p-3.5">Pricing</th>
                      <th className="p-3.5">Stock</th>
                      <th className="p-3.5">Visibility</th>
                      <th className="p-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6">
                    {filteredProducts.map((p) => (
                      <tr key={p.id}>
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            {p.colors[0]?.imageUrl ? (
                              <img
                                src={p.colors[0].imageUrl}
                                alt={p.name}
                                className="w-10 h-10 rounded-lg object-cover border border-black/10 shrink-0"
                              />
                            ) : (
                              <div
                                className="w-10 h-10 rounded-lg border border-black/10 shrink-0"
                                style={{ backgroundColor: p.colors[0]?.hex || '#111111' }}
                              />
                            )}
                            <div>
                              <p className="font-semibold text-[#111111]">{p.name}</p>
                              <p className="text-[11px] text-[#6B665E]">{p.colors.length} color(s) · {p.sizes.join(', ')}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5 font-mono text-xs">{p.sku}</td>
                        <td className="p-3.5 text-xs text-[#55524C]">{p.categoryName}</td>
                        <td className="p-3.5 tabular-nums text-xs">
                          <span className="font-bold text-sm">₹{p.discountPrice.toLocaleString('en-IN')}</span>{' '}
                          {p.price > p.discountPrice && (
                            <span className="text-[#8A847A] line-through">₹{p.price.toLocaleString('en-IN')}</span>
                          )}
                        </td>
                        <td className="p-3.5 font-mono tabular-nums text-xs">
                          <span className={p.stockQuantity <= 0 ? 'text-red-600 font-bold' : p.stockQuantity <= 10 ? 'text-amber-700 font-bold' : ''}>
                            {p.stockQuantity}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <button
                            type="button"
                            onClick={() => void toggleProductFlag(p, 'isActive')}
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                              p.isActive !== false
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-neutral-100 text-neutral-600 border border-neutral-300'
                            }`}
                          >
                            {p.isActive !== false ? 'Enabled' : 'Disabled'}
                          </button>
                        </td>
                        <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            className="p-1.5 text-[#111111] hover:text-[#8E6B29] cursor-pointer"
                            aria-label="Edit product"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteProductAdmin(p.id).then(() => {
                                void refreshCatalog();
                                notify('Product deleted.', 'info');
                              })
                            }
                            className="p-1.5 text-red-600 hover:text-red-800 cursor-pointer"
                            aria-label="Delete product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 3. CATEGORY MANAGEMENT */}
          {tab === 'categories' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveCategoryAdmin(catForm, editingCatId || undefined).then(() => {
                    setEditingCatId(null);
                    setCatForm({ name: '', description: '', imageUrl: '', displayOrder: categories.length + 1, isActive: true });
                    void refreshCatalog();
                    notify('Category saved.', 'success');
                  });
                }}
                className="lg:col-span-4 bg-white border border-black/10 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-semibold">
                    {editingCatId ? 'Edit Category' : 'Add Category'}
                  </h2>
                  {editingCatId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(null);
                        setCatForm({ name: '', description: '', imageUrl: '', displayOrder: categories.length + 1, isActive: true });
                      }}
                      className="text-xs text-[#6B665E] underline cursor-pointer"
                    >
                      New
                    </button>
                  )}
                </div>
                <input
                  required
                  placeholder="Category Name"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  placeholder="Description"
                  value={catForm.description}
                  onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                />
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[#55524C]">Category Image</label>
                  <div className="flex items-center gap-2">
                    <input
                      placeholder="Image URL or upload"
                      value={catForm.imageUrl}
                      onChange={(e) => setCatForm({ ...catForm, imageUrl: e.target.value })}
                      className="flex-1 rounded-lg border border-black/15 px-3 py-2 text-xs"
                    />
                    <label className="px-3 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleSingleImageUpload(e, (url) => setCatForm({ ...catForm, imageUrl: url }))}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <input
                  type="number"
                  min={1}
                  value={catForm.displayOrder}
                  onChange={(e) => setCatForm({ ...catForm, displayOrder: Number(e.target.value) })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                />
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={catForm.isActive}
                    onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
                    className="accent-[#111111]"
                  />
                  Active on Storefront
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                >
                  Save Category
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void seedDefaultCategoriesAdmin().then(() => {
                      void refreshCatalog();
                      notify('Loaded all 10 default boyswear categories.', 'success');
                    })
                  }
                  className="w-full py-2 rounded-lg border border-[#B68D40] text-xs font-semibold text-[#8E6B29] hover:bg-[#FAF7F2] cursor-pointer"
                >
                  Load 10 Default Categories
                </button>
              </form>

              <div className="lg:col-span-8 bg-white border border-black/10 rounded-2xl divide-y divide-black/6">
                {categories.map((cat) => (
                  <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {cat.imageUrl ? (
                        <img
                          src={cat.imageUrl}
                          alt={cat.name}
                          className="w-11 h-11 rounded-lg object-cover border border-black/10 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-[#FAF7F2] border border-black/10 flex items-center justify-center font-display font-bold text-[#8E6B29] shrink-0">
                          {cat.name.slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#111111] truncate">
                          {cat.displayOrder}. {cat.name}
                        </p>
                        <p className="text-xs text-[#6B665E] truncate">{cat.description}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void saveCategoryAdmin(
                            {
                              name: cat.name,
                              description: cat.description,
                              imageUrl: cat.imageUrl,
                              displayOrder: cat.displayOrder,
                              isActive: !cat.isActive,
                            },
                            cat.id,
                          ).then(() => {
                            void refreshCatalog();
                            notify(`${cat.name} ${!cat.isActive ? 'enabled' : 'disabled'}.`, 'info');
                          })
                        }
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          cat.isActive
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-neutral-100 text-neutral-600 border border-neutral-300'
                        }`}
                      >
                        {cat.isActive ? 'Active' : 'Disabled'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setCatForm({
                            name: cat.name,
                            description: cat.description || '',
                            imageUrl: cat.imageUrl || '',
                            displayOrder: cat.displayOrder,
                            isActive: cat.isActive,
                          });
                        }}
                        className="p-2 text-[#111111] hover:text-[#8E6B29] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteCategoryAdmin(cat.id).then(() => {
                            void refreshCatalog();
                            notify('Category deleted.', 'info');
                          })
                        }
                        className="p-2 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 4. ORDER MANAGEMENT */}
          {tab === 'orders' && (
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6B665E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Order ID, customer, mobile..."
                      className="pl-8 pr-3 py-2 rounded-lg border border-black/15 bg-white text-xs w-60"
                    />
                  </div>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="rounded-lg border border-black/15 bg-white px-3 py-2 text-xs"
                  >
                    <option value="all">All Statuses ({allOrders.length})</option>
                    {ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-black/10 rounded-2xl p-10 text-center text-sm text-[#6B665E]">
                  No orders match your filter criteria.
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-white border border-black/10 rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-black/6 pb-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono font-bold text-sm text-[#111111]">
                              {order.orderNumber}
                            </span>
                            <span className="text-xs text-[#6B665E]">
                              {getOrderDate(order).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                            <span className="text-xs font-semibold text-[#8E6B29]">
                              {order.paymentMethod}
                            </span>
                          </div>
                          <p className="text-xs text-[#55524C]">
                            {order.customerName} · <span className="font-mono">{order.customerMobile}</span> · {order.shippingAddress.city}, {order.shippingAddress.pinCode}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-base tabular-nums mr-2">
                            ₹{order.totalAmount.toLocaleString('en-IN')}
                          </span>
                          {order.status === 'Order Placed' && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateOrderStatusAdmin(order, 'Order Confirmed').then(() => {
                                  void loadAdminRecords();
                                  notify(`Confirmed ${order.orderNumber}`, 'success');
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                            >
                              Confirm Order
                            </button>
                          )}
                          <select
                            value={order.status}
                            onChange={(e) =>
                              void updateOrderStatusAdmin(order, e.target.value as OrderStatus).then(() => {
                                void loadAdminRecords();
                                notify(`Updated ${order.orderNumber} status.`, 'success');
                              })
                            }
                            className="rounded-lg border border-black/15 px-2.5 py-1.5 text-xs font-semibold bg-white"
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                          <select
                            value={order.paymentStatus}
                            onChange={(e) =>
                              void updateOrderStatusAdmin(order, order.status, e.target.value as PaymentStatus).then(() => {
                                void loadAdminRecords();
                                notify('Payment status updated.', 'success');
                              })
                            }
                            className="rounded-lg border border-black/15 px-2.5 py-1.5 text-xs font-semibold bg-white"
                          >
                            {PAYMENT_STATUSES.map((ps) => (
                              <option key={ps} value={ps}>{ps}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-[#55524C] flex flex-wrap gap-2">
                          {order.items.map((item, idx) => (
                            <span key={idx} className="bg-[#FAF7F2] border border-black/6 px-2.5 py-1 rounded">
                              {item.name} ({item.size}, {item.color}) × {item.quantity}
                            </span>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setInspectOrder(order)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/15 text-xs font-semibold hover:bg-black/5 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#8E6B29]" />
                            Address &amp; Details
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintInvoice(order)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-black/15 text-xs font-semibold hover:bg-black/5 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Print Invoice
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice(order)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                            Download
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 5. RETURN & REFUND MANAGEMENT */}
          {tab === 'returns' && (
            <section className="space-y-4">
              {returnOrders.length === 0 ? (
                <div className="bg-white border border-black/10 rounded-2xl p-10 text-center text-sm text-[#6B665E]">
                  No return or refund requests submitted yet.
                </div>
              ) : (
                returnOrders.map((order) => (
                  <div key={order.id} className="bg-white border border-black/10 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-black/8 pb-3">
                      <div>
                        <p className="font-mono font-bold text-sm">
                          {order.orderNumber} · {order.customerName} ({order.customerMobile})
                        </p>
                        <p className="text-xs text-[#6B665E]">
                          Amount: ₹{order.totalAmount.toLocaleString('en-IN')} · Order Status: {order.status} · Payment: {order.paymentStatus}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrderStatusAdmin(
                              order,
                              'Returned',
                              'Refunded',
                              'Return approved & refund processed by admin.',
                            ).then(() => {
                              void loadAdminRecords();
                              notify(`Return approved for ${order.orderNumber}.`, 'success');
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve Return &amp; Refund
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrderStatusAdmin(
                              order,
                              order.status,
                              'Paid',
                              'Return request reviewed & rejected by store admin.',
                            ).then(() => {
                              void loadAdminRecords();
                              notify(`Return rejected for ${order.orderNumber}.`, 'info');
                            })
                          }
                          className="px-3.5 py-2 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                        >
                          Reject Return
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 space-y-2">
                      <p className="text-xs font-semibold text-amber-950">
                        {order.refundReason || order.returnIssueType || 'Return Requested'}
                      </p>
                      {order.returnPhotos && order.returnPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {order.returnPhotos.map((photo, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setProofPreviewUrl(photo)}
                              className="cursor-pointer"
                            >
                              <img
                                src={photo}
                                alt={`Return proof ${idx + 1}`}
                                className="w-16 h-16 rounded-lg object-cover border border-amber-300 hover:scale-105 transition-transform"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {/* 6. INVENTORY MANAGEMENT */}
          {tab === 'inventory' && (
            <section className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Stock Units', value: String(products.reduce((s, p) => s + p.stockQuantity, 0)) },
                  { label: 'Total Sold Units', value: String(Array.from(soldByProductId.values()).reduce((s, v) => s + v.qty, 0)) },
                  { label: 'Low Stock Alerts', value: String(lowStockProducts.length) },
                  { label: 'Out of Stock', value: String(outOfStockProducts.length) },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-black/10 rounded-xl p-4 space-y-1">
                    <p className="text-xs text-[#6B665E]">{stat.label}</p>
                    <p className="font-mono text-2xl font-bold tabular-nums">{stat.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: `All SKUs (${products.length})` },
                  { id: 'low', label: `Low Stock (${lowStockProducts.length})` },
                  { id: 'out', label: `Out of Stock (${outOfStockProducts.length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setInventoryFilter(f.id as typeof inventoryFilter)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      inventoryFilter === f.id
                        ? 'bg-[#111111] text-[#D4AF37]'
                        : 'bg-white border border-black/10 text-[#3D3A34]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="bg-white border border-black/10 rounded-2xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-[#6B665E] border-b border-black/8 bg-[#FAF7F2]">
                    <tr>
                      <th className="p-3.5">SKU</th>
                      <th className="p-3.5">Product</th>
                      <th className="p-3.5">Sizes &amp; Colors</th>
                      <th className="p-3.5">Sold</th>
                      <th className="p-3.5">Current Stock</th>
                      <th className="p-3.5 text-right">Update Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6">
                    {filteredInventory.map((p) => {
                      const draftVal = stockDrafts[p.id] ?? p.stockQuantity;
                      const sold = soldByProductId.get(p.id)?.qty || 0;
                      return (
                        <tr key={p.id}>
                          <td className="p-3.5 font-mono text-xs">{p.sku}</td>
                          <td className="p-3.5 font-semibold">{p.name}</td>
                          <td className="p-3.5 text-xs text-[#6B665E]">
                            <div>Sizes: {p.sizes.join(', ')}</div>
                            <div>Colors: {p.colors.map((c) => c.name).join(', ')}</div>
                          </td>
                          <td className="p-3.5 font-mono text-xs tabular-nums">{sold}</td>
                          <td className="p-3.5 font-mono text-xs font-bold tabular-nums">
                            <span className={p.stockQuantity <= 0 ? 'text-red-600' : p.stockQuantity <= 10 ? 'text-amber-700' : 'text-emerald-700'}>
                              {p.stockQuantity} {p.stockQuantity <= 0 ? '(Out)' : p.stockQuantity <= 10 ? '(Low)' : ''}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <input
                                type="number"
                                min={0}
                                value={draftVal}
                                onChange={(e) =>
                                  setStockDrafts({ ...stockDrafts, [p.id]: Number(e.target.value) })
                                }
                                className="w-20 rounded-lg border border-black/15 px-2.5 py-1.5 text-xs font-mono tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void updateProductStockAdmin(p.id, draftVal).then(() => {
                                    void refreshCatalog();
                                    notify(`Updated stock for ${p.name}.`, 'success');
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 7. CUSTOMER MANAGEMENT & INQUIRIES */}
          {tab === 'customers' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 bg-white border border-black/10 rounded-2xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-semibold">
                    Customers ({filteredCustomers.length})
                  </h2>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6B665E] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search name, mobile, email..."
                      className="pl-8 pr-3 py-2 rounded-lg border border-black/15 text-xs w-60"
                    />
                  </div>
                </div>

                <div className="divide-y divide-black/6 text-sm">
                  {filteredCustomers.map((c) => {
                    const custOrders = allOrders.filter((o) => o.userId === c.uid);
                    const totalSpend = custOrders
                      .filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned')
                      .reduce((s, o) => s + o.totalAmount, 0);
                    return (
                      <div key={c.uid} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-[#111111]">{c.name}</p>
                          <p className="text-xs text-[#6B665E]">
                            {c.mobile || 'No mobile'} {c.email ? `· ${c.email}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                          <span>{custOrders.length} orders</span>
                          <span className="font-bold text-[#8E6B29]">
                            ₹{totalSpend.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedCustomer(c)}
                            className="font-sans px-3 py-1.5 rounded-lg border border-black/15 font-semibold text-[#111111] hover:bg-black/5 cursor-pointer"
                          >
                            View Profile
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 bg-white border border-black/10 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-2xl font-semibold flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-[#B68D40]" />
                  Inquiries ({messages.length})
                </h2>
                {messages.length === 0 ? (
                  <p className="text-xs text-[#6B665E]">No contact messages received yet.</p>
                ) : (
                  <div className="divide-y divide-black/6 text-xs">
                    {messages.map((m) => (
                      <div key={m.id} className="py-3 space-y-1">
                        <p className="font-semibold text-[#111111]">
                          {m.name} · <span className="font-mono">{m.mobile}</span>
                        </p>
                        {m.subject && <p className="text-[#8E6B29] font-medium">{m.subject}</p>}
                        <p className="text-[#55524C]">{m.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 8. PAYMENT MANAGEMENT */}
          {tab === 'payments' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={paymentMethodFilter}
                  onChange={(e) => setPaymentMethodFilter(e.target.value)}
                  className="rounded-lg border border-black/15 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="all">All Payment Methods</option>
                  <option value="QR Scanner (Online)">QR Scanner (Online)</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash on Delivery">Cash on Delivery</option>
                </select>
                <select
                  value={paymentStatusFilter}
                  onChange={(e) => setPaymentStatusFilter(e.target.value)}
                  className="rounded-lg border border-black/15 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="all">All Payment Statuses</option>
                  {PAYMENT_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>{ps}</option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-black/10 rounded-2xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-[#6B665E] border-b border-black/8 bg-[#FAF7F2]">
                    <tr>
                      <th className="p-3.5">Order ID</th>
                      <th className="p-3.5">Customer</th>
                      <th className="p-3.5">Method</th>
                      <th className="p-3.5">UTR / Transaction ID</th>
                      <th className="p-3.5">Amount</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5">Date</th>
                      <th className="p-3.5 text-right">Verify</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6 text-xs">
                    {filteredPayments.map((o) => (
                      <tr key={o.id}>
                        <td className="p-3.5 font-mono font-semibold">{o.orderNumber}</td>
                        <td className="p-3.5">{o.customerName}</td>
                        <td className="p-3.5 font-medium">{o.paymentMethod}</td>
                        <td className="p-3.5 font-mono">
                          <div className="flex items-center gap-2">
                            <span>{o.transactionId || o.razorpayPaymentId || '—'}</span>
                            {o.paymentProofUrl && (
                              <button
                                type="button"
                                onClick={() => setProofPreviewUrl(o.paymentProofUrl!)}
                                className="text-[#8E6B29] underline font-sans cursor-pointer"
                              >
                                Proof
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="p-3.5 font-mono font-bold tabular-nums">
                          ₹{o.totalAmount.toLocaleString('en-IN')}
                        </td>
                        <td className="p-3.5 font-semibold">{o.paymentStatus}</td>
                        <td className="p-3.5 text-[#6B665E] tabular-nums">
                          {getOrderDate(o).toLocaleDateString('en-IN')}
                        </td>
                        <td className="p-3.5 text-right">
                          {o.paymentStatus !== 'Paid' && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateOrderStatusAdmin(
                                  o,
                                  o.status === 'Order Placed' ? 'Order Confirmed' : o.status,
                                  'Paid',
                                  'Payment verified and marked Paid by admin.',
                                ).then(() => {
                                  void loadAdminRecords();
                                  notify(`Marked ${o.orderNumber} as Paid.`, 'success');
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#111111] text-[#D4AF37] font-semibold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 9. COUPON & DISCOUNT MANAGEMENT */}
          {tab === 'coupons' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveCouponAdmin(couponForm, editingCouponId || undefined).then(() => {
                    setEditingCouponId(null);
                    setCouponForm({
                      code: '',
                      discountType: 'percentage',
                      discountValue: 10,
                      minOrderValue: 999,
                      maxDiscount: 500,
                      usageLimit: 100,
                      usedCount: 0,
                      expiresAt: '2027-12-31',
                      active: true,
                      description: '',
                    });
                    void refreshCatalog();
                    notify('Coupon saved.', 'success');
                  });
                }}
                className="lg:col-span-5 bg-white border border-black/10 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-semibold">
                    {editingCouponId ? 'Edit Coupon' : 'Create Coupon'}
                  </h2>
                  {editingCouponId && (
                    <button
                      type="button"
                      onClick={() => setEditingCouponId(null)}
                      className="text-xs underline text-[#6B665E] cursor-pointer"
                    >
                      New
                    </button>
                  )}
                </div>
                <input
                  required
                  placeholder="COUPON CODE e.g. DIWALI20"
                  value={couponForm.code}
                  onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm font-mono uppercase"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={couponForm.discountType}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, discountType: e.target.value as 'percentage' | 'fixed' })
                    }
                    className="rounded-lg border border-black/15 px-3 py-2 text-sm"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (₹)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    placeholder="Discount Value"
                    value={couponForm.discountValue}
                    onChange={(e) => setCouponForm({ ...couponForm, discountValue: Number(e.target.value) })}
                    className="rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#6B665E]">Min Order (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={couponForm.minOrderValue}
                      onChange={(e) => setCouponForm({ ...couponForm, minOrderValue: Number(e.target.value) })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#6B665E]">Max Discount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={couponForm.maxDiscount}
                      onChange={(e) => setCouponForm({ ...couponForm, maxDiscount: Number(e.target.value) })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#6B665E]">Usage Limit</label>
                    <input
                      type="number"
                      min={0}
                      value={couponForm.usageLimit}
                      onChange={(e) => setCouponForm({ ...couponForm, usageLimit: Number(e.target.value) })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#6B665E]">Expiry Date</label>
                    <input
                      type="date"
                      value={couponForm.expiresAt}
                      onChange={(e) => setCouponForm({ ...couponForm, expiresAt: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <input
                  placeholder="Short offer description"
                  value={couponForm.description}
                  onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                />
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={couponForm.active}
                    onChange={(e) => setCouponForm({ ...couponForm, active: e.target.checked })}
                    className="accent-[#111111]"
                  />
                  Coupon Active
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                >
                  Save Coupon
                </button>
              </form>

              <div className="lg:col-span-7 bg-white border border-black/10 rounded-2xl divide-y divide-black/6">
                {coupons.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#6B665E]">No coupons created yet.</p>
                ) : (
                  coupons.map((c) => (
                    <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm">{c.code}</span>
                          <span className={`text-[11px] font-semibold ${c.active ? 'text-emerald-700' : 'text-neutral-500'}`}>
                            {c.active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <p className="text-xs text-[#6B665E]">
                          {c.discountType === 'percentage' ? `${c.discountValue}% off` : `₹${c.discountValue} off`} · Min ₹{c.minOrderValue}
                          {c.maxDiscount ? ` · Max ₹${c.maxDiscount}` : ''} · Used {c.usedCount || 0}/{c.usageLimit || '∞'} · Exp {c.expiresAt}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void saveCouponAdmin({ ...c, active: !c.active }, c.id).then(() => {
                              void refreshCatalog();
                              notify(`Coupon ${c.code} ${!c.active ? 'activated' : 'deactivated'}.`, 'info');
                            })
                          }
                          className="px-2.5 py-1 rounded border border-black/15 text-xs font-semibold cursor-pointer"
                        >
                          {c.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCouponId(c.id);
                            setCouponForm({
                              code: c.code,
                              discountType: c.discountType,
                              discountValue: c.discountValue,
                              minOrderValue: c.minOrderValue,
                              maxDiscount: c.maxDiscount || 0,
                              usageLimit: c.usageLimit || 0,
                              usedCount: c.usedCount || 0,
                              expiresAt: c.expiresAt,
                              active: c.active,
                              description: c.description || '',
                            });
                          }}
                          className="p-1.5 text-[#111111] hover:text-[#8E6B29] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteCouponAdmin(c.id).then(() => {
                              void refreshCatalog();
                              notify('Coupon deleted.', 'info');
                            })
                          }
                          className="p-1.5 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* 10. BANNER & HOMEPAGE MANAGEMENT */}
          {tab === 'banners' && (
            <section className="space-y-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveStoreSettingsAdmin(settingsForm).then(() => {
                    void refreshCatalog();
                    notify('Homepage banner & promotional copy updated live!', 'success');
                  });
                }}
                className="bg-white border border-black/10 rounded-2xl p-6 space-y-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-semibold">Homepage Banner &amp; Offers</h2>
                  {settingsForm.bannerImageUrl && (
                    <button
                      type="button"
                      onClick={() => setSettingsForm({ ...settingsForm, bannerImageUrl: '' })}
                      className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Remove Banner Image
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-xs font-medium">Banner Image URL or Upload</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        placeholder="https://... or upload banner image"
                        value={settingsForm.bannerImageUrl || ''}
                        onChange={(e) => setSettingsForm({ ...settingsForm, bannerImageUrl: e.target.value })}
                        className="flex-1 rounded-lg border border-black/15 px-3 py-2 text-sm"
                      />
                      <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer">
                        <ImagePlus className="w-4 h-4" />
                        Upload Banner
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            void handleSingleImageUpload(e, (url) =>
                              setSettingsForm({ ...settingsForm, bannerImageUrl: url }),
                            )
                          }
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium">Hero Headline</label>
                    <input
                      value={settingsForm.heroHeadline}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroHeadline: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Promotional Top Bar Offer Text</label>
                    <input
                      value={settingsForm.promoBannerText}
                      onChange={(e) => setSettingsForm({ ...settingsForm, promoBannerText: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1 md:col-span-2">
                    <label className="text-xs font-medium">Hero Subheading</label>
                    <input
                      value={settingsForm.heroSubheading}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroSubheading: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.promoBannerActive}
                    onChange={(e) => setSettingsForm({ ...settingsForm, promoBannerActive: e.target.checked })}
                    className="accent-[#111111]"
                  />
                  Show Promotional Offer Strip in Top Header
                </label>

                <div>
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                  >
                    Publish Homepage Changes
                  </button>
                </div>
              </form>

              {/* Featured / Trending / New Arrivals / Best Sellers Merchandising Matrix */}
              <div className="bg-white border border-black/10 rounded-2xl p-6 space-y-4">
                <h3 className="font-display text-2xl font-semibold">
                  Merchandising Sections (Featured · Trending · New Arrivals · Best Sellers)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[#6B665E] border-b border-black/8 bg-[#FAF7F2]">
                      <tr>
                        <th className="p-3">Product</th>
                        <th className="p-3 text-center">Featured</th>
                        <th className="p-3 text-center">Trending</th>
                        <th className="p-3 text-center">New Arrival</th>
                        <th className="p-3 text-center">Best Seller</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {products.map((p) => (
                        <tr key={p.id}>
                          <td className="p-3 font-semibold">{p.name}</td>
                          {(
                            ['isFeatured', 'isTrending', 'isNewArrival', 'isBestSeller'] as const
                          ).map((flag) => (
                            <td key={flag} className="p-3 text-center">
                              <button
                                type="button"
                                onClick={() => void toggleProductFlag(p, flag)}
                                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                                  p[flag]
                                    ? 'bg-[#111111] text-[#D4AF37]'
                                    : 'bg-neutral-100 text-neutral-500'
                                }`}
                              >
                                {p[flag] ? 'ON' : 'OFF'}
                              </button>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* 11. REVIEW MANAGEMENT */}
          {tab === 'reviews' && (
            <section className="bg-white border border-black/10 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-2xl font-semibold">
                Customer Product Reviews ({reviews.length})
              </h2>
              {reviews.length === 0 ? (
                <p className="text-sm text-[#6B665E] py-6 text-center">
                  No customer product reviews submitted yet.
                </p>
              ) : (
                <div className="divide-y divide-black/6">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-[#111111]">{rev.authorName}</span>
                          <span className="text-[#8E6B29] font-medium">on {rev.productName || rev.productId}</span>
                          <span className="font-mono font-bold text-[#B68D40]">{rev.rating}★</span>
                        </div>
                        {rev.title && <p className="text-sm font-semibold">{rev.title}</p>}
                        <p className="text-xs text-[#55524C]">{rev.comment}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void moderateReviewAdmin(rev.id, rev.isApproved === false).then(() => {
                              void loadAdminRecords();
                              notify(rev.isApproved === false ? 'Review approved.' : 'Review hidden.', 'info');
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/15 text-xs font-semibold cursor-pointer"
                        >
                          {rev.isApproved === false ? <Eye className="w-3.5 h-3.5 text-emerald-700" /> : <EyeOff className="w-3.5 h-3.5 text-amber-700" />}
                          {rev.isApproved === false ? 'Approve & Show' : 'Hide'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteReviewAdmin(rev.id).then(() => {
                              void loadAdminRecords();
                              notify('Review deleted.', 'info');
                            })
                          }
                          className="p-1.5 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 12. REPORTS & ANALYTICS */}
          {tab === 'reports' && (
            <section className="space-y-6">
              <div className="bg-white border border-black/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold">Export Store Reports (CSV &amp; PDF)</h2>
                  <p className="text-xs text-[#6B665E]">
                    All exports use real-time sales, customer, and inventory database records.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadCsvFile(
                        'ptfz-sales-orders-report.csv',
                        ['OrderNumber', 'Date', 'Customer', 'Mobile', 'Method', 'PaymentStatus', 'Status', 'TotalAmount'],
                        allOrders.map((o) => [
                          o.orderNumber,
                          getOrderDate(o).toISOString().slice(0, 10),
                          o.customerName,
                          o.customerMobile,
                          o.paymentMethod,
                          o.paymentStatus,
                          o.status,
                          o.totalAmount,
                        ]),
                      );
                      notify('Sales & Orders CSV exported.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Sales CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadCsvFile(
                        'ptfz-inventory-report.csv',
                        ['SKU', 'Name', 'Category', 'MRP', 'SellingPrice', 'Stock', 'SoldUnits'],
                        products.map((p) => [
                          p.sku,
                          p.name,
                          p.categoryName,
                          p.price,
                          p.discountPrice,
                          p.stockQuantity,
                          soldByProductId.get(p.id)?.qty || 0,
                        ]),
                      );
                      notify('Inventory CSV exported.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-black/15 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Inventory CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadCsvFile(
                        'ptfz-customers-report.csv',
                        ['Name', 'Mobile', 'Email', 'TotalOrders', 'TotalSpend'],
                        customers.map((c) => {
                          const cOrds = allOrders.filter((o) => o.userId === c.uid);
                          const spend = cOrds.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.totalAmount, 0);
                          return [c.name, c.mobile, c.email, cOrds.length, spend];
                        }),
                      );
                      notify('Customers CSV exported.', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-black/15 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Customers CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B68D40] text-[#111111] text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    Print / Save PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-black/10 rounded-2xl p-6 space-y-3">
                  <h3 className="font-semibold text-base">Monthly Sales Summary</h3>
                  <div className="divide-y divide-black/6 text-xs">
                    {buildSalesSeries(allOrders, 'monthly').map((row) => (
                      <div key={row.key} className="py-2 flex justify-between font-mono tabular-nums">
                        <span>{row.label}</span>
                        <span>{row.orders} orders · ₹{row.revenue.toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-black/10 rounded-2xl p-6 space-y-3">
                  <h3 className="font-semibold text-base">Most Popular Categories</h3>
                  <div className="divide-y divide-black/6 text-xs">
                    {categories.map((cat) => {
                      const catProducts = products.filter((p) => p.categoryId === cat.id);
                      const catSold = catProducts.reduce((s, p) => s + (soldByProductId.get(p.id)?.qty || 0), 0);
                      return (
                        <div key={cat.id} className="py-2 flex justify-between">
                          <span className="font-medium">{cat.name} ({catProducts.length} SKUs)</span>
                          <span className="font-mono font-bold tabular-nums">{catSold} units sold</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 13. STORE SETTINGS & ADMIN SECURITY */}
          {tab === 'settings' && (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveStoreSettingsAdmin(settingsForm).then(() => {
                    void refreshCatalog();
                    notify('Store settings updated across the website!', 'success');
                  });
                }}
                className="lg:col-span-8 bg-white border border-black/10 rounded-2xl p-6 space-y-5"
              >
                <h2 className="font-display text-2xl font-semibold">Store Settings</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Store Name</label>
                    <input
                      value={settingsForm.storeName}
                      onChange={(e) => setSettingsForm({ ...settingsForm, storeName: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Owner Name</label>
                    <input
                      value={settingsForm.ownerName}
                      onChange={(e) => setSettingsForm({ ...settingsForm, ownerName: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium">Store Logo URL / Upload</label>
                    <div className="flex items-center gap-2">
                      <input
                        value={settingsForm.logoUrl || ''}
                        onChange={(e) => setSettingsForm({ ...settingsForm, logoUrl: e.target.value })}
                        placeholder="Logo URL or upload image"
                        className="flex-1 rounded-lg border border-black/15 px-3 py-2 text-sm"
                      />
                      <label className="px-3.5 py-2 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer">
                        Upload Logo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            void handleSingleImageUpload(e, (url) =>
                              setSettingsForm({ ...settingsForm, logoUrl: url }),
                            )
                          }
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Contact Number</label>
                    <input
                      value={settingsForm.phone}
                      onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">WhatsApp Number</label>
                    <input
                      value={settingsForm.whatsapp || settingsForm.phone}
                      onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Store Email</label>
                    <input
                      type="email"
                      value={settingsForm.email || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Opening Hours</label>
                    <input
                      value={settingsForm.openingHours}
                      onChange={(e) => setSettingsForm({ ...settingsForm, openingHours: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Instagram Handle</label>
                    <input
                      value={settingsForm.instagramHandle}
                      onChange={(e) => setSettingsForm({ ...settingsForm, instagramHandle: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Google Maps Link</label>
                    <input
                      value={settingsForm.googleMapsUrl}
                      onChange={(e) => setSettingsForm({ ...settingsForm, googleMapsUrl: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Free Shipping Threshold (₹)</label>
                    <input
                      type="number"
                      value={settingsForm.freeShippingThreshold}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, freeShippingThreshold: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium">Standard Shipping Charge (₹)</label>
                    <input
                      type="number"
                      value={settingsForm.shippingCharge}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, shippingCharge: Number(e.target.value) })
                      }
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium">Store Address</label>
                    <input
                      value={settingsForm.address}
                      onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
                >
                  Save Store Settings
                </button>
              </form>

              {/* Admin Profile & Security */}
              <div className="lg:col-span-4 space-y-6">
                <div className="bg-[#111111] text-[#FAF7F2] rounded-2xl p-6 space-y-3 border border-[#B68D40]/40">
                  <div className="flex items-center gap-2 text-[#D4AF37] text-xs font-semibold uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4" />
                    Admin Session &amp; Role
                  </div>
                  <p className="font-display text-2xl font-semibold">{storeSettings.ownerName}</p>
                  <p className="text-xs text-[#CFC9BE] break-all">
                    {getAdminSession()?.admin.loginId || user.email || user.displayName}
                  </p>
                  <p className="text-[11px] text-[#9E978B]">
                    Protected by Server Bearer Verification, Hashed Credentials &amp; RLS
                  </p>
                </div>

                <form
                  onSubmit={handleUpdatePassword}
                  className="bg-white border border-black/10 rounded-2xl p-6 space-y-4"
                >
                  <h3 className="text-base font-semibold flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#8E6B29]" />
                    Change Admin Password
                  </h3>
                  {isAdminSessionActive() && (
                    <input
                      type="password"
                      required
                      value={currentAdminPassword}
                      onChange={(e) => setCurrentAdminPassword(e.target.value)}
                      placeholder="Current password"
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                    />
                  )}
                  <input
                    type="password"
                    minLength={6}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    minLength={6}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full rounded-lg border border-black/15 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                    {savingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Order Address & Details Modal */}
      {inspectOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="font-mono font-bold text-base">{inspectOrder.orderNumber}</h3>
              <button type="button" onClick={() => setInspectOrder(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs space-y-2">
              <p className="font-semibold text-sm">{inspectOrder.shippingAddress.fullName}</p>
              <p>Mobile: {inspectOrder.shippingAddress.mobile}</p>
              <p>
                Address: {inspectOrder.shippingAddress.houseNumber}, {inspectOrder.shippingAddress.street},{' '}
                {inspectOrder.shippingAddress.city}, {inspectOrder.shippingAddress.district},{' '}
                {inspectOrder.shippingAddress.state} — {inspectOrder.shippingAddress.pinCode}
              </p>
              <p>Payment: {inspectOrder.paymentMethod} ({inspectOrder.paymentStatus})</p>
              {inspectOrder.transactionId && <p className="font-mono">UTR: {inspectOrder.transactionId}</p>}
            </div>
            <div className="border-t border-black/8 pt-3 space-y-2 text-xs">
              <p className="font-semibold">Status Timeline</p>
              {inspectOrder.statusHistory.map((h, i) => (
                <div key={i} className="flex justify-between text-[#55524C]">
                  <span>{h.status} — {h.note}</span>
                  <span className="font-mono">{new Date(h.timestamp).toLocaleDateString('en-IN')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Customer Profile Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-black/8 pb-3">
              <h3 className="font-display text-2xl font-semibold">{selectedCustomer.name}</h3>
              <button type="button" onClick={() => setSelectedCustomer(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs space-y-1 text-[#55524C]">
              <p>Mobile: {selectedCustomer.mobile || '—'}</p>
              <p>Email: {selectedCustomer.email || '—'}</p>
            </div>
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[#111111]">Saved Delivery Addresses</p>
              {allAddresses.filter((a) => a.userId === selectedCustomer.uid).length === 0 ? (
                <p className="text-[#6B665E]">No saved addresses.</p>
              ) : (
                allAddresses
                  .filter((a) => a.userId === selectedCustomer.uid)
                  .map((a) => (
                    <div key={a.id} className="p-2.5 rounded-lg bg-[#FAF7F2] border border-black/8">
                      {a.houseNumber}, {a.street}, {a.city}, {a.district}, {a.state} — {a.pinCode}
                    </div>
                  ))
              )}
            </div>
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[#111111]">Order History</p>
              {allOrders.filter((o) => o.userId === selectedCustomer.uid).length === 0 ? (
                <p className="text-[#6B665E]">No orders yet.</p>
              ) : (
                allOrders
                  .filter((o) => o.userId === selectedCustomer.uid)
                  .map((o) => (
                    <div key={o.id} className="p-2.5 rounded-lg border border-black/8 flex justify-between">
                      <span className="font-mono font-semibold">{o.orderNumber} · {o.status}</span>
                      <span className="font-mono font-bold">₹{o.totalAmount.toLocaleString('en-IN')}</span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Proof Photo / Screenshot Lightbox */}
      {proofPreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setProofPreviewUrl(null)}
        >
          <img
            src={proofPreviewUrl}
            alt="Payment or defect proof"
            className="max-w-full max-h-[85vh] rounded-xl border border-[#D4AF37]"
          />
        </div>
      )}
    </div>
  );
};
