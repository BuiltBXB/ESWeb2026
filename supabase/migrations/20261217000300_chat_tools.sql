-- Block or vouch from inside a chat, without either side ever handling the other's account id.

create function public.block_conversation_partner(p_conversation uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_client uuid; v_companion_account uuid;
begin
  select cv.client_id, c.account_id into v_client, v_companion_account
    from public.conversations cv join public.companions c on c.id = cv.companion_id
   where cv.id = p_conversation;
  if v_client is null then raise exception 'Conversation not found'; end if;
  if auth.uid() = v_client then
    insert into public.blocks (blocker_id, blocked_id) values (v_client, v_companion_account) on conflict do nothing;
  elsif auth.uid() = v_companion_account then
    insert into public.blocks (blocker_id, blocked_id) values (v_companion_account, v_client) on conflict do nothing;
  else
    raise exception 'Not your conversation';
  end if;
end;
$$;

-- A companion vouches for the client in one of their conversations.
create function public.vouch_for_client(p_conversation uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_client uuid; v_companion uuid;
begin
  select cv.client_id, cv.companion_id into v_client, v_companion
    from public.conversations cv join public.companions c on c.id = cv.companion_id
   where cv.id = p_conversation and c.account_id = auth.uid();
  if v_client is null then raise exception 'Not your conversation'; end if;
  insert into public.client_references (companion_id, client_id) values (v_companion, v_client) on conflict do nothing;
end;
$$;

revoke execute on function public.block_conversation_partner(uuid), public.vouch_for_client(uuid) from public, anon;
grant execute on function public.block_conversation_partner(uuid), public.vouch_for_client(uuid) to authenticated;

-- Admin: the accounts involved in a report, so the right one can be suspended.
create function public.admin_report_accounts(p_report uuid)
returns table (label text, account_id uuid, nickname text, is_suspended boolean)
language plpgsql stable security definer set search_path = public as $$
declare r public.reports%rowtype;
begin
  perform public.assert_admin();
  select * into r from public.reports where id = p_report;
  return query
  with involved(label, aid) as (
    select 'Companion', c.account_id from public.companions c where r.target_type = 'companion' and c.id = r.target_id
    union all select 'Agency owner', a.owner_id from public.agencies a where r.target_type = 'agency' and a.id = r.target_id
    union all select 'Client', r.target_id where r.target_type = 'client'
    union all select 'Client', q.client_id from public.requests q where r.target_type = 'request' and q.id = r.target_id
    union all select 'Companion', c.account_id from public.photos p join public.companions c on c.id = p.companion_id
      where r.target_type = 'photo' and p.id = r.target_id
    union all select 'Client', cv.client_id from public.conversations cv where r.target_type = 'message' and cv.id = r.target_id
    union all select 'Companion', c.account_id from public.conversations cv join public.companions c on c.id = cv.companion_id
      where r.target_type = 'message' and cv.id = r.target_id
    union all select 'Reporter', r.reporter_id
  )
  select i.label, i.aid, acc.nickname, acc.is_suspended from involved i join public.accounts acc on acc.id = i.aid;
end;
$$;

-- Admin: messages of a chat, ONLY when that chat has been reported. Every read is logged.
create function public.admin_report_messages(p_report uuid)
returns table (sender text, body text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare r public.reports%rowtype;
begin
  perform public.assert_admin();
  select * into r from public.reports where id = p_report and target_type = 'message';
  if r.id is null then raise exception 'Not a reported chat'; end if;
  perform public.log_action('read_reported_chat', 'conversation', r.target_id);
  return query
    select acc.nickname, m.body, m.created_at
      from public.messages m join public.accounts acc on acc.id = m.sender_id
     where m.conversation_id = r.target_id
     order by m.created_at;
end;
$$;

revoke execute on function public.admin_report_accounts(uuid), public.admin_report_messages(uuid) from public, anon;
grant execute on function public.admin_report_accounts(uuid), public.admin_report_messages(uuid) to authenticated;
