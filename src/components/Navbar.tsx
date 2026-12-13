import React, { useState } from 'react';
import {
  Heart,
  MapPin,
  Menu,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BrandLogo } from './BrandLogo.tsx';

export const Navbar: React.FC = () => {
  const {
    route,
    navigate,
    user,
    isAdmin,
    cart,
    wishlistIds,
    storeSettings,
    categories,
  } = useStore();

  const [promoDismissed, setPromoDismissed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    navigate({ name: 'search', query: searchInput.trim() });
    setSearchOpen(false);
    setMobileMenuOpen(false);
  };

  return (
    <div className="sticky top-0 z-40">
      {/* Slim Store Info Bar (Owner Name, Phone & Address) */}
      {!promoDismissed && (
        <div className="bg-[#111111] text-[#FAF7F2] text-xs min-h-9 py-1.5 px-4 flex items-center justify-between gap-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] sm:text-xs">
            {storeSettings.promoBannerActive && storeSettings.promoBannerText ? (
              <span className="text-[#FAF7F2] font-medium">
                {storeSettings.promoBannerText}
              </span>
            ) : null}
            <span className="font-semibold text-[#D4AF37]">
              {storeSettings.ownerName}
            </span>
            <a
              href={`tel:+91${storeSettings.phone}`}
              className="inline-flex items-center gap-1 hover:text-[#D4AF37] transition-colors tabular-nums"
            >
              <Phone className="w-3 h-3 text-[#D4AF37]" />
              +91 {storeSettings.phone}
            </a>
            <span className="hidden md:inline-flex items-center gap-1 text-[#CFC9BE]">
              <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
              {storeSettings.address}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPromoDismissed(true)}
            aria-label="Dismiss announcement"
            className="p-1 text-[#FAF7F2]/70 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 3-Zone Top Bar */}
      <header className="bg-[#FAF7F2]/95 backdrop-blur-md border-b border-black/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Brand Wordmark + Mobile Drawer Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#111111] hover:bg-black/5 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'home' })}
              className="text-left flex items-center gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B68D40] rounded"
            >
              {storeSettings.logoUrl && (
                <img
                  src={storeSettings.logoUrl}
                  alt={storeSettings.storeName}
                  className="w-8 h-8 rounded-lg object-cover border border-black/15 shrink-0"
                />
              )}
              <BrandLogo variant="dark" size="sm" />
            </button>
          </div>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#3D3A34]"
          >
            <button
              type="button"
              onClick={() => navigate({ name: 'home' })}
              className={`whitespace-nowrap shrink-0 hover:text-[#111111] transition-colors cursor-pointer ${
                route.name === 'home' ? 'text-[#111111] underline underline-offset-8 decoration-[#B68D40] decoration-2' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'shop', filter: 'all' })}
              className={`whitespace-nowrap shrink-0 hover:text-[#111111] transition-colors cursor-pointer ${
                route.name === 'shop' || route.name === 'category'
                  ? 'text-[#111111] underline underline-offset-8 decoration-[#B68D40] decoration-2'
                  : ''
              }`}
            >
              Shop
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'shop', filter: 'new' })}
              className="whitespace-nowrap shrink-0 hover:text-[#111111] transition-colors cursor-pointer"
            >
              New Arrivals
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'order-tracking' })}
              className={`whitespace-nowrap shrink-0 hover:text-[#111111] transition-colors cursor-pointer ${
                route.name === 'order-tracking'
                  ? 'text-[#111111] underline underline-offset-8 decoration-[#B68D40] decoration-2'
                  : ''
              }`}
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'contact' })}
              className={`whitespace-nowrap shrink-0 hover:text-[#111111] transition-colors cursor-pointer ${
                route.name === 'contact'
                  ? 'text-[#111111] underline underline-offset-8 decoration-[#B68D40] decoration-2'
                  : ''
              }`}
            >
              Contact
            </button>
          </nav>

          {/* Zone 3: Search + Wishlist + Bag + Account/Admin */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search products"
              className="p-2 rounded-lg text-[#111111] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigate({ name: 'wishlist' })}
              aria-label="Wishlist"
              className="relative p-2 rounded-lg text-[#111111] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <Heart className="w-4 h-4" />
              {wishlistIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#B68D40] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate({ name: 'cart' })}
              aria-label="Shopping Bag"
              className="relative p-2 rounded-lg text-[#111111] hover:bg-black/5 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#111111] text-[#D4AF37] text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate({ name: 'admin', tab: 'overview' })}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#B68D40]/50 bg-[#EFE6D5]/70 text-[#111111] text-xs font-semibold hover:bg-[#B68D40] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                navigate(user ? { name: 'account', tab: 'profile' } : { name: 'auth', mode: 'login' })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] text-[#FAF7F2] text-xs font-medium hover:bg-[#2A2825] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {user ? (user.displayName?.split(' ')[0] || 'Account') : 'Sign In'}
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-black/8 bg-white px-4 sm:px-6 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto flex items-center gap-2">
              <Search className="w-4 h-4 text-[#6B665E] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search T-shirts, shirts, jeans, hoodies, kurtas, blazers..."
                className="flex-1 bg-transparent text-sm text-[#111111] placeholder:text-[#8A847A] focus:outline-none py-1.5"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#111111] text-[#FAF7F2] text-xs font-medium hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-1.5 text-[#6B665E] hover:text-[#111111] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-black/10 bg-[#FAF7F2] px-4 py-4 space-y-4 max-h-[75vh] overflow-y-auto">
            <div className="rounded-lg bg-white border border-black/10 p-3 text-xs space-y-1">
              <p className="font-semibold text-[#111111]">
                {storeSettings.storeName} · {storeSettings.ownerName}
              </p>
              <p className="text-[#55524C] flex items-center gap-1.5 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#8E6B29] shrink-0" />
                +91 {storeSettings.phone}
              </p>
              <p className="text-[#55524C] flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#8E6B29] shrink-0 mt-0.5" />
                <span>{storeSettings.address}</span>
              </p>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 bg-white border border-black/10 rounded-lg px-3 py-2">
              <Search className="w-4 h-4 text-[#6B665E]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search products..."
                className="flex-1 text-sm bg-transparent focus:outline-none"
              />
              <button type="submit" className="text-xs font-semibold text-[#8E6B29] cursor-pointer">
                Go
              </button>
            </form>

            <div className="grid grid-cols-2 gap-2 text-sm font-medium">
              <button
                type="button"
                onClick={() => { navigate({ name: 'home' }); setMobileMenuOpen(false); }}
                className="text-left px-3 py-2 rounded-lg bg-white border border-black/6"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => { navigate({ name: 'shop', filter: 'all' }); setMobileMenuOpen(false); }}
                className="text-left px-3 py-2 rounded-lg bg-white border border-black/6"
              >
                All Products
              </button>
              <button
                type="button"
                onClick={() => { navigate({ name: 'order-tracking' }); setMobileMenuOpen(false); }}
                className="text-left px-3 py-2 rounded-lg bg-white border border-black/6"
              >
                Track Order
              </button>
              <button
                type="button"
                onClick={() => { navigate({ name: 'contact' }); setMobileMenuOpen(false); }}
                className="text-left px-3 py-2 rounded-lg bg-white border border-black/6"
              >
                Contact Us
              </button>
              <button
                type="button"
                onClick={() => { navigate({ name: 'about' }); setMobileMenuOpen(false); }}
                className="text-left px-3 py-2 rounded-lg bg-white border border-black/6"
              >
                About Us
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => { navigate({ name: 'admin', tab: 'overview' }); setMobileMenuOpen(false); }}
                  className="text-left px-3 py-2 rounded-lg bg-[#111111] text-[#D4AF37]"
                >
                  Admin Panel
                </button>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-[#6B665E] mb-2">Shop by Category</p>
              <div className="flex flex-wrap gap-2">
                {categories.filter((c) => c.isActive).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      navigate({ name: 'category', slug: cat.slug });
                      setMobileMenuOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-black/8 text-xs font-medium text-[#111111]"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </header>
    </div>
  );
};
