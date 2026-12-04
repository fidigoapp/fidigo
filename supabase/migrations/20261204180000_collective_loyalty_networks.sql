
-- Fidigo: extensible loyalty architecture
-- Adds multiple independent programs per merchant and platform-managed shared networks.
-- This migration is additive: existing individual cards, balances and transactions are preserved.
-- Apply after 20261204170000_fidigo_tenant_core.sql.

begin;

-- 1) Allow a merchant to operate more than one independent loyalty program.
alter table public.loyalty_programs
  add column if not exists name text not null default 'Programme de fidélité';

alter table public.loyalty_programs
  drop constraint if exists loyalty_programs_tenant_id_key;

create unique index if not exists loyalty_programs_tenant_name_uidx
  on public.loyalty_programs (tenant_id, lower(name));

-- Existing merchant rewards are associated with the merchant's current program
-- when that association is unambiguous. The column remains nullable for legacy
-- records that need manual review; new server actions should always set it.
alter table public.rewards
  add column if not exists loyalty_program_id uuid;

update public.rewards r
set loyalty_program_id = (
  select lp.id
  from public.loyalty_programs lp
  where lp.tenant_id = r.tenant_id
)
where r.loyalty_program_id is null
  and (
    select count(*)
    from public.loyalty_programs lp
    where lp.tenant_id = r.tenant_id
  ) = 1;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'rewards_tenant_program_fkey'
      and conrelid = 'public.rewards'::regclass
  ) then
    alter table public.rewards
      add constraint rewards_tenant_program_fkey
      foreign key (tenant_id, loyalty_program_id)
      references public.loyalty_programs (tenant_id, id)
      on delete restrict;
  end if;
end;
$$;

create index if not exists rewards_tenant_program_idx
  on public.rewards (tenant_id, loyalty_program_id);

-- 2) Shared loyalty networks. Networks are created and managed by Fidigo only.
create table if not exists public.loyalty_networks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  description text,
  program_type text not null default 'points'
    check (program_type in ('points', 'stamps')),
  points_per_tnd integer not null default 1 check (points_per_tnd > 0),
  stamps_target integer not null default 10 check (stamps_target between 2 and 100),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'paused', 'archived')),
  settings jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, program_type)
);

comment on table public.loyalty_networks is
  'Collective loyalty programs created and administered by Fidigo. Participating merchants share the network rules.';

