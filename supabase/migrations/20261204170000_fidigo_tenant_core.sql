-- Fidigo MVP: tenant isolation and loyalty data foundation
-- Apply after reviewing in Supabase SQL Editor. This migration is versioned in GitHub;
-- committing it does NOT execute it against your Supabase project.

begin;

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'manager', 'staff')),
  status text not null default 'active' check (status in ('invited', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id),
  unique (tenant_id, id)
);

create index if not exists tenant_members_user_status_idx
  on public.tenant_members (user_id, status);
create index if not exists tenant_members_tenant_status_idx
  on public.tenant_members (tenant_id, status);

create table if not exists public.loyalty_programs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references public.tenants (id) on delete cascade,
  program_type text not null check (program_type in ('points', 'stamps')),
  points_per_tnd integer not null default 1 check (points_per_tnd > 0),
  stamps_target integer not null default 10 check (stamps_target between 2 and 100),
  reward_description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  phone text not null,
  created_by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, phone)
);

create index if not exists customers_tenant_created_idx
  on public.customers (tenant_id, created_at desc);

create table if not exists public.loyalty_cards (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  customer_id uuid not null,
  loyalty_program_id uuid not null,
  qr_token uuid not null default gen_random_uuid() unique,
  points_balance integer not null default 0 check (points_balance >= 0),
  stamps_balance integer not null default 0 check (stamps_balance >= 0),
  status text not null default 'active' check (status in ('active', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, customer_id)
    references public.customers (tenant_id, id) on delete cascade,
  foreign key (tenant_id, loyalty_program_id)
    references public.loyalty_programs (tenant_id, id) on delete restrict
);

create index if not exists loyalty_cards_customer_idx
  on public.loyalty_cards (tenant_id, customer_id);
create index if not exists loyalty_cards_qr_token_idx
  on public.loyalty_cards (qr_token);

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  points_cost integer check (points_cost is null or points_cost > 0),
  stamps_cost integer check (stamps_cost is null or stamps_cost > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id),
  check (points_cost is not null or stamps_cost is not null)
);

create table if not exists public.loyalty_transactions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  loyalty_card_id uuid not null,
  reward_id uuid,
  transaction_type text not null check (transaction_type in ('earn_points', 'earn_stamp', 'redeem', 'adjustment')),
  points_delta integer not null default 0,
  stamps_delta integer not null default 0,
  note text,
  performed_by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, loyalty_card_id)
    references public.loyalty_cards (tenant_id, id) on delete restrict,
  foreign key (tenant_id, reward_id)
    references public.rewards (tenant_id, id) on delete restrict
);

create index if not exists loyalty_transactions_tenant_created_idx
  on public.loyalty_transactions (tenant_id, created_at desc);
create index if not exists loyalty_transactions_card_created_idx
  on public.loyalty_transactions (tenant_id, loyalty_card_id, created_at desc);

-- Keep a profile row for every Supabase Auth user.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_fidigo on auth.users;
create trigger on_auth_user_created_fidigo
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

-- RLS helper: SECURITY DEFINER avoids recursive RLS evaluation on tenant_members.
create or replace function public.is_active_tenant_member(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.tenant_members tm
    where tm.tenant_id = p_tenant_id
      and tm.user_id = auth.uid()
      and tm.status = 'active'
  );
$$;

revoke all on function public.is_active_tenant_member(uuid) from public, anon;
grant execute on function public.is_active_tenant_member(uuid) to authenticated;

-- First-merchant onboarding: the tenant ID and owner membership are created
-- from the authenticated identity, never supplied by the browser.
create or replace function public.create_merchant_tenant(
  p_name text,
  p_slug text,
  p_program_type text default 'stamps'
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_tenant_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_name is null or char_length(trim(p_name)) not between 2 and 120 then
    raise exception 'Invalid merchant name' using errcode = '22023';
  end if;

  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$' then
    raise exception 'Invalid merchant slug' using errcode = '22023';
  end if;

  if p_program_type not in ('points', 'stamps') then
    raise exception 'Invalid loyalty program type' using errcode = '22023';
  end if;

  insert into public.tenants (name, slug)
  values (trim(p_name), p_slug)
  returning id into v_tenant_id;

  insert into public.tenant_members (tenant_id, user_id, role, status)
  values (v_tenant_id, v_user_id, 'owner', 'active');

  insert into public.loyalty_programs (tenant_id, program_type)
  values (v_tenant_id, p_program_type);

  return v_tenant_id;
end;
$$;

revoke all on function public.create_merchant_tenant(text, text, text) from public, anon;
grant execute on function public.create_merchant_tenant(text, text, text) to authenticated;

-- Enable RLS everywhere before granting any access.
alter table public.profiles enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.loyalty_programs enable row level security;
alter table public.customers enable row level security;
alter table public.loyalty_cards enable row level security;
alter table public.rewards enable row level security;
alter table public.loyalty_transactions enable row level security;

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Members read their tenants" on public.tenants;
create policy "Members read their tenants"
  on public.tenants for select to authenticated
  using (public.is_active_tenant_member(id));

drop policy if exists "Members read tenant memberships" on public.tenant_members;
create policy "Members read tenant memberships"
  on public.tenant_members for select to authenticated
  using (user_id = auth.uid() or public.is_active_tenant_member(tenant_id));

drop policy if exists "Members read loyalty programs" on public.loyalty_programs;
create policy "Members read loyalty programs"
  on public.loyalty_programs for select to authenticated
  using (public.is_active_tenant_member(tenant_id));

drop policy if exists "Members read customers" on public.customers;
create policy "Members read customers"
  on public.customers for select to authenticated
  using (public.is_active_tenant_member(tenant_id));

drop policy if exists "Members read loyalty cards" on public.loyalty_cards;
create policy "Members read loyalty cards"
  on public.loyalty_cards for select to authenticated
  using (public.is_active_tenant_member(tenant_id));

drop policy if exists "Members read rewards" on public.rewards;
create policy "Members read rewards"
  on public.rewards for select to authenticated
  using (public.is_active_tenant_member(tenant_id));

drop policy if exists "Members read loyalty transactions" on public.loyalty_transactions;
create policy "Members read loyalty transactions"
  on public.loyalty_transactions for select to authenticated
  using (public.is_active_tenant_member(tenant_id));

-- Clients can read only what RLS allows. Mutations are intentionally withheld
-- until the corresponding validated, atomic server operations are implemented.
revoke all on public.profiles, public.tenants, public.tenant_members,
  public.loyalty_programs, public.customers, public.loyalty_cards,
  public.rewards, public.loyalty_transactions from anon, authenticated;

grant select on public.profiles, public.tenants, public.tenant_members,
  public.loyalty_programs, public.customers, public.loyalty_cards,
  public.rewards, public.loyalty_transactions to authenticated;
grant update (display_name) on public.profiles to authenticated;

commit;
