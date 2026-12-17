-- Column-level privacy for the two public tables.
-- Row rules already decide WHICH companions and agencies are visible; this decides WHICH
-- FIELDS. Unreviewed text (about_draft), review states and the private link to the
-- person's account are never readable through the API, even for listed profiles.
-- Owners and admins read the full row through the functions below.

revoke select on public.companions from anon, authenticated;
grant select (id, agency_id, display_name, slug, city, suburb, about_live, age, languages, visits,
              verified_clients_only, available_now, available_until, is_published, created_at, updated_at)
  on public.companions to anon, authenticated;

revoke select on public.agencies from anon, authenticated;
grant select (id, name, slug, city, suburb, phone, about_live, status, created_at)
  on public.agencies to anon, authenticated;

-- The signed-in companion's own full profile (including draft text and review state).
create function public.my_companion_profile() returns setof public.companions
language sql stable security definer set search_path = public as $$
  select * from public.companions where account_id = auth.uid();
$$;

-- The signed-in agency owner's own full agency row.
create function public.my_agency_profile() returns setof public.agencies
language sql stable security definer set search_path = public as $$
  select * from public.agencies where owner_id = auth.uid();
$$;

-- Admin: all text waiting for review, with who wrote it.
create function public.admin_pending_texts()
returns table (kind text, id uuid, title text, draft text, live text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select 'companion'::text, c.id, c.display_name, c.about_draft, c.about_live, c.updated_at
      from public.companions c where c.about_status = 'pending' and c.about_draft is not null
    union all
    select 'agency'::text, a.id, a.name, a.about_draft, a.about_live, a.created_at
      from public.agencies a where a.about_status = 'pending' and a.about_draft is not null
    union all
    select 'request'::text, r.id, r.booking_type || ' · ' || r.city, r.note_draft, r.note_live, r.created_at
      from public.requests r where r.note_status = 'pending' and r.note_draft is not null and r.status = 'open'
    order by 6;
end;
$$;

-- Admin: agencies waiting for their business check, with ABN and owner nickname.
create function public.admin_pending_agencies()
returns table (id uuid, name text, slug text, abn text, city text, owner_nickname text, owner_verified boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select a.id, a.name, a.slug, a.abn, a.city, acc.nickname, acc.id_status = 'approved', a.created_at
      from public.agencies a join public.accounts acc on acc.id = a.owner_id
     where a.status = 'pending'
     order by a.created_at;
end;
$$;

revoke execute on function public.my_companion_profile(), public.my_agency_profile(),
  public.admin_pending_texts(), public.admin_pending_agencies() from public, anon;
grant execute on function public.my_companion_profile(), public.my_agency_profile(),
  public.admin_pending_texts(), public.admin_pending_agencies() to authenticated;

-- The message rule needs the companion's account to check for blocks, which is no longer
-- readable directly, so it moves into a protected function.
create function public.can_send_message(p_conversation uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversations cv
    join public.companions c on c.id = cv.companion_id
    where cv.id = p_conversation
      and (cv.client_id = auth.uid() or c.account_id = auth.uid())
      and cv.delete_after >= now()
      and not public.is_blocked_between(cv.client_id, c.account_id)
      and public.is_verified(cv.client_id)
      and not exists (select 1 from public.accounts a where a.id = c.account_id and a.is_suspended)
  );
$$;
revoke execute on function public.can_send_message(uuid) from public, anon;
grant execute on function public.can_send_message(uuid) to authenticated;

drop policy messages_send on public.messages;
create policy messages_send on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_send_message(conversation_id));