-- 3) Merchants admitted by Fidigo into a network.
create table if not exists public.network_merchants (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null references public.loyalty_networks (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  status text not null default 'invited'
    check (status in ('invited', 'active', 'paused', 'removed')),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (network_id, tenant_id),
  unique (network_id, tenant_id, id)
);

create index if not exists network_merchants_tenant_status_idx
  on public.network_merchants (tenant_id, status);

-- 4) A network member is the customer's identity inside one collective network.
-- A phone number is unique only within that network, not globally across Fidigo.
create table if not exists public.network_members (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null references public.loyalty_networks (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  phone text not null,
  auth_user_id uuid references auth.users (id) on delete set null,
  status text not null default 'active'
    check (status in ('active', 'blocked', 'deleted')),
  consented_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (network_id, id),
  unique (network_id, phone)
);

-- Optional, explicit link between a merchant's local customer record and a
-- member of a collective network. A customer can join several different networks.
create table if not exists public.network_member_customers (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null,
  network_member_id uuid not null,
  tenant_id uuid not null,
  customer_id uuid not null,
  linked_at timestamptz not null default now(),
  foreign key (network_id, network_member_id)
    references public.network_members (network_id, id) on delete cascade,
  foreign key (network_id, tenant_id)
    references public.network_merchants (network_id, tenant_id) on delete cascade,
  foreign key (tenant_id, customer_id)
    references public.customers (tenant_id, id) on delete cascade,
  unique (network_id, tenant_id, customer_id),
  unique (network_id, network_member_id, tenant_id)
);

create index if not exists network_member_customers_member_idx
  on public.network_member_customers (network_id, network_member_id);

-- 5) One collective wallet per member and network.
create table if not exists public.network_wallets (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null,
  network_member_id uuid not null,
  points_balance integer not null default 0 check (points_balance >= 0),
  stamps_balance integer not null default 0 check (stamps_balance >= 0),
  lifetime_points_earned bigint not null default 0 check (lifetime_points_earned >= 0),
  lifetime_points_spent bigint not null default 0 check (lifetime_points_spent >= 0),
  status text not null default 'active' check (status in ('active', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (network_id, network_member_id)
    references public.network_members (network_id, id) on delete cascade,
  unique (network_id, network_member_id),
  unique (network_id, id)
);

-- 6) Rewards funded/managed by the collective network, not by an individual merchant.
create table if not exists public.network_rewards (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null references public.loyalty_networks (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  points_cost integer check (points_cost is null or points_cost > 0),
  stamps_cost integer check (stamps_cost is null or stamps_cost > 0),
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  max_redemptions_per_member integer
    check (max_redemptions_per_member is null or max_redemptions_per_member > 0),
  valid_from timestamptz,
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (network_id, id),
  check (points_cost is not null or stamps_cost is not null),
  check (valid_until is null or valid_from is null or valid_until > valid_from)
);

-- 7) Immutable ledger for collective earn/spend operations.
-- Balance changes must be performed atomically by trusted server operations.
create table if not exists public.network_transactions (
  id uuid primary key default gen_random_uuid(),
  network_id uuid not null,
  wallet_id uuid not null,
  tenant_id uuid not null,
  network_reward_id uuid,
  transaction_type text not null
    check (transaction_type in ('earn_points', 'earn_stamp', 'redeem', 'adjustment', 'expire')),
  points_delta integer not null default 0,
  stamps_delta integer not null default 0,
  idempotency_key text not null,
  note text,
  performed_by_user_id uuid references auth.users (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (network_id, wallet_id)
    references public.network_wallets (network_id, id) on delete restrict,
  foreign key (network_id, tenant_id)
    references public.network_merchants (network_id, tenant_id) on delete restrict,
  foreign key (network_id, network_reward_id)
    references public.network_rewards (network_id, id) on delete restrict,
  unique (network_id, idempotency_key),
  check (points_delta <> 0 or stamps_delta <> 0)
);

create index if not exists network_transactions_wallet_created_idx
  on public.network_transactions (network_id, wallet_id, created_at desc);

create index if not exists network_transactions_tenant_created_idx
  on public.network_transactions (network_id, tenant_id, created_at desc);

-- 8) Row Level Security. Network setup and customer wallet data are not writable
-- directly from a browser. Trusted server-side actions will enforce each operation.
alter table public.loyalty_networks enable row level security;
alter table public.network_merchants enable row level security;
alter table public.network_members enable row level security;
alter table public.network_member_customers enable row level security;
alter table public.network_wallets enable row level security;
alter table public.network_rewards enable row level security;
alter table public.network_transactions enable row level security;

drop policy if exists "Platform admins read all networks" on public.loyalty_networks;
create policy "Platform admins read all networks"
  on public.loyalty_networks for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Partner members read their networks" on public.loyalty_networks;
create policy "Partner members read their networks"
  on public.loyalty_networks for select to authenticated
  using (
    exists (
      select 1 from public.network_merchants nm
      where nm.network_id = id
        and nm.status = 'active'
        and public.is_active_tenant_member(nm.tenant_id)
    )
  );

drop policy if exists "Platform admins read all network partnerships" on public.network_merchants;
create policy "Platform admins read all network partnerships"
  on public.network_merchants for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Tenant members read network partnership" on public.network_merchants;
create policy "Tenant members read network partnership"
  on public.network_merchants for select to authenticated
  using (public.is_active_tenant_member(tenant_id));

drop policy if exists "Platform admins read all network rewards" on public.network_rewards;
create policy "Platform admins read all network rewards"
  on public.network_rewards for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Partner members read network rewards" on public.network_rewards;
create policy "Partner members read network rewards"
  on public.network_rewards for select to authenticated
  using (
    exists (
      select 1 from public.network_merchants nm
      where nm.network_id = network_rewards.network_id
        and nm.tenant_id in (
          select tm.tenant_id from public.tenant_members tm
          where tm.user_id = auth.uid() and tm.status = 'active'
        )
        and nm.status = 'active'
    )
  );

-- Super Admins may inspect collective network data. Ordinary merchants cannot
-- browse the network's member directory, wallets, cross-merchant links or ledger.
drop policy if exists "Platform admins read network members" on public.network_members;
create policy "Platform admins read network members"
  on public.network_members for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read network member links" on public.network_member_customers;
create policy "Platform admins read network member links"
  on public.network_member_customers for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read network wallets" on public.network_wallets;
create policy "Platform admins read network wallets"
  on public.network_wallets for select to authenticated
  using (public.is_platform_admin());

drop policy if exists "Platform admins read network transactions" on public.network_transactions;
create policy "Platform admins read network transactions"
  on public.network_transactions for select to authenticated
  using (public.is_platform_admin());

-- Explicit grants: only safe network catalogue/partnership reads are exposed.
revoke all on public.loyalty_networks, public.network_merchants,
  public.network_members, public.network_member_customers,
  public.network_wallets, public.network_rewards, public.network_transactions
  from anon, authenticated;

grant select on public.loyalty_networks, public.network_merchants,
  public.network_rewards to authenticated;

grant select on public.network_members, public.network_member_customers,
  public.network_wallets, public.network_transactions to authenticated;

-- The network creation/invitation, member enrollment, wallet credit/debit,
-- reward redemption and audit operations are intentionally server-only for now.

commit;
