-- Fidigo platform administrators
-- Apply this migration in the Supabase SQL Editor before using /[locale]/super-admin.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);

comment on table public.platform_admins is
  'Trusted Fidigo platform administrators. Membership is provisioned out-of-band; clients cannot write this table.';

alter table public.platform_admins enable row level security;

revoke all on table public.platform_admins from anon, authenticated;
grant select on table public.platform_admins to authenticated;

drop policy if exists "Platform admins can read their own active membership" on public.platform_admins;
create policy "Platform admins can read their own active membership"
  on public.platform_admins
  for select
  to authenticated
  using (auth.uid() = user_id and is_active = true);

-- A minimal audit table is prepared for privileged administrative operations.
-- Direct client access is deliberately disabled; future server-only actions
-- should write audit records using a trusted backend credential.
create table if not exists public.platform_admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists platform_admin_audit_logs_created_at_idx
  on public.platform_admin_audit_logs (created_at desc);
create index if not exists platform_admin_audit_logs_actor_idx
  on public.platform_admin_audit_logs (actor_user_id);

alter table public.platform_admin_audit_logs enable row level security;
revoke all on table public.platform_admin_audit_logs from anon, authenticated;

-- Optional SQL helper for future RLS policies and server-side checks.
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.platform_admins
    where user_id = auth.uid()
      and is_active = true
  );
$$;

revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;
