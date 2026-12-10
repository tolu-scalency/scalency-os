-- Package B (SQL-32): payments, proposals, onboarding, outbound lead generation and marketing tools.
--
-- Payments (payments.manage)
--   payment_settings  one row per workspace: invoice details, bank details, numbering. The workspace's own
--                     Stripe key is stored sealed and only the server can read it.
--   products          services and prices.
--   invoices          one-off or recurring (monthly or yearly) invoices with a public pay page.
--   payment_links     a link anyone can pay, no invoice needed.
--   payments          every payment and refund (Stripe or marked paid by hand).
-- Sales (deals.edit)
--   proposals         proposals with a public page the client signs; can turn into an invoice.
--   onboarding_templates, onboardings   checklists and questions a new client fills in on a public page.
-- Outbound (marketing.manage)
--   lead_searches, outbound_leads       businesses found by niche and area, researched and scored by the AI.
--   outbound_sequences, outbound_enrolments   cold email sequences, one personal email per lead per step.
--   mailbox_limits    daily limit and warm-up for each sending mailbox (email_senders).
--   video_links, video_views            tracked video pages; a view tags the contact.
--   upwork_jobs       jobs pasted in, scored, with an AI-drafted proposal.
-- Marketing (marketing.manage, blog: sites.manage)
--   broadcasts, broadcast_recipients    email and text campaigns to tags or everyone.
--   social_posts      planned posts for Facebook, Instagram, LinkedIn, TikTok and Google Business Profile.
--   link_pages        link in bio pages.
--   quizzes, quiz_responses             scored quizzes that tag leads.
--   webinars, webinar_registrants       sign-up pages with confirmation, reminders and replay emails.
--   blog_posts        blog posts and location pages.
--
-- Events tag the contact (quiz finished, webinar sign-up, video watched, invoice paid, proposal accepted),
-- so any "tag added" workflow can follow up. Public pages read through the server only.

-- Helper: a short random key for public links.
create or replace function public.short_key() returns text
language sql volatile set search_path = '' as $$
  select replace(replace(replace(encode(extensions.gen_random_bytes(12), 'base64'), '+', ''), '/', ''), '=', '')
$$;

-- =================================================================================================
-- Payments
-- =================================================================================================
create table if not exists public.payment_settings (
  account_id uuid primary key references public.accounts on delete cascade,
  business_name text check (business_name is null or length(business_name) <= 120),
  address text check (address is null or length(address) <= 400),
  vat_number text check (vat_number is null or length(vat_number) <= 40),
  bank_details text check (bank_details is null or length(bank_details) <= 600),
  currency text not null default 'GBP' check (currency in ('GBP', 'USD', 'EUR', 'CAD', 'AUD', 'NGN')),
  invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Z0-9-]{1,10}$'),
  next_number integer not null default 1 check (next_number > 0),
  tag_on_paid text check (tag_on_paid is null or length(tag_on_paid) <= 60),
  remind_overdue boolean not null default true,
  stripe_key_sealed text,
  stripe_ready boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  description text check (description is null or length(description) <= 600),
  price_pence integer not null check (price_pence between 0 and 100000000),
  interval text not null default 'one_off' check (interval in ('one_off', 'month', 'year')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_account_idx on public.products (account_id, active);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  contact_id uuid,
  number text not null,
  public_key text not null unique default public.short_key(),
  title text check (title is null or length(title) <= 160),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  total_pence integer not null default 0 check (total_pence >= 0),
  currency text not null default 'GBP',
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'void')),
  due_on date,
  notes text check (notes is null or length(notes) <= 2000),
  recurring text check (recurring is null or recurring in ('month', 'year')),
  next_issue_on date,
  parent_id uuid references public.invoices on delete set null,
  stripe_session_id text,
  sent_at timestamptz,
  viewed_at timestamptz,
  paid_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, number),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists invoices_account_idx on public.invoices (account_id, status, created_at desc);
create index if not exists invoices_recurring_idx on public.invoices (next_issue_on) where recurring is not null and status <> 'void';

