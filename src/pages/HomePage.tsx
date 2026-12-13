import React, { useMemo, useState } from 'react';
import { ArrowRight, MapPin, MessageCircle, Phone, Search } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { ProductCard } from '../components/ProductCard.tsx';

export const HomePage: React.FC = () => {
  const { navigate, storeSettings, categories, products } = useStore();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchText, setSearchText] = useState('');

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories],
  );

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products],
  );

  const visibleProducts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) {
        return false;
      }
      if (q) {
        const hay = `${p.name} ${p.categoryName} ${p.brand} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeProducts, selectedCategory, searchText]);

  const whatsappDigits = (storeSettings.whatsapp || storeSettings.phone).replace(/\D/g, '');
  const whatsappStoreUrl = `https://wa.me/91${whatsappDigits}?text=${encodeURIComponent(
    'Hello PARIS THE FASHION ZONE, I want to enquire about your clothing collection.',
  )}`;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Live Admin-Controlled Promo & Hero Banner */}
      {storeSettings.bannerImageUrl && (
        <section className="relative overflow-hidden rounded-2xl border border-black/10 bg-[#111111] text-[#FAF7F2]">
          <img
            src={storeSettings.bannerImageUrl}
            alt={storeSettings.heroHeadline}
            className="w-full h-56 sm:h-72 object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#111111]/90 via-[#111111]/60 to-transparent flex flex-col justify-center p-6 sm:p-10 max-w-2xl space-y-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              {storeSettings.storeName}
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-semibold text-white leading-tight">
              {storeSettings.heroHeadline}
            </h2>
            <p className="text-xs sm:text-sm text-[#CFC9BE]">
              {storeSettings.heroSubheading}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => navigate({ name: 'shop', filter: 'all' })}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#111111] text-xs font-semibold hover:bg-[#B68D40] transition-colors cursor-pointer"
              >
                Explore Collection
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Clean Store Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#111111]">
            {storeSettings.heroHeadline || storeSettings.storeName}
          </h1>
          <p className="text-sm text-[#55524C] mt-1">
            {storeSettings.heroSubheading || "Boys' & Young Men's Clothing · QR Scanner, Free UPI & Cash on Delivery"}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B665E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search shirts, jeans, hoodies..."
              className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-lg border border-black/15 bg-white text-sm focus:outline-none focus:border-[#B68D40]"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate({ name: 'shop', filter: 'all' })}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] text-[#FAF7F2] text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            All Products
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#111111] text-[#FAF7F2]'
              : 'bg-white border border-black/12 text-[#3D3A34] hover:border-[#111111]'
          }`}
        >
          All ({activeProducts.length})
        </button>
        {activeCategories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === cat.id
                ? 'bg-[#111111] text-[#FAF7F2]'
                : 'bg-white border border-black/12 text-[#3D3A34] hover:border-[#111111]'
            }`}
          >
            {cat.imageUrl && (
              <img
                src={cat.imageUrl}
                alt=""
                className="w-4 h-4 rounded object-cover shrink-0"
              />
            )}
            <span>{cat.name}</span>
          </button>
        ))}
      </div>

      {/* Product Grid */}
      {visibleProducts.length === 0 ? (
        <div className="bg-white border border-black/8 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#55524C]">No matching products found.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchText('');
            }}
            className="px-4 py-2 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
          >
            Show All Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* Compact Store Contact Bar */}
      <div className="bg-white border border-black/10 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-sm">
        <div className="space-y-1">
          <p className="font-semibold text-[#111111]">
            {storeSettings.storeName} · {storeSettings.ownerName}
          </p>
          <p className="text-xs text-[#55524C] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#8E6B29] shrink-0" />
            <span>{storeSettings.address}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={`tel:+91${storeSettings.phone}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-black/15 text-xs font-semibold text-[#111111] hover:bg-black/5"
          >
            <Phone className="w-3.5 h-3.5" />
            +91 {storeSettings.phone}
          </a>
          <a
            href={whatsappStoreUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#25D366] text-[#111111] text-xs font-semibold hover:opacity-90"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </a>
        </div>
      </div>
    </main>
  );
};
