-- SQL-28: phone system. Each workspace buys its own numbers and makes and takes calls in the
-- browser. Telnyx is the phone line behind the scenes; customers only ever see Scalency.
--
-- phone_numbers: the numbers a workspace owns. provider 'practice' numbers are for trying the
-- screens before the phone line is switched on: they cost nothing and can't ring.
-- calls: every call, made or received, with who placed it, the outcome, notes and the recording.
-- Recordings are copied into the private call-recordings bucket and played through a short link.

-- 1. Numbers ------------------------------------------------------------------------------------
create table if not exists public.phone_numbers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  number text not null check (number ~ '^\+[1-9][0-9]{6,14}$'),
  label text not null default '' check (length(label) <= 60),
  country text not null default 'GB' check (country ~ '^[A-Z]{2}$'),
  number_type text not null default 'local' check (number_type in ('local', 'mobile', 'toll_free', 'national')),
  can_sms boolean not null default false,
  provider text not null check (provider in ('telnyx', 'practice')),
  provider_id text,
  provider_order_id text,
  status text not null default 'active' check (status in ('pending', 'active', 'released')),
  monthly_cost numeric(10, 2),
  currency text not null default 'USD',
  record_calls boolean not null default true,
  forward_to text check (forward_to is null or forward_to ~ '^\+[1-9][0-9]{6,14}$'),
  bought_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  unique (id, account_id)
);
create unique index if not exists phone_numbers_live_number_idx on public.phone_numbers (number) where status <> 'released';
create index if not exists phone_numbers_account_idx on public.phone_numbers (account_id, created_at desc);
alter table public.phone_numbers enable row level security;

drop policy if exists "Phone numbers: read" on public.phone_numbers;
create policy "Phone numbers: read" on public.phone_numbers for select to authenticated using (public.is_account_member(account_id));
-- Buying and releasing go through the server (it talks to the phone line); people with settings
-- access can rename a number and change recording and forwarding.
drop policy if exists "Phone numbers: edit" on public.phone_numbers;
create policy "Phone numbers: edit" on public.phone_numbers for update to authenticated
  using (account_id in (select public.accounts_where_i_can('settings.manage')))
  with check (account_id in (select public.accounts_where_i_can('settings.manage')));
grant select on public.phone_numbers to authenticated;
grant update (label, record_calls, forward_to) on public.phone_numbers to authenticated;
grant select, insert, update, delete on public.phone_numbers to service_role;

-- 2. Calls --------------------------------------------------------------------------------------
create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  contact_id uuid,
  phone_number_id uuid,
  user_id uuid references auth.users on delete set null,
  direction text not null check (direction in ('outbound', 'inbound')),
  kind text not null default 'person' check (kind in ('person', 'ai')),
  from_number text not null default '',
  to_number text not null default '',
  status text not null default 'starting' check (status in ('starting', 'ringing', 'in_progress', 'completed', 'missed', 'no_answer', 'busy', 'failed', 'practice')),
  test_call boolean not null default false,
  outcome text check (outcome is null or outcome in ('booked', 'interested', 'call_back', 'not_interested', 'voicemail', 'wrong_number', 'other')),
  notes text not null default '' check (length(notes) <= 4000),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  recording_path text,
  transcript text,
  summary text,
  provider text not null default 'telnyx' check (provider in ('telnyx', 'practice')),
  provider_call_id text,
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz,
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id),
  foreign key (phone_number_id, account_id) references public.phone_numbers (id, account_id) on delete set null (phone_number_id)
);
create index if not exists calls_account_idx on public.calls (account_id, started_at desc);
create index if not exists calls_contact_idx on public.calls (contact_id, started_at desc);
create index if not exists calls_provider_idx on public.calls (provider_call_id);
alter table public.calls enable row level security;

drop policy if exists "Calls: read" on public.calls;
create policy "Calls: read" on public.calls for select to authenticated using (public.is_account_member(account_id));
-- People who can make calls can write their outcome and notes. Everything else is set by the server.
drop policy if exists "Calls: log outcome" on public.calls;
create policy "Calls: log outcome" on public.calls for update to authenticated
  using (account_id in (select public.accounts_where_i_can('calls.make')))
  with check (account_id in (select public.accounts_where_i_can('calls.make')));
grant select on public.calls to authenticated;
grant update (outcome, notes) on public.calls to authenticated;
grant select, insert, update, delete on public.calls to service_role;

-- 3. Each workspace's browser phone login on the phone line (server only, never shown) ----------
-- Incoming calls ring only the browsers of the workspace that owns the number.
create table if not exists public.phone_credentials (
  account_id uuid primary key references public.accounts on delete cascade,
  credential_id text not null,
  sip_username text not null,
  created_at timestamptz not null default now()
);
alter table public.phone_credentials enable row level security;
revoke all on public.phone_credentials from anon, authenticated;
grant select, insert, update, delete on public.phone_credentials to service_role;

-- 4. Recordings bucket (private: played through short-lived signed links) -----------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('call-recordings', 'call-recordings', false, 104857600, array['audio/mpeg', 'audio/wav'])
on conflict (id) do nothing;

notify pgrst, 'reload schema';
