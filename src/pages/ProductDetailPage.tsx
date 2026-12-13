import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { GarmentVisual } from '../components/GarmentVisual.tsx';
import { createProductReview, fetchProductReviews } from '../lib/storeService.ts';
import type { GarmentSize, Review } from '../types.ts';

interface ProductDetailPageProps {
  productId: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ productId }) => {
  const {
    products,
    navigate,
    addToCart,
    toggleWishlist,
    wishlistIds,
    user,
    userProfile,
    storeSettings,
    notify,
  } = useStore();

  const product = products.find((p) => p.id === productId) || products[0];

  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState<GarmentSize>('M');
  const [quantity, setQuantity] = useState(1);
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);

  const [reviews, setReviews] = useState<Review[]>([]);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setSelectedColorIdx(0);
    setActiveGalleryIdx(0);
    setQuantity(1);
    if (product?.sizes?.length) {
      setSelectedSize(product.sizes.includes('M') ? 'M' : product.sizes[0]);
    }
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    void fetchProductReviews(product.id).then(setReviews);
  }, [product?.id]);

  if (!product) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-16 text-center">
        <p className="text-lg font-medium">Product not found.</p>
      </main>
    );
  }

  const activeColor = product.colors[selectedColorIdx] || product.colors[0];
  const isWishlisted = wishlistIds.includes(product.id);
  const discountPct =
    product.price > product.discountPrice
      ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
      : 0;

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : product.rating;

  const handleBuyNow = async () => {
    await addToCart(product, selectedSize, activeColor, quantity);
    navigate({ name: 'checkout' });
  };

  const handleShare = async () => {
    const shareText = `Check out ${product.name} (${activeColor.name}) at PARIS THE FASHION ZONE — ₹${product.discountPrice.toLocaleString('en-IN')}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text: shareText, url: window.location.href });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} · ${window.location.href}`);
      notify('Product details copied to clipboard.', 'success');
    } catch {
      notify('Ready to share on WhatsApp.', 'info');
    }
  };

  const whatsappProductUrl = `https://wa.me/91${storeSettings.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
    `Hello PARIS THE FASHION ZONE, I am interested in "${product.name}" (SKU: ${product.sku}, Color: ${activeColor.name}, Size: ${selectedSize}). Is it available?`,
  )}`;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify('Please sign in to post a customer review.', 'info');
      navigate({ name: 'auth', mode: 'login' });
      return;
    }
    if (!user.emailVerified) {
      notify('Please verify your email address before submitting a review.', 'error');
      return;
    }
    if (!revComment.trim()) return;
    setSubmittingReview(true);
    try {
      const author = userProfile?.name || user.displayName || user.email?.split('@')[0] || 'Customer';
      await createProductReview(product.id, user.uid, author, revRating, revTitle, revComment);
      setRevTitle('');
      setRevComment('');
      const refreshed = await fetchProductReviews(product.id);
      setReviews(refreshed);
      notify('Thank you! Your review has been published.', 'success');
    } catch {
      notify('Could not submit review right now.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-14">
      <button
        type="button"
        onClick={() => navigate({ name: 'shop', filter: 'all' })}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#55524C] hover:text-[#111111] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Collection
      </button>

      {/* Main 2-Column Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Sticky Multi-Angle & Color-Synced Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-28 space-y-4">
          <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#F2ECE1] border border-black/8 shadow-sm">
            {activeGalleryIdx === 0 ? (
              <GarmentVisual
                name={product.name}
                garmentType={product.garmentType}
                color={activeColor}
              />
            ) : activeGalleryIdx === 1 ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-[#FAF7F2] to-[#EFE6D5] text-center space-y-4">
                <div
                  className="w-28 h-28 rounded-2xl shadow-lg border-4 border-white"
                  style={{ backgroundColor: activeColor.hex }}
                />
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#8E6B29] font-semibold">
                    Selected Color Swatch
                  </p>
                  <p className="font-display text-2xl font-semibold text-[#111111] mt-1">
                    {activeColor.name}
                  </p>
                  <p className="font-mono text-xs text-[#6B665E] mt-1">{activeColor.hex}</p>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col justify-between p-8 sm:p-10 bg-[#111111] text-[#FAF7F2]">
                <p className="text-xs uppercase tracking-[0.2em] text-[#D4AF37]">
                  PARIS ATELIER SPECIFICATION
                </p>
                <div className="space-y-3">
                  <h3 className="font-display text-3xl font-semibold">{product.name}</h3>
                  <p className="text-sm text-[#CFC9BE] leading-relaxed">{product.description}</p>
                </div>
                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
                  <div>
                    <span className="text-[#9E978B]">SKU</span>
                    <p className="font-mono text-white mt-0.5">{product.sku}</p>
                  </div>
                  <div>
                    <span className="text-[#9E978B]">Category</span>
                    <p className="text-white mt-0.5">{product.categoryName}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Thumbnails (including all color variants for quick switching!) */}
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
            {product.colors.map((col, idx) => (
              <button
                key={col.name}
                type="button"
                onClick={() => {
                  setSelectedColorIdx(idx);
                  setActiveGalleryIdx(0);
                }}
                className={`aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                  selectedColorIdx === idx && activeGalleryIdx === 0
                    ? 'border-[#111111] ring-2 ring-[#B68D40]/40'
                    : 'border-black/10 opacity-80 hover:opacity-100'
                }`}
                title={`View ${col.name}`}
              >
                <GarmentVisual
                  name={product.name}
                  garmentType={product.garmentType}
                  color={col}
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveGalleryIdx(1)}
              className={`aspect-[4/3] rounded-xl border-2 flex flex-col items-center justify-center p-2 bg-white cursor-pointer ${
                activeGalleryIdx === 1 ? 'border-[#111111]' : 'border-black/10'
              }`}
            >
              <span
                className="w-6 h-6 rounded-full border border-black/15"
                style={{ backgroundColor: activeColor.hex }}
              />
              <span className="text-[10px] font-medium mt-1 text-[#55524C]">Swatch</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveGalleryIdx(2)}
              className={`aspect-[4/3] rounded-xl border-2 flex flex-col items-center justify-center p-2 bg-[#111111] text-[#D4AF37] cursor-pointer ${
                activeGalleryIdx === 2 ? 'border-[#B68D40]' : 'border-transparent'
              }`}
            >
              <span className="text-[11px] font-semibold">Fabric</span>
              <span className="text-[10px] text-white/70">Spec</span>
            </button>
          </div>
        </div>

        {/* Right: Purchase Controls */}
        <div className="lg:col-span-6 bg-white border border-black/8 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2 border-b border-black/8 pb-5">
            <div className="flex items-center justify-between gap-3 text-xs text-[#6B665E]">
              <span>{product.categoryName} · {product.brand}</span>
              <span className="font-mono">SKU: {product.sku}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] leading-tight">
              {product.name}
            </h1>
            <div className="flex items-center gap-3 pt-1">
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#111111] tabular-nums">
                <Star className="w-4 h-4 fill-[#B68D40] text-[#B68D40]" />
                {avgRating.toFixed(1)}
              </span>
              <span className="text-xs text-[#6B665E] tabular-nums">
                {reviews.length + product.reviewCount} verified ratings
              </span>
              <span aria-hidden="true" className="text-[#C7C0B4]">·</span>
              <span
                className={`text-xs font-semibold ${
                  product.stockQuantity > 10
                    ? 'text-emerald-700'
                    : product.stockQuantity > 0
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                {product.stockQuantity > 10
                  ? `In Stock (${product.stockQuantity} units)`
                  : product.stockQuantity > 0
                    ? `Low Stock (${product.stockQuantity} left)`
                    : 'Out of Stock'}
              </span>
            </div>
          </div>

          {/* Pricing */}
          <div className="flex items-baseline gap-3 tabular-nums">
            <span className="text-3xl font-bold text-[#111111]">
              ₹{product.discountPrice.toLocaleString('en-IN')}
            </span>
            {discountPct > 0 && (
              <>
                <span className="text-lg text-[#8A847A] line-through">
                  ₹{product.price.toLocaleString('en-IN')}
                </span>
                <span className="text-sm font-semibold text-[#8E6B29]">
                  Save {discountPct}% (₹{(product.price - product.discountPrice).toLocaleString('en-IN')})
                </span>
              </>
            )}
          </div>

          {/* Color Selector (auto-switches garment image) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111111]">
                Color: <span className="text-[#8E6B29]">{activeColor.name}</span>
              </span>
              <span className="text-[#6B665E]">Click to preview color</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {product.colors.map((c, idx) => {
                const selected = idx === selectedColorIdx;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => {
                      setSelectedColorIdx(idx);
                      setActiveGalleryIdx(0);
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                      selected
                        ? 'border-[#111111] bg-[#FAF7F2] ring-1 ring-[#111111]'
                        : 'border-black/12 bg-white hover:border-black/30'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111111]">
                Select Size: <span className="text-[#8E6B29]">{selectedSize}</span>
              </span>
              <span className="text-[#6B665E]">Standard Tailored Fit</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`min-w-[48px] px-4 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    selectedSize === size
                      ? 'bg-[#111111] text-[#FAF7F2] border-[#111111]'
                      : 'bg-white text-[#111111] border-black/15 hover:border-[#111111]'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity Stepper & Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-4">
              <span className="text-xs font-semibold text-[#111111]">Quantity</span>
              <div className="inline-flex items-center border border-black/15 rounded-lg">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 hover:bg-black/5 cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-4 text-sm font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(Math.max(1, product.stockQuantity), q + 1))
                  }
                  className="p-2.5 hover:bg-black/5 cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={product.stockQuantity <= 0}
                onClick={() => void addToCart(product, selectedSize, activeColor, quantity)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#111111] text-[#FAF7F2] text-sm font-semibold hover:bg-[#2A2825] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart
              </button>
              <button
                type="button"
                disabled={product.stockQuantity <= 0}
                onClick={() => void handleBuyNow()}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#B68D40] text-[#111111] text-sm font-semibold hover:bg-[#D4AF37] disabled:opacity-40 transition-colors cursor-pointer"
              >
                Buy Now
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => void toggleWishlist(product.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  isWishlisted
                    ? 'border-[#111111] bg-[#111111] text-[#D4AF37]'
                    : 'border-black/12 text-[#111111] hover:bg-black/4'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
                {isWishlisted ? 'Wishlisted' : 'Wishlist'}
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-black/12 text-xs font-medium text-[#111111] hover:bg-black/4 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
              <a
                href={whatsappProductUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#25D366]/40 bg-[#25D366]/10 text-xs font-medium text-[#111111] hover:bg-[#25D366]/20"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#178A43]" />
                Ask Shop
              </a>
            </div>
          </div>

          {/* Description & Delivery Info */}
          <div className="space-y-4 pt-4 border-t border-black/8">
            <div>
              <h2 className="text-sm font-semibold text-[#111111] mb-1.5">Product Description</h2>
              <p className="text-sm text-[#55524C] leading-relaxed">{product.description}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAF7F2] rounded-xl p-4 text-xs text-[#3D3A34]">
              <div className="flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-[#B68D40] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#111111]">Fast Rajasthan &amp; Pan-India Dispatch</p>
                  <p className="mt-0.5">
                    Free shipping on orders above ₹{storeSettings.freeShippingThreshold.toLocaleString('en-IN')}.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#B68D40] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#111111]">Quality Guarantee</p>
                  <p className="mt-0.5">7-day size exchange &amp; easy refund policy.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section className="bg-white border border-black/8 rounded-2xl p-6 sm:p-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black/8 pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">
              Customer Feedback
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#111111] mt-1">
              Reviews &amp; Ratings
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 text-sm font-semibold tabular-nums">
            <Star className="w-5 h-5 fill-[#B68D40] text-[#B68D40]" />
            <span>{avgRating.toFixed(1)} out of 5</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <p className="text-sm text-[#6B665E]">
                Be the first customer to review this garment.
              </p>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="p-4 rounded-xl bg-[#FAF7F2] border border-black/6 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111111]">{rev.authorName}</span>
                    <span className="text-xs text-[#8A847A] tabular-nums">
                      {typeof rev.createdAt === 'string' ? rev.createdAt : 'Verified'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[#B68D40]">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                    ))}
                    {rev.title && (
                      <span className="ml-2 text-xs font-semibold text-[#111111]">{rev.title}</span>
                    )}
                  </div>
                  <p className="text-sm text-[#3D3A34]">{rev.comment}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleReviewSubmit} className="lg:col-span-5 bg-[#FAF7F2] rounded-xl p-5 border border-black/8 space-y-4">
            <h3 className="text-base font-semibold text-[#111111]">Write a Review</h3>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#55524C]">Your Rating</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRevRating(star)}
                    className="p-1 cursor-pointer"
                    aria-label={`Rate ${star} stars`}
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= revRating ? 'fill-[#B68D40] text-[#B68D40]' : 'text-[#C7C0B4]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#55524C]">Headline</label>
              <input
                type="text"
                value={revTitle}
                onChange={(e) => setRevTitle(e.target.value)}
                placeholder="e.g. Great fit and fabric quality"
                className="w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#B68D40]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#55524C]">Review</label>
              <textarea
                rows={3}
                required
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share your experience with sizing, fabric, and delivery..."
                className="w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#B68D40]"
              />
            </div>

            <button
              type="submit"
              disabled={submittingReview}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#111111] text-[#FAF7F2] text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {submittingReview ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
};
