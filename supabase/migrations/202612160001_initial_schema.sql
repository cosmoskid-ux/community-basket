-- Community Basket initial schema.
-- Apply only to the dedicated Community Basket Supabase project.
-- Every exposed public table has RLS enabled.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.role_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_role text not null check (requested_role in ('seller','delivery_partner')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique (user_id, requested_role)
);

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  description text,
  cover_image_path text,
  address_text text,
  latitude double precision,
  longitude double precision,
  availability text not null default 'paused' check (availability in ('open','paused','closed')),
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','needs_attention','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null,
  description text,
  price_kes numeric(10,2) not null check (price_kes >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  image_path text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shops_owner_id_idx on public.shops(owner_id);
create index if not exists products_shop_id_idx on public.products(shop_id);
create index if not exists products_available_idx on public.products(is_available);

alter table public.profiles enable row level security;
alter table public.role_requests enable row level security;
alter table public.shops enable row level security;
alter table public.products enable row level security;

create policy "Profiles are readable by their owner"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

create policy "Users can create their own profile"
on public.profiles for insert to authenticated
with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Users can read their own role requests"
on public.role_requests for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can request seller or delivery access"
on public.role_requests for insert to authenticated
with check ((select auth.uid()) = user_id and status = 'pending');

create policy "Verified open shops are publicly visible"
on public.shops for select to anon, authenticated
using (verification_status = 'verified' and availability = 'open');

create policy "Owners can read their own shops"
on public.shops for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can create pending shops for themselves"
on public.shops for insert to authenticated
with check (
  (select auth.uid()) = owner_id
  and verification_status = 'pending'
  and availability in ('paused','closed')
);

create policy "Owners can update their own shop details"
on public.shops for update to authenticated
using ((select auth.uid()) = owner_id)
with check (
  (select auth.uid()) = owner_id
  and verification_status = 'pending'
);

create policy "Available products in verified open shops are public"
on public.products for select to anon, authenticated
using (
  is_available = true
  and stock_quantity > 0
  and exists (
    select 1 from public.shops s
    where s.id = shop_id
      and s.verification_status = 'verified'
      and s.availability = 'open'
  )
);

create policy "Shop owners can read all their products"
on public.products for select to authenticated
using (
  exists (select 1 from public.shops s where s.id = shop_id and s.owner_id = (select auth.uid()))
);

create policy "Verified shop owners can add products"
on public.products for insert to authenticated
with check (
  exists (
    select 1 from public.shops s
    where s.id = shop_id
      and s.owner_id = (select auth.uid())
      and s.verification_status = 'verified'
  )
);

create policy "Verified shop owners can update products"
on public.products for update to authenticated
using (
  exists (
    select 1 from public.shops s
    where s.id = shop_id
      and s.owner_id = (select auth.uid())
      and s.verification_status = 'verified'
  )
)
with check (
  exists (
    select 1 from public.shops s
    where s.id = shop_id
      and s.owner_id = (select auth.uid())
      and s.verification_status = 'verified'
  )
);

-- Public read for product/shop imagery; uploads are restricted to each user's folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'marketplace-images',
  'marketplace-images',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do nothing;

create policy "Marketplace images are publicly viewable"
on storage.objects for select to anon, authenticated
using (bucket_id = 'marketplace-images');

create policy "Users can upload images into their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'marketplace-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can update images in their own folder"
on storage.objects for update to authenticated
using (
  bucket_id = 'marketplace-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'marketplace-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can delete images in their own folder"
on storage.objects for delete to authenticated
using (
  bucket_id = 'marketplace-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

grant select on public.shops, public.products to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.role_requests to authenticated;
grant select, insert, update on public.shops, public.products to authenticated;