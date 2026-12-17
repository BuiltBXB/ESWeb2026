-- Velour: initial schema
-- Privacy model, enforced in the database (not just the app):
--   * Nobody but the owner and admins can read an account (real identity, ID status).
--   * Companions see client requests only through board_requests(), which exposes
--     a nickname, a verified flag and a reference count - never an account id.
--   * Clients can only message a companion after accepting that companion's interest.
--   * Nothing an advertiser writes is public until an admin approves it
--     (profile text, photos, agency details, request notes).
--   * Companions may send at most 5 interests per Brisbane day.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('client', 'companion', 'agency', 'admin');
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.request_status as enum ('open', 'closed');
create type public.interest_status as enum ('sent', 'accepted', 'declined', 'withdrawn');
create type public.report_status as enum ('open', 'actioned', 'dismissed');

-- ---------------------------------------------------------------------------
-- Accounts (one per auth user; private)
-- ---------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  nickname text not null check (char_length(nickname) between 2 and 30),
  home_city text not null default 'Brisbane' check (home_city in ('Brisbane', 'Gold Coast')),
  id_status public.review_status not null default 'pending',
  is_suspended boolean not null default false,
  created_at timestamptz not null default now()
);

-- Helper checks. SECURITY DEFINER so policies can use them without exposing accounts.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts
    where id = auth.uid() and role = 'admin' and not is_suspended
  );
$$;

create function public.is_verified(p_account uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts
    where id = p_account and id_status = 'approved' and not is_suspended
  );
$$;

create function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.accounts where id = auth.uid();
$$;

-- New sign-ups get an account row. Role comes from sign-up metadata and can never be admin.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role public.user_role;
begin
  v_role := coalesce(nullif(new.raw_user_meta_data ->> 'role', ''), 'client')::public.user_role;
  if v_role = 'admin' then
    v_role := 'client';
  end if;
  insert into public.accounts (id, role, nickname, home_city)
  values (
    new.id,
    v_role,
    coalesce(nullif(new.raw_user_meta_data ->> 'nickname', ''), 'member' || substr(new.id::text, 1, 6)),
    coalesce(nullif(new.raw_user_meta_data ->> 'home_city', ''), 'Brisbane')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Agencies
-- ---------------------------------------------------------------------------
create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.accounts (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  abn text not null check (abn ~ '^[0-9]{11}$'),
  city text not null check (city in ('Brisbane', 'Gold Coast')),
  suburb text,
  phone text,
  about_draft text check (char_length(about_draft) <= 2000),
  about_live text,
  about_status public.review_status not null default 'pending',
  status public.review_status not null default 'pending', -- business check (ABN)
  created_at timestamptz not null default now()
);

create function public.agency_is_listable(p_agency uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.agencies a
    where a.id = p_agency and a.status = 'approved' and public.is_verified(a.owner_id)
  );
$$;

create function public.my_agency_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.agencies where owner_id = auth.uid();
$$;

-- Codes an agency gives a companion so the companion can join (companion's consent).
create table public.agency_invites (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  created_at timestamptz not null default now(),
  used_by uuid references public.accounts (id) on delete set null,
  used_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Companions (public listing)
-- ---------------------------------------------------------------------------
create table public.companions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.accounts (id) on delete cascade,
  agency_id uuid references public.agencies (id) on delete set null,
  agency_consent_at timestamptz,
  display_name text not null check (char_length(display_name) between 2 and 40),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  city text not null check (city in ('Brisbane', 'Gold Coast')),
  suburb text,
  about_draft text check (char_length(about_draft) <= 2000),
  about_live text,
  about_status public.review_status not null default 'pending',
  age smallint check (age between 18 and 99),
  languages text[] not null default '{English}',
  visits text check (visits in ('Incall', 'Outcall', 'Incall and outcall')),
  verified_clients_only boolean not null default true,
  available_now boolean not null default false,
  available_until timestamptz,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((agency_id is null) = (agency_consent_at is null))
);

create index companions_city_idx on public.companions (city) where is_published;

create function public.companion_is_listable(p_companion uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.companions c
    where c.id = p_companion
      and c.is_published
      and public.is_verified(c.account_id)
      and (c.agency_id is null or public.agency_is_listable(c.agency_id))
  );
$$;

create function public.my_companion_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.companions where account_id = auth.uid();
$$;

-- Editing the About text sends it back for review; touching the row bumps updated_at.
create function public.companions_before_update() returns trigger
language plpgsql as $$
begin
  if new.about_draft is distinct from old.about_draft then
    new.about_status := 'pending';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger companions_before_update before update on public.companions
for each row execute function public.companions_before_update();

create function public.agencies_before_update() returns trigger
language plpgsql as $$
begin
  if new.about_draft is distinct from old.about_draft then
    new.about_status := 'pending';
  end if;
  return new;
end;
$$;
create trigger agencies_before_update before update on public.agencies
for each row execute function public.agencies_before_update();

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  companion_id uuid not null references public.companions (id) on delete cascade,
  storage_path text not null unique,
  status public.review_status not null default 'pending',
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.rates (
  id uuid primary key default gen_random_uuid(),
  companion_id uuid not null references public.companions (id) on delete cascade,
  label text not null check (char_length(label) between 2 and 40),
  price_cents integer not null check (price_cents > 0),
  sort smallint not null default 0
);

create table public.tours (
  id uuid primary key default gen_random_uuid(),
  companion_id uuid not null references public.companions (id) on delete cascade,
  city text not null check (char_length(city) between 2 and 60),
  starts_on date not null,
  ends_on date not null,
  check (ends_on >= starts_on)
);

create table public.tour_follows (
  client_id uuid not null references public.accounts (id) on delete cascade,
  companion_id uuid not null references public.companions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, companion_id)
);

create table public.saves (
  client_id uuid not null references public.accounts (id) on delete cascade,
  companion_id uuid not null references public.companions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_id, companion_id)
);

