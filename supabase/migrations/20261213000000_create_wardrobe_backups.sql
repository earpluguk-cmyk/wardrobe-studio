-- My Wardrobe: private Supabase backup storage
-- Run once in Supabase SQL Editor. This creates a private bucket and
-- restricts every object to the authenticated user named by its first path segment.
-- The app will store backups at: <auth-user-id>/wardrobe-backup.json

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wardrobe-backups',
  'wardrobe-backups',
  false,
  52428800,
  array['application/json']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = array['application/json'];

drop policy if exists "Users can read their own wardrobe backups" on storage.objects;
create policy "Users can read their own wardrobe backups"
on storage.objects for select
to authenticated
using (
  bucket_id = 'wardrobe-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users can upload their own wardrobe backups" on storage.objects;
create policy "Users can upload their own wardrobe backups"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'wardrobe-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users can update their own wardrobe backups" on storage.objects;
create policy "Users can update their own wardrobe backups"
on storage.objects for update
to authenticated
using (
  bucket_id = 'wardrobe-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
  bucket_id = 'wardrobe-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users can delete their own wardrobe backups" on storage.objects;
create policy "Users can delete their own wardrobe backups"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'wardrobe-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);
