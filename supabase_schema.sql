-- PARIS THE FASHION ZONE — Complete Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Run this script once in your Supabase Dashboard -> SQL Editor.

create extension if not exists "pgcrypto";

-- 1. USERS PROFILE TABLE
create table if not exists public.users (
  id uuid primary key,
  name text not null,
  email text default '',
  mobile text default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists users_email_unique_idx
  on public.users (lower(email))
  where email is not null and email <> '';

-- Automatically create profile when a new Supabase Auth user registers
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (id, name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    case when lower(coalesce(new.email, '')) = 'karansinghshekhawat780@gmail.com' then 'admin' else 'customer' end
  )
  on conflict (id) do update set
    email = excluded.email,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer set search_path = public
as $$
  select role from public.users where id = auth.uid() limit 1;
$$;

-- 2. CATEGORIES
create table if not exists public.categories (
  id text primary key,
  name text not null,
  slug text not null unique,
  description text default '',
  image_url text default '',
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.categories add column if not exists image_url text default '';

-- 3. PRODUCTS
create table if not exists public.products (
  id text primary key,
  name text not null,
  slug text not null unique,
  description text not null,
  price numeric(10,2) not null check (price > 0),
  discount_price numeric(10,2) not null check (discount_price > 0 and discount_price <= price),
  sizes text[] not null default array['S','M','L','XL','XXL'],
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  category_id text references public.categories(id) on delete set null,
  category_name text not null,
  brand text not null default 'PARIS ATELIER',
  rating numeric(3,2) not null default 4.8,
  review_count integer not null default 0,
  sku text not null unique,
  garment_type text not null default 'tshirt',
  is_active boolean not null default true,
  is_new_arrival boolean not null default false,
  is_trending boolean not null default false,
  is_best_seller boolean not null default false,
  is_featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.products add column if not exists is_active boolean not null default true;

-- 4. PRODUCT VARIANTS (Sizes & Colors)
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  color_name text not null,
  color_hex text not null,
  size text default 'M',
  stock_quantity integer not null default 10,
  created_at timestamptz not null default now()
);

-- 5. PRODUCT IMAGES (Color-mapped imagery)
create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  color_name text not null,
  color_hex text not null,
  image_url text default '',
  sort_order integer not null default 0
);

-- 6. CART & 7. CART ITEMS
create table if not exists public.cart (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cart_items (
  id text not null,
  cart_id uuid not null references public.cart(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  product_id text not null,
  name text not null,
  sku text not null,
  price numeric(10,2) not null,
  discount_price numeric(10,2) not null,
  size text not null,
  color text not null,
  color_hex text not null,
  image_key text default '',
  garment_type text default 'tshirt',
  quantity integer not null check (quantity >= 1 and quantity <= 20),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 8. WISHLIST
create table if not exists public.wishlist (
  user_id uuid not null references public.users(id) on delete cascade,
  product_id text not null,
  added_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- 9. ADDRESSES
create table if not exists public.addresses (
  id text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  full_name text not null,
  mobile text not null,
  house_number text not null,
  street text not null,
  city text not null,
  district text not null,
  state text not null,
  pin_code text not null check (pin_code ~ '^[0-9]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 10. COUPONS
create table if not exists public.coupons (
  id text primary key,
  code text not null unique,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  discount_value numeric(10,2) not null check (discount_value > 0),
  min_order_value numeric(10,2) not null default 0,
  max_discount numeric(10,2) default 0,
  usage_limit integer default 0,
  used_count integer default 0,
  expires_at date not null,
  active boolean not null default true,
  description text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.coupons add column if not exists usage_limit integer default 0;
alter table public.coupons add column if not exists used_count integer default 0;

-- 11. ORDERS
create table if not exists public.orders (
  id text primary key,
  order_number text not null unique,
  user_id uuid not null references public.users(id) on delete cascade,
  customer_name text not null,
  customer_email text not null,
  customer_mobile text not null,
  shipping_address jsonb not null,
  subtotal numeric(10,2) not null,
  discount_amount numeric(10,2) not null default 0,
  coupon_code text,
  shipping_fee numeric(10,2) not null default 0,
  total_amount numeric(10,2) not null,
  payment_method text not null,
  payment_status text not null default 'Pending',
  status text not null default 'Order Placed',
  status_history jsonb not null default '[]'::jsonb,
  refund_reason text,
  return_issue_type text,
  return_photos jsonb not null default '[]'::jsonb,
  return_requested_at timestamptz,
  transaction_id text,
  payment_proof_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders add column if not exists return_issue_type text;
alter table public.orders add column if not exists return_photos jsonb not null default '[]'::jsonb;
alter table public.orders add column if not exists return_requested_at timestamptz;
alter table public.orders add column if not exists transaction_id text;
alter table public.orders add column if not exists payment_proof_url text;

-- 12. ORDER ITEMS
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  product_id text not null,
  name text not null,
  sku text not null,
  price numeric(10,2) not null,
  discount_price numeric(10,2) not null,
  size text not null,
  color text not null,
  color_hex text not null,
  image_key text default '',
  garment_type text default 'tshirt',
  quantity integer not null check (quantity >= 1)
);

-- 13. PAYMENTS
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  payment_method text not null,
  payment_status text not null,
  amount numeric(10,2) not null,
  razorpay_order_id text,
  razorpay_payment_id text,
  razorpay_signature text,
  created_at timestamptz not null default now()
);

-- 14. REVIEWS
create table if not exists public.reviews (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  author_name text not null,
  rating integer not null check (rating >= 1 and rating <= 5),
  title text default '',
  comment text not null,
  is_approved boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.reviews add column if not exists is_approved boolean not null default true;

-- STORE SETTINGS & CONTACT MESSAGES
create table if not exists public.store_settings (
  id text primary key default 'main',
  store_name text not null,
  owner_name text not null,
  logo_url text default '',
  address text not null,
  phone text not null,
  whatsapp text default '',
  email text default '',
  opening_hours text not null,
  google_maps_url text default '',
  instagram_handle text default '',
  banner_image_url text default '',
  hero_headline text not null,
  hero_subheading text not null,
  promo_banner_text text default '',
  promo_banner_active boolean not null default true,
  free_shipping_threshold numeric(10,2) not null default 1499,
  shipping_charge numeric(10,2) not null default 79,
  updated_at timestamptz not null default now()
);
alter table public.store_settings add column if not exists logo_url text default '';
alter table public.store_settings add column if not exists whatsapp text default '';
alter table public.store_settings add column if not exists email text default '';
alter table public.store_settings add column if not exists banner_image_url text default '';

create table if not exists public.contact_messages (
  id text primary key,
  name text not null,
  mobile text not null,
  email text,
  subject text,
  message text not null,
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

-- ENABLE ROW LEVEL SECURITY ON ALL TABLES
alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_images enable row level security;
alter table public.cart enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlist enable row level security;
alter table public.addresses enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.store_settings enable row level security;
alter table public.contact_messages enable row level security;

-- RLS POLICIES
drop policy if exists "Users view own profile or admin" on public.users;
create policy "Users view own profile or admin" on public.users for select using (auth.uid() = id or public.is_admin());
drop policy if exists "Users insert own profile" on public.users;
create policy "Users insert own profile" on public.users for insert with check (
  auth.uid() = id and (role = 'customer' or lower(email) = 'karansinghshekhawat780@gmail.com')
);
drop policy if exists "Users update own profile without role escalation" on public.users;
create policy "Users update own profile without role escalation" on public.users for update using (auth.uid() = id or public.is_admin())
  with check (public.is_admin() or (auth.uid() = id and role = public.current_user_role()));

drop policy if exists "Public read categories" on public.categories;
create policy "Public read categories" on public.categories for select using (true);
drop policy if exists "Admin manage categories" on public.categories;
create policy "Admin manage categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read products" on public.products;
create policy "Public read products" on public.products for select using (true);
drop policy if exists "Admin manage products" on public.products;
create policy "Admin manage products" on public.products for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read variants" on public.product_variants;
create policy "Public read variants" on public.product_variants for select using (true);
drop policy if exists "Admin manage variants" on public.product_variants;
create policy "Admin manage variants" on public.product_variants for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public read images" on public.product_images;
create policy "Public read images" on public.product_images for select using (true);
drop policy if exists "Admin manage images" on public.product_images;
create policy "Admin manage images" on public.product_images for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Owner manage cart" on public.cart;
create policy "Owner manage cart" on public.cart for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Owner manage cart items" on public.cart_items;
create policy "Owner manage cart items" on public.cart_items for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Owner manage wishlist" on public.wishlist;
create policy "Owner manage wishlist" on public.wishlist for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Owner or admin read addresses" on public.addresses;
create policy "Owner or admin read addresses" on public.addresses for select using (auth.uid() = user_id or public.is_admin());
drop policy if exists "Owner manage addresses" on public.addresses;
create policy "Owner manage addresses" on public.addresses for insert with check (auth.uid() = user_id);
drop policy if exists "Owner update addresses" on public.addresses;
create policy "Owner update addresses" on public.addresses for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Owner delete addresses" on public.addresses;
create policy "Owner delete addresses" on public.addresses for delete using (auth.uid() = user_id);

drop policy if exists "Public read coupons" on public.coupons;
create policy "Public read coupons" on public.coupons for select using (true);
drop policy if exists "Admin manage coupons" on public.coupons;
create policy "Admin manage coupons" on public.coupons for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Owner or admin read orders" on public.orders;
create policy "Owner or admin read orders" on public.orders for select using (auth.uid() = user_id or public.is_admin());
drop policy if exists "Customer create own order" on public.orders;
create policy "Customer create own order" on public.orders for insert with check (auth.uid() = user_id);
drop policy if exists "Customer cancel or admin update order" on public.orders;
create policy "Customer cancel or admin update order" on public.orders for update using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Owner or admin read order items" on public.order_items;
create policy "Owner or admin read order items" on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin()))
);
drop policy if exists "Customer insert own order items" on public.order_items;
create policy "Customer insert own order items" on public.order_items for insert with check (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
);

drop policy if exists "Owner or admin read payments" on public.payments;
create policy "Owner or admin read payments" on public.payments for select using (auth.uid() = user_id or public.is_admin());
drop policy if exists "Customer insert own payment" on public.payments;
create policy "Customer insert own payment" on public.payments for insert with check (auth.uid() = user_id);
drop policy if exists "Admin update payments" on public.payments;
create policy "Admin update payments" on public.payments for update using (public.is_admin());

drop policy if exists "Public read reviews" on public.reviews;
create policy "Public read reviews" on public.reviews for select using (true);
drop policy if exists "Authenticated insert review" on public.reviews;
create policy "Authenticated insert review" on public.reviews for insert with check (auth.uid() = user_id);
drop policy if exists "Author or admin delete review" on public.reviews;
create policy "Author or admin delete review" on public.reviews for delete using (auth.uid() = user_id or public.is_admin());

drop policy if exists "Public read store settings" on public.store_settings;
create policy "Public read store settings" on public.store_settings for select using (true);
drop policy if exists "Admin manage store settings" on public.store_settings;
create policy "Admin manage store settings" on public.store_settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Anyone submit contact message" on public.contact_messages;
create policy "Anyone submit contact message" on public.contact_messages for insert with check (true);
drop policy if exists "Admin manage contact messages" on public.contact_messages;
create policy "Admin manage contact messages" on public.contact_messages for select using (public.is_admin());
drop policy if exists "Admin update contact messages" on public.contact_messages;
create policy "Admin update contact messages" on public.contact_messages for update using (public.is_admin());

-- Atomic stock decrement helper RPC
create or replace function public.decrement_product_stock(p_id text, qty integer)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  update public.products
  set stock_quantity = greatest(0, stock_quantity - qty),
      updated_at = now()
  where id = p_id and stock_quantity >= qty;
end;
$$;