-- ---------------------------------------------------------------------------
-- Requests, interests, conversations
-- ---------------------------------------------------------------------------
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.accounts (id) on delete cascade,
  booking_type text not null check (booking_type in ('Dinner date', 'One hour', 'Two hours', 'Overnight', 'Event companion')),
  city text not null check (city in ('Brisbane', 'Gold Coast')),
  area text check (char_length(area) <= 60),
  request_date date not null,
  time_window text not null check (char_length(time_window) between 2 and 40),
  open_to text not null default 'all' check (open_to in ('all', 'independents', 'agencies')),
  note_draft text check (char_length(note_draft) <= 280),
  note_live text,
  note_status public.review_status not null default 'pending',
  status public.request_status not null default 'open',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index requests_board_idx on public.requests (city, status, expires_at);

create table public.interests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  companion_id uuid not null references public.companions (id) on delete cascade,
  status public.interest_status not null default 'sent',
  created_at timestamptz not null default now(),
  unique (request_id, companion_id)
);
create index interests_companion_day_idx on public.interests (companion_id, created_at);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  interest_id uuid not null unique references public.interests (id) on delete cascade,
  client_id uuid not null references public.accounts (id) on delete cascade,
  companion_id uuid not null references public.companions (id) on delete cascade,
  created_at timestamptz not null default now(),
  delete_after timestamptz not null
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.accounts (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create function public.is_conversation_member(p_conversation uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversations cv
    join public.companions c on c.id = cv.companion_id
    where cv.id = p_conversation
      and (cv.client_id = auth.uid() or c.account_id = auth.uid())
  );
$$;

-- A companion vouches for a client they've met through the site.
create table public.client_references (
  companion_id uuid not null references public.companions (id) on delete cascade,
  client_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (companion_id, client_id)
);

-- ---------------------------------------------------------------------------
-- Safety: blocks, reports, ID checks, audit log
-- ---------------------------------------------------------------------------
create table public.blocks (
  blocker_id uuid not null references public.accounts (id) on delete cascade,
  blocked_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.accounts (id) on delete cascade,
  target_type text not null check (target_type in ('companion', 'agency', 'client', 'request', 'message', 'photo')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 3 and 1000),
  status public.report_status not null default 'open',
  handled_by uuid references public.accounts (id),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);

-- Files live in the private "id-documents" storage bucket; only paths are stored here.
create table public.id_checks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  document_path text not null,
  selfie_path text not null,
  status public.review_status not null default 'pending',
  reviewed_by uuid references public.accounts (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.accounts (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid,
  created_at timestamptz not null default now()
);

create function public.log_action(p_action text, p_type text, p_target uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, target_type, target_id)
  values (auth.uid(), p_action, p_type, p_target);
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.accounts enable row level security;
alter table public.agencies enable row level security;
alter table public.agency_invites enable row level security;
alter table public.companions enable row level security;
alter table public.photos enable row level security;
alter table public.rates enable row level security;
alter table public.tours enable row level security;
alter table public.tour_follows enable row level security;
alter table public.saves enable row level security;
alter table public.requests enable row level security;
alter table public.interests enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.client_references enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.id_checks enable row level security;
alter table public.audit_log enable row level security;

-- accounts: yourself or admin only
create policy accounts_select on public.accounts for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy accounts_update_own on public.accounts for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- agencies
create policy agencies_public on public.agencies for select to anon, authenticated
  using (public.agency_is_listable(id) or owner_id = auth.uid() or public.is_admin());
create policy agencies_insert_own on public.agencies for insert to authenticated
  with check (owner_id = auth.uid() and public.my_role() = 'agency' and status = 'pending'
              and about_status = 'pending' and about_live is null);
create policy agencies_update_own on public.agencies for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy invites_agency on public.agency_invites for select to authenticated
  using (agency_id = public.my_agency_id() or public.is_admin());
create policy invites_insert on public.agency_invites for insert to authenticated
  with check (agency_id = public.my_agency_id() and used_by is null);
create policy invites_delete on public.agency_invites for delete to authenticated
  using (agency_id = public.my_agency_id() and used_by is null);

-- companions
create policy companions_public on public.companions for select to anon, authenticated
  using (public.companion_is_listable(id) or account_id = auth.uid()
         or agency_id = public.my_agency_id() or public.is_admin());
create policy companions_insert_own on public.companions for insert to authenticated
  with check (account_id = auth.uid() and public.my_role() = 'companion'
              and agency_id is null and about_live is null and about_status = 'pending');
create policy companions_update_own on public.companions for update to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid());

-- photos: approved photos of listed companions are public
create policy photos_public on public.photos for select to anon, authenticated
  using ((status = 'approved' and public.companion_is_listable(companion_id))
         or companion_id = public.my_companion_id() or public.is_admin());
create policy photos_insert_own on public.photos for insert to authenticated
  with check (companion_id = public.my_companion_id() and status = 'pending'
              and storage_path like auth.uid()::text || '/%');
create policy photos_delete_own on public.photos for delete to authenticated
  using (companion_id = public.my_companion_id());

-- rates and tours
create policy rates_public on public.rates for select to anon, authenticated
  using (public.companion_is_listable(companion_id) or companion_id = public.my_companion_id() or public.is_admin());
create policy rates_write_own on public.rates for all to authenticated
  using (companion_id = public.my_companion_id()) with check (companion_id = public.my_companion_id());
create policy tours_public on public.tours for select to anon, authenticated
  using (public.companion_is_listable(companion_id) or companion_id = public.my_companion_id() or public.is_admin());
create policy tours_write_own on public.tours for all to authenticated
  using (companion_id = public.my_companion_id()) with check (companion_id = public.my_companion_id());

-- follows and saves: the client's own private lists
create policy follows_own on public.tour_follows for all to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid() and public.companion_is_listable(companion_id));
create policy saves_own on public.saves for all to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid() and public.companion_is_listable(companion_id));

