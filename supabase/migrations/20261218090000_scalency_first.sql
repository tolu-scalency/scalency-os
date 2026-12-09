-- Scalency runs on its own: new AI setters work inside Scalency (no GHL), and new workspaces
-- start live (test mode is a tool for Scalency's own team, not something businesses see).

-- 1. AI setters: Scalency is the default. Setters never connected to a GHL sub-account move over.
alter table public.setter_agents alter column engine set default 'scalency';
update public.setter_agents set engine = 'scalency' where engine = 'ghl' and ghl_location_id is null;

-- 2. New workspaces start with test mode off. Existing workspaces keep their setting.
alter table public.accounts alter column test_mode set default false;

create or replace function public.new_account_live()
returns trigger
language plpgsql
as $$
begin
  new.test_mode := false;
  return new;
end;
$$;

drop trigger if exists accounts_start_live on public.accounts;
create trigger accounts_start_live before insert on public.accounts
  for each row execute function public.new_account_live();

notify pgrst, 'reload schema';
