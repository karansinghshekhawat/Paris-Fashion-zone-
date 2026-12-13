import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Heart,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { logOut, resendVerificationEmail } from '../lib/firebase.ts';
import {
  cancelOrderByCustomer,
  deleteAddress,
  getOrderById,
  listAddresses,
  saveAddress,
  updateUserProfile,
} from '../lib/storeService.ts';
import type { Address, Order, OrderStatus } from '../types.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { ReturnRequestModal } from '../components/ReturnRequestModal.tsx';

const TRACKING_STAGES: OrderStatus[] = [
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

interface OrdersAccountPageProps {
  view: 'order-confirmation' | 'order-tracking' | 'account';
  orderId?: string;
  accountTab?: 'profile' | 'addresses' | 'orders' | 'wishlist';
}

export const OrdersAccountPage: React.FC<OrdersAccountPageProps> = ({
  view,
  orderId,
  accountTab = 'profile',
}) => {
  const {
    user,
    userProfile,
    isAdmin,
    orders,
    products,
    wishlistIds,
    storeSettings,
    refreshOrders,
    refreshUserProfile,
    navigate,
    notify,
  } = useStore();

  const [tab, setTab] = useState<'profile' | 'addresses' | 'orders' | 'wishlist'>(accountTab);
  const [focusedOrder, setFocusedOrder] = useState<Order | null>(null);
  const [trackInput, setTrackInput] = useState('');
  const [returnModalOrder, setReturnModalOrder] = useState<Order | null>(null);

  // Account Profile form
  const [profileForm, setProfileForm] = useState({
    name: userProfile?.name || user?.displayName || '',
    mobile: userProfile?.mobile || '',
    email: userProfile?.email || user?.email || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Addresses state
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    mobile: '',
    houseNumber: '',
    street: '',
    city: '',
    district: '',
    state: '',
    pinCode: '',
  });

  useEffect(() => {
    setTab(accountTab);
  }, [accountTab]);

  useEffect(() => {
    setProfileForm({
      name: userProfile?.name || user?.displayName || '',
      mobile: userProfile?.mobile || '',
      email: userProfile?.email || user?.email || '',
    });
  }, [user, userProfile]);

  useEffect(() => {
    if (!user) return;
    listAddresses(user.uid)
      .then(setAddresses)
      .catch(() => setAddresses([]));
  }, [user]);

  useEffect(() => {
    if (orderId) {
      const localMatch = orders.find((o) => o.id === orderId || o.orderNumber === orderId);
      if (localMatch) {
        setFocusedOrder(localMatch);
      } else {
        void getOrderById(orderId).then((res) => {
          if (res) setFocusedOrder(res);
        });
      }
    } else if (orders.length > 0 && view === 'order-tracking') {
      setFocusedOrder(orders[0]);
    }
  }, [orderId, orders, view]);

  if (view === 'order-confirmation') {
    const order = focusedOrder || orders[0];
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white border border-black/8 rounded-2xl p-8 sm:p-10 space-y-6 text-center shadow-sm">
          <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-emerald-700" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6B29]">
              Order Confirmed
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111]">
              Thank you for shopping with PARIS THE FASHION ZONE
            </h1>
            {order && (
              <p className="text-sm text-[#55524C]">
                Order Reference:{' '}
                <span className="font-mono font-bold text-[#111111]">{order.orderNumber}</span>
              </p>
            )}
          </div>

          {order && (
            <div className="text-left bg-[#FAF7F2] rounded-xl border border-black/8 p-5 space-y-4">
              <div className="flex flex-wrap justify-between gap-2 text-xs">
                <span>
                  Status: <strong className="text-[#111111]">{order.status}</strong>
                </span>
                <span>
                  Payment:{' '}
                  <strong className="text-[#111111]">
                    {order.paymentMethod} ({order.paymentStatus})
                  </strong>
                </span>
              </div>
              <div className="divide-y divide-black/6 text-sm">
                {order.items.map((item, i) => (
                  <div key={`${item.productId}-${i}`} className="py-2 flex justify-between gap-2">
                    <span>
                      {item.name} ({item.size}, {item.color}) × {item.quantity}
                    </span>
                    <span className="font-semibold tabular-nums">
                      ₹{(item.discountPrice * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-bold text-base pt-2 border-t border-black/8 tabular-nums">
                <span>Total Paid / Payable</span>
                <span>₹{order.totalAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {order && (
              <button
                type="button"
                onClick={() => navigate({ name: 'order-tracking', orderId: order.id })}
                className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
              >
                Track This Order
              </button>
            )}
            <a
              href={`https://wa.me/91${storeSettings.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                `Hello PARIS THE FASHION ZONE, I placed order ${order?.orderNumber || ''}.`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#25D366]/50 bg-[#25D366]/10 text-sm font-semibold text-[#111111]"
            >
              <MessageCircle className="w-4 h-4 text-[#178A43]" />
              WhatsApp Order Support
            </a>
            <button
              type="button"
              onClick={() => navigate({ name: 'shop', filter: 'all' })}
              className="px-5 py-3 rounded-lg border border-black/15 text-sm font-semibold text-[#111111] cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (view === 'order-tracking') {
    const handleTrackLookup = (e: React.FormEvent) => {
      e.preventDefault();
      const q = trackInput.trim().toUpperCase();
      if (!q) return;
      const found = orders.find(
        (o) => o.orderNumber.toUpperCase() === q || o.id.toUpperCase() === q,
      );
      if (found) {
        setFocusedOrder(found);
      } else {
        notify('Order not found in your signed-in account.', 'error');
      }
    };

    const currentOrder = focusedOrder || orders[0] || null;
    const stageIdx = currentOrder
      ? TRACKING_STAGES.indexOf(currentOrder.status)
      : -1;

    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/8 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">
              Live Logistics
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mt-1">
              Track Your Order
            </h1>
          </div>

          <form onSubmit={handleTrackLookup} className="flex gap-2">
            <input
              type="text"
              value={trackInput}
              onChange={(e) => setTrackInput(e.target.value)}
              placeholder="Order # e.g. PTFZ-482190"
              className="rounded-lg border border-black/15 bg-white px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-[#B68D40]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Find
            </button>
          </form>
        </div>

        {!user ? (
          <div className="bg-white border border-black/8 rounded-2xl p-10 text-center space-y-4">
            <Truck className="w-10 h-10 text-[#B68D40] mx-auto" />
            <h2 className="font-display text-2xl font-semibold">Sign in to view your orders</h2>
            <p className="text-sm text-[#6B665E]">
              For your privacy, live order tracking is available after signing into your customer account.
            </p>
            <button
              type="button"
              onClick={() => navigate({ name: 'auth', mode: 'login' })}
              className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold cursor-pointer"
            >
              Sign In
            </button>
          </div>
        ) : !currentOrder ? (
          <div className="bg-white border border-black/8 rounded-2xl p-10 text-center space-y-4">
            <Package className="w-10 h-10 text-[#B68D40] mx-auto" />
            <h2 className="font-display text-2xl font-semibold">No orders placed yet</h2>
            <button
              type="button"
              onClick={() => navigate({ name: 'shop', filter: 'all' })}
              className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold cursor-pointer"
            >
              Start Shopping
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Switch between customer orders */}
            {orders.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {orders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setFocusedOrder(o)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-mono font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      currentOrder.id === o.id
                        ? 'bg-[#111111] text-[#D4AF37]'
                        : 'bg-white border border-black/10 text-[#111111]'
                    }`}
                  >
                    {o.orderNumber} · {o.status}
                  </button>
                ))}
              </div>
            )}

            <div className="bg-white border border-black/8 rounded-2xl p-6 sm:p-8 space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/8 pb-5">
                <div>
                  <p className="font-mono text-lg font-bold text-[#111111]">
                    {currentOrder.orderNumber}
                  </p>
                  <p className="text-xs text-[#6B665E] mt-0.5">
                    {currentOrder.paymentMethod} · Payment: {currentOrder.paymentStatus}
                  </p>
                </div>
                <div className="text-left sm:text-right tabular-nums">
                  <p className="text-xs text-[#6B665E]">Order Total</p>
                  <p className="text-xl font-bold text-[#111111]">
                    ₹{currentOrder.totalAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {/* 8-Status Progress Timeline */}
              {currentOrder.status === 'Cancelled' || currentOrder.status === 'Returned' ? (
                <div
                  className={`rounded-xl border p-4 text-sm font-semibold ${
                    currentOrder.status === 'Cancelled'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  Order Status: {currentOrder.status}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  {TRACKING_STAGES.map((st, idx) => {
                    const completed = stageIdx >= idx;
                    const active = stageIdx === idx;
                    return (
                      <div
                        key={st}
                        className={`p-3 rounded-xl border text-center space-y-1.5 ${
                          active
                            ? 'border-[#111111] bg-[#111111] text-[#D4AF37]'
                            : completed
                              ? 'border-[#B68D40]/40 bg-[#EFE6D5] text-[#111111]'
                              : 'border-black/8 bg-[#FAF7F2] text-[#8A847A]'
                        }`}
                      >
                        <p className="text-[11px] font-semibold leading-tight">{st}</p>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Status Timeline Log */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#111111]">Tracking History</h3>
                <div className="space-y-2 text-xs">
                  {currentOrder.statusHistory.map((h, i) => (
                    <div
                      key={`${h.status}-${i}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-[#FAF7F2] rounded-lg px-4 py-2.5"
                    >
                      <span className="font-semibold text-[#111111]">
                        {h.status}
                        {h.note && <span className="font-normal text-[#55524C]"> — {h.note}</span>}
                      </span>
                      <span className="font-mono text-[#6B665E]">
                        {new Date(h.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Items + Customer Actions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-black/8">
                <div className="space-y-2 text-sm">
                  <p className="text-xs font-semibold text-[#8E6B29]">Delivery Address</p>
                  <p className="font-semibold">{currentOrder.shippingAddress.fullName}</p>
                  <p className="text-[#55524C]">
                    {currentOrder.shippingAddress.houseNumber}, {currentOrder.shippingAddress.street},{' '}
                    {currentOrder.shippingAddress.city}, {currentOrder.shippingAddress.district},{' '}
                    {currentOrder.shippingAddress.state} — {currentOrder.shippingAddress.pinCode}
                  </p>
                  <p className="text-xs text-[#6B665E] tabular-nums">
                    Mobile: {currentOrder.shippingAddress.mobile}
                  </p>
                </div>

                <div className="flex flex-wrap items-start justify-end gap-2">
                  {['Order Placed', 'Order Confirmed', 'Processing'].includes(currentOrder.status) && (
                    <button
                      type="button"
                      onClick={() =>
                        void cancelOrderByCustomer(currentOrder).then(() => {
                          void refreshOrders();
                          notify('Order cancelled.', 'info');
                        })
                      }
                      className="px-4 py-2 rounded-lg border border-red-300 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      Cancel Order
                    </button>
                  )}

                  {currentOrder.status !== 'Cancelled' &&
                    currentOrder.paymentStatus !== 'Refund Requested' &&
                    currentOrder.paymentStatus !== 'Refunded' && (
                      <button
                        type="button"
                        onClick={() => setReturnModalOrder(currentOrder)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-black/15 text-xs font-semibold text-[#111111] hover:bg-black/5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Return / Defective Product
                      </button>
                    )}

                  <a
                    href={`https://wa.me/91${storeSettings.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                      `Hello PARIS THE FASHION ZONE, I have a question regarding order ${currentOrder.orderNumber}.`,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#25D366]/15 text-xs font-semibold text-[#111111]"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#178A43]" />
                    Ask on WhatsApp
                  </a>
                </div>
              </div>

              {(currentOrder.refundReason || (currentOrder.returnPhotos && currentOrder.returnPhotos.length > 0)) && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2.5 text-xs">
                  <p className="font-semibold text-amber-900">
                    Return Status: {currentOrder.paymentStatus}
                  </p>
                  {currentOrder.refundReason && (
                    <p className="text-amber-800">{currentOrder.refundReason}</p>
                  )}
                  {currentOrder.returnPhotos && currentOrder.returnPhotos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {currentOrder.returnPhotos.map((photo, idx) => (
                        <img
                          key={idx}
                          src={photo}
                          alt={`Return proof ${idx + 1}`}
                          className="w-16 h-16 rounded-lg object-cover border border-amber-300"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {returnModalOrder && (
          <ReturnRequestModal
            order={returnModalOrder}
            onClose={() => setReturnModalOrder(null)}
            onSuccess={() => refreshOrders()}
            notify={notify}
          />
        )}
      </main>
    );
  }

  // MY ACCOUNT VIEW
  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <UserIcon className="w-10 h-10 text-[#B68D40] mx-auto" />
        <h1 className="font-display text-3xl font-semibold">My Account</h1>
        <p className="text-sm text-[#6B665E]">
          Sign in to manage your profile, delivery addresses, wishlist, and orders.
        </p>
        <button
          type="button"
          onClick={() => navigate({ name: 'auth', mode: 'login' })}
          className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold cursor-pointer"
        >
          Sign In / Create Account
        </button>
      </main>
    );
  }

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/8 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">
            Customer Account
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mt-1">
            Welcome, {profileForm.name || user.email}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate({ name: 'admin', tab: 'overview' })}
              className="px-4 py-2 rounded-lg bg-[#B68D40] text-[#111111] text-xs font-semibold cursor-pointer"
            >
              Open Admin Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              void logOut().then(() => {
                notify('Signed out.', 'info');
                navigate({ name: 'home' });
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-black/15 text-xs font-semibold text-[#111111] hover:bg-black/5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {!user.emailVerified && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <span>Your email address is not yet verified. Verify to unlock checkout &amp; reviews.</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                void resendVerificationEmail().then(() =>
                  notify('Verification link sent to your email.', 'success'),
                )
              }
              className="px-3 py-1.5 rounded-lg bg-amber-900 text-white font-semibold cursor-pointer"
            >
              Resend Link
            </button>
            <button
              type="button"
              onClick={() => void refreshUserProfile()}
              className="px-3 py-1.5 rounded-lg border border-amber-900/30 font-semibold cursor-pointer"
            >
              Refresh Status
            </button>
          </div>
        </div>
      )}

      {/* Account Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'profile', label: 'Profile Details', icon: UserIcon },
          { id: 'addresses', label: `Saved Addresses (${addresses.length})`, icon: MapPin },
          { id: 'orders', label: `Order History (${orders.length})`, icon: Package },
          { id: 'wishlist', label: `Wishlist (${wishlistedProducts.length})`, icon: Heart },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-[#111111] text-[#FAF7F2]'
                  : 'bg-white border border-black/10 text-[#3D3A34] hover:border-[#B68D40]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'profile' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!user.emailVerified) {
              notify('Verify your email before updating profile.', 'error');
              return;
            }
            setSavingProfile(true);
            void updateUserProfile(user.uid, profileForm)
              .then(async () => {
                await refreshUserProfile();
                notify('Profile updated.', 'success');
              })
              .catch(() => notify('Could not update profile.', 'error'))
              .finally(() => setSavingProfile(false));
          }}
          className="max-w-xl bg-white border border-black/8 rounded-2xl p-6 sm:p-8 space-y-4"
        >
          <h2 className="font-display text-2xl font-semibold">Personal Information</h2>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#55524C]">Full Name</label>
            <input
              type="text"
              required
              value={profileForm.name}
              onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#55524C]">Mobile Number</label>
            <input
              type="tel"
              value={profileForm.mobile}
              onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })}
              placeholder="Enter 10-digit mobile number"
              className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#55524C]">Email Address (Optional)</label>
            <input
              type="email"
              required={Boolean(user.email)}
              value={profileForm.email}
              onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-6 py-2.5 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}

      {tab === 'addresses' && (
        <section className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-display text-2xl font-semibold">Saved Addresses</h2>
            <button
              type="button"
              onClick={() => setShowAddrForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Address
            </button>
          </div>

          {showAddrForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void saveAddress(user.uid, addrForm)
                  .then((saved) => {
                    setAddresses((prev) => [saved, ...prev]);
                    setShowAddrForm(false);
                    notify('Address added.', 'success');
                  })
                  .catch(() => notify('Failed to add address.', 'error'));
              }}
              className="bg-white border border-black/8 rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <input
                required
                placeholder="Full Name"
                value={addrForm.fullName}
                onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Mobile Number"
                value={addrForm.mobile}
                onChange={(e) => setAddrForm({ ...addrForm, mobile: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="House Number"
                value={addrForm.houseNumber}
                onChange={(e) => setAddrForm({ ...addrForm, houseNumber: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Street"
                value={addrForm.street}
                onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Village / City"
                value={addrForm.city}
                onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="District"
                value={addrForm.district}
                onChange={(e) => setAddrForm({ ...addrForm, district: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="State"
                value={addrForm.state}
                onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm"
              />
              <input
                required
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="6-digit PIN Code"
                value={addrForm.pinCode}
                onChange={(e) => setAddrForm({ ...addrForm, pinCode: e.target.value })}
                className="rounded-lg border border-black/15 px-3 py-2 text-sm font-mono"
              />
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Address
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="bg-white border border-black/8 rounded-xl p-5 flex justify-between gap-4"
              >
                <div className="text-sm space-y-1">
                  <p className="font-semibold text-[#111111]">
                    {addr.fullName} · {addr.mobile}
                  </p>
                  <p className="text-[#55524C]">
                    {addr.houseNumber}, {addr.street}, {addr.city}, {addr.district}, {addr.state} —{' '}
                    <span className="font-mono font-semibold">{addr.pinCode}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void deleteAddress(user.uid, addr.id).then(() => {
                      setAddresses((prev) => prev.filter((a) => a.id !== addr.id));
                      notify('Address deleted.', 'info');
                    })
                  }
                  className="p-2 text-[#6B665E] hover:text-red-600 cursor-pointer self-start"
                  aria-label="Delete address"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'orders' && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold">Order History</h2>
          {orders.length === 0 ? (
            <p className="text-sm text-[#6B665E]">You have not placed any orders yet.</p>
          ) : (
            <div className="space-y-3">
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="bg-white border border-black/8 rounded-xl p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="font-mono font-bold text-sm text-[#111111]">{o.orderNumber}</p>
                      <p className="text-xs text-[#6B665E] mt-0.5">
                        {o.items.length} item(s) · {o.paymentMethod} ({o.paymentStatus}) · Status:{' '}
                        <strong className="text-[#111111]">{o.status}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-bold text-base tabular-nums mr-1">
                        ₹{o.totalAmount.toLocaleString('en-IN')}
                      </span>
                      {o.status !== 'Cancelled' &&
                        o.paymentStatus !== 'Refund Requested' &&
                        o.paymentStatus !== 'Refunded' && (
                          <button
                            type="button"
                            onClick={() => setReturnModalOrder(o)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-black/15 bg-[#FAF7F2] text-xs font-semibold text-[#111111] hover:border-[#B68D40] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5 text-[#8E6B29]" />
                            Return / Defective
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => navigate({ name: 'order-tracking', orderId: o.id })}
                        className="px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
                      >
                        Track
                      </button>
                    </div>
                  </div>

                  {(o.refundReason || (o.returnPhotos && o.returnPhotos.length > 0)) && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2 text-xs">
                      <p className="font-semibold text-amber-900">
                        Return Request ({o.paymentStatus}): {o.refundReason}
                      </p>
                      {o.returnPhotos && o.returnPhotos.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {o.returnPhotos.map((photo, idx) => (
                            <img
                              key={idx}
                              src={photo}
                              alt={`Return proof ${idx + 1}`}
                              className="w-14 h-14 rounded-md object-cover border border-amber-300"
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'wishlist' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {wishlistedProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      {returnModalOrder && (
        <ReturnRequestModal
          order={returnModalOrder}
          onClose={() => setReturnModalOrder(null)}
          onSuccess={() => refreshOrders()}
          notify={notify}
        />
      )}
    </main>
  );
};