-- requests: client sees and edits their own; companions use board_requests()
create policy requests_own on public.requests for select to authenticated
  using (client_id = auth.uid() or public.is_admin());
create policy requests_insert_own on public.requests for insert to authenticated
  with check (client_id = auth.uid() and public.my_role() = 'client' and public.is_verified()
              and status = 'open' and note_live is null and note_status = 'pending'
              and request_date >= current_date and expires_at <= now() + interval '14 days');
create policy requests_update_own on public.requests for update to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid());

-- interests: written only through send_interest() / respond_to_interest()
create policy interests_visible on public.interests for select to authenticated
  using (companion_id = public.my_companion_id()
         or exists (select 1 from public.requests r where r.id = request_id and r.client_id = auth.uid())
         or public.is_admin());

-- conversations and messages: members only
create policy conversations_members on public.conversations for select to authenticated
  using (public.is_conversation_member(id) or public.is_admin());
create policy messages_members on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy messages_send on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id)
              and not exists (
                select 1 from public.conversations cv
                join public.companions c on c.id = cv.companion_id
                where cv.id = messages.conversation_id
                  and (cv.delete_after < now() or public.is_blocked_between(cv.client_id, c.account_id))
              ));

-- references: a companion can vouch only for a client they had an accepted conversation with
create policy references_companion on public.client_references for select to authenticated
  using (companion_id = public.my_companion_id() or public.is_admin());
