import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_SETTINGS,
} from '../data/storeDefaults.ts';
import type {
  Address,
  CartItem,
  Category,
  ContactMessage,
  Coupon,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductColorVariant,
  Review,
  StoreSettings,
  UserProfile,
} from '../types.ts';
import { ADMIN_BOOTSTRAP_EMAIL } from './firebase.ts';
import { supabase } from './supabase.ts';

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export async function sbFetchStoreSettings(): Promise<StoreSettings> {
  if (!supabase) return DEFAULT_STORE_SETTINGS;
  const { data, error } = await supabase
    .from('store_settings')
    .select('*')
    .eq('id', 'main')
    .maybeSingle();
  if (error || !data) return DEFAULT_STORE_SETTINGS;
  return {
    storeName: data.store_name || DEFAULT_STORE_SETTINGS.storeName,
    ownerName: data.owner_name || DEFAULT_STORE_SETTINGS.ownerName,
    logoUrl: data.logo_url || '',
    address: data.address || DEFAULT_STORE_SETTINGS.address,
    phone: data.phone || DEFAULT_STORE_SETTINGS.phone,
    whatsapp: data.whatsapp || data.phone || DEFAULT_STORE_SETTINGS.phone,
    email: data.email || DEFAULT_STORE_SETTINGS.email,
    openingHours: data.opening_hours || DEFAULT_STORE_SETTINGS.openingHours,
    googleMapsUrl: data.google_maps_url || '',
    instagramHandle: data.instagram_handle || '',
    bannerImageUrl: data.banner_image_url || '',
    heroHeadline: data.hero_headline || DEFAULT_STORE_SETTINGS.heroHeadline,
    heroSubheading: data.hero_subheading || DEFAULT_STORE_SETTINGS.heroSubheading,
    promoBannerText: data.promo_banner_text || '',
    promoBannerActive: Boolean(data.promo_banner_active),
    freeShippingThreshold: Number(data.free_shipping_threshold ?? 1499),
    shippingCharge: Number(data.shipping_charge ?? 79),
  };
}

export async function sbFetchCategories(): Promise<{ items: Category[]; fromDb: boolean }> {
  if (!supabase) return { items: DEFAULT_CATEGORIES, fromDb: false };
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('display_order', { ascending: true });
  if (error || !data || data.length === 0) {
    return { items: DEFAULT_CATEGORIES, fromDb: false };
  }
  return {
    fromDb: true,
    items: data.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      description: row.description || '',
      imageUrl: row.image_url || '',
      displayOrder: row.display_order,
      isActive: Boolean(row.is_active),
    })),
  };
}

export async function sbFetchProducts(): Promise<{ items: Product[]; fromDb: boolean }> {
  if (!supabase) return { items: [], fromDb: false };
  const { data: prods, error } = await supabase.from('products').select('*');
  if (error || !prods || prods.length === 0) {
    return { items: [], fromDb: false };
  }
  const { data: imgs } = await supabase
    .from('product_images')
    .select('*')
    .order('sort_order', { ascending: true });

  const imgByProduct = new Map<string, ProductColorVariant[]>();
  (imgs || []).forEach((im) => {
    const arr = imgByProduct.get(im.product_id) || [];
    arr.push({
      name: im.color_name,
      hex: im.color_hex,
      ...(im.image_url ? { imageUrl: im.image_url } : {}),
    });
    imgByProduct.set(im.product_id, arr);
  });

  return {
    fromDb: true,
    items: prods.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description,
      price: Number(p.price),
      discountPrice: Number(p.discount_price),
      sizes: (p.sizes || ['S', 'M', 'L', 'XL', 'XXL']) as Product['sizes'],
      colors: imgByProduct.get(p.id) || [{ name: 'Black', hex: '#141414' }],
      stockQuantity: Number(p.stock_quantity),
      categoryId: p.category_id || '',
      categoryName: p.category_name,
      brand: p.brand || 'PARIS ATELIER',
      rating: Number(p.rating ?? 4.8),
      reviewCount: Number(p.review_count ?? 0),
      sku: p.sku,
      garmentType: p.garment_type as Product['garmentType'],
      isActive: p.is_active !== false,
      isNewArrival: Boolean(p.is_new_arrival),
      isTrending: Boolean(p.is_trending),
      isBestSeller: Boolean(p.is_best_seller),
      isFeatured: Boolean(p.is_featured),
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    })),
  };
}

