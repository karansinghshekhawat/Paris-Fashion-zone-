import React, { useState } from 'react';
import { Heart, ShoppingBag, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types.ts';
import { GarmentVisual } from './GarmentVisual.tsx';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { navigate, addToCart, toggleWishlist, wishlistIds } = useStore();
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);

  const activeColor = product.colors[selectedColorIdx] || product.colors[0];
  const isWishlisted = wishlistIds.includes(product.id);
  const discountPct =
    product.price > product.discountPrice
      ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
      : 0;

  const defaultSize = product.sizes[Math.min(1, product.sizes.length - 1)] || 'M';

  return (
    <article className="perspective-card group flex flex-col">
      <div className="card-3d-inner flex flex-col h-full bg-white border border-black/8 rounded-xl overflow-hidden shadow-[0_6px_24px_-12px_rgba(17,17,17,0.12)] hover:shadow-[0_18px_36px_-14px_rgba(17,17,17,0.22)]">
        {/* Product Media */}
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F2ECE1]">
          <button
            type="button"
            onClick={() => navigate({ name: 'product', id: product.id })}
            className="w-full h-full text-left cursor-pointer block focus-visible:outline-2 focus-visible:outline-[#B68D40]"
            aria-label={`View ${product.name}`}
          >
            <GarmentVisual
              name={product.name}
              garmentType={product.garmentType}
              color={activeColor}
            />
          </button>

          {/* Wishlist Trigger */}
          <button
            type="button"
            onClick={() => void toggleWishlist(product.id)}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`absolute top-3 right-3 h-9 w-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shadow-sm ${
              isWishlisted
                ? 'bg-[#111111] text-[#D4AF37]'
                : 'bg-white/90 text-[#111111] hover:bg-[#111111] hover:text-white'
            }`}
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
          </button>

          {product.stockQuantity === 0 && (
            <div className="absolute inset-x-0 bottom-0 bg-[#111111]/85 text-[#FAF7F2] text-xs font-medium py-1.5 text-center">
              Out of Stock
            </div>
          )}
        </div>

        {/* Product Content */}
        <div className="p-4 flex flex-col flex-1 justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#6B665E]">
              <span className="truncate">{product.categoryName} · {product.brand}</span>
              <span className="inline-flex items-center gap-1 tabular-nums text-[#111111] font-medium shrink-0">
                <Star className="w-3.5 h-3.5 fill-[#B68D40] text-[#B68D40]" />
                {product.rating.toFixed(1)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate({ name: 'product', id: product.id })}
              className="mt-1.5 text-left w-full cursor-pointer"
            >
              <h3 className="text-[15px] font-semibold text-[#111111] leading-snug line-clamp-2 group-hover:text-[#8E6B29] transition-colors">
                {product.name}
              </h3>
            </button>

            {/* Color Swatches — clicking immediately changes product image */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" role="group" aria-label="Color options">
                {product.colors.map((c, idx) => {
                  const selected = idx === selectedColorIdx;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColorIdx(idx)}
                      title={c.name}
                      aria-label={`Select color ${c.name}`}
                      aria-pressed={selected}
                      className={`h-5 w-5 rounded-full border transition-transform cursor-pointer ${
                        selected
                          ? 'ring-2 ring-[#111111] ring-offset-2 scale-105 border-black/30'
                          : 'border-black/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
              <span className="text-xs text-[#6B665E] truncate max-w-[115px]">
                {activeColor.name}
              </span>
            </div>
          </div>

          {/* Price & Quick Add / Buy */}
          <div className="pt-3 border-t border-black/6 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-1.5 tabular-nums min-w-0">
              <span className="text-base font-bold text-[#111111]">
                ₹{product.discountPrice.toLocaleString('en-IN')}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="text-xs text-[#8A847A] line-through">
                    ₹{product.price.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[11px] font-semibold text-[#8E6B29] hidden sm:inline">
                    {discountPct}% off
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={product.stockQuantity <= 0}
                onClick={() => void addToCart(product, defaultSize, activeColor, 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-black/15 bg-white text-[#111111] text-xs font-medium hover:border-[#111111] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Add
              </button>
              <button
                type="button"
                disabled={product.stockQuantity <= 0}
                onClick={async () => {
                  await addToCart(product, defaultSize, activeColor, 1);
                  navigate({ name: 'checkout' });
                }}
                className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold hover:bg-[#B68D40] hover:text-[#111111] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buy
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
