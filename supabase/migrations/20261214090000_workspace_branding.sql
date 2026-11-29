-- SQL-26: each workspace's own look. Its logo, colour, sidebar style and font, shown to everyone
-- in that workspace instead of Scalency's. Kept as one small JSON object: { logo, color, sidebar, font }.
alter table public.accounts add column if not exists branding jsonb not null default '{}'::jsonb;
alter table public.accounts drop constraint if exists accounts_branding_check;
alter table public.accounts add constraint accounts_branding_check
  check (jsonb_typeof(branding) = 'object' and length(branding::text) <= 2000);

notify pgrst, 'reload schema';
