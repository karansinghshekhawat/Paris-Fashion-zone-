import React, { useState } from 'react';
import { ArrowRight, Heart, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { GarmentVisual } from '../components/GarmentVisual.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import type { GarmentSize } from '../types.ts';

interface CartWishlistPageProps {
  mode: 'cart' | 'wishlist';
}

export const CartWishlistPage: React.FC<CartWishlistPageProps> = ({ mode }) => {
  const {
    cart,
    products,
    wishlistIds,
    storeSettings,
    appliedCoupon,
    applyCouponCode,
    removeCoupon,
    updateCartItem,
    removeFromCart,
    navigate,
    notify,
    coupons,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');

  if (mode === 'wishlist') {
    const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/8 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">
              Saved Collection
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mt-1">
              Your Wishlist ({wishlistedProducts.length})
            </h1>
          </div>
          <button
            type="button"
            onClick={() => navigate({ name: 'shop', filter: 'all' })}
            className="text-sm font-semibold text-[#111111] hover:text-[#8E6B29] cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>

        {wishlistedProducts.length === 0 ? (
          <div className="bg-white border border-black/8 rounded-2xl p-12 text-center space-y-4">
            <Heart className="w-10 h-10 text-[#B68D40] mx-auto" />
            <h2 className="font-display text-2xl font-semibold">Your wishlist is empty</h2>
            <p className="text-sm text-[#6B665E]">
              Save your favourite shirts, tees, denim, and festive kurtas here for quick access.
            </p>
            <button
              type="button"
              onClick={() => navigate({ name: 'shop', filter: 'all' })}
              className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold cursor-pointer"
            >
              Explore Storefront
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {wishlistedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </main>
    );
  }

  // Shopping Cart calculations
  const mrpTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.discountPrice * item.quantity, 0);
  const productSavings = mrpTotal - subtotal;

  let couponDiscount = 0;
  if (appliedCoupon && subtotal >= appliedCoupon.minOrderValue) {
    if (appliedCoupon.discountType === 'percentage') {
      couponDiscount = Math.round((subtotal * appliedCoupon.discountValue) / 100);
      if (appliedCoupon.maxDiscount && couponDiscount > appliedCoupon.maxDiscount) {
        couponDiscount = appliedCoupon.maxDiscount;
      }
    } else {
      couponDiscount = Math.min(subtotal, appliedCoupon.discountValue);
    }
  }

  const netMerchandise = Math.max(0, subtotal - couponDiscount);
  const shippingFee =
    netMerchandise === 0 || netMerchandise >= storeSettings.freeShippingThreshold
      ? 0
      : storeSettings.shippingCharge;
  const finalTotal = netMerchandise + shippingFee;
  const totalSavings = productSavings + couponDiscount;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const res = applyCouponCode(couponInput, subtotal);
    notify(res.message, res.ok ? 'success' : 'error');
    if (res.ok) setCouponInput('');
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/8 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">
            Shopping Bag
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mt-1">
            Your Cart ({cart.reduce((s, i) => s + i.quantity, 0)} items)
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate({ name: 'shop', filter: 'all' })}
          className="text-sm font-semibold text-[#111111] hover:text-[#8E6B29] cursor-pointer"
        >
          Continue Shopping
        </button>
      </div>

      {cart.length === 0 ? (
        <div className="bg-white border border-black/8 rounded-2xl p-12 text-center space-y-4">
          <ShoppingBag className="w-10 h-10 text-[#B68D40] mx-auto" />
          <h2 className="font-display text-2xl font-semibold">Your shopping bag is empty</h2>
          <p className="text-sm text-[#6B665E]">
            Add garments from our collection — your cart automatically saves across refreshes and sign-ins.
          </p>
          <button
            type="button"
            onClick={() => navigate({ name: 'shop', filter: 'all' })}
            className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold cursor-pointer"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Cart Items */}
          <div className="lg:col-span-8 space-y-4">
            {cart.map((item) => {
              const catalogProd = products.find((p) => p.id === item.productId);
              const availableSizes: GarmentSize[] = catalogProd?.sizes || ['S', 'M', 'L', 'XL', 'XXL'];
              const availableColors = catalogProd?.colors || [
                { name: item.color, hex: item.colorHex, imageUrl: item.imageKey },
              ];
              const activeColorObj =
                availableColors.find((c) => c.name === item.color) || {
                  name: item.color,
                  hex: item.colorHex,
                  imageUrl: item.imageKey,
                };

              return (
                <div
                  key={item.id}
                  className="bg-white border border-black/8 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-5"
                >
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'product', id: item.productId })}
                    className="w-full sm:w-36 aspect-[4/3] rounded-xl overflow-hidden bg-[#F2ECE1] shrink-0 cursor-pointer"
                  >
                    <GarmentVisual
                      name={item.name}
                      garmentType={item.garmentType || 'tshirt'}
                      color={activeColorObj}
                    />
                  </button>

                  <div className="flex-1 flex flex-col justify-between gap-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <button
                          type="button"
                          onClick={() => navigate({ name: 'product', id: item.productId })}
                          className="text-left font-semibold text-base text-[#111111] hover:text-[#8E6B29] cursor-pointer"
                        >
                          {item.name}
                        </button>
                        <p className="text-xs font-mono text-[#6B665E] mt-0.5">SKU: {item.sku}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void removeFromCart(item.id)}
                        aria-label="Remove item"
                        className="p-2 rounded-lg text-[#6B665E] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Inline Size, Color & Quantity Controls */}
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <label className="flex items-center gap-1.5">
                        <span className="text-[#6B665E]">Size:</span>
                        <select
                          value={item.size}
                          onChange={(e) =>
                            void updateCartItem(
                              item.id,
                              { size: e.target.value as GarmentSize },
                              catalogProd,
                            )
                          }
                          className="rounded-lg border border-black/15 bg-[#FAF7F2] px-2.5 py-1.5 font-semibold text-[#111111]"
                        >
                          {availableSizes.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex items-center gap-1.5">
                        <span className="text-[#6B665E]">Color:</span>
                        <select
                          value={item.color}
                          onChange={(e) => {
                            const nextCol = availableColors.find((c) => c.name === e.target.value);
                            if (nextCol) {
                              void updateCartItem(item.id, { color: nextCol }, catalogProd);
                            }
                          }}
                          className="rounded-lg border border-black/15 bg-[#FAF7F2] px-2.5 py-1.5 font-semibold text-[#111111]"
                        >
                          {availableColors.map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="inline-flex items-center border border-black/15 rounded-lg bg-[#FAF7F2]">
                        <button
                          type="button"
                          onClick={() =>
                            void updateCartItem(
                              item.id,
                              { quantity: item.quantity - 1 },
                              catalogProd,
                            )
                          }
                          className="p-1.5 hover:bg-black/5 cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 font-semibold tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            void updateCartItem(
                              item.id,
                              { quantity: item.quantity + 1 },
                              catalogProd,
                            )
                          }
                          className="p-1.5 hover:bg-black/5 cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between pt-2 border-t border-black/6 tabular-nums">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-bold text-[#111111]">
                          ₹{(item.discountPrice * item.quantity).toLocaleString('en-IN')}
                        </span>
                        {item.price > item.discountPrice && (
                          <span className="text-xs text-[#8A847A] line-through">
                            ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#6B665E]">
                        ₹{item.discountPrice.toLocaleString('en-IN')} each
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Coupon & Price Summary */}
          <aside className="lg:col-span-4 bg-white border border-black/8 rounded-2xl p-6 space-y-6 lg:sticky lg:top-28">
            <h2 className="font-display text-2xl font-semibold text-[#111111]">Order Summary</h2>

            {/* Coupon Form */}
            <form onSubmit={handleApplyCoupon} className="space-y-2">
              <label className="text-xs font-semibold text-[#55524C] inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#B68D40]" />
                Apply Coupon Code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter PARIS10"
                  className="flex-1 rounded-lg border border-black/15 px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-[#B68D40]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
                >
                  Apply
                </button>
              </div>

              {appliedCoupon ? (
                <div className="flex items-center justify-between bg-[#EFE6D5] rounded-lg px-3 py-2 text-xs">
                  <span className="font-semibold text-[#111111]">
                    Applied: <span className="font-mono">{appliedCoupon.code}</span> (-₹
                    {couponDiscount.toLocaleString('en-IN')})
                  </span>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    className="text-[#55524C] hover:text-black cursor-pointer"
                    aria-label="Remove coupon"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-[#6B665E]">
                  Available:{' '}
                  {coupons
                    .filter((c) => c.active)
                    .map((c) => c.code)
                    .join(' · ')}
                </p>
              )}
            </form>

            {/* Breakdown */}
            <div className="space-y-3 text-sm border-t border-black/8 pt-4 tabular-nums">
              <div className="flex justify-between text-[#55524C]">
                <span>Bag Total (MRP)</span>
                <span>₹{mrpTotal.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Catalog Discount</span>
                <span>− ₹{productSavings.toLocaleString('en-IN')}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span>− ₹{couponDiscount.toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between text-[#55524C]">
                <span>Shipping</span>
                <span>
                  {shippingFee === 0 ? (
                    <span className="text-emerald-700 font-semibold">FREE</span>
                  ) : (
                    `₹${shippingFee.toLocaleString('en-IN')}`
                  )}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#111111] border-t border-black/8 pt-3">
                <span>Total Payable</span>
                <span>₹{finalTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {totalSavings > 0 && (
              <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-center tabular-nums">
                You are saving ₹{totalSavings.toLocaleString('en-IN')} on this order
              </p>
            )}

            <button
              type="button"
              onClick={() => navigate({ name: 'checkout' })}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#B68D40] text-[#111111] text-sm font-semibold hover:bg-[#D4AF37] transition-colors cursor-pointer"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </button>
          </aside>
        </div>
      )}
    </main>
  );
};
