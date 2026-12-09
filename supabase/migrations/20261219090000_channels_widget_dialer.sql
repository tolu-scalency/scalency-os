-- Inbox channels, website chat widget and call transcripts (SQL-31).
--
-- 1. Messages can be WhatsApp, Instagram, Facebook Messenger or website chat as well as email and text.
-- 2. The AI setter answers on whichever channel the lead used.
-- 3. chat_widgets: each workspace's website chat bubble. chat_sessions: one per visitor (server only).
-- 4. channel_connections: a workspace's Meta connections (WhatsApp number, Facebook page, Instagram
--    account). The access token is stored sealed and only the server can read it.
-- 5. contact_handles: how each contact is known on those channels (their WhatsApp number, Instagram
--    or Messenger id, chat session), so replies find the right person. Server only.
-- 6. calls: AI score and tips next to the transcript and summary already there.

-- 1. Channels -------------------------------------------------------------------------------------
alter table public.messages drop constraint if exists messages_channel_check;
alter table public.messages add constraint messages_channel_check
  check (channel in ('email', 'sms', 'whatsapp', 'instagram', 'messenger', 'chat'));
-- Only emails need a subject (this used to say "texts are the only messages without one").
alter table public.messages drop constraint if exists messages_check;
alter table public.messages drop constraint if exists messages_subject_check;
alter table public.messages add constraint messages_subject_check check (channel <> 'email' or subject is not null);

-- 2. The AI setter answers on the channel the lead wrote on -----------------------------------------
create or replace function public.setter_on_inbound() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.direction <> 'inbound' or new.contact_id is null then
    return new;
  end if;
  update public.setter_threads t
     set pending_reply_at = now(), last_inbound_at = now(),
         state = case when t.state = 'finished' then 'active' else t.state end,
         channel = case new.channel
           when 'email' then 'Email'
           when 'whatsapp' then 'WhatsApp'
           when 'instagram' then 'Instagram'
           when 'messenger' then 'Messenger'
           when 'chat' then 'Chat'
           else 'SMS' end
   where t.contact_id = new.contact_id
     and t.state in ('active', 'finished')
     and exists (select 1 from public.setter_agents a where a.id = t.agent_id and a.engine = 'scalency' and a.status <> 'off');
  return new;
end;
$$;
revoke execute on function public.setter_on_inbound() from public, anon, authenticated;

-- 3. Website chat ---------------------------------------------------------------------------------
create table if not exists public.chat_widgets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.accounts on delete cascade,
  public_key text not null unique default replace(gen_random_uuid()::text, '-', ''),
  enabled boolean not null default true,
  title text not null default 'Chat with us' check (length(title) between 1 and 60),
  greeting text not null default 'Hi! How can we help today?' check (length(greeting) between 1 and 300),
  colour text check (colour is null or colour ~ '^#[0-9a-fA-F]{6}$'),
  position text not null default 'right' check (position in ('right', 'left')),
  ask_details boolean not null default true,
  ai_reply boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.chat_widgets enable row level security;
drop policy if exists "Chat widget: read" on public.chat_widgets;
create policy "Chat widget: read" on public.chat_widgets for select to authenticated using (public.is_account_member(account_id));
drop policy if exists "Chat widget: create" on public.chat_widgets;
create policy "Chat widget: create" on public.chat_widgets for insert to authenticated
  with check (account_id in (select public.accounts_where_i_can('settings.manage')));
drop policy if exists "Chat widget: edit" on public.chat_widgets;
create policy "Chat widget: edit" on public.chat_widgets for update to authenticated
  using (account_id in (select public.accounts_where_i_can('settings.manage')))
  with check (account_id in (select public.accounts_where_i_can('settings.manage')));
grant select, insert on public.chat_widgets to authenticated;
grant update (enabled, title, greeting, colour, position, ask_details, ai_reply, updated_at) on public.chat_widgets to authenticated;
grant select, insert, update, delete on public.chat_widgets to service_role;

create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  widget_id uuid not null references public.chat_widgets on delete cascade,
  token text not null unique,
  contact_id uuid,
  page_url text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists chat_sessions_contact_idx on public.chat_sessions (contact_id);
alter table public.chat_sessions enable row level security;
revoke all on public.chat_sessions from anon, authenticated;
grant select, insert, update, delete on public.chat_sessions to service_role;

-- 4. Meta connections (server only: the token never reaches the browser) ----------------------------
create table if not exists public.channel_connections (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  kind text not null check (kind in ('whatsapp', 'instagram', 'messenger')),
  external_id text not null check (length(external_id) between 3 and 64),
  label text not null default '' check (length(label) <= 80),
  token_sealed text not null,
  status text not null default 'connected' check (status in ('connected', 'error')),
  last_error text,
  created_at timestamptz not null default now(),
  unique (kind, external_id)
);
create index if not exists channel_connections_account_idx on public.channel_connections (account_id);
alter table public.channel_connections enable row level security;
revoke all on public.channel_connections from anon, authenticated;
grant select, insert, update, delete on public.channel_connections to service_role;

-- 5. Contact handles (server only) ----------------------------------------------------------------
create table if not exists public.contact_handles (
  account_id uuid not null references public.accounts on delete cascade,
  contact_id uuid not null,
  kind text not null check (kind in ('whatsapp', 'instagram', 'messenger', 'chat')),
  handle text not null check (length(handle) between 1 and 128),
  created_at timestamptz not null default now(),
  primary key (account_id, kind, handle),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete cascade
);
create index if not exists contact_handles_contact_idx on public.contact_handles (contact_id);
alter table public.contact_handles enable row level security;
revoke all on public.contact_handles from anon, authenticated;
grant select, insert, update, delete on public.contact_handles to service_role;

-- 6. Calls: AI score and coaching tips --------------------------------------------------------------
alter table public.calls add column if not exists ai_score integer check (ai_score is null or ai_score between 0 and 100);
alter table public.calls add column if not exists ai_tips jsonb;
alter table public.calls add column if not exists transcript_status text check (transcript_status is null or transcript_status in ('listening', 'done', 'off'));

-- Live transcript lines arrive one at a time while the call is on; this adds each one safely.
create or replace function public.append_call_transcript(target_call uuid, line text)
returns void language sql security definer set search_path = '' as $$
  update public.calls
     set transcript = left(coalesce(transcript || E'\n', '') || left(line, 2000), 60000)
   where id = target_call;
$$;
revoke execute on function public.append_call_transcript(uuid, text) from public, anon, authenticated;
grant execute on function public.append_call_transcript(uuid, text) to service_role;

notify pgrst, 'reload schema';
