import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ImagePlus,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { authFetch, resendVerificationEmail } from '../lib/firebase.ts';
import { compressReturnPhoto } from '../lib/imageUpload.ts';
import { listAddresses, placeOrder, saveAddress } from '../lib/storeService.ts';
import type { Address, PaymentMethod } from '../types.ts';
import { AuthPage } from './AuthPage.tsx';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

const STEPS = [
  '1. Account',
  '2. Delivery Address',
  '3. Order Summary',
  '4. Payment Method',
  '5. Confirm Order',
];

const PAYMENT_OPTIONS: {
  method: PaymentMethod;
  title: string;
  subtitle: string;
  mode: 'qr' | 'upi' | 'cod';
}[] = [
  {
    method: 'QR Scanner (Online)',
    title: 'Scan QR Code (Online Payment)',
    subtitle: 'Scan official PhonePe / UPI QR code and enter 12-digit UTR or upload receipt',
    mode: 'qr',
  },
  {
    method: 'UPI',
    title: 'Free UPI Payment',
    subtitle: 'Pay zero-fee via PhonePe, Google Pay, Paytm or any UPI app using QR / Razorpay',
    mode: 'upi',
  },
  {
    method: 'Cash on Delivery',
    title: 'Cash on Delivery (COD)',
    subtitle: 'Pay in cash at your doorstep when your parcel arrives',
    mode: 'cod',
  },
];