create table if not exists public.payment_links (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  description text check (description is null or length(description) <= 600),
  amount_pence integer not null check (amount_pence between 50 and 100000000),
  currency text not null default 'GBP',
  public_key text not null unique default public.short_key(),
  tag_on_pay text check (tag_on_pay is null or length(tag_on_pay) <= 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  contact_id uuid,
  invoice_id uuid references public.invoices on delete set null,
  link_id uuid references public.payment_links on delete set null,
  amount_pence integer not null check (amount_pence >= 0),
  currency text not null default 'GBP',
  method text not null check (method in ('stripe', 'bank', 'cash', 'other')),
  status text not null default 'paid' check (status in ('paid', 'refunded')),
  reference text check (reference is null or length(reference) <= 200),
  stripe_session_id text unique,
  stripe_payment_intent text,
  paid_at timestamptz not null default now(),
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists payments_account_idx on public.payments (account_id, paid_at desc);

-- =================================================================================================
-- Proposals and onboarding
-- =================================================================================================
create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  contact_id uuid,
  title text not null check (length(trim(title)) between 1 and 160),
  public_key text not null unique default public.short_key(),
  status text not null default 'draft' check (status in ('draft', 'sent', 'viewed', 'accepted', 'declined')),
  intro text check (intro is null or length(intro) <= 4000),
  sections jsonb not null default '[]' check (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) <= 20),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  total_pence integer not null default 0 check (total_pence >= 0),
  currency text not null default 'GBP',
  terms text check (terms is null or length(terms) <= 6000),
  valid_until date,
  make_invoice boolean not null default true,
  tag_on_accept text check (tag_on_accept is null or length(tag_on_accept) <= 60),
  invoice_id uuid references public.invoices on delete set null,
  sent_at timestamptz,
  viewed_at timestamptz,
  signer_name text,
  signed_at timestamptz,
  signer_ip text,
  declined_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists proposals_account_idx on public.proposals (account_id, created_at desc);

create table if not exists public.onboarding_templates (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.onboardings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  contact_id uuid,
  title text not null check (length(trim(title)) between 1 and 160),
  public_key text not null unique default public.short_key(),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 40),
  status text not null default 'open' check (status in ('open', 'done')),
  sent_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists onboardings_account_idx on public.onboardings (account_id, status, created_at desc);

-- =================================================================================================
-- Outbound
-- =================================================================================================
create table if not exists public.lead_searches (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  niche text not null check (length(trim(niche)) between 1 and 120),
  area text not null check (length(trim(area)) between 1 and 120),
  source text not null check (source in ('google', 'companies_house')),
  status text not null default 'done' check (status in ('done', 'failed')),
  found integer not null default 0,
  error text,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.outbound_leads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  search_id uuid references public.lead_searches on delete set null,
  company text not null check (length(trim(company)) between 1 and 200),
  website text,
  phone text,
  email text,
  address text,
  niche text,
  area text,
  company_number text,
  rating numeric,
  reviews integer,
  source text not null default 'manual',
  external_id text,
  status text not null default 'new' check (status in ('new', 'researched', 'in_sequence', 'replied', 'interested', 'booked', 'not_fit')),
  score integer check (score is null or score between 0 and 100),
  research jsonb,
  researched_at timestamptz,
  research_queued boolean not null default false,
  contact_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, source, external_id),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists outbound_leads_account_idx on public.outbound_leads (account_id, status, score desc nulls last);
alter table public.outbound_leads add column if not exists research_queued boolean not null default false;
create index if not exists outbound_leads_queue_idx on public.outbound_leads (created_at) where research_queued;

create table if not exists public.outbound_sequences (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused')),
  offer text check (offer is null or length(offer) <= 2000),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 6),
  personalise boolean not null default true,
  video_link_id uuid,
  tag_on_interested text default 'Interested',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.outbound_enrolments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  sequence_id uuid not null references public.outbound_sequences on delete cascade,
  lead_id uuid not null references public.outbound_leads on delete cascade,
  contact_id uuid not null,
  step integer not null default 0,
  next_send_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('active', 'replied', 'finished', 'stopped', 'failed')),
  sender_id uuid,
  last_message_id uuid,
  reply_message_id uuid,
  reply_kind text check (reply_kind is null or reply_kind in ('interested', 'question', 'not_now', 'not_interested', 'unsubscribe', 'out_of_office')),
  reply_summary text,
  replied_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sequence_id, lead_id),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete cascade
);
create index if not exists outbound_enrolments_due_idx on public.outbound_enrolments (next_send_at) where status = 'active';
create index if not exists outbound_enrolments_contact_idx on public.outbound_enrolments (contact_id) where status = 'active';

