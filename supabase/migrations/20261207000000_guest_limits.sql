-- Limits for guest (anonymous) accounts, so a public demo can't be used to fill the database or storage.
-- Anonymous users hold the "authenticated" role, so the owner-only policies already apply to them.

-- Guests can't upload images. Restrictive: this narrows the existing insert policy, it grants nothing.
create policy card_images_no_guest_uploads on storage.objects as restrictive for insert to authenticated
  with check (
    bucket_id <> 'card-images'
    or coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

-- Guests are capped at 100 cards and 12 lanes.
create or replace function public.enforce_guest_limits() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  total int;
begin
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    if tg_table_name = 'cards' then
      select count(*) into total from public.cards where user_id = new.user_id;
      if total >= 100 then raise exception 'The demo is limited to 100 cards.'; end if;
    else
      select count(*) into total from public.projects where user_id = new.user_id;
      if total >= 12 then raise exception 'The demo is limited to 12 lanes.'; end if;
    end if;
  end if;
  return new;
end $$;

create trigger cards_guest_limit before insert on public.cards
  for each row execute function public.enforce_guest_limits();
create trigger projects_guest_limit before insert on public.projects
  for each row execute function public.enforce_guest_limits();
