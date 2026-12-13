import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import type { GarmentSize } from '../types.ts';

interface CatalogPageProps {
  mode: 'shop' | 'category' | 'search';
  initialFilter?: 'all' | 'new' | 'trending' | 'bestsellers' | 'offers';
  categorySlug?: string;
  searchQuery?: string;
}

const ALL_SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL', 'XXL'];

export const CatalogPage: React.FC<CatalogPageProps> = ({
  mode,
  initialFilter = 'all',
  categorySlug,
  searchQuery = '',
}) => {
  const { categories, products, navigate } = useStore();

  const [selectedSlug, setSelectedSlug] = useState<string>(categorySlug || 'all');
  const [selectedSize, setSelectedSize] = useState<GarmentSize | 'ALL'>('ALL');
  const [maxPrice, setMaxPrice] = useState<number>(7000);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>('featured');
  const [localQuery, setLocalQuery] = useState<string>(searchQuery);
  const [filterMode, setFilterMode] = useState<typeof initialFilter>(initialFilter);

  React.useEffect(() => {
    setSelectedSlug(categorySlug || 'all');
  }, [categorySlug]);

  React.useEffect(() => {
    setFilterMode(initialFilter);
  }, [initialFilter]);

  React.useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  const activeCategoryObj = categories.find((c) => c.slug === selectedSlug);

  const filteredProducts = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (p.isActive === false) return false;
      if (selectedSlug !== 'all') {
        if (selectedSlug === 'new-arrivals') {
          if (!p.isNewArrival && p.categoryId !== 'cat-new-arrivals') return false;
        } else if (
          p.categoryName.toLowerCase().replace(/\s+/g, '-') !== selectedSlug &&
          p.categoryId !== activeCategoryObj?.id
        ) {
          return false;
        }
      }

      if (filterMode === 'new' && !p.isNewArrival) return false;
      if (filterMode === 'trending' && !p.isTrending) return false;
      if (filterMode === 'bestsellers' && !p.isBestSeller) return false;
      if (filterMode === 'offers' && p.price <= p.discountPrice) return false;

      if (selectedSize !== 'ALL' && !p.sizes.includes(selectedSize)) return false;
      if (p.discountPrice > maxPrice) return false;

      if (q) {
        const hay = `${p.name} ${p.description} ${p.categoryName} ${p.brand} ${p.sku} ${p.colors
          .map((c) => c.name)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.discountPrice - b.discountPrice);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.discountPrice - a.discountPrice);
    }
    if (sortBy === 'rating') {
      return [...list].sort((a, b) => b.rating - a.rating);
    }
    return list;
  }, [activeCategoryObj?.id, filterMode, localQuery, maxPrice, products, selectedSize, selectedSlug, sortBy]);

  const heading =
    mode === 'search' && localQuery
      ? `Search results for "${localQuery}"`
      : activeCategoryObj
        ? activeCategoryObj.name
        : filterMode === 'new'
          ? 'New Arrivals'
          : filterMode === 'trending'
            ? 'Trending Now'
            : filterMode === 'bestsellers'
              ? 'Best Sellers'
              : filterMode === 'offers'
                ? 'Special Offers'
                : 'All Boys\' & Men\'s Clothing';

  const resetFilters = () => {
    setSelectedSlug('all');
    setSelectedSize('ALL');
    setMaxPrice(7000);
    setSortBy('featured');
    setLocalQuery('');
    setFilterMode('all');
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-black/8 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">
            PARIS THE FASHION ZONE
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#111111] mt-1">
            {heading}
          </h1>
          <p className="text-sm text-[#6B665E] mt-1 tabular-nums">
            Showing {filteredProducts.length} {filteredProducts.length === 1 ? 'garment' : 'garments'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-black/12 rounded-lg px-3 py-2 w-full sm:w-64">
            <Search className="w-4 h-4 text-[#6B665E] shrink-0" />
            <input
              type="text"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Filter by style, color, SKU..."
              className="flex-1 text-sm bg-transparent focus:outline-none"
            />
            {localQuery && (
              <button
                type="button"
                onClick={() => setLocalQuery('')}
                className="text-[#6B665E] hover:text-[#111111] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="bg-white border border-black/12 rounded-lg px-3 py-2 text-sm text-[#111111] focus:outline-none focus:border-[#B68D40]"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => {
            setSelectedSlug('all');
            setFilterMode('all');
            navigate({ name: 'shop', filter: 'all' });
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            selectedSlug === 'all' && filterMode === 'all'
              ? 'bg-[#111111] text-[#FAF7F2]'
              : 'bg-white border border-black/10 text-[#3D3A34] hover:border-[#B68D40]'
          }`}
        >
          All Categories
        </button>
        {categories
          .filter((c) => c.isActive)
          .map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedSlug(cat.slug);
                setFilterMode('all');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedSlug === cat.slug
                  ? 'bg-[#111111] text-[#FAF7F2]'
                  : 'bg-white border border-black/10 text-[#3D3A34] hover:border-[#B68D40]'
              }`}
            >
              {cat.name}
            </button>
          ))}
      </div>

      {/* Main Content Split: Sidebar Filters + Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 bg-white border border-black/8 rounded-xl p-5 space-y-6">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#111111]">
              <SlidersHorizontal className="w-4 h-4 text-[#B68D40]" />
              Refine Results
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-[#8E6B29] hover:underline cursor-pointer"
            >
              Reset
            </button>
          </div>

          {/* Size Filter */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#55524C]">Size</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedSize('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  selectedSize === 'ALL'
                    ? 'bg-[#111111] text-white'
                    : 'bg-[#FAF7F2] border border-black/10 text-[#111111]'
                }`}
              >
                All
              </button>
              {ALL_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSelectedSize(sz)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    selectedSize === sz
                      ? 'bg-[#111111] text-white'
                      : 'bg-[#FAF7F2] border border-black/10 text-[#111111]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Price Filter */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#55524C]">Max Price</span>
              <span className="font-mono font-semibold text-[#111111] tabular-nums">
                ₹{maxPrice.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              type="range"
              min={500}
              max={7000}
              step={250}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#B68D40]"
            />
          </div>

          {/* Collection Quick Filter */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#55524C]">Collection Edit</p>
            <div className="space-y-1">
              {[
                { id: 'all', label: 'All Pieces' },
                { id: 'new', label: 'New Arrivals' },
                { id: 'trending', label: 'Trending Now' },
                { id: 'bestsellers', label: 'Best Sellers' },
                { id: 'offers', label: 'Special Offers' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterMode(opt.id as typeof filterMode)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    filterMode === opt.id
                      ? 'bg-[#EFE6D5] text-[#111111] font-semibold'
                      : 'text-[#55524C] hover:bg-[#FAF7F2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <section className="lg:col-span-9">
          {filteredProducts.length === 0 ? (
            <div className="bg-white border border-black/8 rounded-xl p-12 text-center space-y-4">
              <p className="font-display text-2xl font-semibold text-[#111111]">
                No matching garments found
              </p>
              <p className="text-sm text-[#6B665E]">
                Try clearing your size, price, or search filters to explore our full wardrobe.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-5 py-2.5 rounded-lg bg-[#111111] text-white text-sm font-medium cursor-pointer"
              >
                Show All Products
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};