create policy references_insert on public.client_references for insert to authenticated
  with check (companion_id = public.my_companion_id()
              and exists (select 1 from public.conversations cv
                          where cv.companion_id = client_references.companion_id
                            and cv.client_id = client_references.client_id));
create policy references_delete on public.client_references for delete to authenticated
  using (companion_id = public.my_companion_id());

-- blocks and reports
create policy blocks_own on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and handled_by is null);
create policy reports_select on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_admin());

-- ID checks: you can submit and see your own; admins review through review_id_check()
create policy id_checks_own on public.id_checks for select to authenticated
  using (account_id = auth.uid() or public.is_admin());
create policy id_checks_insert on public.id_checks for insert to authenticated
  with check (account_id = auth.uid() and status = 'pending' and reviewed_by is null
              and document_path like auth.uid()::text || '/%' and selfie_path like auth.uid()::text || '/%');

create policy audit_admin on public.audit_log for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Table privileges: lock everything down, then grant only what's needed.
-- (Column lists stop users changing fields such as role, id_status or status.)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.agencies, public.companions, public.photos, public.rates, public.tours to anon, authenticated;
grant select on public.accounts, public.agency_invites, public.tour_follows, public.saves, public.requests,
  public.interests, public.conversations, public.messages, public.client_references, public.blocks,
  public.reports, public.id_checks, public.audit_log to authenticated;

grant update (nickname, home_city) on public.accounts to authenticated;
grant insert (owner_id, name, slug, abn, city, suburb, phone, about_draft) on public.agencies to authenticated;
grant update (suburb, phone, about_draft) on public.agencies to authenticated;
grant insert (agency_id) on public.agency_invites to authenticated;
grant delete on public.agency_invites to authenticated;
grant insert (account_id, display_name, slug, city, suburb, about_draft, age, languages, visits, verified_clients_only)
  on public.companions to authenticated;
grant update (suburb, about_draft, languages, visits, verified_clients_only, available_now, available_until, is_published)
  on public.companions to authenticated;
grant insert (companion_id, storage_path, sort), delete on public.photos to authenticated;
grant insert, update, delete on public.rates, public.tours to authenticated;
grant insert, delete on public.tour_follows, public.saves, public.blocks, public.client_references to authenticated;
grant insert (client_id, booking_type, city, area, request_date, time_window, open_to, note_draft) on public.requests to authenticated;
grant update (status) on public.requests to authenticated;
grant insert (conversation_id, sender_id, body) on public.messages to authenticated;
grant insert (reporter_id, target_type, target_id, reason) on public.reports to authenticated;
grant insert (account_id, document_path, selfie_path) on public.id_checks to authenticated;

-- ---------------------------------------------------------------------------
-- App functions (RPC)
-- ---------------------------------------------------------------------------

-- The request board a verified companion sees. No account ids leave this function.
create function public.board_requests(p_city text)
returns table (
  id uuid, booking_type text, city text, area text, request_date date, time_window text,
  open_to text, note text, created_at timestamptz, client_nickname text,
  client_reference_count integer, already_sent boolean
)
language sql stable security definer set search_path = public as $$
  select r.id, r.booking_type, r.city, r.area, r.request_date, r.time_window, r.open_to,
         case when r.note_status = 'approved' then r.note_live end,
         r.created_at, a.nickname,
         (select count(*)::int from public.client_references cr where cr.client_id = r.client_id),
         exists (select 1 from public.interests i where i.request_id = r.id and i.companion_id = me.id)
  from public.requests r
  join public.accounts a on a.id = r.client_id
  cross join (select c.id, c.agency_id, c.account_id from public.companions c where c.account_id = auth.uid()) me
  where public.companion_is_listable(me.id)
    and r.city = p_city
    and r.status = 'open'
    and r.expires_at > now()
    and r.request_date >= current_date
    and public.is_verified(r.client_id)
    and not public.is_blocked_between(r.client_id, me.account_id)
    and (r.open_to = 'all'
         or (r.open_to = 'independents' and me.agency_id is null)
         or (r.open_to = 'agencies' and me.agency_id is not null))
  order by r.created_at desc;
