import React from 'react';
import { MessageCircle, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Footer } from './components/Footer.tsx';
import { Navbar } from './components/Navbar.tsx';
import { StoreProvider, useStore } from './context/StoreContext.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { CartWishlistPage } from './pages/CartWishlistPage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { InfoPages } from './pages/InfoPages.tsx';
import { OrdersAccountPage } from './pages/OrdersAccountPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';

const StoreRouter: React.FC = () => {
  const { route, toasts, dismissToast, storeSettings } = useStore();

  const renderPage = () => {
    switch (route.name) {
      case 'home':
        return <HomePage />;
      case 'shop':
        return <CatalogPage mode="shop" initialFilter={route.filter || 'all'} />;
      case 'category':
        return <CatalogPage mode="category" categorySlug={route.slug} />;
      case 'search':
        return <CatalogPage mode="search" searchQuery={route.query} />;
      case 'product':
        return <ProductDetailPage productId={route.id} />;
      case 'cart':
        return <CartWishlistPage mode="cart" />;
      case 'wishlist':
        return <CartWishlistPage mode="wishlist" />;
      case 'auth':
        return <AuthPage initialMode={route.mode} />;
      case 'checkout':
        return <CheckoutPage />;
      case 'order-confirmation':
        return <OrdersAccountPage view="order-confirmation" orderId={route.orderId} />;
      case 'order-tracking':
        return <OrdersAccountPage view="order-tracking" orderId={route.orderId} />;
      case 'account':
        return <OrdersAccountPage view="account" accountTab={route.tab} />;
      case 'contact':
        return <InfoPages page="contact" />;
      case 'about':
        return <InfoPages page="about" />;
      case 'privacy':
        return <InfoPages page="privacy" />;
      case 'returns':
        return <InfoPages page="returns" />;
      case 'admin':
        return <AdminDashboard initialTab={route.tab} />;
      default:
        return <HomePage />;
    }
  };

  const whatsappQuickUrl = `https://wa.me/91${storeSettings.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
    'Hello PARIS THE FASHION ZONE, I have a question while shopping on your store.',
  )}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#111111]">
      <Navbar />
      <div className="flex-1">{renderPage()}</div>
      <Footer />

      {/* Floating WhatsApp Customer Concierge */}
      <a
        href={whatsappQuickUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#25D366] text-[#111111] font-semibold text-xs shadow-lg hover:scale-105 transition-transform"
      >
        <MessageCircle className="w-4 h-4" />
        <span className="hidden sm:inline">WhatsApp Shop</span>
      </a>

      {/* Toast Stack */}
      <div className="fixed bottom-5 left-5 z-50 space-y-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs font-medium shadow-lg border ${
              t.tone === 'error'
                ? 'bg-red-950 text-white border-red-700'
                : t.tone === 'success'
                  ? 'bg-[#111111] text-[#FAF7F2] border-[#B68D40]'
                  : 'bg-white text-[#111111] border-black/15'
            }`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss message"
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <StoreRouter />
      </StoreProvider>
    </ErrorBoundary>
  );
}