create table if not exists public.mailbox_limits (
  sender_id uuid primary key references public.email_senders on delete cascade,
  account_id uuid not null references public.accounts on delete cascade,
  daily_limit integer not null default 30 check (daily_limit between 1 and 500),
  warmup boolean not null default true,
  warmup_started_at timestamptz not null default now(),
  outbound boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.video_links (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  video_url text not null check (video_url ~ '^https://'),
  message text check (message is null or length(message) <= 1000),
  button_label text check (button_label is null or length(button_label) <= 40),
  button_url text check (button_url is null or button_url ~ '^https://'),
  public_key text not null unique default public.short_key(),
  tag_on_view text default 'Watched video' check (tag_on_view is null or length(tag_on_view) <= 60),
  views integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.outbound_sequences drop constraint if exists outbound_sequences_video_fk;
alter table public.outbound_sequences add constraint outbound_sequences_video_fk foreign key (video_link_id) references public.video_links on delete set null;

create table if not exists public.video_views (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts on delete cascade,
  link_id uuid not null references public.video_links on delete cascade,
  contact_id uuid,
  viewed_at timestamptz not null default now(),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists video_views_link_idx on public.video_views (link_id, viewed_at desc);

create table if not exists public.upwork_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  url text check (url is null or url ~ '^https://'),
  description text not null check (length(description) between 1 and 12000),
  budget text check (budget is null or length(budget) <= 80),
  score integer check (score is null or score between 0 and 100),
  fit_notes text,
  proposal text,
  status text not null default 'new' check (status in ('new', 'drafted', 'sent', 'interview', 'won', 'lost', 'skipped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =================================================================================================
-- Marketing
-- =================================================================================================
create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  channel text not null check (channel in ('email', 'sms')),
  subject text check (subject is null or length(subject) <= 200),
  body text not null check (length(body) between 1 and 20000),
  audience jsonb not null default '{"all": true}',
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'sending', 'sent', 'cancelled')),
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  total integer not null default 0,
  queued integer not null default 0,
  skipped integer not null default 0,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (channel <> 'email' or subject is not null)
);
create index if not exists broadcasts_due_idx on public.broadcasts (scheduled_at) where status in ('scheduled', 'sending');

create table if not exists public.broadcast_recipients (
  broadcast_id uuid not null references public.broadcasts on delete cascade,
  contact_id uuid not null,
  account_id uuid not null references public.accounts on delete cascade,
  message_id uuid,
  skipped_reason text,
  created_at timestamptz not null default now(),
  primary key (broadcast_id, contact_id),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete cascade
);

create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  networks text[] not null check (array_length(networks, 1) between 1 and 5 and networks <@ array['facebook', 'instagram', 'linkedin', 'tiktok', 'google']),
  body text not null check (length(body) between 1 and 5000),
  image_url text check (image_url is null or image_url ~ '^https://'),
  scheduled_at timestamptz,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'posted', 'partly_posted', 'failed')),
  results jsonb not null default '{}',
  posted_at timestamptz,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists social_posts_due_idx on public.social_posts (scheduled_at) where status = 'scheduled';

create table if not exists public.link_pages (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  title text not null check (length(trim(title)) between 1 and 80),
  bio text check (bio is null or length(bio) <= 300),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  colour text check (colour is null or colour ~ '^#[0-9a-fA-F]{6}$'),
  links jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 20),
  published boolean not null default true,
  views integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, slug)
);

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  title text not null check (length(trim(title)) between 1 and 120),
  intro text check (intro is null or length(intro) <= 1000),
  questions jsonb not null default '[]' check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 25),
  results jsonb not null default '[]' check (jsonb_typeof(results) = 'array' and jsonb_array_length(results) <= 8),
  ask_phone boolean not null default false,
  tag_on_complete text default 'Quiz completed' check (tag_on_complete is null or length(tag_on_complete) <= 60),
  published boolean not null default false,
  responses integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, slug)
);

create table if not exists public.quiz_responses (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  quiz_id uuid not null references public.quizzes on delete cascade,
  contact_id uuid,
  answers jsonb not null default '[]',
  score integer not null default 0,
  result text,
  created_at timestamptz not null default now(),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete set null (contact_id)
);
create index if not exists quiz_responses_quiz_idx on public.quiz_responses (quiz_id, created_at desc);

create table if not exists public.webinars (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  title text not null check (length(trim(title)) between 1 and 160),
  description text check (description is null or length(description) <= 4000),
  host_name text check (host_name is null or length(host_name) <= 80),
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes between 10 and 600),
  join_url text check (join_url is null or join_url ~ '^https://'),
  replay_url text check (replay_url is null or replay_url ~ '^https://'),
  tag_on_register text default 'Webinar registered' check (tag_on_register is null or length(tag_on_register) <= 60),
  reminders boolean not null default true,
  published boolean not null default false,
  registrants integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, slug)
);

