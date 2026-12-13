import React from 'react';
import { MapPin, MessageCircle, Phone, Clock, Instagram } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { BrandLogo } from './BrandLogo.tsx';

export const Footer: React.FC = () => {
  const { navigate, storeSettings, categories, isAdmin } = useStore();

  const whatsappLink = `https://wa.me/91${(storeSettings.whatsapp || storeSettings.phone).replace(/\D/g, '')}?text=${encodeURIComponent(
    'Hello PARIS THE FASHION ZONE, I would like to inquire about your latest collection.',
  )}`;

  return (
    <footer className="bg-[#111111] text-[#FAF7F2] border-t border-white/10 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        {/* Brand & Store Owner */}
        <div className="space-y-4">
          <BrandLogo variant="light" size="sm" />
          <p className="text-sm text-[#CFC9BE] leading-relaxed">
            Curated boys&apos; and young men&apos;s fashion blending modern international silhouettes with Rajasthani hospitality.
          </p>
          <div className="text-xs text-[#9E978B] space-y-1">
            <p>Owner: <span className="text-[#FAF7F2]">{storeSettings.ownerName}</span></p>
            <p>Instagram: <span className="text-[#D4AF37]">{storeSettings.instagramHandle}</span></p>
          </div>
        </div>

        {/* Categories */}
        <div>
          <h3 className="text-sm font-semibold text-[#D4AF37] mb-4">Collections</h3>
          <ul className="space-y-2 text-sm text-[#CFC9BE]">
            {categories.filter((c) => c.isActive).slice(0, 7).map((cat) => (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => navigate({ name: 'category', slug: cat.slug })}
                  className="hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  {cat.name}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Customer Care & Policies */}
        <div>
          <h3 className="text-sm font-semibold text-[#D4AF37] mb-4">Customer Care</h3>
          <ul className="space-y-2 text-sm text-[#CFC9BE]">
            <li>
              <button type="button" onClick={() => navigate({ name: 'account', tab: 'profile' })} className="hover:text-[#D4AF37] transition-colors cursor-pointer">
                My Account
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate({ name: 'order-tracking' })} className="hover:text-[#D4AF37] transition-colors cursor-pointer">
                Track Order
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate({ name: 'about' })} className="hover:text-[#D4AF37] transition-colors cursor-pointer">
                About Us
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate({ name: 'contact' })} className="hover:text-[#D4AF37] transition-colors cursor-pointer">
                Contact Us
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate({ name: 'privacy' })} className="hover:text-[#D4AF37] transition-colors cursor-pointer">
                Privacy Policy
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate({ name: 'returns' })} className="hover:text-[#D4AF37] transition-colors cursor-pointer">
                Return &amp; Refund Policy
              </button>
            </li>
            {isAdmin && (
              <li>
                <button type="button" onClick={() => navigate({ name: 'admin', tab: 'overview' })} className="text-[#D4AF37] hover:underline cursor-pointer">
                  Admin Dashboard
                </button>
              </li>
            )}
          </ul>
        </div>

        {/* Visit Flagship Store */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-[#D4AF37] mb-4">Flagship Boutique</h3>
          <p className="text-sm text-[#CFC9BE] flex items-start gap-2">
            <MapPin className="w-4 h-4 text-[#B68D40] shrink-0 mt-0.5" />
            <span>{storeSettings.address}</span>
          </p>
          <p className="text-sm text-[#CFC9BE] flex items-center gap-2 tabular-nums">
            <Phone className="w-4 h-4 text-[#B68D40] shrink-0" />
            <a href={`tel:+91${storeSettings.phone}`} className="hover:text-white">
              +91 {storeSettings.phone}
            </a>
          </p>
          <p className="text-sm text-[#CFC9BE] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#B68D40] shrink-0" />
            <span>{storeSettings.openingHours}</span>
          </p>
          <div className="pt-2 flex flex-wrap gap-2">
            <a
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366]/15 text-[#6EE798] border border-[#25D366]/30 text-xs font-medium hover:bg-[#25D366]/25 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
            <a
              href={storeSettings.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              Maps
            </a>
            <a
              href={`https://instagram.com/${storeSettings.instagramHandle.replace('@', '')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-medium hover:bg-white/20 transition-colors"
            >
              <Instagram className="w-3.5 h-3.5" />
              Instagram
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 px-4 sm:px-6 text-xs text-[#9E978B]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© {new Date().getFullYear()} {storeSettings.storeName}. All rights reserved.</p>
          <p>Shri Madhopur, Sikar, Rajasthan · Payments via QR Scanner, Free UPI &amp; Cash on Delivery</p>
        </div>
      </div>
    </footer>
  );
};
