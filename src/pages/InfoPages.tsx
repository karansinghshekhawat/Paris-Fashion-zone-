import React, { useState } from 'react';
import { Clock, Instagram, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { submitContactMessage } from '../lib/storeService.ts';

interface InfoPagesProps {
  page: 'contact' | 'about' | 'privacy' | 'returns';
}

export const InfoPages: React.FC<InfoPagesProps> = ({ page }) => {
  const { storeSettings, user, notify, navigate } = useStore();
  const [form, setForm] = useState({
    name: user?.displayName || '',
    mobile: '',
    email: user?.email || '',
    subject: '',
    message: '',
  });
  const [sending, setSending] = useState(false);

  const whatsappUrl = `https://wa.me/91${storeSettings.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
    'Hello Riki Sharma / PARIS THE FASHION ZONE, I would like to connect regarding your store.',
  )}`;

  if (page === 'contact') {
    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setSending(true);
      try {
        await submitContactMessage({
          name: form.name,
          mobile: form.mobile,
          email: form.email,
          subject: form.subject,
          message: form.message,
          userId: user?.uid,
        });
        setForm({ ...form, subject: '', message: '' });
        notify('Message sent to Riki Sharma & team! We will reply shortly.', 'success');
      } catch {
        notify('Could not send message. Please call or WhatsApp us directly.', 'error');
      } finally {
        setSending(false);
      }
    };

    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <div className="border-b border-black/8 pb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">
            Connect With Us
          </p>
          <h1 className="font-display text-4xl font-semibold text-[#111111] mt-1">
            Contact {storeSettings.storeName}
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Store Info Card */}
          <div className="lg:col-span-5 bg-[#111111] text-[#FAF7F2] rounded-2xl p-7 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#D4AF37]">
                {storeSettings.storeName}
              </h2>
              <p className="text-sm text-[#CFC9BE] mt-1">
                Owner: <strong className="text-white">{storeSettings.ownerName}</strong>
              </p>
            </div>

            <div className="space-y-3 text-sm text-[#D8D2C6]">
              <p className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0 mt-1" />
                <span>{storeSettings.address}</span>
              </p>
              <p className="flex items-center gap-3 tabular-nums">
                <Phone className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>+91 {storeSettings.phone}</span>
              </p>
              <p className="flex items-center gap-3">
                <Clock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>{storeSettings.openingHours}</span>
              </p>
              <p className="flex items-center gap-3">
                <Instagram className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>{storeSettings.instagramHandle}</span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
              <a
                href={`tel:+91${storeSettings.phone}`}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#B68D40] text-[#111111] text-xs font-semibold hover:bg-[#D4AF37]"
              >
                <Phone className="w-3.5 h-3.5" />
                Call Now
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#25D366] text-[#111111] text-xs font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
              <a
                href={storeSettings.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-white/10 text-white text-xs font-semibold hover:bg-white/20"
              >
                <MapPin className="w-3.5 h-3.5" />
                Maps
              </a>
            </div>
          </div>

          {/* Contact Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-black/8 rounded-2xl p-7 sm:p-8 space-y-4"
          >
            <h2 className="font-display text-2xl font-semibold text-[#111111]">
              Send Us a Message
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#55524C]">Your Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#55524C]">Mobile Number</label>
                <input
                  type="tel"
                  required
                  minLength={8}
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#55524C]">Email (Optional)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#55524C]">Subject</label>
                <input
                  type="text"
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Sizing, bulk order, or pickup"
                  className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#55524C]">Message</label>
              <textarea
                rows={4}
                required
                minLength={4}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                placeholder="How can our boutique assist you?"
                className="w-full rounded-lg border border-black/15 px-3 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold hover:bg-[#B68D40] hover:text-[#111111] transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (page === 'about') {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">Our Story</p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#111111]">
          About {storeSettings.storeName}
        </h1>
        <div className="bg-white border border-black/8 rounded-2xl p-8 space-y-4 text-sm text-[#3D3A34] leading-relaxed">
          <p>
            Founded by <strong>{storeSettings.ownerName}</strong> in Shri Madhopur, Sikar,{' '}
            <strong>{storeSettings.storeName}</strong> brings international boys&apos; and young men&apos;s fashion directly to Rajasthan and shoppers nationwide.
          </p>
          <p>
            From 260 GSM Supima crew-neck tees and tailored Oxford shirts to structured varsity bombers and celebratory silk-cotton kurtas, every garment is handpicked for fabric longevity, crisp silhouette, and effortless comfort.
          </p>
          <p>
            Visit our flagship retail space at {storeSettings.address} ({storeSettings.openingHours}) or shop online with live order tracking, QR Scanner, Free UPI, and Cash on Delivery.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate({ name: 'shop', filter: 'all' })}
              className="px-6 py-3 rounded-lg bg-[#111111] text-white text-sm font-semibold cursor-pointer"
            >
              Explore Our Collection
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (page === 'privacy') {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">Legal</p>
        <h1 className="font-display text-4xl font-semibold text-[#111111]">Privacy Policy</h1>
        <div className="bg-white border border-black/8 rounded-2xl p-8 space-y-4 text-sm text-[#3D3A34] leading-relaxed">
          <p>
            <strong>{storeSettings.storeName}</strong> respects your privacy and safeguards every personal detail shared during registration, checkout, and support inquiries.
          </p>
          <p>
            Your name, phone number, email address, and delivery address are stored securely and isolated per account so only you and authorized store fulfillment administrators can access your order records.
          </p>
          <p>
            Online QR Scanner &amp; UPI payments are verified securely on our backend servers. We never store your UPI PINs on our servers.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#8E6B29]">Policies</p>
      <h1 className="font-display text-4xl font-semibold text-[#111111]">
        Return &amp; Refund Policy
      </h1>
      <div className="bg-white border border-black/8 rounded-2xl p-8 space-y-4 text-sm text-[#3D3A34] leading-relaxed">
        <p>
          We offer a hassle-free <strong>7-day return and size exchange</strong> window from the date of delivery for unworn garments with original tags intact.
        </p>
        <p>
          Orders can be cancelled directly from the Track Order page prior to shipment. Once delivered, you may request a return or refund from your Order Tracking page or contact us at +91 {storeSettings.phone}.
        </p>
        <p>
          Approved refunds for online payments are credited back to the original UPI/Card source within 5–7 business days.
        </p>
      </div>
    </main>
  );
};