create table if not exists public.webinar_registrants (
  webinar_id uuid not null references public.webinars on delete cascade,
  contact_id uuid not null,
  account_id uuid not null references public.accounts on delete cascade,
  registered_at timestamptz not null default now(),
  reminded_day_at timestamptz,
  reminded_hour_at timestamptz,
  replay_sent_at timestamptz,
  primary key (webinar_id, contact_id),
  foreign key (contact_id, account_id) references public.contacts (id, account_id) on delete cascade
);

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 100),
  kind text not null default 'post' check (kind in ('post', 'location')),
  title text not null check (length(trim(title)) between 1 and 160),
  excerpt text check (excerpt is null or length(excerpt) <= 400),
  body text not null default '' check (length(body) <= 60000),
  seo_title text check (seo_title is null or length(seo_title) <= 70),
  meta_description text check (meta_description is null or length(meta_description) <= 170),
  location text check (location is null or length(location) <= 120),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, slug)
);
create index if not exists blog_posts_public_idx on public.blog_posts (account_id, status, published_at desc);

-- =================================================================================================
-- Updated-at, row-level security and grants
-- =================================================================================================
do $$
declare
  t text;
  perm text;
  spec text[] := array[
    'payment_settings:payments.manage', 'products:payments.manage', 'invoices:payments.manage', 'payment_links:payments.manage', 'payments:payments.manage',
    'proposals:deals.edit', 'onboarding_templates:deals.edit', 'onboardings:deals.edit',
    'lead_searches:marketing.manage', 'outbound_leads:marketing.manage', 'outbound_sequences:marketing.manage', 'outbound_enrolments:marketing.manage',
    'mailbox_limits:marketing.manage', 'video_links:marketing.manage', 'video_views:marketing.manage', 'upwork_jobs:marketing.manage',
    'broadcasts:marketing.manage', 'broadcast_recipients:marketing.manage', 'social_posts:marketing.manage', 'link_pages:marketing.manage',
    'quizzes:marketing.manage', 'quiz_responses:marketing.manage', 'webinars:marketing.manage', 'webinar_registrants:marketing.manage',
    'blog_posts:sites.manage'
  ];
  s text;
begin
  foreach s in array spec loop
    t := split_part(s, ':', 1);
    perm := split_part(s, ':', 2);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Package B: access" on public.%I', t);
    execute format('create policy "Package B: access" on public.%I for all to authenticated using (account_id in (select public.accounts_where_i_can(%L))) with check (account_id in (select public.accounts_where_i_can(%L)))', t, perm, perm);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'updated_at') then
      execute format('drop trigger if exists set_updated_at on public.%I', t);
      execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
    end if;
  end loop;
end $$;

-- The workspace's Stripe key is never readable or writable from the browser: only the server touches it.
revoke select, insert, update on public.payment_settings from authenticated;
grant select (account_id, business_name, address, vat_number, bank_details, currency, invoice_prefix, next_number, tag_on_paid, remind_overdue, stripe_ready, updated_at) on public.payment_settings to authenticated;
grant insert (account_id, business_name, address, vat_number, bank_details, currency, invoice_prefix, next_number, tag_on_paid, remind_overdue) on public.payment_settings to authenticated;
grant update (business_name, address, vat_number, bank_details, currency, invoice_prefix, next_number, tag_on_paid, remind_overdue, updated_at) on public.payment_settings to authenticated;

-- Payments are recorded by the server (Stripe) or by "mark as paid"; nobody edits amounts afterwards.
revoke update on public.payments from authenticated;

-- Next invoice number for a workspace (e.g. INV-0007), counting up safely.
create or replace function public.next_invoice_number(target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  prefix text;
begin
  if target not in (select public.accounts_where_i_can('payments.manage')) and auth.role() <> 'service_role' then
    raise exception 'You don''t have access to payments.' using errcode = '42501';
  end if;
  insert into public.payment_settings (account_id) values (target) on conflict (account_id) do nothing;
  update public.payment_settings set next_number = next_number + 1 where account_id = target
    returning next_number - 1, invoice_prefix into n, prefix;
  return prefix || '-' || lpad(n::text, 4, '0');
end;
$$;
revoke execute on function public.next_invoice_number(uuid) from public, anon;
grant execute on function public.next_invoice_number(uuid) to authenticated, service_role;

-- A reply from someone in a cold email sequence stops the sequence straight away.
create or replace function public.outbound_on_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.direction <> 'inbound' or new.contact_id is null then
    return new;
  end if;
  update public.outbound_enrolments
     set status = 'replied', replied_at = now(), reply_message_id = new.id
   where contact_id = new.contact_id and status = 'active';
  update public.outbound_leads l set status = 'replied'
   where l.contact_id = new.contact_id and l.status in ('in_sequence', 'researched', 'new');
  return new;
end;
$$;
revoke execute on function public.outbound_on_reply() from public, anon, authenticated;
drop trigger if exists outbound_reply on public.messages;
create trigger outbound_reply after insert on public.messages for each row execute function public.outbound_on_reply();

-- Messages can carry the mailbox they must go out from (cold email rotates mailboxes).
create index if not exists messages_sender_day_idx on public.messages (sender_id, sent_at) where sender_id is not null;