export async function sbFetchCoupons(): Promise<{ items: Coupon[]; fromDb: boolean }> {
  if (!supabase) return { items: [], fromDb: false };
  const { data, error } = await supabase.from('coupons').select('*');
  if (error || !data || data.length === 0) {
    return { items: [], fromDb: false };
  }
  return {
    fromDb: true,
    items: data.map((c) => ({
      id: c.id,
      code: c.code,
      discountType: c.discount_type,
      discountValue: Number(c.discount_value),
      minOrderValue: Number(c.min_order_value),
      maxDiscount: Number(c.max_discount || 0),
      usageLimit: Number(c.usage_limit || 0),
      usedCount: Number(c.used_count || 0),
      expiresAt: c.expires_at,
      active: Boolean(c.active),
      description: c.description || '',
    })),
  };
}

export async function sbFetchProductReviews(productId: string): Promise<Review[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('reviews')
    .select('*')
    .eq('product_id', productId)
    .order('created_at', { ascending: false });
  return (data || [])
    .filter((r) => r.is_approved !== false)
    .map((r) => ({
      id: r.id,
      productId: r.product_id,
      userId: r.user_id,
      authorName: r.author_name,
      rating: Number(r.rating),
      title: r.title || '',
      comment: r.comment,
      isApproved: r.is_approved !== false,
      createdAt: String(r.created_at).slice(0, 10),
    }));
}

export async function sbCreateProductReview(
  productId: string,
  userId: string,
  authorName: string,
  rating: number,
  title: string,
  comment: string,
): Promise<void> {
  if (!supabase) return;
  const payload = {
    id: makeSafeId('rev'),
    product_id: productId,
    user_id: userId,
    author_name: authorName.slice(0, 80),
    rating: Math.max(1, Math.min(5, Math.round(rating))),
    title: title.trim().slice(0, 120),
    comment: comment.trim().slice(0, 1000),
  };
  let { error } = await supabase.from('reviews').insert({ ...payload, is_approved: true });
  if (error) {
    const retry = await supabase.from('reviews').insert(payload);
    error = retry.error;
  }
  if (error) throw new Error(error.message);
}

export async function sbEnsureUserProfile(
  uid: string,
  email: string,
  displayName: string,
): Promise<{ profile: UserProfile; isAdmin: boolean }> {
  const isBootstrapAdmin = email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
  if (!supabase) {
    return {
      profile: { uid, name: displayName, email, mobile: '', role: isBootstrapAdmin ? 'admin' : 'customer' },
      isAdmin: isBootstrapAdmin,
    };
  }
  const { data } = await supabase.from('users').select('*').eq('id', uid).maybeSingle();
  if (data) {
    const isAdmin = data.role === 'admin' || isBootstrapAdmin;
    return {
      profile: {
        uid: data.id,
        name: data.name,
        email: data.email,
        mobile: data.mobile || '',
        role: isAdmin ? 'admin' : 'customer',
      },
      isAdmin,
    };
  }
  const role = isBootstrapAdmin ? 'admin' : 'customer';
  const fallback: UserProfile = {
    uid,
    name: displayName || email.split('@')[0] || 'Customer',
    email,
    mobile: '',
    role,
  };
  await supabase.from('users').upsert({
    id: uid,
    name: fallback.name,
    email,
    mobile: '',
    role,
  });
  return { profile: fallback, isAdmin: role === 'admin' };
}

