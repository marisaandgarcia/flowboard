-- Lock the app down to its signed-in owner.
-- Before: every policy was "true" for anonymous visitors, so anyone with the public key could read,
-- edit and delete everything. After: only an authenticated user can touch their own rows and files.

-- Refuse to run unless exactly one account exists, so existing data is assigned to the right owner.
do $$ begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Create your account first (expected exactly 1 auth user).';
  end if;
end $$;

-- Ownership column: backfilled to you, then required. New rows default to the signed-in user.
alter table public.cards    add column user_id uuid references auth.users(id) on delete cascade default auth.uid();
alter table public.projects add column user_id uuid references auth.users(id) on delete cascade default auth.uid();
update public.cards    set user_id = (select id from auth.users);
update public.projects set user_id = (select id from auth.users);
alter table public.cards    alter column user_id set not null;
alter table public.projects alter column user_id set not null;
create index cards_user_id_idx    on public.cards(user_id);
create index projects_user_id_idx on public.projects(user_id);

-- Cap attachments per card.
alter table public.cards add constraint cards_image_paths_max check (cardinality(image_paths) <= 10);

-- Remove the open policies.
drop policy cards_select on public.cards;
drop policy cards_insert on public.cards;
drop policy cards_update on public.cards;
drop policy cards_delete on public.cards;
drop policy projects_select on public.projects;
drop policy projects_insert on public.projects;
drop policy projects_update on public.projects;
drop policy projects_delete on public.projects;

-- projects: owner only
create policy projects_select on public.projects for select to authenticated
  using (user_id = (select auth.uid()));
create policy projects_insert on public.projects for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy projects_update on public.projects for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy projects_delete on public.projects for delete to authenticated
  using (user_id = (select auth.uid()));

-- cards: owner only, and a card may only point at one of the owner's own lanes
create policy cards_select on public.cards for select to authenticated
  using (user_id = (select auth.uid()));
create policy cards_insert on public.cards for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (project_id is null or exists (
      select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  );
create policy cards_update on public.cards for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (project_id is null or exists (
      select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())))
  );
create policy cards_delete on public.cards for delete to authenticated
  using (user_id = (select auth.uid()));

-- Least privilege on the tables themselves.
revoke all on public.cards, public.projects from anon;
revoke truncate, trigger, references on public.cards, public.projects from authenticated;

-- Storage: private bucket; files live under "<user id>/<uuid>.jpg"; owner only.
update storage.buckets set public = false where id = 'card-images';
drop policy card_images_select on storage.objects;
drop policy card_images_insert on storage.objects;
drop policy card_images_delete on storage.objects;
create policy card_images_select on storage.objects for select to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy card_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy card_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'card-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
