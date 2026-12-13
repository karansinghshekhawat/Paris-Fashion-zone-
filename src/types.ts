export type GarmentSize = 'S' | 'M' | 'L' | 'XL' | 'XXL';

export type GarmentType =
  | 'tshirt'
  | 'shirt'
  | 'jeans'
  | 'trousers'
  | 'shorts'
  | 'hoodie'
  | 'jacket'
  | 'kurta'
  | 'blazer';

export type OrderStatus =
  | 'Order Placed'
  | 'Order Confirmed'
  | 'Processing'
  | 'Packed'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned';

export type PaymentMethod =
  | 'QR Scanner (Online)'
  | 'UPI'
  | 'Cash on Delivery';

export type PaymentStatus =
  | 'Pending'
  | 'Paid'
  | 'Failed'
  | 'Refund Requested'
  | 'Refunded';

export interface ProductColorVariant {
  name: string;
  hex: string;
  imageUrl?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  discountPrice: number;
  sizes: GarmentSize[];
  colors: ProductColorVariant[];
  stockQuantity: number;
  categoryId: string;
  categoryName: string;
  brand: string;
  rating: number;
  reviewCount: number;
  sku: string;
  garmentType: GarmentType;
  isActive?: boolean;
  isNewArrival: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  productName?: string;
  userId: string;
  authorName: string;
  rating: number;
  title?: string;
  comment: string;
  isApproved?: boolean;
  createdAt: string | unknown;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  sku: string;
  price: number;
  discountPrice: number;
  size: GarmentSize;
  color: string;
  colorHex: string;
  imageKey?: string;
  garmentType?: GarmentType;
  quantity: number;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  mobile: string;
  role: 'customer' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Address {
  id: string;
  userId: string;
  fullName: string;
  mobile: string;
  houseNumber: string;
  street: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  isDefault?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number;
  usageLimit?: number;
  usedCount?: number;
  expiresAt: string;
  active: boolean;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  name: string;
  sku: string;
  price: number;
  discountPrice: number;
  size: GarmentSize;
  color: string;
  colorHex: string;
  imageKey?: string;
  garmentType?: GarmentType;
  quantity: number;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  timestamp: string;
  note?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  shippingAddress: {
    fullName: string;
    mobile: string;
    houseNumber: string;
    street: string;
    city: string;
    district: string;
    state: string;
    pinCode: string;
  };
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod | string;
  paymentStatus: PaymentStatus;
  transactionId?: string;
  paymentProofUrl?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  status: OrderStatus;
  statusHistory: StatusHistoryEntry[];
  refundReason?: string;
  returnIssueType?: string;
  returnPhotos?: string[];
  returnRequestedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreSettings {
  storeName: string;
  ownerName: string;
  logoUrl?: string;
  address: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  openingHours: string;
  googleMapsUrl: string;
  instagramHandle: string;
  bannerImageUrl?: string;
  heroHeadline: string;
  heroSubheading: string;
  promoBannerText: string;
  promoBannerActive: boolean;
  freeShippingThreshold: number;
  shippingCharge: number;
  updatedAt?: unknown;
}

export interface ContactMessage {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  subject?: string;
  message: string;
  userId?: string;
  status: 'new' | 'replied' | 'closed';
  createdAt?: unknown;
}

export type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'returns'
  | 'inventory'
  | 'customers'
  | 'payments'
  | 'coupons'
  | 'banners'
  | 'reviews'
  | 'reports'
  | 'settings';

export type PageRoute =
  | { name: 'home' }
  | { name: 'shop'; filter?: 'all' | 'new' | 'trending' | 'bestsellers' | 'offers' }
  | { name: 'category'; slug: string }
  | { name: 'product'; id: string }
  | { name: 'search'; query: string }
  | { name: 'cart' }
  | { name: 'wishlist' }
  | { name: 'auth'; mode?: 'login' | 'signup' | 'forgot'; redirectTo?: string }
  | { name: 'checkout'; initialStep?: number }
  | { name: 'order-confirmation'; orderId: string }
  | { name: 'order-tracking'; orderId?: string }
  | { name: 'account'; tab?: 'profile' | 'addresses' | 'orders' | 'wishlist' }
  | { name: 'contact' }
  | { name: 'about' }
  | { name: 'privacy' }
  | { name: 'returns' }
  | { name: 'admin'; tab?: AdminTab };