export async function sbUpdateUserProfile(
  uid: string,
  updates: { name: string; mobile: string; email: string },
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('users')
    .update({
      name: updates.name.trim(),
      mobile: updates.mobile.trim(),
      email: updates.email.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', uid);
  if (error) throw new Error(error.message);
}

export async function sbListAddresses(uid: string): Promise<Address[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('addresses')
    .select('*')
    .eq('user_id', uid);
  if (error || !data) return [];
  return data.map((a) => ({
    id: a.id,
    userId: a.user_id,
    fullName: a.full_name,
    mobile: a.mobile,
    houseNumber: a.house_number,
    street: a.street,
    city: a.city,
    district: a.district,
    state: a.state,
    pinCode: a.pin_code,
    isDefault: Boolean(a.is_default),
  }));
}

export async function sbSaveAddress(
  uid: string,
  addr: Omit<Address, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Address> {
  if (!supabase) throw new Error('Supabase not configured');
  const id = existingId || makeSafeId('addr');
  const { error } = await supabase.from('addresses').upsert({
    id,
    user_id: uid,
    full_name: addr.fullName,
    mobile: addr.mobile,
    house_number: addr.houseNumber,
    street: addr.street,
    city: addr.city,
    district: addr.district,
    state: addr.state,
    pin_code: addr.pinCode,
    is_default: Boolean(addr.isDefault),
  });
  if (error) throw new Error(error.message);
  return { ...addr, id, userId: uid };
}

export async function sbDeleteAddress(addressId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('addresses').delete().eq('id', addressId);
}

async function getOrCreateCartId(uid: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase
    .from('cart')
    .select('id')
    .eq('user_id', uid)
    .maybeSingle();
  if (data?.id) return data.id;
  const { data: created } = await supabase
    .from('cart')
    .insert({ user_id: uid })
    .select('id')
    .single();
  return created?.id || null;
}

export async function sbListCartItems(uid: string): Promise<CartItem[]> {
  if (!supabase) return [];
  const { data } = await supabase.from('cart_items').select('*').eq('user_id', uid);
  return (data || []).map((c) => ({
    id: c.id,
    productId: c.product_id,
    name: c.name,
    sku: c.sku,
    price: Number(c.price),
    discountPrice: Number(c.discount_price),
    size: c.size as CartItem['size'],
    color: c.color,
    colorHex: c.color_hex,
    imageKey: c.image_key || '',
    garmentType: c.garment_type as CartItem['garmentType'],
    quantity: Number(c.quantity),
  }));
}

export async function sbUpsertCartItem(uid: string, item: CartItem): Promise<void> {
  if (!supabase) return;
  const cartId = await getOrCreateCartId(uid);
  if (!cartId) return;
  await supabase.from('cart_items').upsert({
    id: item.id,
    cart_id: cartId,
    user_id: uid,
    product_id: item.productId,
    name: item.name,
    sku: item.sku,
    price: item.price,
    discount_price: item.discountPrice,
    size: item.size,
    color: item.color,
    color_hex: item.colorHex,
    image_key: item.imageKey || '',
    garment_type: item.garmentType || 'tshirt',
    quantity: item.quantity,
    updated_at: new Date().toISOString(),
  });
}

export async function sbDeleteCartItem(uid: string, itemId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('cart_items').delete().eq('user_id', uid).eq('id', itemId);
}

export async function sbClearRemoteCart(uid: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('cart_items').delete().eq('user_id', uid);
}

export async function sbListWishlistIds(uid: string): Promise<string[]> {
  if (!supabase) return [];
  const { data } = await supabase.from('wishlist').select('product_id').eq('user_id', uid);
  return (data || []).map((w) => w.product_id);
}

export async function sbSetWishlistDoc(uid: string, productId: string, add: boolean): Promise<void> {
  if (!supabase) return;
  if (add) {
    await supabase.from('wishlist').upsert({ user_id: uid, product_id: productId });
  } else {
    await supabase.from('wishlist').delete().eq('user_id', uid).eq('product_id', productId);
  }
}

export async function sbPlaceOrder(params: {
  userId: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  shippingAddress: Order['shippingAddress'];
  items: Order['items'];
  subtotal: number;
  discountAmount: number;
  couponCode?: string;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: Order['paymentMethod'];
  paymentStatus: PaymentStatus;
  transactionId?: string;
  paymentProofUrl?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
}): Promise<Order> {
  if (!supabase) throw new Error('Supabase not configured');
  const orderId = makeSafeId('ord');
  const orderNumber = `PTFZ-${Math.floor(100000 + Math.random() * 900000)}`;
  const initialStatus: OrderStatus =
    params.paymentMethod === 'Cash on Delivery' ? 'Order Placed' : 'Order Confirmed';
  const statusHistory = [
    {
      status: initialStatus,
      timestamp: new Date().toISOString(),
      note:
        params.paymentMethod === 'Cash on Delivery'
          ? 'Order received (Cash on Delivery).'
          : params.transactionId
            ? `Online payment submitted via ${params.paymentMethod} (UTR: ${params.transactionId}).`
            : `Online payment verified via ${params.paymentMethod}.`,
    },
  ];

  const baseOrderRow = {
    id: orderId,
    order_number: orderNumber,
    user_id: params.userId,
    customer_name: params.customerName,
    customer_email: params.customerEmail,
    customer_mobile: params.customerMobile,
    shipping_address: params.shippingAddress,
    subtotal: params.subtotal,
    discount_amount: params.discountAmount,
    coupon_code: params.couponCode || null,
    shipping_fee: params.shippingFee,
    total_amount: params.totalAmount,
    payment_method: params.paymentMethod,
    payment_status: params.paymentStatus,
    status: initialStatus,
    status_history: statusHistory,
  };

  let { error: orderErr } = await supabase.from('orders').insert({
    ...baseOrderRow,
    transaction_id: params.transactionId || null,
    payment_proof_url: params.paymentProofUrl || null,
  });
  if (orderErr) {
    const retry = await supabase.from('orders').insert(baseOrderRow);
    orderErr = retry.error;
  }
  if (orderErr) throw new Error(orderErr.message);

  const { error: itemsErr } = await supabase.from('order_items').insert(
    params.items.map((item) => ({
      order_id: orderId,
      product_id: item.productId,
      name: item.name,
      sku: item.sku,
      price: item.price,
      discount_price: item.discountPrice,
      size: item.size,
      color: item.color,
      color_hex: item.colorHex,
      image_key: item.imageKey || '',
      garment_type: item.garmentType || 'tshirt',
      quantity: item.quantity,
    })),
  );
  if (itemsErr) throw new Error(itemsErr.message);

  const { error: payErr } = await supabase.from('payments').insert({
    order_id: orderId,
    user_id: params.userId,
    payment_method: params.paymentMethod,
    payment_status: params.paymentStatus,
    amount: params.totalAmount,
    razorpay_order_id: params.razorpayOrderId || null,
    razorpay_payment_id: params.razorpayPaymentId || params.transactionId || null,
    razorpay_signature: params.razorpaySignature || null,
  });
  if (payErr) throw new Error(payErr.message);

  for (const item of params.items) {
    await supabase.rpc('decrement_product_stock', { p_id: item.productId, qty: item.quantity });
  }

  return {
    id: orderId,
    orderNumber,
    userId: params.userId,
    customerName: params.customerName,
    customerEmail: params.customerEmail,
    customerMobile: params.customerMobile,
    shippingAddress: params.shippingAddress,
    items: params.items,
    subtotal: params.subtotal,
    discountAmount: params.discountAmount,
    couponCode: params.couponCode,
    shippingFee: params.shippingFee,
    totalAmount: params.totalAmount,
    paymentMethod: params.paymentMethod,
    paymentStatus: params.paymentStatus,
    transactionId: params.transactionId,
    paymentProofUrl: params.paymentProofUrl,
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
    status: initialStatus,
    statusHistory,
  };
}

function mapSupabaseOrderRow(row: Record<string, unknown>, items: Order['items']): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    customerMobile: String(row.customer_mobile),
    shippingAddress: row.shipping_address as Order['shippingAddress'],
    items,
    subtotal: Number(row.subtotal),
    discountAmount: Number(row.discount_amount),
    couponCode: row.coupon_code ? String(row.coupon_code) : undefined,
    shippingFee: Number(row.shipping_fee),
    totalAmount: Number(row.total_amount),
    paymentMethod: row.payment_method as Order['paymentMethod'],
    paymentStatus: row.payment_status as Order['paymentStatus'],
    transactionId: row.transaction_id ? String(row.transaction_id) : undefined,
    paymentProofUrl: row.payment_proof_url ? String(row.payment_proof_url) : undefined,
    status: row.status as Order['status'],
    statusHistory: (row.status_history as Order['statusHistory']) || [],
    refundReason: row.refund_reason ? String(row.refund_reason) : undefined,
    returnIssueType: row.return_issue_type ? String(row.return_issue_type) : undefined,
    returnPhotos: Array.isArray(row.return_photos)
      ? (row.return_photos as string[]).filter((p) => typeof p === 'string')
      : undefined,
    returnRequestedAt: row.return_requested_at ? String(row.return_requested_at) : undefined,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

export async function sbListUserOrders(uid: string): Promise<Order[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('user_id', uid)
    .order('created_at', { ascending: false });
  return (data || []).map((row) => {
    const rawItems = (row.order_items || []) as Array<Record<string, unknown>>;
    const items: Order['items'] = rawItems.map((it) => ({
      productId: String(it.product_id),
      name: String(it.name),
      sku: String(it.sku),
      price: Number(it.price),
      discountPrice: Number(it.discount_price),
      size: it.size as Order['items'][0]['size'],
      color: String(it.color),
      colorHex: String(it.color_hex),
      imageKey: String(it.image_key || ''),
      garmentType: it.garment_type as Order['items'][0]['garmentType'],
      quantity: Number(it.quantity),
    }));
    return mapSupabaseOrderRow(row, items);
  });
}

export async function sbGetOrderById(orderId: string): Promise<Order | null> {
  if (!supabase) return null;
  const { data } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .maybeSingle();
  if (!data) return null;
  const rawItems = (data.order_items || []) as Array<Record<string, unknown>>;
  const items: Order['items'] = rawItems.map((it) => ({
    productId: String(it.product_id),
    name: String(it.name),
    sku: String(it.sku),
    price: Number(it.price),
    discountPrice: Number(it.discount_price),
    size: it.size as Order['items'][0]['size'],
    color: String(it.color),
    colorHex: String(it.color_hex),
    imageKey: String(it.image_key || ''),
    garmentType: it.garment_type as Order['items'][0]['garmentType'],
    quantity: Number(it.quantity),
  }));
  return mapSupabaseOrderRow(data, items);
}

export async function sbCancelOrderByCustomer(order: Order): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('orders')
    .update({
      status: 'Cancelled',
      status_history: [
        ...order.statusHistory,
        { status: 'Cancelled', timestamp: new Date().toISOString(), note: 'Cancelled by customer.' },
      ],
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);
}

export async function sbRequestRefundByCustomer(
  orderId: string,
  payload: string | { reason: string; issueType?: string; photos?: string[] },
): Promise<void> {
  if (!supabase) return;
  const reasonText = typeof payload === 'string' ? payload : payload.reason;
  const issueType =
    typeof payload === 'string'
      ? 'Return / Refund'
      : (payload.issueType || 'Defective / Damaged Product').trim().slice(0, 80);
  const photos =
    typeof payload === 'string'
      ? []
      : (payload.photos || []).slice(0, 3);
  const combinedReason = `${issueType}: ${reasonText.trim()}`.slice(0, 400);
  const nowIso = new Date().toISOString();

  const { error } = await supabase
    .from('orders')
    .update({
      payment_status: 'Refund Requested',
      refund_reason: combinedReason,
      return_issue_type: issueType,
      return_photos: photos,
      return_requested_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', orderId);

  if (error) {
    await supabase
      .from('orders')
      .update({
        payment_status: 'Refund Requested',
        refund_reason: combinedReason,
        updated_at: nowIso,
      })
      .eq('id', orderId);
  }
}

export async function sbSubmitContactMessage(payload: {
  name: string;
  mobile: string;
  email?: string;
  subject?: string;
  message: string;
  userId?: string;
}): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('contact_messages').insert({
    id: makeSafeId('msg'),
    name: payload.name.trim(),
    mobile: payload.mobile.trim(),
    email: payload.email || null,
    subject: payload.subject || null,
    message: payload.message.trim(),
    user_id: payload.userId || null,
    status: 'new',
  });
  if (error) throw error;
}

// --- ADMIN OPERATIONS IN SUPABASE ---

export async function sbSeedStoreDatabase(): Promise<void> {
  if (!supabase) return;
  const { error: settingsErr } = await supabase.from('store_settings').upsert({
    id: 'main',
    store_name: DEFAULT_STORE_SETTINGS.storeName,
    owner_name: DEFAULT_STORE_SETTINGS.ownerName,
    address: DEFAULT_STORE_SETTINGS.address,
    phone: DEFAULT_STORE_SETTINGS.phone,
    opening_hours: DEFAULT_STORE_SETTINGS.openingHours,
    google_maps_url: DEFAULT_STORE_SETTINGS.googleMapsUrl,
    instagram_handle: DEFAULT_STORE_SETTINGS.instagramHandle,
    hero_headline: DEFAULT_STORE_SETTINGS.heroHeadline,
    hero_subheading: DEFAULT_STORE_SETTINGS.heroSubheading,
    promo_banner_text: DEFAULT_STORE_SETTINGS.promoBannerText,
    promo_banner_active: DEFAULT_STORE_SETTINGS.promoBannerActive,
    free_shipping_threshold: DEFAULT_STORE_SETTINGS.freeShippingThreshold,
    shipping_charge: DEFAULT_STORE_SETTINGS.shippingCharge,
  });
  if (settingsErr) throw settingsErr;

  const { error: catErr } = await supabase.from('categories').upsert(
    DEFAULT_CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description || '',
      display_order: c.displayOrder,
      is_active: c.isActive,
    })),
  );
  if (catErr) throw catErr;
}

async function sbUpsertAdaptive(
  table: string,
  row: Record<string, unknown>,
): Promise<{ error: { message: string } | null }> {
  if (!supabase) return { error: { message: 'Supabase not configured' } };
  const payload: Record<string, unknown> = { ...row };
  for (let attempt = 0; attempt < 15; attempt++) {
    const res = await supabase.from(table).upsert(payload);
    if (!res.error) return { error: null };
    const colMatch = res.error.message.match(/Could not find the '([^']+)' column/);
    if (colMatch && colMatch[1] && colMatch[1] in payload) {
      delete payload[colMatch[1]];
      continue;
    }
    return { error: res.error };
  }
  return { error: { message: `Unable to save ${table}` } };
}

