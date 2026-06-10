-- Native scanner photo storage.
-- File-only migration for SAM-78 verification; do not auto-apply.
-- Mirrors the web food_photos/progress_photos storage pattern:
-- private bucket, auth.uid() scoped to the first storage path folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'food-photos',
  'food-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'food_photos_storage_select_own'
  ) then
    create policy "food_photos_storage_select_own"
      on storage.objects
      for select
      to authenticated
      using (
        bucket_id = 'food-photos'
        and auth.uid()::text = (storage.foldername(name))[1]
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'food_photos_storage_insert_own'
  ) then
    create policy "food_photos_storage_insert_own"
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'food-photos'
        and auth.uid()::text = (storage.foldername(name))[1]
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'food_photos_storage_delete_own'
  ) then
    create policy "food_photos_storage_delete_own"
      on storage.objects
      for delete
      to authenticated
      using (
        bucket_id = 'food-photos'
        and auth.uid()::text = (storage.foldername(name))[1]
      );
  end if;
end
$$;