export const CheckoutPage: React.FC = () => {
  const {
    user,
    userProfile,
    cart,
    storeSettings,
    appliedCoupon,
    clearCart,
    refreshCatalog,
    refreshOrders,
    refreshUserProfile,
    navigate,
    notify,
  } = useStore();

  const [step, setStep] = useState<number>(user ? 2 : 1);
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);

  const [form, setForm] = useState({
    fullName: userProfile?.name || user?.displayName || '',
    mobile: userProfile?.mobile || '',
    houseNumber: '',
    street: '',
    city: '',
    district: '',
    state: '',
    pinCode: '',
  });

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QR Scanner (Online)');
  const [transactionId, setTransactionId] = useState('');
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [upiAppId, setUpiAppId] = useState('');
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderCompleted, setOrderCompleted] = useState(false);
  const [gatewayError, setGatewayError] = useState('');

  useEffect(() => {
    if (user && step === 1) {
      setStep(2);
    }
    if (user) {
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || userProfile?.name || user.displayName || '',
        mobile: prev.mobile || userProfile?.mobile || user.mobile || '',
      }));
    }
  }, [user, userProfile, step]);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((data: { razorpayEnabled?: boolean }) => {
        setRazorpayEnabled(Boolean(data.razorpayEnabled));
      })
      .catch(() => setRazorpayEnabled(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    listAddresses(user.uid)
      .then((list) => {
        setSavedAddresses(list);
        if (list.length > 0) {
          const def = list.find((a) => a.isDefault) || list[0];
          setSelectedAddressId(def.id);
          setShowNewAddressForm(false);
        } else {
          setShowNewAddressForm(true);
        }
      })
      .catch(() => setShowNewAddressForm(true));
  }, [user]);

  if (cart.length === 0 && !orderCompleted) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold">Your bag is empty</h1>
        <p className="text-sm text-[#6B665E]">Add garments to your bag before checking out.</p>
        <button
          type="button"
          onClick={() => navigate({ name: 'shop', filter: 'all' })}
          className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold cursor-pointer"
        >
          Browse Storefront
        </button>
      </main>
    );
  }

  const subtotal = cart.reduce((sum, item) => sum + item.discountPrice * item.quantity, 0);
  let discountAmount = 0;
  if (appliedCoupon && subtotal >= appliedCoupon.minOrderValue) {
    if (appliedCoupon.discountType === 'percentage') {
      discountAmount = Math.round((subtotal * appliedCoupon.discountValue) / 100);
      if (appliedCoupon.maxDiscount && discountAmount > appliedCoupon.maxDiscount) {
        discountAmount = appliedCoupon.maxDiscount;
      }
    } else {
      discountAmount = Math.min(subtotal, appliedCoupon.discountValue);
    }
  }
  const netMerchandise = Math.max(0, subtotal - discountAmount);
  const shippingFee =
    netMerchandise >= storeSettings.freeShippingThreshold ? 0 : storeSettings.shippingCharge;
  const totalAmount = netMerchandise + shippingFee;

  const activeAddress: Address | null =
    savedAddresses.find((a) => a.id === selectedAddressId) || null;

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReturnPhoto(file);
      setPaymentProofUrl(compressed);
      setGatewayError('');
      notify('Payment screenshot attached.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not process screenshot.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const [addressError, setAddressError] = useState('');
  const [paymentStepError, setPaymentStepError] = useState('');

  const handleSaveAddressStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setAddressError('');
    if (!user.emailVerified) {
      const msg = 'Please verify your email before saving delivery addresses.';
      setAddressError(msg);
      notify(msg, 'error');
      return;
    }
    if (!/^[0-9]{6}$/.test(form.pinCode.trim())) {
      const msg = 'Please enter a valid 6-digit PIN Code.';
      setAddressError(msg);
      notify(msg, 'error');
      return;
    }
    const cleanDigits = form.mobile.replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      const msg = 'Please enter a valid 10-digit mobile number.';
      setAddressError(msg);
      notify(msg, 'error');
      return;
    }
    setSubmitting(true);
    try {
      const saved = await saveAddress(user.uid, {
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        houseNumber: form.houseNumber.trim(),
        street: form.street.trim(),
        city: form.city.trim(),
        district: form.district.trim(),
        state: form.state.trim(),
        pinCode: form.pinCode.trim(),
        isDefault: savedAddresses.length === 0,
      });
      setSavedAddresses((prev) => [saved, ...prev]);
      setSelectedAddressId(saved.id);
      setShowNewAddressForm(false);
      setStep(3);
      notify('Delivery address saved.', 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not save address. Please check all fields.';
      setAddressError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const finalizeOrder = async (paymentMeta: {
    paymentStatus: 'Pending' | 'Paid';
    transactionId?: string;
    paymentProofUrl?: string;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    razorpaySignature?: string;
  }) => {
    if (!user || !activeAddress) return;
    const order = await placeOrder({
      userId: user.uid,
      customerName: activeAddress.fullName,
      customerEmail: user.email || '',
      customerMobile: activeAddress.mobile,
      shippingAddress: {
        fullName: activeAddress.fullName,
        mobile: activeAddress.mobile,
        houseNumber: activeAddress.houseNumber,
        street: activeAddress.street,
        city: activeAddress.city,
        district: activeAddress.district,
        state: activeAddress.state,
        pinCode: activeAddress.pinCode,
      },
      items: cart.map((c) => ({
        productId: c.productId,
        name: c.name,
        sku: c.sku,
        price: c.price,
        discountPrice: c.discountPrice,
        size: c.size,
        color: c.color,
        colorHex: c.colorHex,
        imageKey: c.imageKey || '',
        garmentType: c.garmentType || 'tshirt',
        quantity: c.quantity,
      })),
      subtotal,
      discountAmount,
      couponCode: appliedCoupon?.code,
      shippingFee,
      totalAmount,
      paymentMethod,
      paymentStatus: paymentMeta.paymentStatus,
      transactionId: paymentMeta.transactionId,
      paymentProofUrl: paymentMeta.paymentProofUrl,
      razorpayOrderId: paymentMeta.razorpayOrderId,
      razorpayPaymentId: paymentMeta.razorpayPaymentId,
      razorpaySignature: paymentMeta.razorpaySignature,
    });

    setOrderCompleted(true);
    notify(`Order ${order.orderNumber} placed!`, 'success');
    navigate({ name: 'order-confirmation', orderId: order.id });
    void Promise.allSettled([clearCart(), refreshOrders(), refreshCatalog()]);
  };

  const handleRazorpayUpiCheckout = async () => {
    if (!user || !activeAddress) return;
    setGatewayError('');
    setSubmitting(true);
    try {
      const orderResp = await authFetch('/api/payments/razorpay/order', {
        method: 'POST',
        body: JSON.stringify({
          amountPaise: Math.round(totalAmount * 100),
          receipt: `ptfz_${Date.now()}`,
          notes: { paymentMethod: 'UPI', city: activeAddress.city },
        }),
      });
      const orderData = (await orderResp.json()) as {
        orderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        error?: string;
      };
      if (!orderResp.ok || !orderData.orderId || !orderData.keyId || !window.Razorpay) {
        setGatewayError(
          orderData.error ||
            'Razorpay gateway unavailable. Please scan the QR code above and enter your 12-digit UTR.',
        );
        setSubmitting(false);
        return;
      }
      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: storeSettings.storeName,
        description: 'Order payment via Free UPI',
        order_id: orderData.orderId,
        prefill: {
          name: activeAddress.fullName,
          email: user.email || '',
          contact: activeAddress.mobile,
        },
        theme: { color: '#111111' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyResp = await authFetch('/api/payments/razorpay/verify', {
              method: 'POST',
              body: JSON.stringify(response),
            });
            const verifyData = (await verifyResp.json()) as {
              verified?: boolean;
              razorpayOrderId?: string;
              razorpayPaymentId?: string;
              razorpaySignature?: string;
              error?: string;
            };
            if (!verifyResp.ok || !verifyData.verified) {
              setGatewayError(verifyData.error || 'Payment signature verification failed.');
              setSubmitting(false);
              return;
            }
            await finalizeOrder({
              paymentStatus: 'Paid',
              transactionId: verifyData.razorpayPaymentId,
              razorpayOrderId: verifyData.razorpayOrderId,
              razorpayPaymentId: verifyData.razorpayPaymentId,
              razorpaySignature: verifyData.razorpaySignature,
            });
          } catch {
            setGatewayError('Server payment verification failed.');
          } finally {
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            notify('Payment popup closed before completion.', 'info');
          },
        },
      });
      rzp.open();
    } catch (err) {
      setGatewayError(err instanceof Error ? err.message : 'Unable to start Razorpay UPI.');
      setSubmitting(false);
    }
  };

  const handleConfirmOrder = async () => {
    if (!user || !activeAddress) return;
    if (!user.emailVerified) {
      notify('Please verify your email address before placing an order.', 'error');
      return;
    }

    setGatewayError('');
    setSubmitting(true);

    try {
      if (paymentMethod === 'Cash on Delivery') {
        await finalizeOrder({ paymentStatus: 'Pending' });
        setSubmitting(false);
        return;
      }

      // Online payment via QR Scanner or Free UPI: verify UTR / payment proof screenshot on backend
      const cleanTx = transactionId.replace(/[\s-]+/g, '').trim().toUpperCase();
      if (!cleanTx && !paymentProofUrl && paymentMethod === 'UPI' && razorpayEnabled) {
        await handleRazorpayUpiCheckout();
        return;
      }

      const qrResp = await authFetch('/api/payments/qr/verify', {
        method: 'POST',
        body: JSON.stringify({
          transactionId: cleanTx,
          amount: totalAmount,
          paymentProofUrl,
          upiId: upiAppId.trim(),
        }),
      });
      const qrData = (await qrResp.json().catch(() => ({}))) as {
        verified?: boolean;
        transactionId?: string;
        error?: string;
      };
      if (!qrResp.ok || !qrData.verified) {
        setGatewayError(
          qrData.error ||
            'Please scan the QR code and enter a valid UPI UTR / Transaction ID (or upload payment screenshot).',
        );
        setSubmitting(false);
        return;
      }

      await finalizeOrder({
        paymentStatus: 'Pending',
        transactionId: qrData.transactionId || cleanTx,
        paymentProofUrl: paymentProofUrl || undefined,
      });
    } catch (err) {
      setGatewayError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  const isOnlineMethod = paymentMethod === 'QR Scanner (Online)' || paymentMethod === 'UPI';

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* 5-Step Progress Bar */}
      <div className="bg-white border border-black/8 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {STEPS.map((label, idx) => {
            const stepNum = idx + 1;
            const active = step === stepNum;
            const done = step > stepNum;
            return (
              <button
                key={label}
                type="button"
                disabled={stepNum > step}
                onClick={() => stepNum < step && setStep(stepNum)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#111111] text-[#D4AF37]'
                    : done
                      ? 'bg-[#EFE6D5] text-[#111111] cursor-pointer'
                      : 'text-[#8A847A] cursor-not-allowed'
                }`}
              >
                {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Email Verification Gate Banner if unverified */}
      {user && !user.emailVerified && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Please verify your email address ({user.email}) before saving addresses or placing orders.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void resendVerificationEmail().then(() => notify('Verification email sent!', 'success'))}
              className="px-3 py-1.5 rounded-lg bg-amber-900 text-white font-semibold cursor-pointer"
            >
              Resend Email
            </button>
            <button
              type="button"
              onClick={() => void refreshUserProfile()}
              className="px-3 py-1.5 rounded-lg border border-amber-900/30 font-semibold cursor-pointer"
            >
              I&apos;ve Verified
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* STEP 1: Login / Signup */}
          {step === 1 && (
            <div className="space-y-4">
              <AuthPage initialMode="login" onSuccess={() => setStep(2)} />
            </div>
          )}

          {/* STEP 2: Delivery Address */}
          {step === 2 && user && (
            <section className="bg-white border border-black/8 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-semibold text-[#111111] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#B68D40]" />
                  Delivery Address
                </h2>
                {savedAddresses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewAddressForm((v) => !v);
                      setAddressError('');
                    }}
                    className="text-xs font-semibold text-[#8E6B29] hover:underline cursor-pointer"
                  >
                    {showNewAddressForm ? 'Choose Saved Address' : '+ Add New Address'}
                  </button>
                )}
              </div>

              {addressError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 font-medium">
                  {addressError}
                </div>
              )}

              {savedAddresses.length > 0 && !showNewAddressForm && (
                <div className="space-y-3">
                  {savedAddresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`block p-4 rounded-xl border cursor-pointer transition-colors ${
                        selectedAddressId === addr.id
                          ? 'border-[#111111] bg-[#FAF7F2]'
                          : 'border-black/10 hover:border-black/25'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="deliveryAddress"
                          checked={selectedAddressId === addr.id}
                          onChange={() => setSelectedAddressId(addr.id)}
                          className="mt-1 accent-[#111111]"
                        />
                        <div className="text-sm space-y-0.5">
                          <p className="font-semibold text-[#111111]">
                            {addr.fullName} · <span className="tabular-nums">{addr.mobile}</span>
                          </p>
                          <p className="text-[#55524C]">
                            {addr.houseNumber}, {addr.street}, {addr.city}, {addr.district}, {addr.state} —{' '}
                            <span className="font-mono font-semibold">{addr.pinCode}</span>
                          </p>
                        </div>
                      </div>
                    </label>
                  ))}

                  <button
                    type="button"
                    disabled={!activeAddress}
                    onClick={() => setStep(3)}
                    className="w-full py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
                  >
                    Deliver to This Address
                  </button>
                </div>
              )}

              {showNewAddressForm && (
                <form onSubmit={handleSaveAddressStep} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">Full Name</label>
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Enter full name"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">Mobile Number</label>
                    <input
                      type="tel"
                      required
                      minLength={10}
                      maxLength={15}
                      value={form.mobile}
                      onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                      placeholder="Enter 10-digit mobile number"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">House / Flat Number</label>
                    <input
                      type="text"
                      required
                      value={form.houseNumber}
                      onChange={(e) => setForm({ ...form, houseNumber: e.target.value })}
                      placeholder="Enter house / flat number"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">Street / Colony</label>
                    <input
                      type="text"
                      required
                      value={form.street}
                      onChange={(e) => setForm({ ...form, street: e.target.value })}
                      placeholder="Enter street / locality"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">Village / City</label>
                    <input
                      type="text"
                      required
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="Enter village / city"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">District</label>
                    <input
                      type="text"
                      required
                      value={form.district}
                      onChange={(e) => setForm({ ...form, district: e.target.value })}
                      placeholder="Enter district"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">State</label>
                    <input
                      type="text"
                      required
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      placeholder="Enter state"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[#55524C]">PIN Code (6 digits)</label>
                    <input
                      type="text"
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      value={form.pinCode}
                      onChange={(e) => setForm({ ...form, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                      placeholder="Enter 6-digit PIN code"
                      className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2 pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
                    >
                      {submitting ? 'Saving...' : 'Save Address & Continue'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* STEP 3: Order Summary */}
          {step === 3 && activeAddress && (
            <section className="bg-white border border-black/8 rounded-2xl p-6 sm:p-8 space-y-6">
              <h2 className="font-display text-2xl font-semibold text-[#111111]">
                Review Order Summary
              </h2>

              <div className="rounded-xl bg-[#FAF7F2] border border-black/8 p-4 flex items-start justify-between gap-4 text-sm">
                <div>
                  <p className="text-xs font-semibold text-[#8E6B29]">Delivering To</p>
                  <p className="font-semibold text-[#111111] mt-1">
                    {activeAddress.fullName} · {activeAddress.mobile}
                  </p>
                  <p className="text-[#55524C]">
                    {activeAddress.houseNumber}, {activeAddress.street}, {activeAddress.city},{' '}
                    {activeAddress.district}, {activeAddress.state} — {activeAddress.pinCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-[#111111] underline cursor-pointer shrink-0"
                >
                  Change
                </button>
              </div>

              <div className="divide-y divide-black/6">
                {cart.map((item) => (
                  <div key={item.id} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-[#111111]">{item.name}</p>
                      <p className="text-xs text-[#6B665E]">
                        Size {item.size} · {item.color} · Qty {item.quantity}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">
                      ₹{(item.discountPrice * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setStep(4)}
                className="w-full py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
              >
                Continue to Payment Method
              </button>
            </section>
          )}

          {/* STEP 4: Payment Method (Strictly 3 Options: QR Scanner, Free UPI, Cash on Delivery) */}
          {step === 4 && (
            <section className="bg-white border border-black/8 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-[#111111] flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#B68D40]" />
                  Select Payment Method
                </h2>
                <span className="text-xs font-medium text-[#6B665E] inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-[#B68D40]" />
                  QR · UPI · COD Only
                </span>
              </div>

              <div className="space-y-2.5">
                {PAYMENT_OPTIONS.map((opt) => (
                  <label
                    key={opt.method}
                    className={`flex items-center justify-between gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                      paymentMethod === opt.method
                        ? 'border-[#111111] bg-[#FAF7F2]'
                        : 'border-black/10 hover:border-black/25'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === opt.method}
                        onChange={() => {
                          setPaymentMethod(opt.method);
                          setGatewayError('');
                        }}
                        className="accent-[#111111]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#111111]">{opt.title}</p>
                        <p className="text-xs text-[#6B665E]">{opt.subtitle}</p>
                      </div>
                    </div>
                    {opt.mode === 'qr' ? (
                      <QrCode className="w-5 h-5 text-[#B68D40] shrink-0" />
                    ) : opt.mode === 'upi' ? (
                      <Smartphone className="w-5 h-5 text-[#8E6B29] shrink-0" />
                    ) : (
                      <Truck className="w-5 h-5 text-emerald-700 shrink-0" />
                    )}
                  </label>
                ))}
              </div>

              {/* Integrated PhonePe / UPI QR Scanner Panel for Online Payment */}
              {isOnlineMethod && (
                <div className="rounded-2xl bg-[#111111] text-[#FAF7F2] p-5 sm:p-6 border border-[#B68D40]/40 space-y-5">
                  <div className="flex flex-col md:flex-row items-center gap-6">
                    <div className="bg-black p-3 rounded-xl border border-[#D4AF37]/50 shrink-0">
                      <img
                        src="/assets/aistudio/image_7c3c4c19.png"
                        alt="PhonePe UPI QR Scanner - PARIS THE FASHION ZONE"
                        className="w-52 h-52 sm:w-56 sm:h-56 object-contain rounded-lg"
                      />
                    </div>

                    <div className="flex-1 space-y-3 text-sm w-full">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4AF37]">
                          Official Store Payment Scanner
                        </p>
                        <h3 className="font-display text-2xl font-semibold text-white mt-0.5">
                          Pay ₹{totalAmount.toLocaleString('en-IN')}
                        </h3>
                        <p className="text-xs text-[#CFC9BE] mt-1">
                          {storeSettings.storeName} · {storeSettings.ownerName} (+91 {storeSettings.phone})
                        </p>
                      </div>

                      <ol className="text-xs text-[#CFC9BE] space-y-1 list-decimal list-inside">
                        <li>Open PhonePe, Google Pay, Paytm or any UPI app on your phone.</li>
                        <li>Scan this QR code and pay exactly ₹{totalAmount.toLocaleString('en-IN')}.</li>
                        <li>Enter your 12-digit UPI UTR / Reference Number or upload the screenshot below.</li>
                      </ol>

                      {paymentMethod === 'UPI' && (
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#D4AF37]">
                            Your UPI ID (Optional)
                          </label>
                          <input
                            type="text"
                            value={upiAppId}
                            onChange={(e) => setUpiAppId(e.target.value)}
                            placeholder="example@ybl or 98XXXXXXXX@paytm"
                            className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 text-xs text-white placeholder:text-white/40"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#D4AF37]">
                            UPI UTR / Transaction ID *
                          </label>
                          <input
                            type="text"
                            value={transactionId}
                            onChange={(e) => {
                              setTransactionId(
                                e.target.value.replace(/[\s-]+/g, '').toUpperCase().slice(0, 32),
                              );
                              setPaymentStepError('');
                              setGatewayError('');
                            }}
                            placeholder="e.g. 432198765432"
                            className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 text-xs font-mono text-white placeholder:text-white/40 focus:border-[#D4AF37] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-[#D4AF37]">
                            Payment Screenshot (Optional)
                          </label>
                          <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#D4AF37]/60 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-medium text-[#FAF7F2] cursor-pointer">
                            <ImagePlus className="w-4 h-4 text-[#D4AF37] shrink-0" />
                            <span className="truncate">
                              {paymentProofUrl ? 'Screenshot Attached' : 'Upload Receipt'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleUploadProof}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      {paymentProofUrl && (
                        <div className="flex items-center gap-3 pt-1">
                          <img
                            src={paymentProofUrl}
                            alt="Payment screenshot preview"
                            className="w-12 h-12 rounded-lg object-cover border border-[#D4AF37]"
                          />
                          <button
                            type="button"
                            onClick={() => setPaymentProofUrl('')}
                            className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:text-red-200 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            Remove Screenshot
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {paymentStepError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800 font-medium">
                  {paymentStepError}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const cleanTx = transactionId.replace(/[\s-]+/g, '').trim().toUpperCase();
                  if (
                    isOnlineMethod &&
                    !/^[A-Z0-9]{6,32}$/.test(cleanTx) &&
                    !paymentProofUrl &&
                    !(paymentMethod === 'UPI' && razorpayEnabled)
                  ) {
                    const msg =
                      'Please enter your UPI UTR / Transaction ID (at least 6 letters/digits) or upload your payment screenshot after scanning the QR code.';
                    setPaymentStepError(msg);
                    notify(msg, 'error');
                    return;
                  }
                  setPaymentStepError('');
                  setGatewayError('');
                  setStep(5);
                }}
                className="w-full py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
              >
                Review &amp; Confirm Order
              </button>
            </section>
          )}

          {/* STEP 5: Confirm Order */}
          {step === 5 && activeAddress && (
            <section className="bg-white border border-black/8 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-[#111111]">
                  Final Order Confirmation
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setGatewayError('');
                    setStep(4);
                  }}
                  className="text-xs font-semibold text-[#8E6B29] hover:underline cursor-pointer"
                >
                  Change Payment Method
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#FAF7F2] rounded-xl p-4 border border-black/8">
                <div>
                  <p className="text-xs font-semibold text-[#8E6B29]">Shipping To</p>
                  <p className="font-semibold mt-1">{activeAddress.fullName}</p>
                  <p className="text-xs text-[#55524C]">
                    {activeAddress.houseNumber}, {activeAddress.street}, {activeAddress.city} —{' '}
                    {activeAddress.pinCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#8E6B29]">Payment Selected</p>
                  <p className="font-semibold mt-1">{paymentMethod}</p>
                  <p className="text-xs text-[#55524C]">
                    {paymentMethod === 'Cash on Delivery'
                      ? 'Pay cash upon doorstep delivery.'
                      : transactionId
                        ? `UTR Reference: ${transactionId}`
                        : paymentProofUrl
                          ? 'Payment screenshot attached for verification.'
                          : 'Verified via Razorpay UPI.'}
                  </p>
                </div>
              </div>

              {isOnlineMethod && (gatewayError || (!transactionId.trim() && !paymentProofUrl)) && (
                <div className="rounded-xl bg-[#FAF7F2] border border-[#B68D40]/40 p-4 flex flex-col sm:flex-row items-center gap-4">
                  <img
                    src="/assets/aistudio/image_7c3c4c19.png"
                    alt="QR Scanner"
                    className="w-28 h-28 rounded-lg bg-black p-1.5 object-contain shrink-0"
                  />
                  <div className="flex-1 space-y-2 w-full">
                    <p className="text-xs font-semibold text-[#111111]">
                      Enter UPI UTR / Transaction ID or attach screenshot to complete online payment
                    </p>
                    <input
                      type="text"
                      value={transactionId}
                      onChange={(e) => {
                        setTransactionId(
                          e.target.value.replace(/[\s-]+/g, '').toUpperCase().slice(0, 32),
                        );
                        setGatewayError('');
                      }}
                      placeholder="12-digit UTR / Reference ID"
                      className="w-full rounded-lg border border-black/15 px-3 py-2 text-xs font-mono bg-white"
                    />
                  </div>
                </div>
              )}

              {gatewayError && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-800 space-y-2">
                  <p className="font-semibold">Payment Verification Notice</p>
                  <p>{gatewayError}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentMethod('Cash on Delivery');
                        setGatewayError('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#111111] text-white font-semibold cursor-pointer"
                    >
                      Switch to Cash on Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGatewayError('');
                        setStep(4);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-black/20 bg-white text-[#111111] font-semibold cursor-pointer"
                    >
                      Back to QR Scanner
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmOrder()}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-lg bg-[#B68D40] text-[#111111] text-sm font-semibold hover:bg-[#D4AF37] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                {submitting
                  ? 'Confirming Order...'
                  : paymentMethod === 'Cash on Delivery'
                    ? `Place COD Order · ₹${totalAmount.toLocaleString('en-IN')}`
                    : `Confirm & Place Paid Order · ₹${totalAmount.toLocaleString('en-IN')}`}
              </button>
            </section>
          )}
        </div>

        {/* Persistent Price Breakdown Sidebar */}
        <aside className="lg:col-span-4 bg-white border border-black/8 rounded-2xl p-6 space-y-4 lg:sticky lg:top-28">
          <h3 className="font-display text-2xl font-semibold text-[#111111]">Price Details</h3>
          <div className="space-y-2.5 text-sm border-t border-black/8 pt-3 tabular-nums">
            <div className="flex justify-between text-[#55524C]">
              <span>Items ({cart.reduce((s, i) => s + i.quantity, 0)})</span>
              <span>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Coupon ({appliedCoupon?.code})</span>
                <span>− ₹{discountAmount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between text-[#55524C]">
              <span>Delivery Charges</span>
              <span>{shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}</span>
            </div>
            <div className="flex justify-between text-base font-bold text-[#111111] border-t border-black/8 pt-3">
              <span>Payable Amount</span>
              <span>₹{totalAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <p className="text-xs text-[#6B665E]">
            Free shipping unlocked above ₹{storeSettings.freeShippingThreshold.toLocaleString('en-IN')}.
          </p>
        </aside>
      </div>
    </main>
  );
};