$$;

create function public.interests_left_today() returns integer
language sql stable security definer set search_path = public as $$
  select greatest(0, 5 - count(*)::int)
  from public.interests i
  where i.companion_id = public.my_companion_id()
    and i.created_at >= (date_trunc('day', now() at time zone 'Australia/Brisbane') at time zone 'Australia/Brisbane');
$$;

create function public.send_interest(p_request uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_me public.companions%rowtype;
  v_req public.requests%rowtype;
  v_id uuid;
begin
  select * into v_me from public.companions where account_id = auth.uid();
  if v_me.id is null or not public.companion_is_listable(v_me.id) then
    raise exception 'Only verified, published companions can send interest';
  end if;
  select * into v_req from public.requests where id = p_request for update;
  if v_req.id is null or v_req.status <> 'open' or v_req.expires_at <= now()
     or not public.is_verified(v_req.client_id) then
    raise exception 'This request is no longer open';
  end if;
  if public.is_blocked_between(v_req.client_id, v_me.account_id) then
    raise exception 'This request is no longer open';
  end if;
  if (v_req.open_to = 'independents' and v_me.agency_id is not null)
     or (v_req.open_to = 'agencies' and v_me.agency_id is null) then
    raise exception 'This request is not open to you';
  end if;
  perform pg_advisory_xact_lock(hashtext('interest-limit:' || v_me.id::text));
  if public.interests_left_today() <= 0 then
    raise exception 'You have used all 5 interests for today';
  end if;
  insert into public.interests (request_id, companion_id) values (p_request, v_me.id)
  returning id into v_id;
  return v_id;
end;
$$;

-- Client accepts or declines. Accepting opens a private conversation,
-- deleted 30 days after the booking date.
create function public.respond_to_interest(p_interest uuid, p_accept boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_int public.interests%rowtype;
  v_req public.requests%rowtype;
  v_conv uuid;
begin
  select * into v_int from public.interests where id = p_interest for update;
  select * into v_req from public.requests where id = v_int.request_id;
  if v_int.id is null or v_req.client_id <> auth.uid() then
    raise exception 'Not your request';
  end if;
  if v_int.status <> 'sent' then
    raise exception 'Already answered';
  end if;
  if not p_accept then
    update public.interests set status = 'declined' where id = p_interest;
    return null;
  end if;
  if not public.is_verified() then
    raise exception 'Your passport must be verified';
  end if;
  update public.interests set status = 'accepted' where id = p_interest;
  insert into public.conversations (interest_id, client_id, companion_id, delete_after)
  values (p_interest, v_req.client_id, v_int.companion_id, (v_req.request_date + 30)::timestamptz)
  returning id into v_conv;
  return v_conv;
end;
$$;

-- Conversation list with the other person's public name only.
create function public.my_conversations()
returns table (id uuid, partner_name text, partner_companion_slug text, last_message text,
               last_at timestamptz, delete_after timestamptz)
language sql stable security definer set search_path = public as $$
  select cv.id,
         case when cv.client_id = auth.uid() then c.display_name else a.nickname end,
         case when cv.client_id = auth.uid() then c.slug end,
         (select m.body from public.messages m where m.conversation_id = cv.id order by m.created_at desc limit 1),
         (select max(m.created_at) from public.messages m where m.conversation_id = cv.id),
         cv.delete_after
  from public.conversations cv
  join public.companions c on c.id = cv.companion_id
  join public.accounts a on a.id = cv.client_id
  where cv.client_id = auth.uid() or c.account_id = auth.uid()
  order by 5 desc nulls last;
$$;

-- Companion joins an agency with the code the agency gave them. This is their consent.
create function public.join_agency(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_inv public.agency_invites%rowtype;
  v_me uuid := public.my_companion_id();
begin
  if v_me is null then raise exception 'Create your companion profile first'; end if;
  select * into v_inv from public.agency_invites where code = p_code for update;
  if v_inv.code is null or v_inv.used_by is not null then raise exception 'Invalid or used code'; end if;
  update public.agency_invites set used_by = auth.uid(), used_at = now() where code = p_code;
  update public.companions set agency_id = v_inv.agency_id, agency_consent_at = now() where id = v_me;
  perform public.log_action('join_agency', 'agency', v_inv.agency_id);
  return v_inv.agency_id;
end;
$$;

create function public.leave_agency() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.companions set agency_id = null, agency_consent_at = null where account_id = auth.uid();
end;
$$;

-- Deletes conversations (and their messages) past their delete date. Schedule daily.
create function public.purge_expired_conversations() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.conversations where delete_after < now();
  get diagnostics n = row_count;
  update public.requests set status = 'closed' where status = 'open' and (expires_at < now() or request_date < current_date);
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin functions
-- ---------------------------------------------------------------------------
create function public.assert_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
end;
$$;

create function public.review_id_check(p_check uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  perform public.assert_admin();
  update public.id_checks
     set status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end,
         reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_check and status = 'pending'
   returning account_id into v_account;
  if v_account is null then raise exception 'Check not found or already reviewed'; end if;
  update public.accounts
     set id_status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end
   where id = v_account;
  perform public.log_action(case when p_approve then 'approve_id' else 'reject_id' end, 'account', v_account);
end;
$$;

create function public.review_agency(p_agency uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  update public.agencies
     set status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end
   where id = p_agency;
  perform public.log_action(case when p_approve then 'approve_agency' else 'reject_agency' end, 'agency', p_agency);
end;
$$;

create function public.review_photo(p_photo uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  update public.photos
     set status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end
   where id = p_photo;
  perform public.log_action(case when p_approve then 'approve_photo' else 'reject_photo' end, 'photo', p_photo);
end;
$$;

-- p_kind: 'companion', 'agency' or 'request'. Approving copies the draft text live.
create function public.review_text(p_kind text, p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  if p_kind = 'companion' then
    update public.companions
       set about_live = case when p_approve then about_draft else about_live end,
           about_status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end
     where id = p_id;
  elsif p_kind = 'agency' then
    update public.agencies
       set about_live = case when p_approve then about_draft else about_live end,
           about_status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end
     where id = p_id;
  elsif p_kind = 'request' then
    update public.requests
       set note_live = case when p_approve then note_draft else null end,
           note_status = case when p_approve then 'approved'::public.review_status else 'rejected'::public.review_status end
     where id = p_id;
  else
    raise exception 'Unknown kind %', p_kind;
  end if;
  perform public.log_action(case when p_approve then 'approve_text' else 'reject_text' end, p_kind, p_id);
end;
$$;

create function public.set_suspended(p_account uuid, p_suspended boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  update public.accounts set is_suspended = p_suspended where id = p_account and role <> 'admin';
  perform public.log_action(case when p_suspended then 'suspend' else 'unsuspend' end, 'account', p_account);
end;
$$;

create function public.handle_report(p_report uuid, p_actioned boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  update public.reports
     set status = case when p_actioned then 'actioned'::public.report_status else 'dismissed'::public.report_status end,
         handled_by = auth.uid(), handled_at = now()
   where id = p_report;
  perform public.log_action(case when p_actioned then 'action_report' else 'dismiss_report' end, 'report', p_report);
end;
$$;

-- Admin queue counts for the moderation screen.
create function public.moderation_counts()
returns table (id_checks bigint, photos bigint, texts bigint, reports bigint, agencies bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query select
    (select count(*) from public.id_checks where status = 'pending'),
    (select count(*) from public.photos where status = 'pending'),
    (select count(*) from public.companions where about_status = 'pending' and about_draft is not null)
      + (select count(*) from public.agencies where about_status = 'pending' and about_draft is not null)
      + (select count(*) from public.requests where note_status = 'pending' and note_draft is not null and status = 'open'),
    (select count(*) from public.reports where status = 'open'),
    (select count(*) from public.agencies where status = 'pending');
end;
$$;

-- Function privileges: nothing for anonymous visitors except the listing checks.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.companion_is_listable(uuid), public.agency_is_listable(uuid),
  public.is_admin(), public.my_agency_id(), public.my_companion_id() to anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.handle_new_user(), public.log_action(text, text, uuid),
  public.purge_expired_conversations() from authenticated;
