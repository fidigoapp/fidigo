-- Persist tenant-scoped merchant branding and loyalty-card presentation.
-- Apply this migration in Supabase SQL Editor after the existing migrations.

begin;

create table if not exists public.merchant_branding_settings (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint merchant_branding_settings_json_object check (jsonb_typeof(settings) = 'object')
);

alter table public.merchant_branding_settings enable row level security;

drop policy if exists "Active merchants read own branding settings" on public.merchant_branding_settings;
create policy "Active merchants read own branding settings"
  on public.merchant_branding_settings for select to authenticated
  using (public.is_active_tenant_member(tenant_id));

drop policy if exists "Active merchants insert own branding settings" on public.merchant_branding_settings;
create policy "Active merchants insert own branding settings"
  on public.merchant_branding_settings for insert to authenticated
  with check (public.is_active_tenant_member(tenant_id));

drop policy if exists "Active merchants update own branding settings" on public.merchant_branding_settings;
create policy "Active merchants update own branding settings"
  on public.merchant_branding_settings for update to authenticated
  using (public.is_active_tenant_member(tenant_id))
  with check (public.is_active_tenant_member(tenant_id));

revoke all on public.merchant_branding_settings from anon, authenticated;
grant select, insert, update on public.merchant_branding_settings to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('merchant-branding', 'merchant-branding', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Active merchants upload own branding assets" on storage.objects;
create policy "Active merchants upload own branding assets"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(
      case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
  );

drop policy if exists "Active merchants update own branding assets" on storage.objects;
create policy "Active merchants update own branding assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Active merchants delete own branding assets" on storage.objects;
create policy "Active merchants delete own branding assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(((storage.foldername(name))[1])::uuid)
  );

commit;

        then ((storage.foldername(name))[1])::uuid
        else null
      end
    )
  );

drop policy if exists "Active merchants update own branding assets" on storage.objects;
create policy "Active merchants update own branding assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(
      case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
  )
  with check (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "Active merchants delete own branding assets" on storage.objects;
create policy "Active merchants delete own branding assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(((storage.foldername(name))[1])::uuid)
  );

commit;

        then ((storage.foldername(name))[1])::uuid
        else null
      end
    )
  )
  with check (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(
      case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
  );

drop policy if exists "Active merchants delete own branding assets" on storage.objects;
create policy "Active merchants delete own branding assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(((storage.foldername(name))[1])::uuid)
  );

commit;

        then ((storage.foldername(name))[1])::uuid
        else null
      end
    )
  );

drop policy if exists "Active merchants delete own branding assets" on storage.objects;
create policy "Active merchants delete own branding assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'merchant-branding'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_tenant_member(
      case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
  );

commit;

        then ((storage.foldername(name))[1])::uuid
        else null
      end
    )
  );

commit;