export async function sbSaveProductAdmin(
  product: Omit<Product, 'id' | 'slug' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Product> {
  if (!supabase) throw new Error('Supabase not configured');
  const id = existingId || makeSafeId('prod');
  const slug = slugify(product.name);
  const fullRow = {
    id,
    name: product.name,
    slug,
    description: product.description,
    price: product.price,
    discount_price: product.discountPrice,
    sizes: product.sizes,
    stock_quantity: product.stockQuantity,
    category_id: product.categoryId,
    category_name: product.categoryName,
    brand: product.brand,
    rating: product.rating,
    review_count: product.reviewCount,
    sku: product.sku,
    garment_type: product.garmentType,
    is_active: product.isActive !== false,
    is_new_arrival: product.isNewArrival,
    is_trending: product.isTrending,
    is_best_seller: product.isBestSeller,
    is_featured: product.isFeatured,
    updated_at: new Date().toISOString(),
  };

  const { error } = await sbUpsertAdaptive('products', fullRow);
  if (error) throw new Error(error.message);

  await supabase.from('product_images').delete().eq('product_id', id);
  const { error: imgErr } = await supabase.from('product_images').insert(
    product.colors.map((c, idx) => ({
      product_id: id,
      color_name: c.name,
      color_hex: c.hex,
      image_url: c.imageUrl || '',
      sort_order: idx,
    })),
  );
  if (imgErr) throw new Error(imgErr.message);
  return { ...product, id, slug };
}

export async function sbDeleteProductAdmin(productId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('products').delete().eq('id', productId);
}

export async function sbSaveCategoryAdmin(
  category: Omit<Category, 'id' | 'slug' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Category> {
  if (!supabase) throw new Error('Supabase not configured');
  const id = existingId || makeSafeId('cat');
  const slug = slugify(category.name);
  const baseRow = {
    id,
    name: category.name,
    slug,
    description: category.description || '',
    display_order: category.displayOrder,
    is_active: category.isActive,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase
    .from('categories')
    .upsert({ ...baseRow, image_url: category.imageUrl || '' });
  if (error) {
    await supabase.from('categories').upsert(baseRow);
  }
  return { ...category, id, slug };
}

export async function sbDeleteCategoryAdmin(categoryId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('categories').delete().eq('id', categoryId);
}

export async function sbListAllOrdersAdmin(): Promise<Order[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .order('created_at', { ascending: false });
  return (data || []).map((row) => {
    const rawItems = (row.order_items || []) as Array<Record<string, unknown>>;
    const items: Order['items'] = rawItems.map((it) => ({
      productId: String(it.product_id),
      name: String(it.name),
      sku: String(it.sku),
      price: Number(it.price),
      discountPrice: Number(it.discount_price),
      size: it.size as Order['items'][0]['size'],
      color: String(it.color),
      colorHex: String(it.color_hex),
      imageKey: String(it.image_key || ''),
      garmentType: it.garment_type as Order['items'][0]['garmentType'],
      quantity: Number(it.quantity),
    }));
    return mapSupabaseOrderRow(row, items);
  });
}

export async function sbUpdateOrderStatusAdmin(
  order: Order,
  nextStatus: OrderStatus,
  nextPaymentStatus?: PaymentStatus,
  note?: string,
): Promise<void> {
  if (!supabase) return;
  const history =
    nextStatus !== order.status
      ? [
          ...order.statusHistory,
          {
            status: nextStatus,
            timestamp: new Date().toISOString(),
            note: note || `Updated by store admin to ${nextStatus}.`,
          },
        ]
      : order.statusHistory;
  await supabase
    .from('orders')
    .update({
      status: nextStatus,
      ...(nextPaymentStatus ? { payment_status: nextPaymentStatus } : {}),
      status_history: history,
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);
}

export async function sbListAllCustomersAdmin(): Promise<UserProfile[]> {
  if (!supabase) return [];
  const { data } = await supabase.from('users').select('*');
  return (data || []).map((u) => ({
    uid: u.id,
    name: u.name,
    email: u.email,
    mobile: u.mobile || '',
    role: u.role,
    createdAt: u.created_at,
  }));
}

export async function sbSaveCouponAdmin(
  coupon: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<Coupon> {
  if (!supabase) throw new Error('Supabase not configured');
  const id = existingId || `coupon-${slugify(coupon.code)}`;
  const code = coupon.code.trim().toUpperCase();
  const baseRow = {
    id,
    code,
    discount_type: coupon.discountType,
    discount_value: coupon.discountValue,
    min_order_value: coupon.minOrderValue,
    max_discount: coupon.maxDiscount || 0,
    expires_at: coupon.expiresAt,
    active: coupon.active,
    description: coupon.description || '',
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('coupons').upsert({
    ...baseRow,
    usage_limit: coupon.usageLimit || 0,
    used_count: coupon.usedCount || 0,
  });
  if (error) {
    await supabase.from('coupons').upsert(baseRow);
  }
  return { ...coupon, id, code };
}

export async function sbDeleteCouponAdmin(couponId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('coupons').delete().eq('id', couponId);
}

export async function sbSaveStoreSettingsAdmin(settings: StoreSettings): Promise<void> {
  if (!supabase) return;
  const baseRow = {
    id: 'main',
    store_name: settings.storeName,
    owner_name: settings.ownerName,
    address: settings.address,
    phone: settings.phone,
    opening_hours: settings.openingHours,
    google_maps_url: settings.googleMapsUrl,
    instagram_handle: settings.instagramHandle,
    hero_headline: settings.heroHeadline,
    hero_subheading: settings.heroSubheading,
    promo_banner_text: settings.promoBannerText,
    promo_banner_active: settings.promoBannerActive,
    free_shipping_threshold: settings.freeShippingThreshold,
    shipping_charge: settings.shippingCharge,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('store_settings').upsert({
    ...baseRow,
    logo_url: settings.logoUrl || '',
    whatsapp: settings.whatsapp || settings.phone,
    email: settings.email || '',
    banner_image_url: settings.bannerImageUrl || '',
  });
  if (error) {
    await supabase.from('store_settings').upsert(baseRow);
  }
}

export async function sbListContactMessagesAdmin(): Promise<ContactMessage[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('contact_messages')
    .select('*')
    .order('created_at', { ascending: false });
  return (data || []).map((m) => ({
    id: m.id,
    name: m.name,
    mobile: m.mobile,
    email: m.email || undefined,
    subject: m.subject || undefined,
    message: m.message,
    userId: m.user_id || undefined,
    status: m.status,
    createdAt: m.created_at,
  }));
}
